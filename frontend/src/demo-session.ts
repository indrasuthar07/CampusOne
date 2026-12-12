import { createContext, useContext } from 'react'

export type Account = 'student' | 'staff' | 'staff-academics' | 'staff-hostel' | 'admin'
export const DemoSessionContext = createContext<{ account: Account | null; select: (account: Account | null) => void } | null>(null)

export function useDemoAuth() {
  const context = useContext(DemoSessionContext)
  if (!context) throw new Error('DemoAuthProvider is missing')
  return context
}
