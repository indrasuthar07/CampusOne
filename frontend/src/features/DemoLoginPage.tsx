import { Navigate, useNavigate } from 'react-router'
import { GraduationCap, ShieldCheck } from 'lucide-react'
import { DEMO_ACCOUNTS, useDemoAuth, type Account } from '@/lib/auth'

export function DemoLoginPage() {
  const { account, select } = useDemoAuth()
  const navigate = useNavigate()

  if (account) return <Navigate to={`/${account}/dashboard`} replace />

  function handlePick(id: Account) {
    select(id)
    navigate(`/${id}/dashboard`)
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <section className="rounded-xl border border-[#EAEAEA] bg-white p-8 sm:p-10">
        <p className="text-xs font-medium tracking-wider text-[#787774] uppercase">
          Demo workspace
        </p>
        <h1 className="font-editorial mt-2 text-3xl font-medium text-[#111111]">
          Choose a CampusGuide role
        </h1>
        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#787774]">
          Two roles only: a first-year student seeking support, and a university administrator
          maintaining verified policies and viewing routed requests.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handlePick('student')}
            className="cg-press group rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-5 text-left hover:border-[#111111] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#111111]"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-md bg-[#EDF3EC] text-[#2B593F]">
                <GraduationCap className="size-4" aria-hidden="true" />
              </span>
              <div>
                <span className="block text-sm font-semibold text-[#111111]">
                  {DEMO_ACCOUNTS.student.name}
                </span>
                <span className="block text-xs text-[#787774]">
                  {DEMO_ACCOUNTS.student.subtitle}
                </span>
              </div>
            </div>
            <span className="mt-3.5 block text-xs leading-relaxed text-[#57534E]">
              {DEMO_ACCOUNTS.student.description}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handlePick('admin')}
            className="cg-press group rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-5 text-left hover:border-[#111111] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#111111]"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-md bg-[#F4F3EF] text-[#2F3437]">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <div>
                <span className="block text-sm font-semibold text-[#111111]">
                  {DEMO_ACCOUNTS.admin.name}
                </span>
                <span className="block text-xs text-[#787774]">
                  {DEMO_ACCOUNTS.admin.subtitle}
                </span>
              </div>
            </div>
            <span className="mt-3.5 block text-xs leading-relaxed text-[#57534E]">
              {DEMO_ACCOUNTS.admin.description}
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}
