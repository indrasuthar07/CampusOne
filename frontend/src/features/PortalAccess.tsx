import type { ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useDemoAuth } from '@/demo-session'

export function PortalAccess({ role, children }: { role: 'student' | 'admin'; children: ReactNode }) {
  const { account } = useDemoAuth()
  return account === role ? children : <Navigate to="/demo" replace />
}

export function PortalAccounts() {
  const { select } = useDemoAuth()
  const navigate = useNavigate()
  return <section className="rounded-xl border border-[#EAEAEA] bg-white p-8">
    <h1 className="font-editorial text-3xl">Try CampusGuide</h1>
    <p className="mt-3 text-sm text-[#57534E]">Fictional university, sample accounts and policies. This is a demo, not a secure sign-in. Do not enter personal or sensitive information.</p>
    <div className="mt-6 flex gap-4">
      {(['student', 'admin'] as const).map(role => <button key={role} className="rounded-md bg-[#111111] px-6 py-3 text-white" onClick={() => {
        select(role)
        navigate(role === 'student' ? '/assistant' : '/knowledge-admin')
      }}>{role === 'student' ? 'Continue as Student' : 'Continue as Admin'}</button>)}
    </div>
  </section>
}
