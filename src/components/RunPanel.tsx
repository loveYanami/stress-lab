import { AlertTriangle, CheckCircle2, CircleDashed, CircleX, Download, LoaderCircle, RotateCcw, TerminalSquare } from 'lucide-react'
import type { RunResult, RunStatus } from '../../shared/types'
import { Button } from '@/components/ui/button'

const activeStatuses: RunStatus[] = ['queued', 'compiling', 'sample_testing', 'running']

export const statusLabels: Record<RunStatus, string> = {
  queued: '等待中',
  compiling: '编译中',
  sample_testing: '样例预检',
  running: '对拍中',
  passed: '输出一致',
  failed: '发现反例',
  error: '执行异常',
  cancelled: '已停止',
}

export function StatusBadge({ status }: { status: RunStatus }) {
  return <span className={`status-badge ${status}`}>{activeStatuses.includes(status) && <LoaderCircle size={12} className="spin" />}{statusLabels[status]}</span>
}

interface Props {
  run: RunResult | null
  replaying: boolean
  onReplay: () => void
  onDownload: () => void
}

export default function RunPanel({ run, replaying, onReplay, onDownload }: Props) {
  const bruteMode = run?.mode === 'brute'
  const percentage = run ? Math.round((run.progress / Math.max(1, run.totalRounds)) * 100) : 0
  return (
    <section className="panel result-panel" aria-labelledby="result-heading">
      <div className="panel-heading">
        <div><span className="step-index">04</span><h2 id="result-heading">运行结果</h2></div>
        {run && <StatusBadge status={run.status} />}
      </div>
      {!run ? (
        <div className="empty-result"><CircleDashed size={26} /><div><strong>等待第一次对拍</strong><span>结果、日志和首个反例会显示在这里。</span></div></div>
      ) : (
        <div className="result-content">
          <div className="result-summary">
            <div>
              {run.status === 'passed' ? <CheckCircle2 className="result-icon passed" size={24} /> : run.status === 'failed' || run.status === 'error' ? <CircleX className="result-icon failed" size={24} /> : run.status === 'cancelled' ? <AlertTriangle className="result-icon" size={24} /> : <LoaderCircle className="result-icon spin" size={24} />}
              <div><strong>{run.message}</strong><span>任务 {run.id} · 已通过 {run.progress} / {run.totalRounds} 轮</span></div>
            </div>
            {run.compilerPath && <code className="compiler-path">{run.compilerPath}</code>}
          </div>
          <div className="progress-track" aria-label={`对拍进度 ${percentage}%`}><div className={run.status === 'failed' || run.status === 'error' ? 'progress-value failed' : 'progress-value'} style={{ width: `${percentage}%` }} /></div>
          {bruteMode && <div className="brute-result-note">无正解模式：对照输出来自 AI 暴力程序，一致结果只能增加信心，不能证明程序正确。</div>}
          {run.error && <pre className="error-output">{run.error}</pre>}
          {run.counterexample && (
            <div className="counterexample">
              <div className="counterexample-heading">
                <div><strong>首个反例</strong><span>{run.counterexample.kind} · 第 {run.counterexample.round} 轮 · Seed {run.counterexample.seed}</span></div>
                <div className="case-actions">
                  <Button type="button" variant="outline" size="sm" onClick={onReplay} disabled={replaying}>{replaying ? <LoaderCircle size={14} className="spin" /> : <RotateCcw size={14} />}{replaying ? '正在复现…' : '复现'}</Button>
                  <Button type="button" variant="outline" size="sm" onClick={onDownload}><Download size={14} /> 下载输入</Button>
                </div>
              </div>
              <div className="case-grid">
                <label>输入<textarea readOnly value={run.counterexample.input} /></label>
                <label>{bruteMode ? '暴力输出' : '正解输出'}<textarea readOnly value={run.counterexample.expected} /></label>
                <label>待测输出<textarea readOnly value={run.counterexample.actual} /></label>
              </div>
              <div className="case-metrics"><span>{bruteMode ? '暴力' : '正解'} {run.counterexample.referenceTimeMs ?? '—'} ms</span><span>待测 {run.counterexample.candidateTimeMs ?? '—'} ms</span>{run.counterexample.stderr && <span>错误输出见日志</span>}</div>
              {run.counterexample.stderr && <pre className="error-output">{run.counterexample.stderr}</pre>}
            </div>
          )}
          <details className="run-logs">
            <summary><TerminalSquare size={14} /> 查看执行日志 <span>{run.logs.length} 条</span></summary>
            <pre>{run.logs.join('\n')}</pre>
          </details>
        </div>
      )}
    </section>
  )
}
