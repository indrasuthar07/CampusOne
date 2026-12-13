import { useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { ArrowRight, GraduationCap, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdminWorkspace } from '@/features/AdminWorkspace'
import { DemoLoginPage } from '@/features/DemoLoginPage'
import { StudentWorkspace } from '@/features/StudentWorkspace'
import { checkDbHealth, checkHealth } from '@/lib/api-client'
import { useDemoAuth } from '@/lib/auth'

function PublicHeader() {
  return (
    <header className="border-b border-[#EAEAEA] bg-white">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4"
      >
        <Link to="/" className="flex items-center gap-2 text-[#111111]">
          <GraduationCap className="size-5 text-[#2B593F]" aria-hidden="true" />
          <span className="font-editorial text-xl font-medium">CampusGuide</span>
        </Link>
        <div className="flex items-center gap-4 text-xs font-medium text-[#57534E]">
          <Link to="/login" className="hover:text-[#111111] hover:underline">
            Choose role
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
        setDbStatus('Neon Postgres: unreachable')
      }
    } catch {
      setStatus('Unable to reach the API. Start the backend on port 8000 and try again.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FBFBFA]">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-6 py-12">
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
            Verify that the local FastAPI backend and Neon pgvector database are connected.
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
      </main>
    </div>
  )
}

function HomePage() {
  const { select } = useDemoAuth()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-[#FBFBFA]">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-5xl px-6 py-16">
        <section className="rounded-xl border border-[#EAEAEA] bg-white p-8 sm:p-12">
          <p className="inline-block rounded-full bg-[#EDF3EC] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
            One campus · One place for support
          </p>
          <h1 className="font-editorial mt-4 max-w-2xl text-4xl font-normal text-[#111111] sm:text-5xl">
            Find your next step.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#57534E]">
            CampusGuide brings fragmented university support together—answering student questions
            from verified policies with inspectable sources, immediate action plans, and
            consent-based specialized requests routed to the right campus representative.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                select('student')
                navigate('/student/dashboard')
              }}
              className="cg-press inline-flex items-center gap-2 rounded-md bg-[#111111] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2F3437]"
            >
              Open Student Support <ArrowRight className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                select('admin')
                navigate('/admin/dashboard')
              }}
              className="cg-press inline-flex items-center gap-2 rounded-md border border-[#E5E4DF] bg-white px-5 py-2.5 text-sm font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Admin Knowledge &amp; Visibility
            </button>
            <Link
              to="/status"
              className="px-3 py-2 text-xs font-medium text-[#787774] underline-offset-4 hover:text-[#111111] hover:underline"
            >
              Check development setup
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}

function DashboardRoute() {
  const { account } = useDemoAuth()
  const { role } = useParams()

  if (!account) return <Navigate to="/login" replace />
  if (role !== account) {
    return (
      <div className="min-h-screen bg-[#FBFBFA]">
        <PublicHeader />
        <main className="mx-auto max-w-3xl px-6 py-12">
          <section className="rounded-xl border border-[#EAEAEA] bg-white p-8">
            <h1 className="font-editorial text-3xl text-[#111111]">Access restricted</h1>
            <p className="mt-2 text-sm text-[#787774]">
              This sample account cannot open that workspace.
            </p>
            <Link
              className="mt-5 inline-block text-sm font-medium text-[#111111] underline"
              to={`/${account}/dashboard`}
            >
              Return to your dashboard
            </Link>
          </section>
        </main>
      </div>
    )
  }

  return account === 'student' ? <StudentWorkspace /> : <AdminWorkspace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/status" element={<StatusPage />} />
      <Route
        path="/login"
        element={
          <div className="min-h-screen bg-[#FBFBFA]">
            <PublicHeader />
            <DemoLoginPage />
          </div>
        }
      />
      <Route path="/:role/dashboard" element={<DashboardRoute />} />
      <Route
        path="*"
        element={
          <div className="min-h-screen bg-[#FBFBFA]">
            <PublicHeader />
            <main className="mx-auto max-w-3xl px-6 py-12">
              <h1 className="font-editorial text-3xl text-[#111111]">Page not found</h1>
              <Link to="/" className="mt-4 inline-block text-sm underline">
                Return home
              </Link>
            </main>
          </div>
        }
      />
    </Routes>
  )
}
