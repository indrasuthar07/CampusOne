import { createContext, useContext, useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'

const accounts = {
  student: { name: 'Demo student', role: 'student', description: 'Browse support and track your requests.' },
  staff: { name: 'Finance staff', role: 'staff', description: 'Review requests assigned to the Finance Office.' },
  admin: { name: 'Demo administrator', role: 'admin', description: 'Manage policies, services and department access.' },
} as const
type Account = keyof typeof accounts
const key = 'campusguide-demo-account'
function readAccount(): Account | null {
  try {
    const value = sessionStorage.getItem(key)
    return value === 'student' || value === 'staff' || value === 'admin' ? value : null
  } catch { return null }
}
const Context = createContext<{ account: Account | null; select: (account: Account | null) => void } | null>(null)

export function DemoAuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(readAccount)
  function select(value: Account | null) {
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch { /* The demo still works in memory if browser storage is blocked. */ }
    setAccount(value)
  }
  return <Context.Provider value={{ account, select }}>{children}</Context.Provider>
}

function useDemoAuth() {
  const context = useContext(Context)
  if (!context) throw new Error('DemoAuthProvider is missing')
  return context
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

export function DemoDashboard() {
  const { account, select } = useDemoAuth()
  const { role } = useParams()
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
