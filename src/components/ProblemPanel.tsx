import type { ChangeEvent, ClipboardEvent, DragEvent } from 'react'
import { FileImage, ImagePlus, LoaderCircle, Plus, ScanText, Trash2, X } from 'lucide-react'
import type { Confidence, Problem } from '../../shared/types'
import { Button } from '@/components/ui/button'

export interface ImageItem {
  id: string
  name: string
  dataUrl: string
}

interface Props {
  images: ImageItem[]
  problem: Problem
  recognizing: boolean
  onFiles: (files: File[]) => void
  onRemoveImage: (id: string) => void
  onRecognize: () => void
  onChange: (problem: Problem) => void
}

const confidenceLabels: Record<Confidence, string> = {
  high: '已识别',
  medium: '请核对',
  low: '需确认',
  missing: '待补充',
}

function FieldLabel({ label, confidence }: { label: string; confidence?: Confidence }) {
  return (
    <div className="field-label-row">
      <label>{label}</label>
      {confidence && <span className={`confidence ${confidence}`}>{confidenceLabels[confidence]}</span>}
    </div>
  )
}

export default function ProblemPanel({ images, problem, recognizing, onFiles, onRemoveImage, onRecognize, onChange }: Props) {
  function update<K extends keyof Problem>(key: K, value: Problem[K]) {
    onChange({ ...problem, [key]: value })
  }

  function fileInput(event: ChangeEvent<HTMLInputElement>) {
    onFiles(Array.from(event.target.files || []))
    event.target.value = ''
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    onFiles(Array.from(event.dataTransfer.files))
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    const files = Array.from(event.clipboardData.files)
    if (files.length) {
      event.preventDefault()
      onFiles(files)
    }
  }

  return (
    <section className="panel problem-panel" aria-labelledby="problem-heading">
      <div className="panel-heading">
        <div><span className="step-index">01</span><h2 id="problem-heading">识别题目</h2></div>
        <span className="panel-meta">支持多图</span>
      </div>

      <div className="screenshot-section">
        <div
          className="drop-zone"
          tabIndex={0}
          onPaste={paste}
          onDragOver={(event) => event.preventDefault()}
          onDrop={drop}
          aria-label="题目截图上传区域，可粘贴剪贴板图片"
        >
          <ImagePlus size={24} strokeWidth={1.6} />
          <div><strong>粘贴或拖入题目截图</strong><span>PNG / JPG / WebP，最多 8 张</span></div>
          <label className="secondary-button upload-label" htmlFor="problem-images">选择图片</label>
          <input id="problem-images" type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={fileInput} hidden />
        </div>
        {images.length > 0 && (
          <div className="image-list">
            {images.map((image, index) => (
              <div className="image-item" key={image.id}>
                <img src={image.dataUrl} alt={`题目截图 ${index + 1}`} />
                <span>{index + 1}. {image.name}</span>
                <button type="button" onClick={() => onRemoveImage(image.id)} aria-label={`删除截图 ${index + 1}`}><X size={15} /></button>
              </div>
            ))}
          </div>
        )}
        <Button type="button" className="primary-button recognize-button" disabled={!images.length || recognizing} onClick={onRecognize}>
          {recognizing ? <LoaderCircle className="spin" size={16} /> : <ScanText size={16} />}
          {recognizing ? '正在识别题面与约束…' : '识别并填充题目'}
        </Button>
        <p className="privacy-note">截图将发送给 DeepSeek；也可跳过识别，直接填写下面的题目信息。</p>
      </div>

      <div className="problem-form">
        <div className="form-section-title"><FileImage size={16} /><span>确认题目信息</span></div>
        <div className="field-group">
          <FieldLabel label="题目标题" confidence={problem.confidence.title} />
          <input value={problem.title} onChange={(event) => update('title', event.target.value)} placeholder="未命名题目" />
        </div>
        <div className="field-group">
          <FieldLabel label="题目描述" confidence={problem.confidence.statement} />
          <textarea rows={6} value={problem.statement} onChange={(event) => update('statement', event.target.value)} placeholder="题目背景、任务与公式…" />
        </div>
        <div className="field-group">
          <FieldLabel label="输入格式" confidence={problem.confidence.input_format} />
          <textarea rows={3} value={problem.inputFormat} onChange={(event) => update('inputFormat', event.target.value)} placeholder="输入顺序、变量含义、多测试点格式…" />
        </div>
        <div className="field-group">
          <FieldLabel label="输出格式" confidence={problem.confidence.output_format} />
          <textarea rows={3} value={problem.outputFormat} onChange={(event) => update('outputFormat', event.target.value)} placeholder="输出内容与格式…" />
        </div>
        <div className="field-group">
          <FieldLabel label="数据规模与约束" confidence={problem.confidence.constraints_text} />
          <textarea rows={3} value={problem.constraintsText} onChange={(event) => update('constraintsText', event.target.value)} placeholder="变量范围、总和约束、子任务说明…" />
        </div>
        <div className="two-column-fields">
          <div className="field-group">
            <FieldLabel label="限时（ms）" confidence={problem.confidence.time_limit_ms} />
            <input type="number" min="100" value={problem.timeLimitMs ?? ''} onChange={(event) => update('timeLimitMs', event.target.value ? Number(event.target.value) : null)} placeholder="1000" />
          </div>
          <div className="field-group">
            <FieldLabel label="空间（MB）" confidence={problem.confidence.memory_limit_mb} />
            <input type="number" min="1" value={problem.memoryLimitMb ?? ''} onChange={(event) => update('memoryLimitMb', event.target.value ? Number(event.target.value) : null)} placeholder="256" />
          </div>
        </div>
        <div className="field-group">
          <FieldLabel label="测试点结构" />
          <select value={problem.multipleTestCases === null ? 'unknown' : problem.multipleTestCases ? 'multiple' : 'single'} onChange={(event) => update('multipleTestCases', event.target.value === 'unknown' ? null : event.target.value === 'multiple')}>
            <option value="unknown">未确认</option>
            <option value="single">单组测试</option>
            <option value="multiple">多组测试</option>
          </select>
        </div>
        <div className="checkbox-row">
          <label><input type="checkbox" checked={problem.specialJudge} onChange={(event) => update('specialJudge', event.target.checked)} /> Special Judge</label>
          <label><input type="checkbox" checked={problem.interactive} onChange={(event) => update('interactive', event.target.checked)} /> 交互题</label>
        </div>
        <div className="field-group">
          <FieldLabel label="补充说明" />
          <textarea rows={2} value={problem.notes} onChange={(event) => update('notes', event.target.value)} placeholder="取模、多解、精度等…" />
        </div>

        <div className="samples-heading">
          <FieldLabel label="样例" confidence={problem.confidence.samples} />
          <button type="button" className="text-button" onClick={() => update('samples', [...problem.samples, { id: crypto.randomUUID(), input: '', output: '', explanation: '' }])}><Plus size={14} /> 添加样例</button>
        </div>
        {problem.samples.length === 0 && <p className="empty-samples">没有样例也可以对拍，但会跳过样例预检。</p>}
        {problem.samples.map((sample, index) => (
          <div className="sample-block" key={sample.id}>
            <div className="sample-title"><span>样例 {index + 1}</span><button type="button" onClick={() => update('samples', problem.samples.filter((item) => item.id !== sample.id))} aria-label={`删除样例 ${index + 1}`}><Trash2 size={14} /></button></div>
            <div className="sample-io">
              <label>输入<textarea rows={3} value={sample.input} onChange={(event) => update('samples', problem.samples.map((item) => item.id === sample.id ? { ...item, input: event.target.value } : item))} /></label>
              <label>输出<textarea rows={3} value={sample.output} onChange={(event) => update('samples', problem.samples.map((item) => item.id === sample.id ? { ...item, output: event.target.value } : item))} /></label>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
