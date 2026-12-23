import express from 'express'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createServer as createViteServer } from 'vite'
import { env } from './config.js'
import { analyzeComplexity, generateBruteProgram, generateGenerator, recognizeProblem, testDeepSeek } from './deepseek.js'
import { executeStress, findCompiler, replayCounterexample } from './runner.js'
import {
  ensureStorage,
  getStoredRun,
  listStoredRuns,
  loadApiKey,
  persistRun,
  saveApiKey,
} from './storage.js'
import type { StoredRun, StressRequest } from '../shared/types.js'

const app = express()
const jobs = new Map<string, { cancelled: boolean }>()
const activeRuns = new Map<string, StoredRun>()
app.disable('x-powered-by')
app.use(express.json({ limit: '55mb' }))

function asyncRoute(handler: (req: express.Request, res: express.Response) => Promise<unknown>) {
  return (req: express.Request, res: express.Response) => {
    handler(req, res).catch((error) => {
      res.status(400).json({ error: error instanceof Error ? error.message : String(error) })
    })
  }
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  res.json({
    ok: true,
    deepseekConfigured: Boolean(env.apiKey),
    model: env.model,
    compilerPath: await findCompiler(),
    platform: process.platform,
  })
}))

app.post('/api/settings', asyncRoute(async (req, res) => {
  const apiKey = String(req.body.apiKey || '').trim()
  if (!apiKey) throw new Error('API Key 不能为空。')
  await testDeepSeek(apiKey)
  await saveApiKey(apiKey)
  res.json({ ok: true, deepseekConfigured: true })
}))

app.post('/api/settings/test', asyncRoute(async (req, res) => {
  const result = await testDeepSeek(req.body.apiKey ? String(req.body.apiKey).trim() : undefined)
  res.json({ ok: result.ok !== false })
}))

app.post('/api/recognize', asyncRoute(async (req, res) => {
  const problem = await recognizeProblem(req.body.images || [])
  res.json({ problem })
}))

app.post('/api/generator', asyncRoute(async (req, res) => {
  if (!req.body.problem?.statement || !req.body.problem?.inputFormat) {
    throw new Error('请先确认题目描述和输入格式，再生成数据生成器。')
  }
  res.json(await generateGenerator({ problem: req.body.problem }, req.body.bruteScope || ''))
}))

app.post('/api/complexity', asyncRoute(async (req, res) => {
  if (!req.body.problem?.statement || !req.body.problem?.inputFormat || !String(req.body.candidateCode || '').trim()) {
    throw new Error('请先确认题目描述、输入格式并粘贴待测程序。')
  }
  const analysis = await analyzeComplexity({ problem: req.body.problem, candidateCode: String(req.body.candidateCode) })
  res.json({ analysis })
}))

app.post('/api/brute', asyncRoute(async (req, res) => {
  if (!req.body.problem?.statement || !req.body.problem?.inputFormat || !String(req.body.candidateCode || '').trim()) {
    throw new Error('请先确认题目描述、输入格式并粘贴待测程序。')
  }
  const brute = await generateBruteProgram({ problem: req.body.problem, candidateCode: String(req.body.candidateCode), analysis: req.body.analysis })
  const generator = await generateGenerator({ problem: req.body.problem }, req.body.analysis?.bruteScope || '')
  res.json({ code: brute.code, algorithm: brute.algorithm, generatorCode: generator.code, strategy: generator.strategy })
}))

app.post('/api/stress', asyncRoute(async (req, res) => {
  const request = req.body as StressRequest
  const mode = request.mode === 'brute' ? 'brute' : 'reference'
  const referenceLabel = mode === 'brute' ? '暴力程序' : '正解程序'
  if (!request.candidateCode?.trim() || !request.referenceCode?.trim() || !request.generatorCode?.trim()) {
    throw new Error(`待测程序、${referenceLabel}和数据生成器都不能为空。`)
  }
  if (!request.problem?.statement || !request.problem?.inputFormat) {
    throw new Error('题目描述和输入格式不能为空。')
  }
  if (request.problem.specialJudge) throw new Error('检测到 Special Judge，V0.2 的 Token 比较器暂不支持该题。')
  if (request.problem.interactive) throw new Error('V0.2 暂不支持交互题。')
  const rounds = Number(request.config?.rounds)
  const timeLimitMs = Number(request.config?.timeLimitMs)
  const outputLimitKb = Number(request.config?.outputLimitKb)
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 5000) throw new Error('对拍轮数需为 1–5000 的整数。')
  if (!Number.isInteger(timeLimitMs) || timeLimitMs < 100 || timeLimitMs > 30_000) throw new Error('单轮限时需为 100–30000 ms。')
  if (!Number.isInteger(outputLimitKb) || outputLimitKb < 1 || outputLimitKb > 8192) throw new Error('输出限制需为 1–8192 KB。')
  try { BigInt(request.config.startSeed) } catch { throw new Error('随机种子必须是十进制整数。') }

  const now = new Date().toISOString()
  const id = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`
  const run: StoredRun = {
    id,
    mode,
    status: 'queued',
    createdAt: now,
    updatedAt: now,
    progress: 0,
    totalRounds: rounds,
    message: '任务已创建。',
    logs: ['任务已创建。'],
    problem: request.problem,
    candidateCode: request.candidateCode,
    referenceCode: request.referenceCode,
    generatorCode: request.generatorCode,
    config: { rounds, timeLimitMs, outputLimitKb, startSeed: request.config.startSeed, standard: request.config.standard === 'c++20' ? 'c++20' : 'c++17' },
    analysis: request.analysis,
    bruteAlgorithm: request.bruteAlgorithm,
  }
  jobs.set(id, { cancelled: false })
  activeRuns.set(id, run)
  await persistRun(run)
  res.json({ runId: id })
  void executeStress(run, {
    isCancelled: () => jobs.get(id)?.cancelled || false,
    update: () => persistRun(run),
  }).finally(() => {
    setTimeout(() => {
      jobs.delete(id)
      activeRuns.delete(id)
    }, 60 * 60 * 1000)
  })
}))

app.get('/api/stress/:id', asyncRoute(async (req, res) => {
  const run = activeRuns.get(String(req.params.id)) || await getStoredRun(String(req.params.id))
  res.json({ run })
}))

app.post('/api/stress/:id/cancel', asyncRoute(async (req, res) => {
  const job = jobs.get(String(req.params.id))
  if (!job) throw new Error('任务已结束或不在当前服务进程中。')
  job.cancelled = true
  res.json({ ok: true, message: '将在当前轮结束后停止。' })
}))

app.get('/api/runs', asyncRoute(async (_req, res) => {
  const runs = await listStoredRuns()
  res.json({
    runs: runs.map(({ candidateCode: _candidate, referenceCode: _reference, generatorCode: _generator, ...summary }) => ({
      ...summary,
      title: summary.problem.title || '未命名题目',
    })),
  })
}))

app.get('/api/runs/:id', asyncRoute(async (req, res) => {
  res.json({ run: await getStoredRun(String(req.params.id)) })
}))

app.post('/api/runs/:id/replay', asyncRoute(async (req, res) => {
  const run = activeRuns.get(String(req.params.id)) || await getStoredRun(String(req.params.id))
  res.json(await replayCounterexample(run))
}))

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(root, 'dist')))
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    res.sendFile(path.join(root, 'dist', 'index.html'))
  })
} else {
  const vite = await createViteServer({
    root,
    server: { middlewareMode: true },
    appType: 'spa',
  })
  app.use(vite.middlewares)
}

function argument(name: string) {
  const exact = process.argv.indexOf(`--${name}`)
  if (exact >= 0) return process.argv[exact + 1]
  const inline = process.argv.find((arg) => arg.startsWith(`--${name}=`))
  return inline?.split('=').slice(1).join('=')
}

const port = Number(argument('port') || process.env.PORT || 7100)
const host = argument('host') || process.env.HOST || '127.0.0.1'
await ensureStorage()
await loadApiKey()
app.listen(port, host, () => {
  console.log(`对拍工坊已启动：http://${host}:${port}`)
})
