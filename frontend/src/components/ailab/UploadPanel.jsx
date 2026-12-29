import { useRef, useState } from 'react'
import { Loader2, UploadCloud } from 'lucide-react'
import { rag } from '../../lib/ragClient'

const field =
  'mt-1 w-full rounded-xl border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-200 focus:border-accent/60 focus:outline-none'

export default function UploadPanel({ disabled, onUploaded }) {
  const input = useRef(null)
  const [strategy, setStrategy] = useState('recursive')
  const [size, setSize] = useState(800)
  const [overlap, setOverlap] = useState(100)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [message, setMessage] = useState('')

  const upload = async (file) => {
    if (!file || busy || disabled) return
    setBusy(true)
    setMessage('')
    try {
      await onUploaded(await rag.uploadDocument(file, { strategy, size, overlap }))
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = '' // allow picking the same file again
    }
  }

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="font-display text-base font-semibold text-slate-100">Knowledge base</h2>

      <div className="mt-4 grid grid-cols-2 gap-3 text-[12px] text-slate-400">
        <label className="col-span-2">
          Chunking strategy
          <select value={strategy} onChange={(e) => setStrategy(e.target.value)} className={field}>
            <option value="recursive">Recursive (paragraph, line, sentence)</option>
            <option value="fixed">Fixed size</option>
          </select>
        </label>
        <label>
          Chunk size (chars)
          <input
            type="number"
            min={100}
            max={4000}
            step={50}
            value={size}
            onChange={(e) => setSize(e.target.value)}
            className={field}
          />
        </label>
        <label>
          Overlap (max half)
          <input
            type="number"
            min={0}
            max={Math.floor(size / 2)}
            step={10}
            value={overlap}
            onChange={(e) => setOverlap(e.target.value)}
            className={field}
          />
        </label>
      </div>

      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          upload(e.dataTransfer.files[0])
        }}
        className={`mt-4 flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-7 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          dragging ? 'border-accent bg-accent/10' : 'border-white/15 hover:border-accent/50'
        }`}
      >
        {busy ? (
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
        ) : (
          <UploadCloud className="h-6 w-6 text-accent" />
        )}
        <span className="font-medium text-slate-200">
          {busy ? 'Uploading…' : 'Drop a file or click to choose'}
        </span>
        <span className="text-[11px] text-slate-500">PDF, DOCX or TXT, up to 5 MB</span>
      </button>

      <input
        ref={input}
        type="file"
        accept=".pdf,.docx,.txt"
        className="hidden"
        onChange={(e) => upload(e.target.files[0])}
      />

      {message && (
        <p role="alert" className="mt-3 text-[13px] text-rose-300">
          {message}
        </p>
      )}
    </section>
  )
}
