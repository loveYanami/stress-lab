import { useCallback, useEffect, useState } from 'react'
import { Beaker, CheckCircle2, CircleAlert, Cpu, KeyRound, Sparkles, X } from 'lucide-react'
import ProblemPanel, { type ImageItem } from '@/components/ProblemPanel'
import CodePanel, { type CodeTab, type PreparationStage } from '@/components/CodePanel'
import RunPanel from '@/components/RunPanel'
import HistoryPanel, { type RunSummary } from '@/components/HistoryPanel'
import SettingsDialog from '@/components/SettingsDialog'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { demoCandidate, demoGenerator, demoProblem, demoReference } from '@/data/demo'
import { emptyProblem, type ComplexityReport, type Problem, type StoredRun, type StressConfig, type StressMode } from '../../shared/types'
import '../App.css'

interface Health {
  ok: boolean
  deepseekConfigured: boolean
  model: string
  compilerPath: string
}

const initialConfig: StressConfig = {
  rounds: 100,
  timeLimitMs: 1000,
  outputLimitKb: 1024,
  startSeed: '1',
  standard: 'c++17',
}

const terminalStatuses = ['passed', 'failed', 'error', 'cancelled']

function fileToImage(file: File): Promise<ImageItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ id: crypto.randomUUID(), name: file.name || '剪贴板截图.png', dataUrl: String(reader.result) })
    reader.onerror = () => reject(new Error(`无法读取图片 ${file.name}`))
    reader.readAsDataURL(file)
  })
}

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [images, setImages] = useState<ImageItem[]>([])
  const [problem, setProblem] = useState<Problem>(emptyProblem)
  const [recognizing, setRecognizing] = useState(false)
  const [activeTab, setActiveTab] = useState<CodeTab>('candidate')
  const [mode, setMode] = useState<StressMode>('reference')
  const [analysis, setAnalysis] = useState<ComplexityReport | null>(null)
  const [preparing, setPreparing] = useState<PreparationStage>(null)
  const [bruteAlgorithm, setBruteAlgorithm] = useState('')
  const [candidateCode, setCandidateCode] = useState('')
  const [referenceCode, setReferenceCode] = useState('')
  const [generatorCode, setGeneratorCode] = useState('')
  const [generating, setGenerating] = useState(false)
  const [strategy, setStrategy] = useState('')
  const [config, setConfig] = useState<StressConfig>(initialConfig)
  const [run, setRun] = useState<StoredRun | null>(null)
  const [activeRunId, setActiveRunId] = useState<string | null>(null)
  const [runs, setRuns] = useState<RunSummary[]>([])
  const [replaying, setReplaying] = useState(false)
  const [notice, setNotice] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null)

  const refreshHealth = useCallback(async () => {
    try { setHealth(await api<Health>('/api/health')) } catch { setHealth(null) }
  }, [])

  const refreshHistory = useCallback(async () => {
    try {
      const result = await api<{ runs: RunSummary[] }>('/api/runs')
      setRuns(result.runs)
    } catch { /* The main workflow remains usable without history. */ }
  }, [])

  useEffect(() => {
    void refreshHealth()
    void refreshHistory()
  }, [refreshHealth, refreshHistory])

  useEffect(() => {
    if (!activeRunId) return
    let disposed = false
    const poll = async () => {
      try {
        const result = await api<{ run: StoredRun }>(`/api/stress/${activeRunId}`)
        if (disposed) return
        setRun(result.run)
        if (terminalStatuses.includes(result.run.status)) {
          setActiveRunId(null)
          void refreshHistory()
        }
      } catch (error) {
        if (!disposed) setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
      }
    }
    void poll()
    const interval = window.setInterval(() => void poll(), 700)
    return () => { disposed = true; window.clearInterval(interval) }
  }, [activeRunId, refreshHistory])

  useEffect(() => {
    if (!notice || notice.type === 'error') return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function addFiles(files: File[]) {
    const valid = files.filter((file) => /^image\/(png|jpeg|gif|webp)$/.test(file.type) && file.size <= 32 * 1024 * 1024)
    if (valid.length !== files.length) setNotice({ type: 'error', text: '部分图片已跳过：仅支持不超过 32 MiB 的 PNG、JPEG、GIF、WebP。' })
    const available = Math.max(0, 8 - images.length)
    try {
      const added = await Promise.all(valid.slice(0, available).map(fileToImage))
      setImages((current) => [...current, ...added])
      if (valid.length > available) setNotice({ type: 'info', text: '首版每次最多识别 8 张截图。' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    }
  }

  async function recognize() {
    setRecognizing(true)
    setNotice(null)
    try {
      const result = await api<{ problem: Problem }>('/api/recognize', {
        method: 'POST',
        body: JSON.stringify({ images }),
      })
      setProblem(result.problem)
      if (result.problem.timeLimitMs) setConfig((current) => ({ ...current, timeLimitMs: Math.min(30000, Math.max(100, result.problem.timeLimitMs || 1000)) }))
      const needsReview = Object.values(result.problem.confidence).some((value) => value === 'low' || value === 'missing')
      setNotice({ type: needsReview ? 'info' : 'success', text: needsReview ? '识别完成，请核对黄色标记及待补充字段。' : '题目识别完成，请确认后开始生成数据。' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setRecognizing(false)
    }
  }

  async function generate() {
    setGenerating(true)
    setNotice(null)
    try {
      const result = await api<{ code: string; strategy: string }>('/api/generator', {
        method: 'POST',
        body: JSON.stringify({ problem, bruteScope: mode === 'brute' ? analysis?.bruteScope || '' : '' }),
      })
      setGeneratorCode(result.code)
      setStrategy(result.strategy)
      setNotice({ type: 'success', text: '数据生成器已生成，建议先查看代码，再开始对拍。' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setGenerating(false)
    }
  }

  async function prepareBrute() {
    setNotice(null)
    setPreparing('analyzing')
    try {
      const analyzed = await api<{ analysis: ComplexityReport }>('/api/complexity', {
        method: 'POST',
        body: JSON.stringify({ problem, candidateCode }),
      })
      setAnalysis(analyzed.analysis)
      setPreparing('generating')
      const generated = await api<{ code: string; algorithm: string; generatorCode: string; strategy: string }>('/api/brute', {
        method: 'POST',
        body: JSON.stringify({ problem, candidateCode, analysis: analyzed.analysis }),
      })
      setReferenceCode(generated.code)
      setBruteAlgorithm(generated.algorithm)
      setGeneratorCode(generated.generatorCode)
      setStrategy(generated.strategy)
      setActiveTab('reference')
      setNotice({ type: 'success', text: '复杂度分析与暴力方案已生成，请核对报告及两份 AI 代码。' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setPreparing(null)
    }
  }

  function changeMode(nextMode: StressMode) {
    if (nextMode === mode) return
    setMode(nextMode)
    setAnalysis(null)
    setBruteAlgorithm('')
    setRun(null)
    setActiveTab('candidate')
    setNotice({ type: 'info', text: nextMode === 'brute' ? '已切换无正解模式：请先粘贴待测程序，再运行 AI 分析。' : '已切换正解对拍模式。' })
  }

  async function startRun() {
    setNotice(null)
    try {
      const result = await api<{ runId: string }>('/api/stress', {
        method: 'POST',
        body: JSON.stringify({ problem, candidateCode, referenceCode, generatorCode, config, mode, analysis, bruteAlgorithm }),
      })
      setRun(null)
      setActiveRunId(result.runId)
      window.setTimeout(() => document.getElementById('result-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    }
  }

  async function cancelRun() {
    if (!activeRunId) return
    try {
      const result = await api<{ message: string }>(`/api/stress/${activeRunId}/cancel`, { method: 'POST' })
      setNotice({ type: 'info', text: result.message })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    }
  }

  async function loadRun(id: string) {
    try {
      const result = await api<{ run: StoredRun }>(`/api/runs/${id}`)
      const stored = result.run
      setProblem(stored.problem)
      setCandidateCode(stored.candidateCode)
      setReferenceCode(stored.referenceCode)
      setGeneratorCode(stored.generatorCode)
      setConfig(stored.config)
      setMode(stored.mode || 'reference')
      setAnalysis(stored.analysis || null)
      setBruteAlgorithm(stored.bruteAlgorithm || '')
      setRun(stored)
      setActiveRunId(null)
      setImages([])
      setStrategy('')
      setActiveTab('candidate')
      setNotice({ type: 'success', text: '已载入题目、代码和运行结果。' })
      document.getElementById('problem-heading')?.scrollIntoView({ behavior: 'smooth' })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    }
  }

  async function replay() {
    if (!run) return
    setReplaying(true)
    try {
      const result = await api<{ reproduced: boolean; candidateStatus: string; referenceStatus: string }>(`/api/runs/${run.id}/replay`, { method: 'POST' })
      setNotice({
        type: result.reproduced ? 'success' : 'info',
        text: result.reproduced ? '复现成功：同一份输入仍产生不同输出。' : `复现结束：待测 ${result.candidateStatus}，${run.mode === 'brute' ? '暴力' : '正解'} ${result.referenceStatus}。请查看原始反例。`,
      })
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) })
    } finally {
      setReplaying(false)
    }
  }

  function downloadCase() {
    if (!run?.counterexample) return
    const url = URL.createObjectURL(new Blob([run.counterexample.input], { type: 'text/plain;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `counterexample-${run.id}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function loadDemo() {
    setMode('reference')
    setAnalysis(null)
    setBruteAlgorithm('')
    setPreparing(null)
    setProblem(demoProblem)
    setCandidateCode(demoCandidate)
    setReferenceCode(demoReference)
    setGeneratorCode(demoGenerator)
    setConfig(initialConfig)
    setStrategy('在 [-100, 100] 内均匀生成两个整数。')
    setRun(null)
    setActiveRunId(null)
    setImages([])
    setNotice({ type: 'success', text: 'A+B 演示已就绪，可直接开始对拍。' })
  }

  const running = Boolean(activeRunId)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Beaker size={21} /></div><div><strong>对拍工坊</strong><span>STRESS LAB</span></div><span className="version-tag">V0.2</span></div>
        <div className="header-actions">
          <span className="environment-status"><Cpu size={14} /><span>{health ? '本地 C++ 已连接' : '正在检查本地环境'}</span></span>
          <button type="button" className={health?.deepseekConfigured ? 'api-button configured' : 'api-button'} onClick={() => setSettingsOpen(true)}><KeyRound size={15} /><span>{health?.deepseekConfigured ? 'DeepSeek 已配置' : '配置 DeepSeek'}</span><span className="api-dot" /></button>
        </div>
      </header>

      <main className="main-content">
        <div className="page-intro">
          <div><h1>从题目截图，到可复现的反例。</h1><p>识别题面、准备三份代码，然后让每一轮结果都有据可查。</p></div>
          <Button type="button" variant="outline" className="demo-button" onClick={loadDemo}><Sparkles size={15} /> 载入 A+B 演示</Button>
        </div>

        <div className="work-grid">
          <ProblemPanel images={images} problem={problem} recognizing={recognizing} onFiles={(files) => void addFiles(files)} onRemoveImage={(id) => setImages((current) => current.filter((image) => image.id !== id))} onRecognize={() => void recognize()} onChange={setProblem} />
          <CodePanel mode={mode} onModeChange={changeMode} activeTab={activeTab} onTabChange={setActiveTab} candidateCode={candidateCode} referenceCode={referenceCode} generatorCode={generatorCode} onCandidateChange={setCandidateCode} onReferenceChange={setReferenceCode} onGeneratorChange={setGeneratorCode} onGenerate={() => void generate()} generating={generating} strategy={strategy} bruteAlgorithm={bruteAlgorithm} analysis={analysis} preparing={preparing} onPrepare={() => void prepareBrute()} config={config} onConfigChange={setConfig} onRun={() => void startRun()} onCancel={() => void cancelRun()} running={running} />
        </div>

        <RunPanel run={run} replaying={replaying} onReplay={() => void replay()} onDownload={downloadCase} />
        <HistoryPanel runs={runs} onLoad={(id) => void loadRun(id)} onRefresh={() => void refreshHistory()} />
      </main>

      <footer className="app-footer"><span>V0.2 · C++ / 正解与 AI 暴力对拍 / Token 比较</span><span>任务数据仅保存在当前工作目录，API Key 不进入任务记录。</span></footer>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => void refreshHealth()} />
      {notice && <div className={`toast ${notice.type}`} role="status" aria-live="polite">{notice.type === 'success' ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}<span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="关闭提示"><X size={15} /></button></div>}
    </div>
  )
}
