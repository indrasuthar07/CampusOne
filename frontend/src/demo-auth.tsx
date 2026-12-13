import { useState, type ReactNode } from 'react'
import { AuthContext, type Account } from '@/lib/auth'

const key = 'campusguide-demo-account'

function readAccount(): Account | null {
  try {
    const value = sessionStorage.getItem(key)
    return value === 'student' || value === 'admin' ? value : null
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
      /* Demo still works in memory if browser storage is blocked. */
    }
    setAccount(value)
  }

  return <AuthContext.Provider value={{ account, select }}>{children}</AuthContext.Provider>
}
