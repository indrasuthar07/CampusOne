import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { categories, type Service } from '@/data/directory'

export const primaryLink = 'inline-flex items-center justify-center rounded-lg bg-emerald-800 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-900'
export const field = 'mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base'

export function PageHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <div className="mb-8"><p className="text-sm font-medium text-emerald-800">{eyebrow}</p><h1 className="mt-2 break-words text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>{children && <p className="mt-3 max-w-2xl leading-7 text-slate-600">{children}</p>}</div>
}

export function Availability({ available }: { available: boolean }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${available ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}>{available ? 'Demo request preparation' : 'Directory preview'}</span>
}

export function ServiceCard({ service }: { service: Service }) {
  return <article className="flex flex-col rounded-xl border bg-white p-6">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{categories[service.category]}</p>
    <h2 className="mt-3 text-xl font-semibold"><Link className="hover:underline" to={`/student/services/${service.slug}`}>{service.name}<ArrowUpRight className="ml-2 inline" size={18} aria-hidden="true" /></Link></h2>
    <p className="mb-6 mt-3 flex-1 leading-6 text-slate-600">{service.summary}</p>
    <div><Availability available={Boolean(service.department)} /></div>
  </article>
}

export function EmptyState({ onReset }: { onReset: () => void }) {
  return <div className="rounded-xl border border-dashed bg-white p-8 text-center"><h2 className="text-xl font-semibold">No matches found</h2><p className="mt-2 text-slate-600">Try a different search or choose another category.</p><button className="mt-4 underline" onClick={onReset}>Clear filters</button></div>
}
