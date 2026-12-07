import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Background from './components/ui/Background'
import ScrollProgress from './components/ui/ScrollProgress'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import About from './components/About'
import Skills from './components/Skills'
import Experience from './components/Experience'
import Projects from './components/Projects'
import BuildLog from './components/buildlog/BuildLog'
import BuildDetailPage from './components/buildlog/BuildDetailPage'
import TechStack from './components/TechStack'
import Achievements from './components/Achievements'
import Contact from './components/Contact'
import Footer from './components/Footer'
import RagPlayground from './components/ailab/RagPlayground'

/**
 * Scroll behaviour across route changes.
 *
 * Arriving at a new page starts at the top; arriving with a hash (/#buildlog)
 * or with a `scrollTo` from the navbar scrolls to that section instead, once
 * the page has had a frame to mount.
 */
function ScrollManager() {
  const { pathname, hash, state } = useLocation()

  useEffect(() => {
    const target = state?.scrollTo ?? (hash ? hash.slice(1) : null)

    if (target) {
      const frame = requestAnimationFrame(() => {
        document.getElementById(target)?.scrollIntoView({ block: 'start' })
      })
      return () => cancelAnimationFrame(frame)
    }

    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash, state])

  return null
}

function HomePage() {
  return (
    <main>
      <Hero />
      <About />
      <Skills />
      <Experience />
      <Projects />
      <BuildLog />
      <TechStack />
      <Achievements />
      <Contact />
    </main>
  )
}

export default function App() {
  return (
    <div className="noise relative min-h-screen">
      <Background />
      <ScrollProgress />
      <Navbar />
      <ScrollManager />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/build-log/:slug" element={<BuildDetailPage />} />
        <Route path="/ai-lab/rag" element={<RagPlayground />} />
        <Route path="*" element={<HomePage />} />
      </Routes>

      <Footer />
    </div>
  )
}
