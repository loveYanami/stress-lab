import { AlertTriangle, CheckCircle2, CircleHelp, Gauge, ListChecks, MemoryStick } from 'lucide-react'
import type { ComplexityReport, RiskLevel } from '../../shared/types'

const riskText: Record<RiskLevel, string> = { low: '低', medium: '中', high: '高', unknown: '未知' }
const verdictText = {
  likely_ok: '大概率可通过',
  risky: '存在性能风险',
  likely_unsafe: '大概率无法通过',
  unknown: '信息不足',
}

export default function ComplexityReportView({ analysis }: { analysis: ComplexityReport }) {
  return (
    <div className="analysis-report" aria-label="AI 复杂度分析报告">
      <div className="analysis-heading">
        <div><Gauge size={17} /><strong>AI 复杂度预估</strong></div>
        <span className={`verdict-badge ${analysis.verdict}`}>{verdictText[analysis.verdict]}</span>
      </div>
      <p className="analysis-summary">{analysis.summary}</p>
      <div className="risk-grid">
        <div className={`risk-item ${analysis.timeRisk}`}><Gauge size={16} /><span>TLE 风险</span><strong>{riskText[analysis.timeRisk]}</strong><code>{analysis.timeComplexity}</code></div>
        <div className={`risk-item ${analysis.memoryRisk}`}><MemoryStick size={16} /><span>MLE 风险</span><strong>{riskText[analysis.memoryRisk]}</strong><code>{analysis.spaceComplexity}</code></div>
      </div>
      {analysis.reasons.length > 0 && <ul className="analysis-list">{analysis.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
      {analysis.risks.length > 0 && <div className="analysis-risks"><AlertTriangle size={14} /><div>{analysis.risks.map((risk, index) => <p key={index}>{risk}</p>)}</div></div>}
      <div className="brute-scope"><ListChecks size={15} /><div><strong>暴力对拍范围</strong><span>{analysis.bruteScope}</span></div></div>
      <div className="analysis-disclaimer">{analysis.confidence === 'high' ? <CheckCircle2 size={12} /> : <CircleHelp size={12} />}静态 AI 预估，不是通过保证，也不是极限数据实测。</div>
    </div>
  )
}
