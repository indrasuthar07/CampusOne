import { useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { DemoSessionContext, useDemoAuth, type Account } from './demo-session'

const accounts = {
  student: {
    name: 'Demo student',
    role: 'student',
    description: 'Browse support and track your requests.',
  },
  staff: {
    name: 'Finance staff',
    role: 'staff',
    description: 'Review requests assigned to the Finance Office.',
  },
  'staff-academics': {
    name: 'Academic staff',
    role: 'staff',
    description: 'Review requests assigned to the Academic Office.',
  },
  'staff-hostel': {
    name: 'Hostel staff',
    role: 'staff',
    description: 'Review requests assigned to the Hostel Office.',
  },
  admin: {
    name: 'Demo administrator',
    role: 'admin',
    description: 'Manage policies, services and department access.',
  },
} as const

const key = 'campusguide-demo-account'

function readAccount(): Account | null {
  try {
    const value = sessionStorage.getItem(key)
    return value && Object.hasOwn(accounts, value) ? (value as Account) : null
  } catch {
    return null
  }
}

export function DemoAuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(readAccount)

  function select(value: Account | null) {
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch {
      /* The demo still works in memory if browser storage is blocked. */
    }
    setAccount(value)
  }

  return (
    <DemoSessionContext.Provider value={{ account, select }}>
      {children}
    </DemoSessionContext.Provider>
  )
}

export function DemoLogin() {
  const { account, select } = useDemoAuth()
  if (account) return <Navigate to={`/${account}/dashboard`} replace />

  return (
    <section className="rounded-lg border border-[#EAEAEA] bg-white p-6 sm:p-8">
      <p className="text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
        Workflow demo accounts
      </p>
      <h1 className="font-editorial mt-2 text-3xl text-[#111111]">Try CampusGuide</h1>
      <p className="mt-2.5 max-w-2xl text-sm text-[#787774]">
        Choose a sample account. This is a demo, not a secure sign-in. No password or personal
        details are needed.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {(Object.keys(accounts) as Account[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => select(id)}
            className="cg-press rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-5 text-left hover:border-[#111111] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#111111]"
          >
            <span className="block text-sm font-semibold text-[#111111]">{accounts[id].name}</span>
            <span className="mt-1.5 block text-xs leading-relaxed text-[#787774]">
              {accounts[id].description}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

export function DemoDashboard({ role }: { role: 'staff' | 'admin' }) {
  const { account, select } = useDemoAuth()
  if (!account) return <Navigate to="/login" replace />
  if (role !== account) {
    return (
      <section className="rounded-lg border border-[#EAEAEA] bg-white p-8">
        <h1 className="font-editorial text-3xl text-[#111111]">Access restricted</h1>
        <p className="mt-2 text-sm text-[#787774]">
          This sample account cannot open that workspace.
        </p>
        <Link className="mt-5 inline-block text-sm font-medium text-[#111111] underline" to={`/${account}/dashboard`}>
          Return to your dashboard
        </Link>
      </section>
    )
  }

  return (
    <section className="rounded-lg border border-[#EAEAEA] bg-white p-8">
      <p className="inline-block rounded-full bg-[#FBF3DB] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00]">
        Demo session · UI access rules only
      </p>
      <h1 className="font-editorial mt-3 text-3xl text-[#111111]">{accounts[account].name} dashboard</h1>
      <p className="mt-2 text-sm text-[#57534E]">{accounts[account].description}</p>
      <p className="mt-5 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-4 text-xs text-[#57534E]">
        These features are planned. No live student records or support workflows are connected yet.
      </p>
      {account === 'staff' && (
        <p className="mt-4 text-sm text-[#2F3437]">Assigned department: Finance Office</p>
      )}
      {account === 'admin' && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-[#2F3437]">
            Administration does not automatically grant access to private student cases.
          </p>
          <div>
            <Link
              to="/knowledge-admin"
              className="cg-press inline-flex items-center rounded-md border border-[#E5E4DF] bg-[#F7F6F3] px-3.5 py-2 text-xs font-medium text-[#111111] hover:bg-white"
            >
              Open Dynamic Knowledge Base &amp; Visibility →
            </Link>
          </div>
        </div>
      )}
      <button
        type="button"
        className="cg-press mt-6 rounded-md bg-[#111111] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F3437]"
        onClick={() => select(null)}
      >
        Sign out
      </button>
    </section>
  )
}
