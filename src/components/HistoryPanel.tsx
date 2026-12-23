import { Clock3, FolderOpen, RefreshCw } from 'lucide-react'
import type { StoredRun } from '../../shared/types'
import { StatusBadge } from './RunPanel'

export interface RunSummary extends Omit<StoredRun, 'candidateCode' | 'referenceCode' | 'generatorCode'> {
  title: string
}

interface Props {
  runs: RunSummary[]
  onLoad: (id: string) => void
  onRefresh: () => void
}

export default function HistoryPanel({ runs, onLoad, onRefresh }: Props) {
  return (
    <section className="history-section" aria-labelledby="history-heading">
      <div className="history-heading"><div><Clock3 size={17} /><h2 id="history-heading">最近任务</h2><span>{runs.length}</span></div><button type="button" className="icon-button" onClick={onRefresh} aria-label="刷新历史任务"><RefreshCw size={16} /></button></div>
      {runs.length === 0 ? <p className="history-empty">完成的任务会保存在本机，可随时载入代码与反例。</p> : (
        <div className="history-table-wrap">
          <table className="history-table">
            <thead><tr><th>题目</th><th>状态</th><th>进度</th><th>创建时间</th><th aria-label="操作"></th></tr></thead>
            <tbody>{runs.map((run) => (
              <tr key={run.id}>
                <td><strong>{run.title}</strong><span className="run-mode-label">{run.mode === 'brute' ? 'AI 暴力对拍' : '正解对拍'}</span><code>{run.id}</code></td>
                <td><StatusBadge status={run.status} /></td>
                <td>{run.progress} / {run.totalRounds}</td>
                <td>{new Date(run.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                <td><button type="button" className="load-button" onClick={() => onLoad(run.id)}><FolderOpen size={14} /> 载入</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}
