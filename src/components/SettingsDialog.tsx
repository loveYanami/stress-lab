import { useState } from 'react'
import { CheckCircle2, KeyRound, LoaderCircle } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

export default function SettingsDialog({ open, onOpenChange, onSaved }: Props) {
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      await api('/api/settings', { method: 'POST', body: JSON.stringify({ apiKey }) })
      setApiKey('')
      setMessage('连接成功，密钥已仅保存到本机。')
      onSaved()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-dialog">
        <DialogHeader>
          <div className="settings-icon"><KeyRound size={20} /></div>
          <DialogTitle>连接 DeepSeek</DialogTitle>
          <DialogDescription>
            固定使用 deepseek-flash，支持题目截图识别。密钥只发送到本机服务和 DeepSeek，不会写入任务记录。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); void save() }} className="settings-form">
          <label htmlFor="deepseek-key">DeepSeek API Key</label>
          <Input
            id="deepseek-key"
            type="password"
            autoComplete="off"
            placeholder="sk-..."
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            required
          />
          <div className="endpoint-row"><span>API 端点</span><code>https://api.deepseek.com</code></div>
          {message && <p className={message.startsWith('连接成功') ? 'form-message success' : 'form-message error'}>{message}</p>}
          <DialogFooter>
            <Button type="submit" disabled={busy || !apiKey.trim()} className="primary-button">
              {busy ? <LoaderCircle className="spin" size={16} /> : <CheckCircle2 size={16} />}
              {busy ? '正在测试连接…' : '测试并保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
