import { lazy, Suspense, useState } from 'react'
import { Link, Route, Routes } from 'react-router'
import { ArrowRight, GraduationCap, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageBoundary } from '@/components/page-boundary'
import { AdminWorkspace } from '@/features/AdminWorkspace'
import { StudentWorkspace } from '@/features/StudentWorkspace'
import { checkDbHealth, checkHealth } from '@/lib/api-client'
import { DemoDashboard, DemoLogin } from './demo-auth'
import { StaffPortal } from './request-workflow'

const StudentPortal = lazy(() => import('./student-portal'))

function PublicHeader() {
  return (
    <header className="border-b border-[#EAEAEA] bg-white">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4"
      >
        <Link to="/" className="flex items-center gap-2 text-[#111111]">
          <GraduationCap className="size-5 text-[#2B593F]" aria-hidden="true" />
          <span className="font-editorial text-xl font-medium">CampusGuide</span>
        </Link>
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#57534E]">
          <Link to="/assistant" className="text-[#111111] hover:underline">
            AI Assistant
          </Link>
          <Link to="/knowledge-admin" className="hover:text-[#111111] hover:underline">
            Knowledge Admin
          </Link>
          <Link to="/login" className="hover:text-[#111111] hover:underline">
            Try demo
          </Link>
          <Link to="/status" className="hover:text-[#111111] hover:underline">
            Setup status
          </Link>
        </div>
      </nav>
    </header>
  )
}

function StatusPage() {
  const [status, setStatus] = useState('Not checked yet.')
  const [dbStatus, setDbStatus] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  async function handleCheck() {
    setChecking(true)
    setStatus('Checking connection…')
    setDbStatus(null)
    try {
      await checkHealth()
      setStatus('Connected. The CampusGuide API is running.')
      try {
        const db = await checkDbHealth()
        setDbStatus(
          `Neon Postgres (${db.database}): ${db.tables} tables · pgvector ${db.pgvector ? 'enabled' : 'disabled'}`,
        )
      } catch {
        setDbStatus('Neon Postgres: not configured or unreachable')
      }
    } catch {
      setStatus('Unable to reach the API. Start the backend on port 8000 and try again.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section
      aria-labelledby="status-title"
      className="rounded-xl border border-[#EAEAEA] bg-white p-8"
    >
      <p className="text-xs font-medium tracking-wider text-[#2B593F] uppercase">
        Development setup
      </p>
      <h1 id="status-title" className="font-editorial mt-2 text-3xl text-[#111111]">
        Check your connection
      </h1>
      <p className="mt-3 max-w-xl text-sm text-[#787774]">
        This checks the local API and Neon pgvector database. The classic directory demo also works
        without an AI connection.
      </p>
      <Button
        className="mt-6 bg-[#111111] text-white hover:bg-[#2F3437]"
        disabled={checking}
        onClick={handleCheck}
      >
        {checking ? 'Checking…' : 'Check API connection'}
      </Button>
      <p role="status" className="mt-4 text-sm text-[#2F3437]">
        {status}
      </p>
      {dbStatus && <p className="mt-2 font-mono text-xs text-[#787774]">{dbStatus}</p>}
    </section>
  )
}

function HomePage() {
  return (
    <section className="rounded-xl border border-[#EAEAEA] bg-white p-8 sm:p-12">
      <p className="inline-block rounded-full bg-[#EDF3EC] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
        One campus. One place for support.
      </p>
      <h1 className="font-editorial mt-4 max-w-2xl text-4xl font-normal text-[#111111] sm:text-5xl">
        Find your next step.
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#57534E]">
        Ask CampusGuide in natural language for policy-verified answers with clickable citations
        and immediate action plans, draft consent-based emails to department representatives, or
        explore the full student-to-staff workflow demo.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          to="/assistant"
          className="cg-press inline-flex items-center gap-2 rounded-md bg-[#111111] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2F3437]"
        >
          Open AI Support Assistant <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link
          to="/knowledge-admin"
          className="cg-press inline-flex items-center gap-2 rounded-md border border-[#E5E4DF] bg-white px-5 py-2.5 text-sm font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
        >
          <ShieldCheck size={17} aria-hidden="true" />
          Admin Knowledge Base
        </Link>
        <Link to="/login" className="px-3 py-2 text-sm font-medium text-[#2B593F] underline">
          Explore the student demo
        </Link>
        <Link
          to="/status"
          className="px-3 py-2 text-xs font-medium text-[#787774] underline-offset-4 hover:text-[#111111] hover:underline"
        >
          Check development setup
        </Link>
      </div>
    </section>
  )
}

function ClassicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#2F3437]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-4">
        Skip to content
      </a>
      <PublicHeader />
      <main id="main" className="mx-auto max-w-5xl px-6 py-12">
        {children}
      </main>
      <footer className="mx-auto max-w-5xl px-6 pb-8 text-sm text-[#787774]">
        CampusGuide Demo University · Fictional demonstration institution
      </footer>
    </div>
  )
}

export default function App() {
  const studentPage = (
    <ClassicLayout>
      <PageBoundary>
        <Suspense
          fallback={
            <p role="status" className="rounded-xl border bg-white p-8">
              Loading student services…
            </p>
          }
        >
          <StudentPortal />
        </Suspense>
      </PageBoundary>
    </ClassicLayout>
  )

  return (
    <Routes>
      <Route
        path="/"
        element={
          <ClassicLayout>
            <HomePage />
          </ClassicLayout>
        }
      />
      <Route path="/assistant" element={<StudentWorkspace />} />
      <Route path="/knowledge-admin" element={<AdminWorkspace />} />
      <Route
        path="/status"
        element={
          <ClassicLayout>
            <StatusPage />
          </ClassicLayout>
        }
      />
      <Route
        path="/login"
        element={
          <ClassicLayout>
            <DemoLogin />
          </ClassicLayout>
        }
      />
      <Route path="/student/*" element={studentPage} />
      <Route
        path="/staff/*"
        element={
          <ClassicLayout>
            <StaffPortal role="staff" />
          </ClassicLayout>
        }
      />
      <Route
        path="/staff-academics/*"
        element={
          <ClassicLayout>
            <StaffPortal role="staff-academics" />
          </ClassicLayout>
        }
      />
      <Route
        path="/staff-hostel/*"
        element={
          <ClassicLayout>
            <StaffPortal role="staff-hostel" />
          </ClassicLayout>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <ClassicLayout>
            <DemoDashboard role="admin" />
          </ClassicLayout>
        }
      />
      <Route
        path="*"
        element={
          <ClassicLayout>
            <section>
              <h1 className="text-3xl font-semibold">Page not found</h1>
              <Link to="/" className="mt-4 inline-block underline">
                Return home
              </Link>
            </section>
          </ClassicLayout>
        }
      />
    </Routes>
  )
}
