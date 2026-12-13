import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { categories, type Service } from '@/data/directory'

export const primaryLink =
  'cg-press inline-flex items-center justify-center rounded-md bg-[#111111] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#2F3437]'
export const field =
  'mt-1.5 w-full rounded-md border border-[#E5E4DF] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none'

export function PageHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children?: ReactNode
}) {
  return (
    <div className="mb-8">
      <p className="text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">{eyebrow}</p>
      <h1 className="font-editorial mt-2 break-words text-3xl font-normal text-[#111111] sm:text-4xl">
        {title}
      </h1>
      {children && (
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#787774]">{children}</p>
      )}
    </div>
  )
}

export function Availability({ available }: { available: boolean }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
        available ? 'bg-[#EDF3EC] text-[#2B593F]' : 'bg-[#F4F3EF] text-[#57534E]'
      }`}
    >
      {available ? 'Demo request preparation' : 'Directory preview'}
    </span>
  )
}

export function ServiceCard({ service }: { service: Service }) {
  return (
    <article className="flex flex-col rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]">
      <p className="text-[10px] font-semibold tracking-wider text-[#787774] uppercase">
        {categories[service.category]}
      </p>
      <h2 className="mt-2.5 text-base font-semibold text-[#111111]">
        <Link className="hover:underline" to={`/student/services/${service.slug}`}>
          {service.name}
          <ArrowUpRight className="ml-1.5 inline size-4 text-[#787774]" aria-hidden="true" />
        </Link>
      </h2>
      <p className="mt-2 mb-5 flex-1 text-xs leading-relaxed text-[#57534E]">{service.summary}</p>
      <div>
        <Availability available={Boolean(service.department)} />
      </div>
    </article>
  )
}

export function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="rounded-lg border border-dashed border-[#D6D5D0] bg-white p-8 text-center">
      <h2 className="text-base font-semibold text-[#111111]">No matches found</h2>
      <p className="mt-1.5 text-xs text-[#787774]">
        Try a different search or choose another category.
      </p>
      <button
        type="button"
        className="mt-4 text-xs font-medium text-[#111111] underline"
        onClick={onReset}
      >
        Clear filters
      </button>
    </div>
  )
}
