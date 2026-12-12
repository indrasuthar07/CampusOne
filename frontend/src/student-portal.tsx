import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router'
import { BookOpen, Compass, ArrowRight } from 'lucide-react'
import { useDemoAuth } from './demo-session'
import { categories, resources, services } from './data/directory'
import { Availability, EmptyState, field, PageHeading, primaryLink, ServiceCard } from './components/portal'
import { requestApi, serviceIds, type RequestDetail } from './lib/requests'
import { RequestList, RequestPage as SavedRequestPage } from './request-workflow'

function MissingPage() {
  return <section><PageHeading eyebrow="Student support" title="Page not found">This service or page is not in the demo directory.</PageHeading><Link className={primaryLink} to="/student/services">Browse services</Link></section>
}

function Dashboard() {
  return <>
    <PageHeading eyebrow="Your campus, within reach" title="Demo student dashboard">Find the right office, read the guidance and prepare your next step.</PageHeading>
    <section className="mb-8 grid gap-6 rounded-2xl bg-slate-900 p-6 text-white sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
      <div><h2 className="text-2xl font-semibold">What do you need help with?</h2><p className="mt-3 max-w-xl leading-7 text-slate-300">Start with the directory. You can explore every category without using AI.</p></div>
      <Link className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 font-medium text-slate-900" to="/student/services">Browse services <ArrowRight size={18} aria-hidden="true" /></Link>
    </section>
    <div className="mb-10 grid gap-4 sm:grid-cols-2">
      <Link className="rounded-xl border bg-white p-6 hover:border-emerald-700" to="/student/resources"><BookOpen className="mb-3 text-emerald-800" aria-hidden="true" /><h2 className="font-semibold">Read before you request</h2><p className="mt-2 text-sm text-slate-600">Three short guides for the demonstration.</p></Link>
      <Link to="/student/requests" className="rounded-xl border bg-white p-6 hover:border-emerald-700"><Compass className="mb-3 text-emerald-800" aria-hidden="true" /><h2 className="font-semibold">My requests</h2><p className="mt-2 text-sm leading-6 text-slate-600">Read staff replies, add information and follow your sample requests.</p></Link>
    </div>
    <h2 className="mb-4 text-2xl font-semibold">Start here</h2>
    <div className="grid gap-4 md:grid-cols-3">{services.filter(service => service.department).map(service => <ServiceCard key={service.slug} service={service} />)}</div>
  </>
}

function useFilters() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const candidate = params.get('category') ?? ''
  const category = Object.hasOwn(categories, candidate) ? candidate : ''
  function update(key: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })
  }
  return { query, category, update, reset: () => setParams({}) }
}

function Filters({ query, category, update }: ReturnType<typeof useFilters>) {
  return <div className="mb-6 grid gap-4 sm:grid-cols-[2fr_1fr]">
    <label className="text-sm font-medium">Search<input type="search" className={field} value={query} placeholder="Try fees, attendance or maintenance" onChange={event => update('q', event.target.value)} /></label>
    <label className="text-sm font-medium">Category<select className={field} value={category} onChange={event => update('category', event.target.value)}><option value="">All categories</option>{Object.entries(categories).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
  </div>
}

function Directory() {
  const filters = useFilters()
  const matches = services.filter(service => (!filters.category || service.category === filters.category) && `${service.name} ${service.summary} ${service.guidance} ${categories[service.category]}`.toLowerCase().includes(filters.query.trim().toLowerCase()))
  return <>
    <PageHeading eyebrow="Student support" title="Service directory">Six places to start. Finance, academics and hostel support include demo request preparation. The remaining categories are previews.</PageHeading>
    <Filters {...filters} />
    <p role="status" className="mb-4 text-sm text-slate-600">{matches.length} {matches.length === 1 ? 'service' : 'services'} found</p>
    {matches.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{matches.map(service => <ServiceCard key={service.slug} service={service} />)}</div> : <EmptyState onReset={filters.reset} />}
  </>
}

function ServiceDetail() {
  const { slug } = useParams()
  const service = services.find(item => item.slug === slug)
  if (!service) return <MissingPage />
  return <>
    <Link className="mb-6 inline-block text-sm underline" to="/student/services">← All services</Link>
    <PageHeading eyebrow={categories[service.category]} title={service.name}>{service.summary}</PageHeading>
    <Availability available={Boolean(service.department)} />
    <div className="mt-6 grid gap-6 md:grid-cols-[2fr_1fr]">
      <section className="rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">How this works</h2><p className="mt-3 leading-7 text-slate-600">{service.guidance}</p><h2 className="mt-6 text-xl font-semibold">Who this is for</h2><p className="mt-3 leading-7 text-slate-600">{service.eligibility}</p>
        {service.preparation.length > 0 && <><h2 className="mt-6 text-xl font-semibold">Before you begin</h2><ul className="mt-3 list-disc space-y-3 pl-5 text-slate-600">{service.preparation.map(item => <li key={item}>{item}</li>)}</ul><Link className="mt-6 inline-block underline" to={`/student/resources#${service.slug}`}>Read the demo guide</Link></>}
      </section>
      <aside className="self-start rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">{service.department ?? 'Not connected yet'}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{service.department ? 'Prepare a sample enquiry for this office. No AI connection is needed.' : 'This category is for browsing only. Requests and appointments are unavailable.'}</p>
        {service.department && <Link className={`${primaryLink} mt-5`} to={`/student/services/${service.slug}/request`}>Begin a request</Link>}
        <h3 className="mt-6 font-medium">Contact information</h3><p className="mt-2 text-sm leading-6 text-slate-600">No university contact details have been configured for this fictional institution.</p>
      </aside>
    </div>
  </>
}

function ResourceLibrary() {
  const filters = useFilters()
  const matches = resources.filter(resource => (!filters.category || resource.category === filters.category) && `${resource.title} ${resource.text}`.toLowerCase().includes(filters.query.trim().toLowerCase()))
  return <>
    <PageHeading eyebrow="Read and prepare" title="Resource library">Fictional guidance for the demo, not university policy. No external account or AI service is needed.</PageHeading>
    <Filters {...filters} />
    <p role="status" className="mb-4 text-sm text-slate-600">{matches.length} {matches.length === 1 ? 'guide' : 'guides'} found</p>
    {matches.length ? <div className="space-y-5">{matches.map(resource => <article id={resource.slug} key={resource.slug} className="scroll-mt-6 rounded-xl border bg-white p-6"><p className="text-xs font-medium text-emerald-800">Demo guide · {categories[resource.category]}</p><h2 className="mt-2 text-xl font-semibold">{resource.title}</h2><p className="mt-4 whitespace-pre-line leading-7 text-slate-600">{resource.text}</p><Link className="mt-5 inline-block underline" to={`/student/services/${resource.slug}`}>View service</Link></article>)}</div> : <EmptyState onReset={filters.reset} />}
  </>
}

function RequestPreparation() {
  const navigate = useNavigate()
  const { slug } = useParams()
  const service = services.find(item => item.slug === slug)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const pending = useRef(false)
  const submission = useRef<{ payload: string; key: string } | null>(null)
  if (!service) return <MissingPage />
  if (!service.department) return <><PageHeading eyebrow="Directory preview" title="Requests are not available">This service is not connected to a department.</PageHeading><Link className={primaryLink} to={`/student/services/${service.slug}`}>Back to service</Link></>
  function review(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !description.trim()) { setError('Add a subject and description before reviewing.'); return }
    setError('')
    setReviewing(true)
  }
  async function submit() {
    if (!service || pending.current) return
    const body = { service_id: serviceIds[service.slug], title: title.trim(), description: description.trim() }
    const payload = JSON.stringify(body)
    if (submission.current?.payload !== payload) submission.current = { payload, key: crypto.randomUUID() }
    pending.current = true; setSubmitting(true); setError('')
    try {
      const result = await requestApi<RequestDetail>('student', '/requests', 'POST', body, submission.current.key)
      navigate(`/student/requests/${result.id}`, { replace: true })
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to submit your request.') }
    finally { pending.current = false; setSubmitting(false) }
  }
  return <>
    <Link className="mb-6 inline-block text-sm underline" to={`/student/services/${service.slug}`}>← Back to service</Link>
    <PageHeading eyebrow={service.name} title={reviewing ? 'Review your sample request' : 'Prepare a request'}>Use fictional information only. On submission, your selected service, subject, description and demo student identity are saved and shared with the assigned office. Unsubmitted drafts clear when you leave or reload.</PageHeading>
    <div className="max-w-2xl rounded-xl border bg-white p-6">
      <p className="mb-6 text-sm text-slate-600">Intended department: <strong className="text-slate-900">{service.department}</strong></p>
      {reviewing ? <section aria-label="Request preview"><h2 className="break-words text-xl font-semibold">{title.trim()}</h2><p className="mt-4 whitespace-pre-wrap break-words leading-7">{description.trim()}</p><p role="status" className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">Not submitted. Check these details before sending them to the demo office.</p><div className="mt-5 flex flex-wrap gap-4"><button className={primaryLink} disabled={submitting} onClick={() => void submit()}>{submitting ? 'Submitting…' : 'Submit sample request'}</button><button className="underline" disabled={submitting} onClick={() => setReviewing(false)}>Edit request</button></div></section> : <form onSubmit={review} className="space-y-5">
        <label className="block text-sm font-medium">Subject<input required maxLength={160} className={field} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label className="block text-sm font-medium">Description<textarea required maxLength={4000} rows={6} className={field} value={description} onChange={event => setDescription(event.target.value)} aria-describedby="request-help" /></label>
        <p id="request-help" className="text-sm leading-6 text-slate-600">Briefly explain the help you need. Do not enter passwords, bank details, medical records or real personal information.</p>
        <button type="submit" className={primaryLink}>Review sample request</button>
      </form>}
      {error && <p role="alert" className="mt-4 text-sm text-red-800">{error} If the response was lost, retrying these same details will not create a duplicate.</p>}
    </div>
  </>
}

function RequestPage() {
  const { slug } = useParams()
  return <RequestPreparation key={slug} />
}

export default function StudentPortal() {
  const { account, select } = useDemoAuth()
  if (!account) return <Navigate to="/login" replace />
  if (account !== 'student') return <section><PageHeading eyebrow="Demo session" title="Access restricted">This sample account cannot open that workspace.</PageHeading><Link className="underline" to={`/${account}/dashboard`}>Return to your dashboard</Link></section>
  return <>
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
      <nav aria-label="Student navigation" className="flex flex-wrap gap-2">{[['dashboard', 'Dashboard'], ['services', 'Services'], ['resources', 'Resources'], ['requests', 'My requests']].map(([path, label]) => <NavLink key={path} to={`/student/${path}`} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-emerald-100 text-emerald-950' : 'text-slate-600 hover:bg-white'}`}>{label}</NavLink>)}</nav>
      <button className="text-sm underline" onClick={() => select(null)}>Sign out</button>
    </div>
    <p className="mb-6 text-xs leading-5 text-slate-500">Fictional university · Sample account · No live requests</p>
    <Routes>
      <Route path="dashboard" element={<Dashboard />} />
      <Route path="services" element={<Directory />} />
      <Route path="services/:slug" element={<ServiceDetail />} />
      <Route path="services/:slug/request" element={<RequestPage />} />
      <Route path="resources" element={<ResourceLibrary />} />
      <Route path="requests" element={<RequestList account={account} />} />
      <Route path="requests/:id" element={<SavedRequestPage account={account} />} />
      <Route path="*" element={<MissingPage />} />
    </Routes>
  </>
}
