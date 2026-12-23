export type Confidence = 'high' | 'medium' | 'low' | 'missing'

export interface SampleCase {
  id: string
  input: string
  output: string
  explanation: string
}

export interface Problem {
  title: string
  statement: string
  inputFormat: string
  outputFormat: string
  constraintsText: string
  timeLimitMs: number | null
  memoryLimitMb: number | null
  multipleTestCases: boolean | null
  specialJudge: boolean
  interactive: boolean
  notes: string
  samples: SampleCase[]
  confidence: Record<string, Confidence>
}

export interface StressConfig {
  rounds: number
  timeLimitMs: number
  outputLimitKb: number
  startSeed: string
  standard: 'c++17' | 'c++20'
}

export type StressMode = 'reference' | 'brute'
export type RiskLevel = 'low' | 'medium' | 'high' | 'unknown'
export type AnalysisVerdict = 'likely_ok' | 'risky' | 'likely_unsafe' | 'unknown'

export interface ComplexityReport {
  verdict: AnalysisVerdict
  timeRisk: RiskLevel
  memoryRisk: RiskLevel
  timeComplexity: string
  spaceComplexity: string
  summary: string
  reasons: string[]
  risks: string[]
  bruteScope: string
  confidence: Confidence
}

export interface StressRequest {
  problem: Problem
  candidateCode: string
  referenceCode: string
  generatorCode: string
  config: StressConfig
  mode: StressMode
  analysis?: ComplexityReport
  bruteAlgorithm?: string
}

export type RunStatus =
  | 'queued'
  | 'compiling'
  | 'sample_testing'
  | 'running'
  | 'passed'
  | 'failed'
  | 'error'
  | 'cancelled'

export interface Counterexample {
  round: number
  seed: string
  kind: 'WA' | 'TLE' | 'RE' | 'SAMPLE_WA'
  input: string
  expected: string
  actual: string
  referenceTimeMs?: number
  candidateTimeMs?: number
  stderr?: string
}

export interface RunResult {
  id: string
  mode: StressMode
  status: RunStatus
  createdAt: string
  updatedAt: string
  progress: number
  totalRounds: number
  message: string
  counterexample?: Counterexample
  compilerPath?: string
  error?: string
  logs: string[]
}

export interface StoredRun extends RunResult {
  problem: Problem
  candidateCode: string
  referenceCode: string
  generatorCode: string
  config: StressConfig
  analysis?: ComplexityReport
  bruteAlgorithm?: string
}

export const emptyProblem: Problem = {
  title: '',
  statement: '',
  inputFormat: '',
  outputFormat: '',
  constraintsText: '',
  timeLimitMs: null,
  memoryLimitMb: null,
  multipleTestCases: null,
  specialJudge: false,
  interactive: false,
  notes: '',
  samples: [],
  confidence: {},
}
