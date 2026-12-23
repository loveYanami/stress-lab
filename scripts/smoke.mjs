const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:7100'

const problem = {
  title: 'A+B 自动测试',
  statement: '给定两个整数 a 和 b，请输出它们的和。',
  inputFormat: '一行两个整数 a、b，使用空格分隔。',
  outputFormat: '输出一个整数，表示 a+b。',
  constraintsText: '-100 ≤ a,b ≤ 100',
  timeLimitMs: 1000,
  memoryLimitMb: 256,
  multipleTestCases: false,
  specialJudge: false,
  interactive: false,
  notes: '',
  samples: [{ id: 'sample', input: '2 3\n', output: '5\n', explanation: '' }],
  confidence: {},
}

const referenceCode = `#include <bits/stdc++.h>\nusing namespace std; int main(){ long long a,b; cin>>a>>b; cout<<a+b<<"\\n"; }`
const generatorCode = `#include <bits/stdc++.h>\nusing namespace std; int main(int argc,char**argv){ mt19937_64 r(argc>1?stoull(argv[1]):1); uniform_int_distribution<int> d(-100,100); cout<<d(r)<<" "<<d(r)<<"\\n"; }`
const config = { rounds: 20, timeLimitMs: 1000, outputLimitKb: 100, startSeed: '2026', standard: 'c++17' }

async function request(path, options) {
  const response = await fetch(base + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
  return body
}

async function stress(candidateCode, currentProblem = problem) {
  const { runId } = await request('/api/stress', {
    method: 'POST',
    body: JSON.stringify({ problem: currentProblem, candidateCode, referenceCode, generatorCode, config }),
  })
  for (let attempt = 0; attempt < 300; attempt++) {
    const { run } = await request(`/api/stress/${runId}`)
    if (['passed', 'failed', 'error', 'cancelled'].includes(run.status)) return run
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Smoke test timed out')
}

const correct = await stress(`#include <bits/stdc++.h>\nusing namespace std; int main(){ long long a,b; cin>>a>>b; cout<<a+b<<"\\n"; }`)
if (correct.status !== 'passed' || correct.progress !== 20) throw new Error(`Correct program test failed: ${correct.message}`)
console.log(JSON.stringify({ test: 'correct-program', status: correct.status, rounds: correct.progress, runId: correct.id }))

const wrong = await stress(`#include <bits/stdc++.h>\nusing namespace std; int main(){ long long a,b; cin>>a>>b; cout<<a-b<<"\\n"; }`, { ...problem, samples: [] })
if (wrong.status !== 'failed' || !wrong.counterexample?.input) throw new Error(`Wrong program was not detected: ${wrong.message}`)
console.log(JSON.stringify({ test: 'wrong-program', status: wrong.status, kind: wrong.counterexample.kind, round: wrong.counterexample.round, runId: wrong.id }))

const replay = await request(`/api/runs/${wrong.id}/replay`, { method: 'POST' })
if (!replay.reproduced) throw new Error('Counterexample did not reproduce')
console.log(JSON.stringify({ test: 'replay', reproduced: replay.reproduced }))

const timeout = await stress(`#include <bits/stdc++.h>\nusing namespace std; int main(){ long long a,b; cin>>a>>b; while(true){} }`, { ...problem, samples: [] })
if (timeout.status !== 'failed' || timeout.counterexample?.kind !== 'TLE') throw new Error(`TLE was not detected: ${timeout.message}`)
console.log(JSON.stringify({ test: 'timeout', status: timeout.status, kind: timeout.counterexample.kind }))
