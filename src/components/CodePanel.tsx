import { Bot, BrainCircuit, Braces, GitCompareArrows, LoaderCircle, Play, ShieldAlert, Square, WandSparkles } from 'lucide-react'
import type { ComplexityReport, StressConfig, StressMode } from '../../shared/types'
import { Button } from '@/components/ui/button'
import ComplexityReportView from './ComplexityReportView'

export type CodeTab = 'candidate' | 'reference' | 'generator'
export type PreparationStage = 'analyzing' | 'generating' | null

interface Props {
  mode: StressMode
  onModeChange: (mode: StressMode) => void
  activeTab: CodeTab
  onTabChange: (tab: CodeTab) => void
  candidateCode: string
  referenceCode: string
  generatorCode: string
  onCandidateChange: (code: string) => void
  onReferenceChange: (code: string) => void
  onGeneratorChange: (code: string) => void
  onGenerate: () => void
  generating: boolean
  strategy: string
  bruteAlgorithm: string
  analysis: ComplexityReport | null
  preparing: PreparationStage
  onPrepare: () => void
  config: StressConfig
  onConfigChange: (config: StressConfig) => void
  onRun: () => void
  onCancel: () => void
  running: boolean
}

export default function CodePanel(props: Props) {
  const bruteMode = props.mode === 'brute'
  const tabLabels: Record<CodeTab, string> = {
    candidate: '待测程序',
    reference: bruteMode ? '暴力程序' : '正解程序',
    generator: '数据生成器',
  }
  const code = props.activeTab === 'candidate' ? props.candidateCode : props.activeTab === 'reference' ? props.referenceCode : props.generatorCode
  const setCode = props.activeTab === 'candidate' ? props.onCandidateChange : props.activeTab === 'reference' ? props.onReferenceChange : props.onGeneratorChange

  return (
    <section className="panel code-panel" aria-labelledby="code-heading">
      <div className="panel-heading">
        <div><span className="step-index">02</span><h2 id="code-heading">准备代码</h2></div>
        <span className="panel-meta"><Braces size={14} /> C++</span>
      </div>
      <div className="mode-selector" aria-label="对拍模式">
        <button type="button" className={!bruteMode ? 'mode-option active' : 'mode-option'} aria-pressed={!bruteMode} disabled={props.running || props.preparing !== null} onClick={() => props.onModeChange('reference')}>
          <GitCompareArrows size={17} /><span><strong>正解对拍</strong><small>已有可信正解程序</small></span>
        </button>
        <button type="button" className={bruteMode ? 'mode-option active' : 'mode-option'} aria-pressed={bruteMode} disabled={props.running || props.preparing !== null} onClick={() => props.onModeChange('brute')}>
          <BrainCircuit size={17} /><span><strong>无正解模式</strong><small>AI 预估风险并生成暴力</small></span>
        </button>
      </div>
      {bruteMode && (
        <div className="brute-preparation">
          <button type="button" className="brute-prepare-button" onClick={props.onPrepare} disabled={props.preparing !== null}>
            {props.preparing ? <LoaderCircle size={17} className="spin" /> : <BrainCircuit size={17} />}
            <span>{props.preparing === 'analyzing' ? '第 1 步：正在分析 TLE / MLE 风险…' : props.preparing === 'generating' ? '第 2 步：正在生成暴力程序与小数据生成器…' : props.analysis ? '重新分析并生成对拍方案' : 'AI 分析风险并生成暴力方案'}</span>
          </button>
          {!props.preparing && <p>先静态检查复杂度，再生成暴力代码；两阶段结果都可人工修改。</p>}
          {props.analysis && <ComplexityReportView analysis={props.analysis} />}
        </div>
      )}
      <div className="code-tabs" role="tablist" aria-label="代码类型">
        {(Object.keys(tabLabels) as CodeTab[]).map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={props.activeTab === tab}
            className={props.activeTab === tab ? 'code-tab active' : 'code-tab'}
            key={tab}
            onClick={() => props.onTabChange(tab)}
          >
            {tab === 'generator' && <Bot size={14} />}{tabLabels[tab]}
            <span className={(tab === 'candidate' ? props.candidateCode : tab === 'reference' ? props.referenceCode : props.generatorCode) ? 'code-dot ready' : 'code-dot'} />
          </button>
        ))}
      </div>
      <div className="editor-heading">
        <span>{tabLabels[props.activeTab]} · .cpp</span>
        {props.activeTab === 'generator' && (
          <button type="button" className="generate-button" onClick={props.onGenerate} disabled={props.generating}>
            {props.generating ? <LoaderCircle size={15} className="spin" /> : <WandSparkles size={15} />}
            {props.generating ? '正在生成…' : bruteMode ? 'AI 重新生成小数据生成器' : 'AI 生成数据生成器'}
          </button>
        )}
      </div>
      <textarea
        className="code-editor"
        aria-label={`${tabLabels[props.activeTab]}代码`}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder={`#include <bits/stdc++.h>\nusing namespace std;\n\nint main${props.activeTab === 'generator' ? '(int argc, char** argv)' : '()'} {\n    // 在此粘贴${tabLabels[props.activeTab]}代码\n}`}
        spellCheck={false}
      />
      <div className="editor-footer">
        <span>{code ? `${code.split('\n').length} 行 · ${new Blob([code]).size} B` : '等待代码'}</span>
        {props.activeTab === 'generator' && <span>argv[1] 接收随机种子</span>}
      </div>
      {props.activeTab === 'generator' && props.strategy && <div className="strategy-note"><strong>生成策略</strong><span>{props.strategy}</span></div>}
      {props.activeTab === 'reference' && bruteMode && props.bruteAlgorithm && <div className="strategy-note"><strong>暴力思路</strong><span>{props.bruteAlgorithm}</span></div>}

      <div className="run-configuration">
        <div className="config-heading"><span className="step-index">03</span><h2>开始对拍</h2></div>
        <div className="config-grid">
          <label>对拍轮数<input type="number" min="1" max="5000" value={props.config.rounds} onChange={(event) => props.onConfigChange({ ...props.config, rounds: Number(event.target.value) })} /></label>
          <label>单轮限时（ms）<input type="number" min="100" max="30000" value={props.config.timeLimitMs} onChange={(event) => props.onConfigChange({ ...props.config, timeLimitMs: Number(event.target.value) })} /></label>
          <label>起始随机种子<input value={props.config.startSeed} onChange={(event) => props.onConfigChange({ ...props.config, startSeed: event.target.value })} /></label>
          <label>输出上限（KB）<input type="number" min="1" max="8192" value={props.config.outputLimitKb} onChange={(event) => props.onConfigChange({ ...props.config, outputLimitKb: Number(event.target.value) })} /></label>
          <label>编译标准<select value={props.config.standard} onChange={(event) => props.onConfigChange({ ...props.config, standard: event.target.value as StressConfig['standard'] })}><option value="c++17">C++17</option><option value="c++20">C++20</option></select></label>
        </div>
        {bruteMode && <div className="brute-run-warning"><BrainCircuit size={15} /><span>仅进行小数据暴力对拍；AI 暴力也可能有误，输出一致不能证明正确性。</span></div>}
        <div className="run-actions">
          <div className="trusted-note"><ShieldAlert size={16} /><span>仅运行你信任的本地代码；当前版本不是安全沙箱。</span></div>
          {props.running ? (
            <Button type="button" variant="outline" className="stop-button" onClick={props.onCancel}><Square size={15} /> 当前轮后停止</Button>
          ) : (
            <Button type="button" className="primary-button run-button" onClick={props.onRun}><Play size={16} fill="currentColor" /> {bruteMode ? '编译并开始小数据对拍' : '编译并开始对拍'}</Button>
          )}
        </div>
      </div>
    </section>
  )
}
