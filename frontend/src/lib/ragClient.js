import { createRagClient } from './ragApi'

// Locally the Django server is on :8000. A deployed build needs VITE_RAG_API_URL.
const baseUrl =
  import.meta.env.VITE_RAG_API_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '')

export const rag = createRagClient({
  baseUrl,
  fetchImpl: (...args) => window.fetch(...args),
  storage: {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  },
})
