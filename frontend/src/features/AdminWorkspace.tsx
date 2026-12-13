import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  Database,
  FileUp,
  GraduationCap,
  Inbox,
  LogOut,
  RefreshCw,
} from 'lucide-react'
import { useDemoAuth } from '@/lib/auth'
import {
  archiveDocumentVersion,
  fetchAdminDocuments,
  fetchAdminOverview,
  ingestAdminDocument,
  updateAdminRequest,
  type AdminDocumentItem,
  type AdminOverviewResponse,
  type Category,
  type ConflictCandidate,
  type RequestStatus,
} from '@/lib/api-client'

type AdminTab = 'knowledge' | 'visibility'

const SAMPLE_V2_POLICY = `# Hostel Fee Deferral & Emergency Financial Hardship Policy (Updated Dec 2026)

**Document ID:** FIN-2026-02  
**Effective Date:** 10 December 2026  
**Department:** Finance Office (Student Services Hub, Block A, Room 204)

## 1. Extended Monthly Hostel Fee Deferral & Instalment Plans
Effective December 2026, students experiencing financial difficulty may apply for an expanded **30-day fee payment deferral** (up from 14 days) without late penalties, twice per academic year. Remaining hostel fees may also be split into **three interest-free monthly instalments**.

## 2. Increased Emergency Student Hardship Grant & Meal Stipend
To help students manage winter living costs, the **Emergency Student Hardship Grant** cap has been raised to **$750 per semester** (non-repayable). Eligible hostel residents may also receive a **$150 Winter Meal Stipend** credited directly to their campus dining card.

## 3. Fast-Track Review & Contact
Applications are reviewed within **24 business hours**, and hostel fee holds are suspended automatically upon submission.
- **Representative:** Priya Nair, Student Financial Aid & Hardship Advisor
- **Email:** finaid@campusguide.edu
- **Location:** Student Services Hub, Block A, Room 204 (Mon–Fri, 09:00–17:00)`

export function AdminWorkspace() {
  const { select } = useDemoAuth()
  const navigate = useNavigate()

  const [tab, setTab] = useState<AdminTab>('knowledge')
  const [docs, setDocs] = useState<AdminDocumentItem[]>([])
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)
  const [loading, setLoading] = useState(false)

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Category>('finance')
  const [validUntil, setValidUntil] = useState('')
  const [contentText, setContentText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [ingesting, setIngesting] = useState(false)
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<ConflictCandidate[]>([])

  const [draftEdits, setDraftEdits] = useState<
    Record<string, { status: RequestStatus; resolution: string; reply: string }>
  >({})
  const [savingId, setSavingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchAdminDocuments(), fetchAdminOverview()]).then(([d, o]) => {
      if (cancelled) return
      setDocs(d)
      setOverview(o)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function refreshAll() {
    setLoading(true)
    Promise.all([fetchAdminDocuments(), fetchAdminOverview()])
      .then(([d, o]) => {
        setDocs(d)
        setOverview(o)
      })
      .finally(() => setLoading(false))
  }

  async function runIngest(options?: {
    supersedeDocumentId?: string
    forceCreateSeparate?: boolean
  }) {
    setIngesting(true)
    setIngestFeedback(null)
    try {
      const form = new FormData()
      form.append('title', title.trim())
      form.append('category', category)
      if (validUntil) form.append('valid_until', new Date(validUntil).toISOString())
      if (options?.supersedeDocumentId) {
        form.append('supersede_document_id', options.supersedeDocumentId)
      }
      if (options?.forceCreateSeparate) {
        form.append('force_create_separate', 'true')
      }
      if (file) form.append('file', file)
      else form.append('content_text', contentText)

      const res = await ingestAdminDocument(form)
      if (res.status === 'conflict_detected') {
        setConflicts(res.conflicts)
      } else {
        setConflicts([])
        const actionMsg =
          res.action === 'superseded_existing'
            ? `Superseded v${res.superseded_version_number ?? '?'} → published v${res.version_number} (${res.chunk_count} chunks embedded in Neon pgvector).`
            : `Published "${res.title}" v${res.version_number} (${res.chunk_count} chunks embedded in Neon pgvector).`
        setIngestFeedback(actionMsg)
        setTitle('')
        setContentText('')
        setFile(null)
        refreshAll()
      }
    } catch (err: unknown) {
      setIngestFeedback(err instanceof Error ? err.message : 'Ingestion failed.')
    } finally {
      setIngesting(false)
    }
  }

  function handleUploadSubmit(e: FormEvent) {
    e.preventDefault()
    void runIngest()
  }

  async function handleSaveRequest(reqId: string, currentStatus: RequestStatus) {
    const edit = draftEdits[reqId] ?? { status: currentStatus, resolution: '', reply: '' }
    setSavingId(reqId)
    try {
      await updateAdminRequest(reqId, {
        status: edit.status,
        resolution: edit.resolution || undefined,
        reply_message: edit.reply || undefined,
      })
      setDraftEdits((prev) => {
        const copy = { ...prev }
        delete copy[reqId]
        return copy
      })
      refreshAll()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update request.')
    } finally {
      setSavingId(null)
    }
  }

  function switchRole(role: 'student' | 'admin') {
    select(role)
    navigate(`/${role}/dashboard`)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFA] text-[#2F3437] lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* LEFT WORKSPACE SIDEBAR */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[#EAEAEA] bg-[#F7F6F3] p-4 lg:w-64 lg:border-r lg:border-b-0">
        <div className="space-y-5">
          <div className="flex items-center justify-between px-1">
            <Link to="/" className="flex items-center gap-2 text-[#111111]">
              <GraduationCap className="size-5 text-[#2B593F]" aria-hidden="true" />
              <span className="font-editorial text-xl font-medium">CampusGuide</span>
            </Link>
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              title="Refresh data"
              className="cg-press rounded-md border border-[#E5E4DF] bg-white p-1.5 text-[#57534E] hover:text-[#111111]"
            >
              <RefreshCw
                className={`size-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <nav aria-label="Admin workspace" className="flex gap-1.5 overflow-x-auto lg:flex-col">
            <button
              type="button"
              onClick={() => setTab('knowledge')}
              className={`cg-press flex items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium whitespace-nowrap ${
                tab === 'knowledge'
                  ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
                  : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Database className="size-3.5" aria-hidden="true" />
                Knowledge Base
              </span>
              <span className="ml-2 rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E]">
                {docs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('visibility')}
              className={`cg-press flex items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium whitespace-nowrap ${
                tab === 'visibility'
                  ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
                  : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-2">
                <BarChart3 className="size-3.5" aria-hidden="true" />
                Visibility &amp; Requests
              </span>
              <span className="ml-2 rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E]">
                {overview?.requests.length ?? 0}
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Persona & Role Switcher */}
        <div className="mt-4 hidden space-y-3 border-t border-[#EAEAEA] pt-4 lg:block">
          <div className="px-1">
            <p className="text-xs font-semibold text-[#111111]">CampusGuide Admin</p>
            <p className="text-[11px] text-[#787774]">Knowledge &amp; Support Ops</p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#EAEAEA] bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => switchRole('student')}
              className="cg-press rounded-md px-2 py-1.5 text-[11px] font-medium text-[#57534E] hover:text-[#111111]"
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => switchRole('admin')}
              className="rounded-md bg-white px-2 py-1.5 text-[11px] font-semibold text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            >
              Admin
            </button>
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-[#787774]">
            <Link to="/status" className="hover:text-[#111111] hover:underline">
              Setup status
            </Link>
            <button
              type="button"
              onClick={() => {
                select(null)
                navigate('/login')
              }}
              className="inline-flex items-center gap-1 hover:text-[#111111]"
            >
              <LogOut className="size-3" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN STAGE */}
      <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
        <div className="mx-auto max-w-5xl space-y-6">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-[#787774] uppercase">
              University Administration
            </p>
            <h1 className="font-editorial mt-1 text-3xl text-[#111111]">
              Dynamic RAG &amp; Support Operations
            </h1>
          </div>

          {/* TAB 1: KNOWLEDGE BASE */}
          {tab === 'knowledge' && (
            <div className="grid gap-6 lg:grid-cols-5">
              <form
                onSubmit={handleUploadSubmit}
                className="space-y-4 rounded-lg border border-[#EAEAEA] bg-white p-5 lg:col-span-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                    <FileUp className="size-4 text-[#2B593F]" aria-hidden="true" />
                    Publish or Update Policy
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setTitle('Winter 2026 Hostel Fee & Hardship Update')
                      setCategory('finance')
                      setContentText(SAMPLE_V2_POLICY)
                      setFile(null)
                      setConflicts([])
                      setIngestFeedback(null)
                    }}
                    className="text-xs font-medium text-[#2B593F] underline"
                  >
                    Load sample v2 update
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[#787774]">
                  Uploads chunk and embed into Neon pgvector. High semantic similarity to an active
                  policy triggers a supersede confirmation instead of silent overwrites.
                </p>

                <div>
                  <label htmlFor="doc-title" className="block text-xs font-medium text-[#2F3437]">
                    Policy Title
                  </label>
                  <input
                    id="doc-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Winter 2026 Hostel Fee Policy"
                    className="mt-1 w-full rounded-md border border-[#E5E4DF] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="doc-cat" className="block text-xs font-medium text-[#2F3437]">
                      Category
                    </label>
                    <select
                      id="doc-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as Category)}
                      className="mt-1 w-full rounded-md border border-[#E5E4DF] bg-white px-2.5 py-2 text-sm"
                    >
                      <option value="finance">Finance</option>
                      <option value="wellbeing">Wellbeing</option>
                      <option value="academics">Academics</option>
                      <option value="hostel">Hostel</option>
                      <option value="careers">Careers</option>
                      <option value="it_admin">IT &amp; Admin</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="doc-expiry"
                      className="block text-xs font-medium text-[#2F3437]"
                    >
                      Valid Until (optional)
                    </label>
                    <input
                      id="doc-expiry"
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#E5E4DF] px-2.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="doc-file" className="block text-xs font-medium text-[#2F3437]">
                    Upload File (.md, .txt, .pdf)
                  </label>
                  <input
                    id="doc-file"
                    type="file"
                    accept=".md,.txt,.pdf,text/markdown,text/plain,application/pdf"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="mt-1 block w-full text-xs text-[#787774] file:mr-3 file:rounded-md file:border file:border-[#E5E4DF] file:bg-[#F7F6F3] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#2F3437]"
                  />
                </div>

                <div>
                  <label htmlFor="doc-text" className="block text-xs font-medium text-[#2F3437]">
                    Or Paste Policy Markdown
                  </label>
                  <textarea
                    id="doc-text"
                    rows={6}
                    value={contentText}
                    onChange={(e) => setContentText(e.target.value)}
                    placeholder="# Policy Heading&#10;Paste policy rules, deadlines, and contact details…"
                    className="mt-1 w-full rounded-md border border-[#E5E4DF] px-3 py-2 font-mono text-xs focus:border-[#111111] focus:outline-none"
                  />
                </div>

                {conflicts.length > 0 && (
                  <div className="space-y-3 rounded-lg border border-[#EFE2B8] bg-[#FBF3DB] p-4">
                    <div className="flex items-start gap-2 text-[#6E4900]">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <div className="text-xs leading-relaxed">
                        <p className="font-semibold">Similar active policy detected in pgvector</p>
                        <p className="mt-1">
                          <strong>{conflicts[0].title}</strong> (v
                          {conflicts[0].current_version_number}) has{' '}
                          <strong>{Math.round(conflicts[0].similarity * 100)}%</strong> semantic
                          overlap. Should this upload supersede it?
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={ingesting}
                        onClick={() =>
                          void runIngest({ supersedeDocumentId: conflicts[0].document_id })
                        }
                        className="cg-press rounded-md bg-[#111111] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F3437]"
                      >
                        Supersede &amp; Archive v{conflicts[0].current_version_number}
                      </button>
                      <button
                        type="button"
                        disabled={ingesting}
                        onClick={() => void runIngest({ forceCreateSeparate: true })}
                        className="cg-press rounded-md border border-[#E5E4DF] bg-white px-3 py-1.5 text-xs font-medium text-[#2F3437]"
                      >
                        Keep as Separate
                      </button>
                    </div>
                  </div>
                )}

                {ingestFeedback && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#D5E6D3] bg-[#EDF3EC] p-3 text-xs text-[#2B593F]">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{ingestFeedback}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={ingesting || !title.trim() || (!file && !contentText.trim())}
                  className="cg-press h-9 w-full rounded-md bg-[#111111] text-xs font-medium text-white hover:bg-[#2F3437] disabled:opacity-40"
                >
                  {ingesting ? 'Chunking & Embedding into Neon…' : 'Check & Publish Policy'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-3">
                {docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-lg border border-[#EAEAEA] bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="rounded-full bg-[#F4F3EF] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#57534E] uppercase">
                          {doc.category.replace('_', ' ')}
                        </span>
                        <h3 className="mt-1.5 text-sm font-semibold text-[#111111]">
                          {doc.title}
                        </h3>
                      </div>
                      <span className="font-mono text-[11px] text-[#9B9A97]">
                        rev {doc.revision}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {doc.versions.map((ver) => (
                        <div
                          key={ver.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-[#111111]">
                              v{ver.version_number}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                ver.state === 'published'
                                  ? 'bg-[#EDF3EC] text-[#2B593F]'
                                  : 'bg-[#EFECE6] text-[#787774]'
                              }`}
                            >
                              {ver.state}
                            </span>
                            <span className="text-[#57534E]">{ver.file_name}</span>
                            <span className="text-[#9B9A97]">· {ver.chunk_count} chunks</span>
                            {ver.valid_until && (
                              <span className="text-[#8A5A00]">
                                · expires {new Date(ver.valid_until).toLocaleDateString()}
                              </span>
                            )}
                          </div>

                          {ver.state === 'published' && (
                            <button
                              type="button"
                              onClick={() =>
                                void archiveDocumentVersion(doc.id, ver.id).then(refreshAll)
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-[#787774] hover:text-[#9F2F2D]"
                            >
                              <Archive className="size-3.5" aria-hidden="true" />
                              Archive
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: VISIBILITY & STUDENT REQUESTS */}
          {tab === 'visibility' && overview && (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#EAEAEA] bg-white p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                    <BarChart3 className="size-4 text-[#2B593F]" aria-hidden="true" />
                    Support Demand Signals (Metadata Only)
                  </h2>
                  <p className="mt-1 text-xs text-[#787774]">
                    Aggregated topic demand and policy gaps—no private student transcripts are
                    retained.
                  </p>
                  <div className="mt-4 space-y-2">
                    {overview.topic_signals.length === 0 && (
                      <p className="text-xs text-[#787774]">No student queries recorded yet.</p>
                    )}
                    {overview.topic_signals.map((sig, i) => (
                      <div
                        key={`${sig.topic_label}-${i}`}
                        className="flex items-center justify-between rounded-md border border-[#EAEAEA] bg-[#FBFBFA] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-[#111111]">{sig.topic_label}</span>
                          {sig.category && (
                            <span className="ml-2 rounded-full bg-[#F4F3EF] px-2 py-0.5 text-[10px] font-medium text-[#57534E] uppercase">
                              {sig.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#111111]">
                            {sig.total_queries} {sig.total_queries === 1 ? 'query' : 'queries'}
                          </span>
                          {sig.unanswered_count > 0 && (
                            <span className="rounded-full bg-[#FBF3DB] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A00]">
                              {sig.unanswered_count} gap
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#EAEAEA] bg-white p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111111]">
                    <Inbox className="size-4 text-[#2B593F]" aria-hidden="true" />
                    Routed Requests by Department
                  </h2>
                  <p className="mt-1 text-xs text-[#787774]">
                    Structured student submissions ready for ServiceNow queue sync in production.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {Object.entries(overview.counts_by_department).map(([dept, count]) => (
                      <div
                        key={dept}
                        className="rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-3"
                      >
                        <p className="text-xs text-[#787774]">{dept}</p>
                        <p className="mt-1 font-mono text-2xl font-semibold text-[#111111]">
                          {count}
                        </p>
                      </div>
                    ))}
                    {Object.keys(overview.counts_by_department).length === 0 && (
                      <p className="col-span-2 text-xs text-[#787774]">
                        No specialized requests logged yet.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-semibold tracking-wider text-[#787774] uppercase">
                  Logged Student Specialized Requests
                </h2>
                {overview.requests.map((req) => {
                  const edit = draftEdits[req.id] ?? {
                    status: req.status,
                    resolution: req.resolution ?? '',
                    reply: '',
                  }
                  return (
                    <article
                      key={req.id}
                      className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-[#787774]">
                              {req.display_number}
                            </span>
                            <span className="rounded-full bg-[#F4F3EF] px-2 py-0.5 font-medium text-[#57534E]">
                              {req.department_name}
                            </span>
                            <span className="text-[#787774]">{req.student_name}</span>
                          </div>
                          <h3 className="mt-1 text-base font-semibold text-[#111111]">
                            {req.title}
                          </h3>
                        </div>
                        <span className="text-xs text-[#9B9A97]">
                          {new Date(req.created_at).toLocaleString()}
                        </span>
                      </div>

                      <p className="whitespace-pre-line rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-3 text-xs leading-relaxed text-[#2F3437]">
                        {req.description}
                      </p>

                      <div className="grid gap-3 border-t border-[#EAEAEA] pt-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">
                            Status
                          </label>
                          <select
                            value={edit.status}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({
                                ...prev,
                                [req.id]: { ...edit, status: e.target.value as RequestStatus },
                              }))
                            }
                            className="mt-1 w-full rounded-md border border-[#E5E4DF] bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="submitted">submitted</option>
                            <option value="in_progress">in_progress</option>
                            <option value="waiting_on_student">waiting_on_student</option>
                            <option value="resolved">resolved</option>
                            <option value="closed">closed</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">
                            Public Reply to Student
                          </label>
                          <input
                            type="text"
                            value={edit.reply}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({
                                ...prev,
                                [req.id]: { ...edit, reply: e.target.value },
                              }))
                            }
                            placeholder="Visible in Student My Requests…"
                            className="mt-1 w-full rounded-md border border-[#E5E4DF] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">
                            Resolution Note (if resolving)
                          </label>
                          <div className="mt-1 flex gap-2">
                            <input
                              type="text"
                              value={edit.resolution}
                              onChange={(e) =>
                                setDraftEdits((prev) => ({
                                  ...prev,
                                  [req.id]: { ...edit, resolution: e.target.value },
                                }))
                              }
                              placeholder="e.g., Deferral approved"
                              className="w-full rounded-md border border-[#E5E4DF] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingId === req.id}
                              onClick={() => void handleSaveRequest(req.id, req.status)}
                              className="cg-press shrink-0 rounded-md bg-[#111111] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F3437] disabled:opacity-40"
                            >
                              {savingId === req.id ? 'Saving…' : 'Save'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
