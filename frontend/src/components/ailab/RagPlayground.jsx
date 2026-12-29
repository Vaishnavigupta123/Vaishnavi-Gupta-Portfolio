import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { rag } from '../../lib/ragClient'
import { profile } from '../../data/content'
import UploadPanel from './UploadPanel'
import DocumentList from './DocumentList'
import PipelineStages from './PipelineStages'
import ChunkInspector from './ChunkInspector'
import SearchPanel from './SearchPanel'

const isBusy = (doc) => doc.status === 'pending' || doc.status === 'processing'

export default function RagPlayground() {
  const [documents, setDocuments] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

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
        embed them, then search them by meaning. Chat over the results is being built next.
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
              <SearchPanel documents={documents} selected={selected} />
              <ChunkInspector key={`${selected.id}-${selected.status}`} document={selected} />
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
