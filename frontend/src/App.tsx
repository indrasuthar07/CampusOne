import { lazy, Suspense, useState } from 'react'
import { Link, Route, Routes } from 'react-router'
import { ArrowRight, GraduationCap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { checkHealth } from '@/lib/api-client'
import { DemoDashboard, DemoLogin } from './demo-auth'
import { PageBoundary } from './components/page-boundary'
import { StaffPortal } from './request-workflow'

const StudentPortal = lazy(() => import('./student-portal'))

function StatusPage() {
  const [status, setStatus] = useState('Not checked yet.')
  const [checking, setChecking] = useState(false)

  async function handleCheck() {
    setChecking(true)
    setStatus('Checking connection…')
    try {
      await checkHealth()
      setStatus('Connected. The CampusGuide API is running.')
    } catch {
      setStatus('Unable to reach the API. Start the backend on port 8000 and try again.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section aria-labelledby="status-title" className="rounded-2xl border bg-white p-6 sm:p-10">
      <p className="text-sm font-medium text-emerald-800">Development setup</p>
      <h1 id="status-title" className="mt-3 text-3xl font-semibold tracking-tight">Check your connection</h1>
      <p className="mt-4 max-w-xl text-slate-600">This checks the local API. The student demo uses fictional content and works without an AI connection.</p>
      <Button className="mt-6" disabled={checking} onClick={handleCheck}>
        {checking ? 'Checking…' : 'Check API connection'}
      </Button>
      <p role="status" className="mt-4 text-sm text-slate-700">{status}</p>
    </section>
  )
}

function HomePage() {
  return (
    <section className="rounded-2xl border bg-white p-6 sm:p-10">
      <p className="text-sm font-medium text-emerald-800">One campus. One place for support.</p>
      <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Find your next step.</h1>
      <p className="mt-5 max-w-xl leading-7 text-slate-600">Find campus support, read practical guidance and prepare a sample request. Explore the fictional university with a demo account.</p>
      <Link to="/login" className="mt-6 inline-block font-medium text-emerald-800 underline">Explore the student demo</Link>
      <Link to="/status" className="mt-8 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 font-medium text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800">
        Check development setup <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </section>
  )
}

export default function App() {
  const studentPage = <PageBoundary><Suspense fallback={<p role="status" className="rounded-xl border bg-white p-8">Loading student services…</p>}><StudentPortal /></Suspense></PageBoundary>
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-4">Skip to content</a>
      <header className="border-b bg-white">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold"><GraduationCap className="text-emerald-800" aria-hidden="true" />CampusGuide</Link>
          <div className="flex gap-4"><Link to="/login" className="text-sm underline">Try demo</Link><Link to="/status" className="text-sm underline-offset-4 hover:underline">Setup status</Link></div>
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-6 py-12">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/status" element={<StatusPage />} />
          <Route path="/login" element={<DemoLogin />} />
          <Route path="/student/*" element={studentPage} />
          <Route path="/staff/*" element={<StaffPortal role="staff" />} />
          <Route path="/staff-academics/*" element={<StaffPortal role="staff-academics" />} />
          <Route path="/staff-hostel/*" element={<StaffPortal role="staff-hostel" />} />
          <Route path="/admin/dashboard" element={<DemoDashboard role="admin" />} />
          <Route path="*" element={<section><h1 className="text-3xl font-semibold">Page not found</h1><Link to="/" className="mt-4 inline-block underline">Return home</Link></section>} />
        </Routes>
      </main>
      <footer className="mx-auto max-w-5xl px-6 pb-8 text-sm text-slate-500">CampusGuide Demo University · Fictional demonstration institution</footer>
    </div>
  )
}
