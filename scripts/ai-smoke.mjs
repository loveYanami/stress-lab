import { readFile } from 'node:fs/promises'
import path from 'node:path'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:7100'
const problem = {
  title: 'A+B AI 测试', statement: '给定两个整数 a 和 b，请输出它们的和。',
  inputFormat: '一行两个整数 a、b，使用空格分隔。', outputFormat: '输出一个整数，表示 a+b。',
  constraintsText: '-100 ≤ a,b ≤ 100', timeLimitMs: 1000, memoryLimitMb: 256,
  multipleTestCases: false, specialJudge: false, interactive: false, notes: '', samples: [{ id: 's1', input: '2 3\n', output: '5\n', explanation: '' }], confidence: {},
}
async function request(route, options) {
  const response = await fetch(base + route, { ...options, headers: { 'Content-Type': 'application/json', ...options?.headers } })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
  return body
}
const generated = await request('/api/generator', { method: 'POST', body: JSON.stringify({ problem }) })
if (!generated.code.includes('main') || !generated.code.includes('argv')) throw new Error('Generated code does not follow the seed contract')
console.log(JSON.stringify({ test: 'ai-generator', codeLength: generated.code.length, strategy: generated.strategy }))

const candidateCode = `#include <bits/stdc++.h>\nusing namespace std; int main(){long long a,b;cin>>a>>b;cout<<a+b<<"\\n";}`
const { runId } = await request('/api/stress', { method: 'POST', body: JSON.stringify({ problem, candidateCode, referenceCode: candidateCode, generatorCode: generated.code, config: { rounds: 5, timeLimitMs: 1000, outputLimitKb: 100, startSeed: '77', standard: 'c++17' } }) })
let run
for (let attempt = 0; attempt < 300; attempt++) {
  run = (await request(`/api/stress/${runId}`)).run
  if (['passed', 'failed', 'error', 'cancelled'].includes(run.status)) break
  await new Promise((resolve) => setTimeout(resolve, 100))
}
if (run?.status !== 'passed') throw new Error(`AI generator stress failed: ${run?.message}`)
console.log(JSON.stringify({ test: 'ai-generator-stress', status: run.status, rounds: run.progress }))

const image = await readFile(path.resolve('data/test-problem.png'))
const recognized = await request('/api/recognize', { method: 'POST', body: JSON.stringify({ images: [{ name: 'test-problem.png', dataUrl: `data:image/png;base64,${image.toString('base64')}` }] }) })
const result = recognized.problem
if (!result.title || !result.statement || result.timeLimitMs !== 1000 || result.memoryLimitMb !== 256 || !result.samples.length) {
  throw new Error(`Recognition incomplete: ${JSON.stringify(result)}`)
}
console.log(JSON.stringify({ test: 'screenshot-recognition', title: result.title, timeLimitMs: result.timeLimitMs, memoryLimitMb: result.memoryLimitMb, samples: result.samples.map((sample) => ({ input: sample.input, output: sample.output })), confidence: result.confidence }))
