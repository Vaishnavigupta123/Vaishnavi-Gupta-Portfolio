import { useCallback, useEffect, useState } from 'react'
import { Layers, MessageSquare, RefreshCw, Search } from 'lucide-react'
import { rag } from '../../lib/ragClient'
import { profile } from '../../data/content'
import UploadPanel from './UploadPanel'
import DocumentList from './DocumentList'
import PipelineStages from './PipelineStages'
import ChunkInspector from './ChunkInspector'
import SearchPanel from './SearchPanel'
import AskPanel from './AskPanel'

const isBusy = (doc) => doc.status === 'pending' || doc.status === 'processing'

const TABS = [
  { id: 'ask', label: 'Ask', hint: 'Get a written answer', icon: MessageSquare },
  { id: 'search', label: 'Search', hint: 'See what gets retrieved', icon: Search },
  { id: 'chunks', label: 'Chunks', hint: 'How the file was split', icon: Layers },
]

export default function RagPlayground() {
  const [documents, setDocuments] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('ask')

  const refresh = useCallback(async () => {
    try {
      setDocuments(await rag.listDocuments())
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    document.title = `RAG Playground — ${profile.name}`
    refresh()
    return () => {
      document.title = `${profile.name} — ${profile.role}`
    }
  }, [refresh])

  // The backend processes uploads in the background: poll until all are done.
  useEffect(() => {
    if (!documents.some(isBusy)) return
    const timer = setTimeout(refresh, 1000)
    return () => clearTimeout(timer)
  }, [documents, refresh])

  const selected = documents.find((d) => d.id === selectedId) ?? documents[0] ?? null

  const onUploaded = async (doc) => {
    setSelectedId(doc.id)
    await refresh()
  }

  const onDelete = async (id) => {
    try {
      await rag.deleteDocument(id)
    } catch (err) {
      setError(err)
    }
    await refresh()
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] px-5 pb-24 pt-28 sm:px-8 lg:px-12">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-accent-warm">AI Lab</p>
      <h1 className="mt-3 font-display text-3xl font-bold text-gradient sm:text-4xl">
        RAG Playground
      </h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-400">
        Upload a document and watch a real backend extract its text, split it into chunks and
        embed them, then ask questions or search them by meaning.
      </p>
      <p className="mt-2 text-[12px] text-slate-500">
        Demo project: please do not upload private or sensitive files.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
        >
          <span>{error.message}</span>
          {rag.configured && (
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 px-3 py-1 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          )}
        </div>
      )}

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-6">
          <UploadPanel disabled={!rag.configured} onUploaded={onUploaded} />
          <DocumentList
            documents={documents}
            loading={loading}
            selectedId={selected?.id}
            onSelect={setSelectedId}
            onDelete={onDelete}
          />
        </div>

        <div className="space-y-6">
          {selected ? (
            <>
              <PipelineStages document={selected} />
              <div role="tablist" aria-label="Explore your documents" className="grid grid-cols-3 gap-2">
                {TABS.map(({ id, label, hint, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls={`panel-${id}`}
                    onClick={() => setTab(id)}
                    className={`rounded-2xl border px-3 py-3 text-left transition-colors sm:px-4 ${
                      tab === id
                        ? 'border-accent bg-accent/15 text-slate-50'
                        : 'border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/25 hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Icon className="h-4 w-4" /> {label}
                    </span>
                    <span className="mt-1 hidden text-[11px] text-slate-500 sm:block">{hint}</span>
                  </button>
                ))}
              </div>

              {/* All three stay mounted, so switching tabs keeps questions and results. */}
              <div role="tabpanel" id="panel-ask" aria-labelledby="tab-ask" hidden={tab !== 'ask'}>
                <AskPanel documents={documents} selected={selected} />
              </div>
              <div role="tabpanel" id="panel-search" aria-labelledby="tab-search" hidden={tab !== 'search'}>
                <SearchPanel documents={documents} selected={selected} />
              </div>
              <div role="tabpanel" id="panel-chunks" aria-labelledby="tab-chunks" hidden={tab !== 'chunks'}>
                <ChunkInspector key={`${selected.id}-${selected.status}`} document={selected} />
                {selected.status !== 'completed' && (
                  <p className="glass rounded-2xl p-6 text-center text-sm text-slate-500">
                    Chunks appear here once the file has been processed.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="glass rounded-2xl p-10 text-center text-sm text-slate-500">
              Upload a document to see its pipeline and chunks here.
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
