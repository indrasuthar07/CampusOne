import { useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRight, BookOpen, Bot, Compass } from 'lucide-react'
import { useDemoAuth } from './demo-session'
import { categories, resources, services } from './data/directory'
import { Availability, EmptyState, PageHeading, ServiceCard } from './components/portal'
import { field, primaryLink } from './components/portalStyles'
import { requestApi, serviceIds, type RequestDetail } from './lib/requests'
import { RequestList, RequestPage as SavedRequestPage } from './request-workflow'

function MissingPage() {
  return (
    <section>
      <PageHeading eyebrow="Student support" title="Page not found">
        This service or page is not in the demo directory.
      </PageHeading>
      <Link className={primaryLink} to="/student/services">
        Browse services
      </Link>
    </section>
  )
}

function Dashboard() {
  return (
    <>
      <PageHeading eyebrow="Your campus, within reach" title="Demo student dashboard">
        Find the right office, read the guidance and prepare your next step.
      </PageHeading>

      <section className="mb-6 grid gap-6 rounded-lg border border-[#EAEAEA] bg-white p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
        <div>
          <span className="inline-block rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#2B593F] uppercase">
            Service Directory
          </span>
          <h2 className="font-editorial mt-2 text-2xl text-[#111111]">
            What do you need help with?
          </h2>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#57534E]">
            Start with the directory. You can explore every category without using AI.
          </p>
        </div>
        <Link className={primaryLink} to="/student/services">
          Browse services <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
        </Link>
      </section>

      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        <Link
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
          to="/assistant"
        >
          <Bot className="mb-3 size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111111]">AI Support Assistant</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Ask questions in natural language for cited answers, action plans, and drafted emails.
          </p>
        </Link>

        <Link
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
          to="/student/resources"
        >
          <BookOpen className="mb-3 size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111111]">Read before you request</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Three short guides for the demonstration.
          </p>
        </Link>

        <Link
          to="/student/requests"
          className="rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
        >
          <Compass className="mb-3 size-5 text-[#2B593F]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#111111]">My requests</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            Read staff replies, add information and follow your sample requests.
          </p>
        </Link>
      </div>

      <h2 className="mb-4 text-xs font-semibold tracking-wider text-[#787774] uppercase">
        Start here
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        {services
          .filter((service) => service.department)
          .map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}
      </div>
    </>
  )
}

function useFilters() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const candidate = params.get('category') ?? ''
  const category = Object.hasOwn(categories, candidate) ? candidate : ''
  function update(key: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }
  return { query, category, update, reset: () => setParams({}) }
}

function Filters({ query, category, update }: ReturnType<typeof useFilters>) {
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-[2fr_1fr]">
      <label className="text-xs font-medium text-[#2F3437]">
        Search
        <input
          type="search"
          className={field}
          value={query}
          placeholder="Try fees, attendance or maintenance"
          onChange={(event) => update('q', event.target.value)}
        />
      </label>
      <label className="text-xs font-medium text-[#2F3437]">
        Category
        <select
          className={field}
          value={category}
          onChange={(event) => update('category', event.target.value)}
        >
          <option value="">All categories</option>
          {Object.entries(categories).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function Directory() {
  const filters = useFilters()
  const matches = services.filter(
    (service) =>
      (!filters.category || service.category === filters.category) &&
      `${service.name} ${service.summary} ${service.guidance} ${categories[service.category]}`
        .toLowerCase()
        .includes(filters.query.trim().toLowerCase()),
  )
  return (
    <>
      <PageHeading eyebrow="Student support" title="Service directory">
        Six places to start. Finance, academics and hostel support include demo request preparation.
        The remaining categories are previews.
      </PageHeading>
      <Filters {...filters} />
      <p role="status" className="mb-4 text-xs text-[#787774]">
        {matches.length} {matches.length === 1 ? 'service' : 'services'} found
      </p>
      {matches.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}
        </div>
      ) : (
        <EmptyState onReset={filters.reset} />
      )}
    </>
  )
}

function ServiceDetail() {
  const { slug } = useParams()
  const service = services.find((item) => item.slug === slug)
  if (!service) return <MissingPage />
  const guide = resources.find((item) => item.slug === service.slug)
  return (
    <>
      <Link className="mb-6 inline-block text-xs font-medium text-[#57534E] underline" to="/student/services">
        ← All services
      </Link>
      <PageHeading eyebrow={categories[service.category]} title={service.name}>
        {service.summary}
      </PageHeading>
      <div className="mb-6">
        <Availability available={Boolean(service.department)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="rounded-lg border border-[#EAEAEA] bg-white p-6">
          <h2 className="text-base font-semibold text-[#111111]">Who this is for</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">{service.eligibility}</p>
          <h2 className="mt-6 text-base font-semibold text-[#111111]">What to know first</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">{service.guidance}</p>
          {guide && (
            <p className="mt-6 text-xs text-[#57534E]">
              Related guide:{' '}
              <Link className="font-medium text-[#111111] underline" to={`/student/resources#${guide.slug}`}>
                {guide.title}
              </Link>
            </p>
          )}
        </section>
        <aside className="self-start rounded-lg border border-[#EAEAEA] bg-white p-6">
          <h2 className="text-base font-semibold text-[#111111]">
            {service.department ?? 'Not connected yet'}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
            {service.department
              ? 'Prepare a sample enquiry for this office. No AI connection is needed.'
              : 'This category is for browsing only. Requests and appointments are unavailable.'}
          </p>
          {service.department && (
            <Link className={`${primaryLink} mt-5`} to={`/student/services/${service.slug}/request`}>
              Begin a request
            </Link>
          )}
          <h3 className="mt-6 text-xs font-semibold text-[#111111]">Contact information</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#787774]">
            No university contact details have been configured for this fictional institution.
          </p>
        </aside>
      </div>
    </>
  )
}

function ResourceLibrary() {
  const filters = useFilters()
  const matches = resources.filter(
    (resource) =>
      (!filters.category || resource.category === filters.category) &&
      `${resource.title} ${resource.text}`
        .toLowerCase()
        .includes(filters.query.trim().toLowerCase()),
  )
  return (
    <>
      <PageHeading eyebrow="Read and prepare" title="Resource library">
        Fictional guidance for the demo, not university policy. No external account or AI service
        is needed.
      </PageHeading>
      <Filters {...filters} />
      <p role="status" className="mb-4 text-xs text-[#787774]">
        {matches.length} {matches.length === 1 ? 'guide' : 'guides'} found
      </p>
      {matches.length ? (
        <div className="space-y-4">
          {matches.map((resource) => (
            <article
              id={resource.slug}
              key={resource.slug}
              className="scroll-mt-6 rounded-lg border border-[#EAEAEA] bg-white p-6"
            >
              <p className="text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
                Demo guide · {categories[resource.category]}
              </p>
              <h2 className="mt-2 text-lg font-semibold text-[#111111]">{resource.title}</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#57534E]">
                {resource.text}
              </p>
              <Link
                className="mt-4 inline-block text-xs font-medium text-[#111111] underline"
                to={`/student/services/${resource.slug}`}
              >
                View service
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState onReset={filters.reset} />
      )}
    </>
  )
}

function RequestPreparation() {
  const navigate = useNavigate()
  const { slug } = useParams()
  const service = services.find((item) => item.slug === slug)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const pending = useRef(false)
  const submission = useRef<{ payload: string; key: string } | null>(null)
  if (!service) return <MissingPage />
  if (!service.department) {
    return (
      <>
        <PageHeading eyebrow="Directory preview" title="Requests are not available">
          This service is not connected to a department.
        </PageHeading>
        <Link className={primaryLink} to={`/student/services/${service.slug}`}>
          Back to service
        </Link>
      </>
    )
  }
  function review(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !description.trim()) {
      setError('Add a subject and description before reviewing.')
      return
    }
    setError('')
    setReviewing(true)
  }
  async function submit() {
    if (!service || pending.current) return
    const body = {
      service_id: serviceIds[service.slug],
      title: title.trim(),
      description: description.trim(),
    }
    const payload = JSON.stringify(body)
    if (submission.current?.payload !== payload) {
      submission.current = { payload, key: crypto.randomUUID() }
    }
    pending.current = true
    setSubmitting(true)
    setError('')
    try {
      const result = await requestApi<RequestDetail>(
        'student',
        '/requests',
        'POST',
        body,
        submission.current.key,
      )
      navigate(`/student/requests/${result.id}`, { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to submit your request.')
    } finally {
      pending.current = false
      setSubmitting(false)
    }
  }
  return (
    <>
      <Link
        className="mb-6 inline-block text-xs font-medium text-[#57534E] underline"
        to={`/student/services/${service.slug}`}
      >
        ← Back to service
      </Link>
      <PageHeading
        eyebrow={service.name}
        title={reviewing ? 'Review your sample request' : 'Prepare a request'}
      >
        Use fictional information only. On submission, your selected service, subject, description
        and demo student identity are saved and shared with the assigned office. Unsubmitted drafts
        clear when you leave or reload.
      </PageHeading>
      <div className="max-w-2xl rounded-lg border border-[#EAEAEA] bg-white p-6">
        <p className="mb-5 text-xs text-[#787774]">
          Intended department: <strong className="text-[#111111]">{service.department}</strong>
        </p>
        {reviewing ? (
          <section aria-label="Request preview">
            <h2 className="break-words text-lg font-semibold text-[#111111]">{title.trim()}</h2>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#2F3437]">
              {description.trim()}
            </p>
            <p
              role="status"
              className="mt-5 rounded-md border border-[#EFE2B8] bg-[#FBF3DB] p-3.5 text-xs text-[#6E4900]"
            >
              Not submitted. Check these details before sending them to the demo office.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button className={primaryLink} disabled={submitting} onClick={() => void submit()}>
                {submitting ? 'Submitting…' : 'Submit sample request'}
              </button>
              <button
                type="button"
                className="text-xs font-medium text-[#57534E] underline"
                disabled={submitting}
                onClick={() => setReviewing(false)}
              >
                Edit request
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={review} className="space-y-4">
            <label className="block text-xs font-medium text-[#2F3437]">
              Subject
              <input
                required
                maxLength={160}
                className={field}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="block text-xs font-medium text-[#2F3437]">
              Description
              <textarea
                required
                maxLength={4000}
                rows={6}
                className={field}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                aria-describedby="request-help"
              />
            </label>
            <p id="request-help" className="text-xs leading-relaxed text-[#787774]">
              Briefly explain the help you need. Do not enter passwords, bank details, medical
              records or real personal information.
            </p>
            <button type="submit" className={primaryLink}>
              Review sample request
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-md bg-[#FDEBEC] p-3 text-xs text-[#9F2F2D]">
            {error} If the response was lost, retrying these same details will not create a
            duplicate.
          </p>
        )}
      </div>
    </>
  )
}

function RequestPage() {
  const { slug } = useParams()
  return <RequestPreparation key={slug} />
}

export default function StudentPortal() {
  const { account, select } = useDemoAuth()
  if (!account) return <Navigate to="/login" replace />
  if (account !== 'student') {
    return (
      <section className="rounded-lg border border-[#EAEAEA] bg-white p-8">
        <PageHeading eyebrow="Demo session" title="Access restricted">
          This sample account cannot open that workspace.
        </PageHeading>
        <Link className="text-sm font-medium text-[#111111] underline" to={`/${account}/dashboard`}>
          Return to your dashboard
        </Link>
      </section>
    )
  }
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#EAEAEA] pb-4">
        <nav aria-label="Student navigation" className="flex flex-wrap gap-1.5">
          {[
            ['dashboard', 'Dashboard'],
            ['services', 'Services'],
            ['resources', 'Resources'],
            ['requests', 'My requests'],
          ].map(([path, label]) => (
            <NavLink
              key={path}
              to={`/student/${path}`}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-[#111111] text-white'
                    : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          className="text-xs font-medium text-[#57534E] underline hover:text-[#111111]"
          onClick={() => select(null)}
        >
          Sign out
        </button>
      </div>
      <p className="mb-5 text-[11px] text-[#9B9A97]">
        Fictional university · Sample account · No live requests
      </p>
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
  )
}
