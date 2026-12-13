import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router'
import { useDemoAuth, type Account } from './demo-session'
import { field, PageHeading, primaryLink } from './components/portal'
import { allPages, departments, label, listRequests, requestApi, type Event, type Message, type RequestDetail, type Status } from './lib/requests'

function useLiveData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const invalidate = useCallback(() => { sequence.current++ }, [])
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const result = await load()
      if (sequence.current === current) { setData(result); setError('') }
    } catch (cause) {
      if (sequence.current === current) setError(cause instanceof Error ? cause.message : 'Unable to load requests.')
    }
  }, [load])
  useEffect(() => {
    void Promise.resolve().then(refresh)
    const visibleRefresh = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', visibleRefresh)
    document.addEventListener('visibilitychange', visibleRefresh)
    const timer = window.setInterval(visibleRefresh, 10000)
    return () => {
      invalidate()
      clearInterval(timer)
      window.removeEventListener('focus', visibleRefresh)
      document.removeEventListener('visibilitychange', visibleRefresh)
    }
  }, [refresh, invalidate])
  return { data, error, refresh }
}

function StatusBadge({ status }: { status: Status }) {
  return <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium capitalize text-emerald-900">{label(status)}</span>
}

const statuses: Status[] = ['submitted', 'in_progress', 'waiting_on_student', 'resolved', 'closed', 'cancelled']

export function RequestList({ account, staff = false }: { account: Account; staff?: boolean }) {
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const load = useCallback(() => listRequests(account, staff, status, offset), [account, staff, status, offset])
  const { data, error, refresh } = useLiveData(load)
  return <section>
    <PageHeading eyebrow={staff ? 'Department queue' : 'Student support'} title={staff ? 'Support requests' : 'My requests'}>Sample requests are saved in the local demo database. This list refreshes while the page is visible.</PageHeading>
    <div className="mb-6 flex flex-wrap items-end gap-4">
      <label className="text-sm font-medium">Status<select className={field} value={status} onChange={event => { setStatus(event.target.value); setOffset(0) }}><option value="">All statuses</option>{statuses.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
      <button className="rounded-lg border bg-white px-4 py-3 text-sm" onClick={() => void refresh()}>Refresh requests</button>
    </div>
    {error && <p role="alert" className="mb-5 text-red-800">{error}</p>}
    {!data && !error && <p role="status">Loading requests…</p>}
    {data && <>
      {data.items.length === 0 ? <p className="rounded-xl border bg-white p-6">No requests in this view.</p> : <div className="space-y-3">{data.items.map(item => <article key={item.id} className="rounded-xl border bg-white p-5"><div className="flex flex-wrap justify-between gap-3"><Link className="font-semibold underline" to={`/${account}/requests/${item.id}`}>{item.title}</Link><StatusBadge status={item.status} /></div><p className="mt-3 text-sm text-slate-600">{item.display_number} · {departments.find(department => department.id === item.department_id)?.name} · {new Date(item.created_at).toLocaleDateString()}</p></article>)}</div>}
      <div className="mt-5 flex items-center gap-4"><button className="underline disabled:opacity-40" disabled={offset === 0} onClick={() => setOffset(value => Math.max(0, value - 20))}>Previous</button><span className="text-sm">Page {offset / 20 + 1}</span><button className="underline disabled:opacity-40" disabled={!data.has_more} onClick={() => setOffset(value => value + 20)}>Next</button></div>
    </>}
  </section>
}

const staffTransitions: Record<Status, Status[]> = {
  submitted: ['in_progress'], in_progress: ['waiting_on_student', 'resolved'],
  waiting_on_student: ['in_progress'], resolved: ['closed'], closed: [], cancelled: [],
}
const ownerTransitions: Record<Status, Status[]> = {
  submitted: ['cancelled'], in_progress: ['cancelled'], waiting_on_student: ['cancelled'],
  resolved: ['in_progress'], closed: [], cancelled: [],
}

function Detail({ account, id, staff }: { account: Account; id: string; staff: boolean }) {
  const load = useCallback(async () => {
    const request = await requestApi<RequestDetail>(account, `/requests/${id}`)
    const [messages, events] = await Promise.all([
      allPages<Message>(account, `${staff ? '/staff' : ''}/requests/${id}/messages`),
      allPages<Event>(account, `/requests/${id}/events`),
    ])
    return { request, messages, events }
  }, [account, id, staff])
  const { data, error, refresh } = useLiveData(load)
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState('public')
  const [resolution, setResolution] = useState('')
  const [department, setDepartment] = useState('')
  const [editRevision, setEditRevision] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const pending = useRef(false)
  const touch = () => { if (data && editRevision === null) setEditRevision(data.request.revision) }

  async function mutate(path: string, method: string, payload: object, success: string) {
    if (!data || pending.current) return
    pending.current = true
    setBusy(true); setFailure(''); setNotice('')
    try {
      await requestApi(account, path, method, { ...payload, expected_revision: editRevision ?? data.request.revision })
      setBody(''); setResolution(''); setDepartment(''); setEditRevision(null); setNotice(success)
      await refresh()
    } catch (cause) { setFailure(cause instanceof Error ? cause.message : 'Unable to save the change.') }
    finally { pending.current = false; setBusy(false) }
  }

  const back = staff ? `/${account}/dashboard` : '/student/requests'
  if (!data || error) return <section><Link className="underline" to={back}>Back to requests</Link>{notice && <p role="status" className="mt-5">{notice}</p>}{error ? <p role="alert" className="mt-5 text-red-800">{error}</p> : <p role="status" className="mt-5">Loading request…</p>}<button className="mt-5 block underline" onClick={() => void refresh()}>Refresh request</button></section>
  const item = data.request
  const open = !['resolved', 'closed', 'cancelled'].includes(item.status)
  const transitions = (staff ? staffTransitions : ownerTransitions)[item.status]
  const timeline = [
    ...data.events.filter(event => event.kind !== 'public_reply').map(event => ({ id: event.id, revision: event.request_revision, time: event.created_at, title: event.kind === 'status_changed' ? `Status changed to ${label(event.to_status ?? '')}` : label(event.kind), body: '', internal: false })),
    ...data.messages.map(message => ({ id: message.id, revision: message.request_revision, time: message.created_at, title: message.visibility === 'internal' ? 'Internal note' : message.author_id?.endsWith('000000000001') ? 'Student reply' : 'Staff reply', body: message.body, internal: message.visibility === 'internal' })),
  ].sort((a, b) => a.revision - b.revision)
  return <section>
    <Link className="mb-6 inline-block underline" to={back}>← Back to requests</Link>
    <PageHeading eyebrow={item.display_number} title={item.title}>{departments.find(value => value.id === item.department_id)?.name}</PageHeading>
    <div className="mb-5 flex flex-wrap items-center gap-4"><StatusBadge status={item.status} /><button className="text-sm underline" disabled={busy} onClick={() => { setEditRevision(null); setFailure(''); void refresh() }}>Refresh request</button></div>
    {(error || failure) && <p role="alert" className="mb-5 rounded-lg bg-red-50 p-4 text-red-900">{failure || error} Your unsent text is still here.</p>}
    {notice && <p role="status" className="mb-5 text-emerald-900">{notice}</p>}
    <div className="rounded-xl border bg-white p-6"><h2 className="font-semibold">Request details</h2><p className="mt-3 whitespace-pre-wrap break-words leading-7">{item.description}</p>{item.resolution && <><h2 className="mt-6 font-semibold">Resolution</h2><p className="mt-3 whitespace-pre-wrap break-words">{item.resolution}</p></>}</div>
    <h2 className="mb-4 mt-8 text-xl font-semibold">Timeline</h2>
    <ol className="space-y-3">{timeline.map(entry => <li key={entry.id} className={`rounded-xl border p-5 ${entry.internal ? 'bg-amber-50' : 'bg-white'}`}><p className="font-medium capitalize">{entry.title}</p><time dateTime={entry.time} className="mt-1 block text-xs text-slate-500">{new Date(entry.time).toLocaleString()}</time>{entry.body && <p className="mt-3 whitespace-pre-wrap break-words leading-7">{entry.body}</p>}</li>)}</ol>
    {open && <form className="mt-8 rounded-xl border bg-white p-6" onSubmit={(event: FormEvent) => { event.preventDefault(); if (body.trim()) void mutate(`${staff ? '/staff' : ''}/requests/${id}/messages`, 'POST', { body, ...(staff ? { visibility } : {}) }, 'Reply saved.') }}>
      <h2 className="text-xl font-semibold">{staff ? 'Add a reply or note' : 'Add information'}</h2>
      <fieldset disabled={busy} className="mt-4 space-y-4">
        {staff && <label className="block text-sm font-medium">Visibility<select className={field} value={visibility} onChange={event => { touch(); setVisibility(event.target.value) }}><option value="public">Public — visible to the student</option><option value="internal">Internal — department staff only</option></select></label>}
        <label className="block text-sm font-medium">Message<textarea required maxLength={10000} rows={4} className={field} value={body} onChange={event => { touch(); setBody(event.target.value) }} /></label>
        <p className="text-sm text-slate-600">{staff && visibility === 'internal' ? 'Only staff with access to this request can read this note.' : 'This reply is shared with the student and the assigned department.'} Use fictional information only.</p>
        <button className={primaryLink} disabled={!body.trim()}>{busy ? 'Saving…' : 'Send reply'}</button>
      </fieldset>
    </form>}
    {transitions.length > 0 && <section className="mt-6 rounded-xl border bg-white p-6"><h2 className="text-xl font-semibold">Update status</h2><fieldset disabled={busy} className="mt-4 space-y-4">
      {staff && transitions.includes('resolved') && <div><label className="block text-sm font-medium">Resolution<textarea className={field} aria-describedby="resolution-help" maxLength={10000} value={resolution} onChange={event => { touch(); setResolution(event.target.value) }} /></label><p id="resolution-help" className="mt-2 text-sm text-slate-600">Required to resolve. The student will see this explanation.</p></div>}
      <div className="flex flex-wrap gap-3">{transitions.map(next => <button key={next} className={primaryLink} disabled={next === 'resolved' && !resolution.trim()} onClick={() => void mutate(`/requests/${id}/status`, 'PATCH', { status: next, ...(next === 'resolved' ? { resolution } : next === 'closed' ? { resolution: item.resolution } : {}) }, `Status updated to ${label(next)}.`)}>{next === 'in_progress' ? (item.status === 'resolved' ? 'Reopen request' : 'Start work') : next === 'cancelled' ? 'Cancel request' : next === 'waiting_on_student' ? 'Ask for information' : next === 'resolved' ? 'Resolve request' : 'Close request'}</button>)}</div>
    </fieldset></section>}
    {staff && open && <form className="mt-6 rounded-xl border bg-white p-6" onSubmit={event => { event.preventDefault(); if (department) void mutate(`/requests/${id}/assignment`, 'PATCH', { department_id: department }, 'Request reassigned. Open the receiving department account to continue.') }}><h2 className="text-xl font-semibold">Reassign to another office</h2><p className="mt-2 text-sm text-slate-600">The receiving office gets the request and its history, including internal notes. Your office loses access.</p><fieldset disabled={busy} className="mt-4 space-y-4"><label className="block text-sm font-medium">Department<select required className={field} value={department} onChange={event => { touch(); setDepartment(event.target.value) }}><option value="">Choose an office</option>{departments.filter(value => value.id !== item.department_id).map(value => <option key={value.id} value={value.id}>{value.name}</option>)}</select></label><button className={primaryLink} disabled={!department}>Reassign request</button></fieldset></form>}
  </section>
}

export function RequestPage({ account, staff = false }: { account: Account; staff?: boolean }) {
  const { id = '' } = useParams()
  return <Detail key={`${account}-${id}`} account={account} id={id} staff={staff} />
}

export function StaffPortal({ role }: { role: Account }) {
  const { account, select } = useDemoAuth()
  if (!account) return <Navigate to="/login" replace />
  if (account !== role) return <section><PageHeading eyebrow="Demo session" title="Access restricted">This sample account cannot open that workspace.</PageHeading><Link className="underline" to={`/${account}/dashboard`}>Return to your dashboard</Link></section>
  const office = departments[account === 'staff' ? 0 : account === 'staff-academics' ? 1 : 2]
  return <>
    <div className="mb-6 flex flex-wrap justify-between gap-4 border-b pb-5"><Link className="font-medium underline" to={`/${account}/dashboard`}>Staff queue</Link><button className="underline" onClick={() => select(null)}>Sign out</button></div>
    <p className="mb-6 text-sm text-slate-600">Assigned department: {office.name}</p>
    <Routes><Route path="dashboard" element={<RequestList account={account} staff />} /><Route path="requests/:id" element={<RequestPage account={account} staff />} /><Route path="*" element={<Navigate to={`/${account}/dashboard`} replace />} /></Routes>
  </>
}
