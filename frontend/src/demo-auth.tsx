import { useState, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { DemoSessionContext, useDemoAuth, type Account } from './demo-session'

const accounts = {
  student: { name: 'Demo student', role: 'student', description: 'Browse support and track your requests.' },
  staff: { name: 'Finance staff', role: 'staff', description: 'Review requests assigned to the Finance Office.' },
  'staff-academics': { name: 'Academic staff', role: 'staff', description: 'Review requests assigned to the Academic Office.' },
  'staff-hostel': { name: 'Hostel staff', role: 'staff', description: 'Review requests assigned to the Hostel Office.' },
  admin: { name: 'Demo administrator', role: 'admin', description: 'Manage policies, services and department access.' },
} as const
const key = 'campusguide-demo-account'
function readAccount(): Account | null {
  try {
    const value = sessionStorage.getItem(key)
    return value && Object.hasOwn(accounts, value) ? value as Account : null
  } catch { return null }
}

export function DemoAuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(readAccount)
  function select(value: Account | null) {
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch { /* The demo still works in memory if browser storage is blocked. */ }
    setAccount(value)
  }
  return <DemoSessionContext.Provider value={{ account, select }}>{children}</DemoSessionContext.Provider>
}

export function DemoLogin() {
  const { account, select } = useDemoAuth()
  if (account) return <Navigate to={`/${account}/dashboard`} replace />
  return <section className="rounded-xl border bg-white p-8">
    <h1 className="text-3xl font-semibold">Try CampusGuide</h1>
    <p className="mt-3 text-slate-600">Choose a sample account. This is a demo, not a secure sign-in. No password or personal details are needed.</p>
    <div className="mt-6 grid gap-4 sm:grid-cols-3">
      {(Object.keys(accounts) as Account[]).map(id => <button key={id} onClick={() => select(id)} className="rounded-lg border p-5 text-left hover:border-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-700">
        <span className="block font-semibold">{accounts[id].name}</span>
        <span className="mt-2 block text-sm text-slate-600">{accounts[id].description}</span>
      </button>)}
    </div>
  </section>
}

export function DemoDashboard({ role }: { role: 'staff' | 'admin' }) {
  const { account, select } = useDemoAuth()
  if (!account) return <Navigate to="/login" replace />
  if (role !== account) return <section className="rounded-xl border bg-white p-8">
    <h1 className="text-3xl font-semibold">Access restricted</h1>
    <p className="mt-3">This sample account cannot open that workspace.</p>
    <Link className="mt-5 inline-block underline" to={`/${account}/dashboard`}>Return to your dashboard</Link>
  </section>
  return <section className="rounded-xl border bg-white p-8">
    <p className="text-sm font-medium text-amber-800">Demo session · UI access rules only</p>
    <h1 className="mt-3 text-3xl font-semibold">{accounts[account].name} dashboard</h1>
    <p className="mt-3 text-slate-600">{accounts[account].description}</p>
    <p className="mt-5 rounded-lg bg-slate-50 p-4">These features are planned. No live student records or support workflows are connected yet.</p>
    {account === 'staff' && <p className="mt-4">Assigned department: Finance Office</p>}
    {account === 'admin' && <p className="mt-4">Administration does not automatically grant access to private student cases.</p>}
    <button className="mt-6 rounded-lg bg-emerald-800 px-5 py-2 text-white" onClick={() => select(null)}>Sign out</button>
  </section>
}
