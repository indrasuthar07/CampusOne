import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Link, Route, Routes } from 'react-router'
import { ArrowRight, Bot, Compass, ShieldCheck } from 'lucide-react'
import { AppShell } from '@/components/AppShell'
import { PageBoundary } from '@/components/page-boundary'
import { Button } from '@/components/ui/button'
import { AdminWorkspace } from '@/features/AdminWorkspace'
import { PortalAccess, PortalAccounts } from '@/features/PortalAccess'
import { StudentWorkspace } from '@/features/StudentWorkspace'
import { checkDbHealth, checkHealth } from '@/lib/api-client'
import { DemoDashboard, DemoLogin } from './demo-auth'
import { StaffPortal } from './request-workflow'

const StudentPortal = lazy(() => import('./student-portal'))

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
          `Postgres (${db.database}): ${db.tables} tables · pgvector ${db.pgvector ? 'enabled' : 'disabled'}`,
        )
      } catch {
        setDbStatus('Postgres: not configured or unreachable')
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
      className="rounded-lg border border-[#EAEAEA] bg-white p-8"
    >
      <p className="text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
        Development setup
      </p>
      <h1 id="status-title" className="font-editorial mt-2 text-3xl text-[#111111]">
        Check your connection
      </h1>
      <p className="mt-2.5 max-w-xl text-sm text-[#787774]">
        Verify local FastAPI connectivity and Neon pgvector database status.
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
    <div className="space-y-8">
      <section className="rounded-lg border border-[#EAEAEA] bg-white p-8 sm:p-10">
        <p className="inline-block rounded-full bg-[#EDF3EC] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
          One campus. One place for support.
        </p>
        <h1 className="font-editorial mt-4 max-w-2xl text-4xl font-normal text-[#111111] sm:text-5xl">
          Find your next step.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#57534E]">
          CampusGuide brings fragmented university support together—ask questions in natural
          language for policy-based answers with citations and action plans, draft
          emails to campus representatives, and track your support requests.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            to="/assistant"
            className="cg-press inline-flex items-center gap-2 rounded-md bg-[#111111] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#2F3437]"
          >
            Open AI Support Assistant <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link
            to="/demo"
            className="cg-press inline-flex items-center gap-2 rounded-md border border-[#E5E4DF] bg-white px-4 py-2.5 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
          >
            Explore the student demo
          </Link>
          <Link
            to="/status"
            className="px-2 py-2 text-xs font-medium text-[#787774] underline-offset-4 hover:text-[#111111] hover:underline"
          >
            Check development setup
          </Link>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/assistant"
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
        >
          <Bot className="size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#111111]">AI Support Assistant</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Ask a question, read its policy sources and choose your next step.
          </p>
        </Link>

        <Link
          to="/knowledge-admin"
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
        >
          <ShieldCheck className="size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#111111]">Knowledge &amp; Ops Admin</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Update policies, review support requests and see common support topics.
          </p>
        </Link>

        <Link
          to="/demo"
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
        >
          <Compass className="size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#111111]">Campus Services</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Find six support categories, with working requests for finance, academics and hostel support.
          </p>
        </Link>
      </div>
    </div>
  )
}

function UnifiedPage({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <main id="main" className="flex-1 px-6 py-8 sm:px-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </AppShell>
  )
}

export default function App() {
  const studentPage = (
    <UnifiedPage>
      <PageBoundary>
        <Suspense
          fallback={
            <p role="status" className="rounded-lg border border-[#EAEAEA] bg-white p-8 text-sm">
              Loading student services…
            </p>
          }
        >
          <StudentPortal />
        </Suspense>
      </PageBoundary>
    </UnifiedPage>
  )

  return (
    <Routes>
      <Route
        path="/"
        element={
          <UnifiedPage>
            <HomePage />
          </UnifiedPage>
        }
      />
      <Route path="/demo" element={<UnifiedPage><PortalAccounts /></UnifiedPage>} />
      <Route path="/assistant" element={<PortalAccess role="student"><StudentWorkspace /></PortalAccess>} />
      <Route path="/knowledge-admin" element={<PortalAccess role="admin"><AdminWorkspace /></PortalAccess>} />
      <Route
        path="/status"
        element={
          <UnifiedPage>
            <StatusPage />
          </UnifiedPage>
        }
      />
      <Route
        path="/login"
        element={
          <UnifiedPage>
            <DemoLogin />
          </UnifiedPage>
        }
      />
      <Route path="/student/*" element={studentPage} />
      <Route
        path="/staff/*"
        element={
          <UnifiedPage>
            <StaffPortal role="staff" />
          </UnifiedPage>
        }
      />
      <Route
        path="/staff-academics/*"
        element={
          <UnifiedPage>
            <StaffPortal role="staff-academics" />
          </UnifiedPage>
        }
      />
      <Route
        path="/staff-hostel/*"
        element={
          <UnifiedPage>
            <StaffPortal role="staff-hostel" />
          </UnifiedPage>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <UnifiedPage>
            <DemoDashboard role="admin" />
          </UnifiedPage>
        }
      />
      <Route
        path="*"
        element={
          <UnifiedPage>
            <section>
              <h1 className="font-editorial text-3xl text-[#111111]">Page not found</h1>
              <Link to="/" className="mt-4 inline-block text-sm font-medium underline">
                Return home
              </Link>
            </section>
          </UnifiedPage>
        }
      />
    </Routes>
  )
}
