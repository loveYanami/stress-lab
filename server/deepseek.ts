import { randomUUID } from 'node:crypto'
import { env } from './config.js'
import { emptyProblem, type AnalysisVerdict, type ComplexityReport, type Confidence, type Problem, type RiskLevel, type StressRequest } from '../shared/types.js'

const API_URL = 'https://api.deepseek.com/chat/completions'

type MessageContent = string | Array<Record<string, unknown>>

async function chat(messages: Array<{ role: string; content: MessageContent }>, maxTokens = 10000, apiKey = env.apiKey) {
  if (!apiKey) throw new Error('请先在右上角配置 DeepSeek API Key。')
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: env.model,
      messages,
      response_format: { type: 'json_object' },
      max_tokens: maxTokens,
      temperature: 0.1,
      stream: false,
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = await response.json().catch(() => ({})) as {
    error?: { message?: string }
    choices?: Array<{ message?: { content?: string } }>
  }
  if (!response.ok) throw new Error(body.error?.message || `DeepSeek 请求失败（HTTP ${response.status}）。`)
  const content = body.choices?.[0]?.message?.content
  if (!content) throw new Error('DeepSeek 返回了空内容，请重试。')
  return content
}

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1))
    throw new Error('模型没有返回有效 JSON，请重试或改用手动输入。')
  }
}

function text(value: unknown) {
  return typeof value === 'string' ? value : value == null ? '' : String(value)
}

function nullableNumber(value: unknown) {
  if (value === null || value === '' || typeof value === 'undefined') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function confidence(value: unknown): Confidence {
  return value === 'high' || value === 'medium' || value === 'low' || value === 'missing'
    ? value
    : 'missing'
}

export async function testDeepSeek(apiKey?: string) {
  const result = await chat([
    { role: 'system', content: 'Return only this JSON object: {"ok":true}' },
    { role: 'user', content: 'Connection test.' },
  ], 100, apiKey || env.apiKey)
  return parseJson(result) as { ok?: boolean }
}

export async function recognizeProblem(images: Array<{ dataUrl: string; name?: string }>): Promise<Problem> {
  if (!images.length) throw new Error('请至少添加一张题目截图。')
  if (images.length > 8) throw new Error('首版每次最多识别 8 张截图。')
  for (const image of images) {
    if (!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(image.dataUrl)) {
      throw new Error('仅支持 PNG、JPEG、GIF、WebP 图片。')
    }
    const approximateBytes = image.dataUrl.length * 0.75
    if (approximateBytes > 32 * 1024 * 1024) throw new Error('单张图片不能超过 32 MiB。')
  }

  const system = `你是竞赛题面结构化识别器。根据用户按顺序给出的题目截图，返回一个 JSON 对象，不要输出 Markdown。
必须严格使用以下结构：
{
 "title":"", "statement":"", "input_format":"", "output_format":"",
 "constraints_text":"", "time_limit_ms":null, "memory_limit_mb":null,
 "multiple_test_cases":null, "special_judge":false, "interactive":false, "notes":"",
 "samples":[{"input":"","output":"","explanation":""}],
 "field_confidence":{"title":"high","statement":"high","input_format":"high","output_format":"high","constraints_text":"high","time_limit_ms":"high","memory_limit_mb":"high","samples":"high"}
}
规则：完整保留题意、公式和输入输出顺序；样例输入输出保留原始换行，不得相互匹配错误；多张子任务图片提取满分约束，constraints_text 同时保留所有相关限制；时间统一为毫秒，内存统一为 MB；看不清、未出现或无法确定的字段返回 null、空字符串或 missing，绝对不要猜测；多组测试时 multiple_test_cases=true，单组=false，未知=null；检测多解 Special Judge 和交互题。field_confidence 只能为 high、medium、low、missing。`

  const content: Array<Record<string, unknown>> = [
    { type: 'text', text: `请识别以下 ${images.length} 张按顺序排列的竞赛题目截图。` },
    ...images.map((image) => ({
      type: 'image_url',
      image_url: { url: image.dataUrl, detail: 'original' },
    })),
  ]
  const raw = parseJson(await chat([
    { role: 'system', content: system },
    { role: 'user', content },
  ], 14000)) as Record<string, unknown>

  const rawSamples = Array.isArray(raw.samples) ? raw.samples : []
  const rawConfidence = (raw.field_confidence || {}) as Record<string, unknown>
  const confidenceMap: Record<string, Confidence> = {}
  for (const key of ['title', 'statement', 'input_format', 'output_format', 'constraints_text', 'time_limit_ms', 'memory_limit_mb', 'samples']) {
    confidenceMap[key] = confidence(rawConfidence[key])
  }
  return {
    ...emptyProblem,
    title: text(raw.title),
    statement: text(raw.statement),
    inputFormat: text(raw.input_format),
    outputFormat: text(raw.output_format),
    constraintsText: text(raw.constraints_text),
    timeLimitMs: nullableNumber(raw.time_limit_ms),
    memoryLimitMb: nullableNumber(raw.memory_limit_mb),
    multipleTestCases: typeof raw.multiple_test_cases === 'boolean' ? raw.multiple_test_cases : null,
    specialJudge: Boolean(raw.special_judge),
    interactive: Boolean(raw.interactive),
    notes: text(raw.notes),
    samples: rawSamples.map((sample, index) => {
      const item = (sample || {}) as Record<string, unknown>
      return {
        id: randomUUID(),
        input: text(item.input),
        output: text(item.output),
        explanation: text(item.explanation),
      }
    }).filter((sample) => sample.input || sample.output),
    confidence: confidenceMap,
  }
}

function stringList(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).slice(0, 8) : []
}

function riskLevel(value: unknown): RiskLevel {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'unknown' ? value : 'unknown'
}

function analysisVerdict(value: unknown): AnalysisVerdict {
  return value === 'likely_ok' || value === 'risky' || value === 'likely_unsafe' || value === 'unknown' ? value : 'unknown'
}

export async function analyzeComplexity(request: Pick<StressRequest, 'problem' | 'candidateCode'>): Promise<ComplexityReport> {
  const system = `你是竞赛程序复杂度审查器。根据题目约束和用户 C++ 代码，评估其在题目限时和空间限制下大概率是否会出现 TLE、MLE。
返回严格 JSON，不要 Markdown：
{
 "verdict":"likely_ok|risky|likely_unsafe|unknown",
 "time_risk":"low|medium|high|unknown",
 "memory_risk":"low|medium|high|unknown",
 "time_complexity":"例如 O(n log n)，无法判断则写 未知",
 "space_complexity":"例如 O(n)，无法判断则写 未知",
 "summary":"中文一句话结论，必须体现概率性",
 "reasons":["复杂度与数据范围的主要依据，最多 4 条"],
 "risks":["常数、递归、溢出或内存等风险，最多 4 条，没有则空数组"],
 "brute_scope":"建议暴力对拍的数据规模及暴力思路",
 "confidence":"high|medium|low|missing"
}
必须实际阅读循环、递归、容器和算法调用，估算最坏情况；结合全部测试点总和约束、单组上限、时间毫秒和空间 MB；不得给出保证，不得编造看不清的约束；信息不足时对应风险必须为 unknown。`
  const raw = parseJson(await chat([
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({ problem: request.problem, candidate_code: request.candidateCode }) },
  ], 6000)) as Record<string, unknown>
  return {
    verdict: analysisVerdict(raw.verdict),
    timeRisk: riskLevel(raw.time_risk),
    memoryRisk: riskLevel(raw.memory_risk),
    timeComplexity: text(raw.time_complexity) || '未知',
    spaceComplexity: text(raw.space_complexity) || '未知',
    summary: text(raw.summary) || '模型未给出明确结论，请结合代码和数据范围人工判断。',
    reasons: stringList(raw.reasons),
    risks: stringList(raw.risks),
    bruteScope: text(raw.brute_scope) || '仅使用小规模、可人工核验的数据。',
    confidence: confidence(raw.confidence),
  }
}

export async function generateBruteProgram(request: Pick<StressRequest, 'problem' | 'candidateCode'> & { analysis?: ComplexityReport }) {
  const system = `你是竞赛暴力程序生成器。根据题目生成一份正确优先、逻辑直观、仅用于小数据对拍的 C++ 暴力程序。
返回严格 JSON：{"code":"完整 C++ 源码","algorithm":"暴力思路简述"}，不要 Markdown。
要求：仅使用标准库，包含 main；严格按输入输出格式；直接枚举所有可能或按题意朴素模拟，不能调用、复制或改写待测程序的核心优化算法；不能为了速度改成同一种高效算法；优先使用简单循环和少量标准容器；注意整数溢出；暴力程序只需在建议小数据范围可靠运行；如果题目没有可枚举的暴力方式，仍返回 code 为空并在 algorithm 说明原因。`
  const raw = parseJson(await chat([
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({ problem: request.problem, brute_scope: request.analysis?.bruteScope || '', candidate_for_avoiding_same_algorithm: request.candidateCode }) },
  ], 12000)) as { code?: string; algorithm?: string }
  if (!raw.code || !raw.code.includes('main')) throw new Error('模型未能生成可独立编译的暴力程序，请重试或手动粘贴。')
  return { code: raw.code, algorithm: raw.algorithm || '按题意直接枚举或朴素模拟。' }
}

export async function generateGenerator(request: Pick<StressRequest, 'problem'>, bruteScope = '') {
  if (request.problem.interactive) throw new Error('V0.2 暂不支持交互题。')
  const system = `你是竞赛对拍数据生成器专家。根据用户确认后的题目 JSON，生成一份可独立编译的 C++ 数据生成器。
返回严格 JSON：{"code":"完整 C++ 源码","strategy":"简短数据策略说明"}，不要 Markdown。
代码要求：仅使用标准库；int main(int argc,char**argv)；argv[1] 是十进制无符号 64 位随机种子，缺省为 1；使用 std::mt19937_64，相同种子输出完全相同；只向 stdout 输出一组合法输入，不输出解释，不写文件；随机种子必须影响数据；优先生成能高效发现逻辑错误的小规模随机数据，并混合 0、1、边界值、重复值、有序结构等；遵守输入格式、多测试点格式和已确认约束；约束不明确时采用保守的小范围，不能虚构题目上限；避免生成无意义或非法数据。
${bruteScope ? `本次生成器供 AI 暴力程序对拍，必须把数据规模限制在暴力可承受范围内，并满足：${bruteScope}。不得生成题目极限大数据。` : '本次生成器供正解对拍，可使用小规模随机与边界数据。'}`
  const raw = parseJson(await chat([
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify(request.problem) },
  ], 12000)) as { code?: string; strategy?: string }
  if (!raw.code || !raw.code.includes('main')) throw new Error('模型未返回完整的数据生成器代码，请重试。')
  return { code: raw.code, strategy: raw.strategy || '小规模随机与边界数据混合生成。' }
}
