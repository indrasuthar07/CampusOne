import { createContext, useContext } from 'react'

export type Account = 'student' | 'admin'

export const DEMO_ACCOUNTS = {
  student: {
    name: 'Maya Patel',
    subtitle: '1st-Year Undergraduate',
    role: 'student',
    description:
      'Ask policy questions, inspect verified campus sources, and submit consent-based support requests.',
  },
  admin: {
    name: 'CampusGuide Admin',
    subtitle: 'Knowledge & Support Operations',
    role: 'admin',
    description:
      'Manage dynamic pgvector policy versions, resolve conflicts, and track routed student requests.',
  },
} as const

export const AuthContext = createContext<{
  account: Account | null
  select: (account: Account | null) => void
} | null>(null)

export function useDemoAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('DemoAuthProvider is missing')
  return context
}
