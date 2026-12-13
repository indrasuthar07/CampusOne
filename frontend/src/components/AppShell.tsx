import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import {
  Activity,
  Bot,
  Compass,
  GraduationCap,
  LogIn,
  ShieldCheck,
} from 'lucide-react'
import { useDemoAuth } from '@/demo-session'

interface AppShellProps {
  children: ReactNode
  sidebarExtra?: ReactNode
  fullHeight?: boolean
}

export function AppShell({ children, sidebarExtra, fullHeight = false }: AppShellProps) {
  const { account, select } = useDemoAuth()

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `cg-press flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap ${
      isActive
        ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
        : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
    }`

  return (
    <div
      className={`flex min-h-screen flex-col bg-[#FBFBFA] text-[#2F3437] lg:flex-row ${
        fullHeight ? 'lg:h-screen lg:overflow-hidden' : ''
      }`}
    >
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-white focus:p-4">
        Skip to content
      </a>

      {/* UNIFIED EDITORIAL SIDEBAR */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[#EAEAEA] bg-[#F7F6F3] p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1">
            <Link to="/" className="flex items-center gap-2 text-[#111111]">
              <GraduationCap className="size-5 text-[#2B593F]" aria-hidden="true" />
              <span className="font-editorial text-xl font-medium">CampusGuide</span>
            </Link>
          </div>

          <nav aria-label="Main navigation" className="space-y-4">
            <div>
              <p className="mb-1.5 hidden px-3 text-[10px] font-semibold tracking-wider text-[#9B9A97] uppercase lg:block">
                AI Support Portal
              </p>
              <div className="flex gap-1.5 overflow-x-auto lg:flex-col">
                <NavLink to="/assistant" className={navClass}>
                  <Bot className="size-3.5 shrink-0" aria-hidden="true" />
                  Support Assistant
                </NavLink>
                <NavLink to="/knowledge-admin" className={navClass}>
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                  Knowledge &amp; Ops
                </NavLink>
              </div>
            </div>

            <div>
              <p className="mb-1.5 hidden px-3 text-[10px] font-semibold tracking-wider text-[#9B9A97] uppercase lg:block">
                Department Workflow
              </p>
              <div className="flex gap-1.5 overflow-x-auto lg:flex-col">
                <NavLink
                  to={account ? `/${account}/dashboard` : '/login'}
                  className={navClass}
                >
                  <Compass className="size-3.5 shrink-0" aria-hidden="true" />
                  {account ? 'Active Workspace' : 'Service & Staff Demo'}
                </NavLink>
                {!account && (
                  <NavLink to="/login" className={navClass}>
                    <LogIn className="size-3.5 shrink-0" aria-hidden="true" />
                    Try demo
                  </NavLink>
                )}
              </div>
            </div>

            {sidebarExtra}
          </nav>
        </div>

        <div className="mt-4 hidden space-y-2.5 border-t border-[#EAEAEA] pt-4 text-[11px] text-[#787774] lg:block">
          <div className="flex items-center justify-between px-1">
            <Link
              to="/status"
              className="inline-flex items-center gap-1.5 hover:text-[#111111] hover:underline"
            >
              <Activity className="size-3" aria-hidden="true" />
              Check development setup
            </Link>
            {account && (
              <button
                type="button"
                onClick={() => select(null)}
                className="font-medium text-[#2F3437] hover:underline"
              >
                Sign out
              </button>
            )}
          </div>
          <p className="px-1 text-[10px] text-[#9B9A97]">
            CampusGuide Demo University
          </p>
        </div>
      </aside>

      {/* MAIN CONTENT REGION */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {children}
      </div>
    </div>
  )
}
