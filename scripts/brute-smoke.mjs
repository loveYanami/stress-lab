const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:7100'

async function request(path, options) {
  const response = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', ...options?.headers } })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
  return body
}

const problem = {
  title: '最大子数组和',
  statement: '给定长度为 n 的整数数组，求所有连续非空子数组的元素和的最大值。',
  inputFormat: '第一行一个整数 n，第二行 n 个整数 a_i。',
  outputFormat: '输出一个整数，表示最大连续非空子数组和。',
  constraintsText: '1 ≤ n ≤ 100000，|a_i| ≤ 1e9。',
  timeLimitMs: 1000,
  memoryLimitMb: 256,
  multipleTestCases: false,
  specialJudge: false,
  interactive: false,
  notes: '',
  samples: [{ id: 's1', input: '5\n-2 3 -1 5 -4\n', output: '7\n', explanation: '' }],
  confidence: {},
}
const candidateCode = `#include <bits/stdc++.h>
using namespace std;
int main(){
  int n; if(!(cin>>n)) return 0;
  vector<long long>a(n); for(auto &x:a)cin>>x;
  long long best=a[0];
  for(int l=0;l<n;l++){
    long long sum=0;
    for(int r=l;r<n;r++){sum+=a[r];best=max(best,sum);}
  }
  cout<<best<<"\\n";
}`

const { analysis } = await request('/api/complexity', { method: 'POST', body: JSON.stringify({ problem, candidateCode }) })
console.log(JSON.stringify({ test: 'tle-analysis', analysis }))
if (analysis.timeRisk !== 'high') throw new Error(`Expected high TLE risk, got ${analysis.timeRisk}`)
if (!analysis.timeComplexity.includes('n')) throw new Error('Missing time complexity estimate')

const generated = await request('/api/brute', { method: 'POST', body: JSON.stringify({ problem, candidateCode, analysis }) })
if (!generated.code.includes('main') || !generated.generatorCode.includes('argv')) throw new Error('Incomplete brute solution or generator')
console.log(JSON.stringify({ test: 'brute-generation', algorithm: generated.algorithm, strategy: generated.strategy, bruteLength: generated.code.length }))

const config = { rounds: 8, timeLimitMs: 1000, outputLimitKb: 100, startSeed: '91', standard: 'c++17' }
const { runId } = await request('/api/stress', { method: 'POST', body: JSON.stringify({ problem, candidateCode, referenceCode: generated.code, generatorCode: generated.generatorCode, config, mode: 'brute', analysis, bruteAlgorithm: generated.algorithm }) })
let run
for (let attempt = 0; attempt < 400; attempt++) {
  run = (await request(`/api/stress/${runId}`)).run
  if (['passed', 'failed', 'error', 'cancelled'].includes(run.status)) break
  await new Promise((resolve) => setTimeout(resolve, 100))
}
if (run?.status !== 'passed' || run.mode !== 'brute' || !run.analysis) throw new Error(`Brute stress failed: ${run?.message}`)
console.log(JSON.stringify({ test: 'brute-stress', status: run.status, rounds: run.progress, mode: run.mode }))

const memoryProblem = {
  ...problem,
  title: '大规模二维容器',
  statement: '给定一个整数 n，程序需要处理 n 个点的信息。',
  inputFormat: '一行一个整数 n。',
  outputFormat: '输出一个整数。',
  constraintsText: '1 ≤ n ≤ 100000。',
  samples: [],
}
const memoryCode = `#include <bits/stdc++.h>\nusing namespace std;int main(){int n;cin>>n;vector<vector<int>> d(n,vector<int>(n,0));cout<<d[0][0]<<"\\n";}`
const memoryResult = await request('/api/complexity', { method: 'POST', body: JSON.stringify({ problem: memoryProblem, candidateCode: memoryCode }) })
console.log(JSON.stringify({ test: 'mle-analysis', analysis: memoryResult.analysis }))
if (memoryResult.analysis.memoryRisk !== 'high') throw new Error(`Expected high MLE risk, got ${memoryResult.analysis.memoryRisk}`)
