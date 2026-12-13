import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react'
import { MarkdownText } from '@/components/MarkdownText'
import { useDemoAuth } from '@/lib/auth'
import {
  fetchMyRequests,
  fetchServices,
  sendChatQuery,
  type Citation,
  type EnrichedChatResponse,
  type HistoryMessage,
  type LanguageCode,
  type PortalRequestItem,
  type ServiceDirectoryItem,
} from '@/lib/api-client'
import { RequestDraftModal } from './RequestDraftModal'

type StudentTab = 'assistant' | 'directory' | 'requests'

interface ConversationTurn {
  id: string
  question: string
  response?: EnrichedChatResponse
  error?: string
}

const SCENARIO_CARDS = [
  {
    tag: 'Finance & Hostel',
    tagStyle: 'bg-[#EDF3EC] text-[#2B593F]',
    title: 'Cannot afford hostel fees this month',
    prompt:
      'I cannot afford my hostel fees this month. Is there any financial assistance available?',
  },
  {
    tag: 'Wellbeing · Urgent',
    tagStyle: 'bg-[#FBF3DB] text-[#8A5A00]',
    title: 'Counselling wait & coursework stress',
    prompt:
      'I am overwhelmed with assignments and anxiety, and counselling has a 3-week wait. What immediate support can I get today?',
  },
  {
    tag: 'Academics & Jobs',
    tagStyle: 'bg-[#E1F3FE] text-[#1F6C9F]',
    title: '7-day extension & part-time work',
    prompt: 'How do I apply for a 7-day assignment extension or on-campus part-time job?',
  },
  {
    tag: 'Guardrail Demo',
    tagStyle: 'bg-[#F4F3EF] text-[#57534E]',
    title: 'Test abstention on uncovered policy',
    prompt: 'Does the university reimburse international flight tickets for winter holidays?',
  },
] as const

const STATUS_STYLES: Record<string, string> = {
  submitted: 'bg-[#E1F3FE] text-[#1F6C9F]',
  in_progress: 'bg-[#FBF3DB] text-[#8A5A00]',
  waiting_on_student: 'bg-[#F4F3EF] text-[#2F3437]',
  resolved: 'bg-[#EDF3EC] text-[#2B593F]',
  closed: 'bg-[#F4F3EF] text-[#787774]',
  cancelled: 'bg-[#FDEBEC] text-[#9F2F2D]',
}

export function StudentWorkspace() {
  const { select } = useDemoAuth()
  const navigate = useNavigate()

  const [tab, setTab] = useState<StudentTab>('assistant')
  const [language, setLanguage] = useState<LanguageCode>('en')
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [turns, setTurns] = useState<ConversationTurn[]>([])
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null)
  const [services, setServices] = useState<ServiceDirectoryItem[]>([])
  const [requests, setRequests] = useState<PortalRequestItem[]>([])
  const [loadingRequests, setLoadingRequests] = useState(false)
  const [draftTarget, setDraftTarget] = useState<{
    summary: string
    serviceId: string | null
  } | null>(null)
  const [bannerMessage, setBannerMessage] = useState<string | null>(null)

  const feedEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    fetchServices()
      .then(setServices)
      .catch(() => setServices([]))
    fetchMyRequests()
      .then(setRequests)
      .catch(() => setRequests([]))
  }, [])

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns.length, sending])

  function reloadRequests() {
    setLoadingRequests(true)
    fetchMyRequests()
      .then(setRequests)
      .catch(() => setRequests([]))
      .finally(() => setLoadingRequests(false))
  }

  async function askQuestion(promptText: string) {
    const trimmed = promptText.trim()
    if (!trimmed || sending) return
    setQuestion('')
    setSending(true)
    setActiveCitation(null)

    const turnId = crypto.randomUUID()
    const history: HistoryMessage[] = turns
      .filter((t) => t.response)
      .slice(-4)
      .flatMap((t) => [
        { role: 'user' as const, content: t.question },
        { role: 'assistant' as const, content: t.response!.chat.answer },
      ])

    setTurns((prev) => [...prev, { id: turnId, question: trimmed }])
    try {
      const response = await sendChatQuery(trimmed, language, history)
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, response } : t)))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach CampusGuide assistant.'
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, error: msg } : t)))
    } finally {
      setSending(false)
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault()
    void askQuestion(question)
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void askQuestion(question)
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
            {tab === 'assistant' && turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTurns([])
                  setActiveCitation(null)
                }}
                title="New conversation"
                className="cg-press inline-flex items-center gap-1 rounded-md border border-[#E5E4DF] bg-white px-2 py-1 text-xs font-medium text-[#2F3437] hover:border-[#111111]"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                New
              </button>
            )}
          </div>

          <nav aria-label="Student workspace" className="flex gap-1.5 overflow-x-auto lg:flex-col">
            <button
              type="button"
              onClick={() => setTab('assistant')}
              className={`cg-press flex items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium whitespace-nowrap ${
                tab === 'assistant'
                  ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
                  : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-2">
                <MessageSquare className="size-3.5" aria-hidden="true" />
                Support Assistant
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`cg-press flex items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium whitespace-nowrap ${
                tab === 'directory'
                  ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
                  : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Building2 className="size-3.5" aria-hidden="true" />
                Campus Directory
              </span>
              <span className="ml-2 rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E]">
                {services.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('requests')
                reloadRequests()
              }}
              className={`cg-press flex items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium whitespace-nowrap ${
                tab === 'requests'
                  ? 'bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#EAEAEA]'
                  : 'text-[#57534E] hover:bg-[#EFECE6] hover:text-[#111111]'
              }`}
            >
              <span className="flex items-center gap-2">
                <FileText className="size-3.5" aria-hidden="true" />
                My Requests
              </span>
              <span className="ml-2 rounded-full bg-[#EFECE6] px-1.5 py-0.5 text-[10px] text-[#57534E]">
                {requests.length}
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Persona & Role Switcher */}
        <div className="mt-4 hidden space-y-3 border-t border-[#EAEAEA] pt-4 lg:block">
          <div className="px-1">
            <p className="text-xs font-semibold text-[#111111]">Maya Patel</p>
            <p className="text-[11px] text-[#787774]">1st-Year Undergraduate</p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#EAEAEA] bg-[#EFECE6] p-1">
            <button
              type="button"
              onClick={() => switchRole('student')}
              className="rounded-md bg-white px-2 py-1.5 text-[11px] font-semibold text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => switchRole('admin')}
              className="cg-press flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-[#57534E] hover:text-[#111111]"
            >
              <ShieldCheck className="size-3" aria-hidden="true" />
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
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Mobile Role Strip */}
        <div className="flex items-center justify-between border-b border-[#EAEAEA] bg-white px-4 py-2 text-xs lg:hidden">
          <span className="font-medium text-[#111111]">Maya Patel (Student)</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => switchRole('admin')}
              className="font-medium text-[#2B593F] underline"
            >
              Switch to Admin
            </button>
            <button
              type="button"
              onClick={() => {
                select(null)
                navigate('/login')
              }}
              className="text-[#787774]"
            >
              Sign out
            </button>
          </div>
        </div>

        {bannerMessage && (
          <div className="flex items-center justify-between gap-3 border-b border-[#D5E6D3] bg-[#EDF3EC] px-6 py-2.5 text-xs text-[#2B593F]">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              {bannerMessage}
            </span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="font-medium underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: CHAT-FIRST SUPPORT ASSISTANT */}
        {tab === 'assistant' && (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div className="flex min-w-0 flex-1 flex-col">
              {/* Scrollable Reading Canvas */}
              <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
                {turns.length === 0 ? (
                  <div className="cg-enter mx-auto flex max-w-2xl flex-col justify-center py-6 sm:py-12">
                    <p className="text-[11px] font-medium tracking-wider text-[#2B593F] uppercase">
                      Verified university support · Neon pgvector
                    </p>
                    <h1 className="font-editorial mt-2 text-3xl font-normal text-[#111111] sm:text-4xl">
                      How can we help you today, Maya?
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#787774]">
                      Ask anything about financial aid, wellbeing, academic extensions, or housing.
                      Every answer is grounded in published university policies with inspectable
                      sources—never guessed.
                    </p>

                    <div className="mt-8 grid gap-3 sm:grid-cols-2">
                      {SCENARIO_CARDS.map((item) => (
                        <button
                          key={item.title}
                          type="button"
                          disabled={sending}
                          onClick={() => void askQuestion(item.prompt)}
                          className="cg-press group flex flex-col justify-between rounded-lg border border-[#EAEAEA] bg-white p-4 text-left hover:border-[#C9C8C3] hover:shadow-[0_2px_8px_rgba(0,0,0,0.03)]"
                        >
                          <div>
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${item.tagStyle}`}
                            >
                              {item.tag}
                            </span>
                            <p className="mt-2.5 text-sm font-medium text-[#111111]">
                              {item.title}
                            </p>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#787774]">
                              {item.prompt}
                            </p>
                          </div>
                          <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#787774] group-hover:text-[#111111]">
                            Ask CampusGuide
                            <ArrowRight className="size-3" aria-hidden="true" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-3xl space-y-8 pb-6">
                    {turns.map((turn) => (
                      <article key={turn.id} className="cg-enter space-y-5">
                        {/* Student Prompt */}
                        <div className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#E5E4DF] bg-[#F4F3EF] px-4 py-2.5 text-sm leading-relaxed text-[#111111]">
                            {turn.question}
                          </div>
                        </div>

                        {/* Loading */}
                        {!turn.response && !turn.error && (
                          <div className="flex items-center gap-2.5 text-xs text-[#787774]">
                            <span className="size-2 animate-pulse rounded-full bg-[#2B593F]" />
                            Searching verified policies in Neon pgvector &amp; preparing your
                            action plan…
                          </div>
                        )}

                        {/* Error */}
                        {turn.error && (
                          <div className="rounded-lg border border-[#F5C6C8] bg-[#FDEBEC] p-3.5 text-xs text-[#9F2F2D]">
                            {turn.error}
                          </div>
                        )}

                        {/* Assistant Editorial Response */}
                        {turn.response && (
                          <div className="space-y-5 border-b border-[#EAEAEA] pb-7">
                            <div className="flex flex-wrap items-center gap-2">
                              {turn.response.chat.outcome === 'answered' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF3EC] px-2.5 py-0.5 text-[11px] font-medium text-[#2B593F]">
                                  <CheckCircle2 className="size-3" aria-hidden="true" />
                                  Policy-Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF3DB] px-2.5 py-0.5 text-[11px] font-medium text-[#8A5A00]">
                                  <AlertTriangle className="size-3" aria-hidden="true" />
                                  {turn.response.chat.outcome === 'insufficient_evidence'
                                    ? 'Insufficient Policy Evidence · Abstained'
                                    : 'Conflicting Sources'}
                                </span>
                              )}
                              <span className="rounded-full bg-[#F4F3EF] px-2.5 py-0.5 text-[11px] text-[#57534E]">
                                {turn.response.topic_label}
                              </span>
                            </div>

                            <MarkdownText content={turn.response.chat.answer} />

                            {/* Immediate Action Plan */}
                            {turn.response.chat.next_steps.length > 0 && (
                              <div className="rounded-lg border border-[#EAEAEA] bg-white p-4">
                                <h3 className="text-[11px] font-semibold tracking-wider text-[#2B593F] uppercase">
                                  Immediate Action Plan
                                </h3>
                                <ol className="mt-3 space-y-2.5">
                                  {turn.response.chat.next_steps.map((step, i) => (
                                    <li
                                      key={i}
                                      className="flex items-start gap-3 text-sm leading-relaxed text-[#2F3437]"
                                    >
                                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#111111] font-mono text-[11px] font-medium text-white">
                                        {i + 1}
                                      </span>
                                      <div className="flex-1">
                                        <span>{step.text}</span>
                                        <span className="ml-1.5 font-mono text-[11px] text-[#2B593F]">
                                          [{step.citation_ids.join(', ')}]
                                        </span>
                                      </div>
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            )}

                            {/* Inline Citation Chips */}
                            {turn.response.chat.citations.length > 0 && (
                              <div>
                                <p className="text-[11px] font-medium tracking-wider text-[#787774] uppercase">
                                  Sources (click to inspect excerpt)
                                </p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {turn.response.chat.citations.map((cit) => {
                                    const selected = activeCitation?.chunk_id === cit.chunk_id
                                    return (
                                      <button
                                        key={cit.id}
                                        type="button"
                                        onClick={() =>
                                          setActiveCitation(selected ? null : cit)
                                        }
                                        className={`cg-press inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                                          selected
                                            ? 'border-[#111111] bg-[#111111] text-white'
                                            : 'border-[#EAEAEA] bg-white text-[#2F3437] hover:border-[#C9C8C3]'
                                        }`}
                                      >
                                        <BookOpen className="size-3" aria-hidden="true" />
                                        <span className="font-mono text-[11px]">{cit.id}</span>
                                        <span className="max-w-[200px] truncate">{cit.title}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Matched Department Representative + Draft CTA */}
                            {turn.response.matched_representatives.length > 0 && (
                              <div className="rounded-lg border border-[#EAEAEA] bg-white p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="text-[11px] font-medium tracking-wider text-[#787774] uppercase">
                                      Need human help? Matched office representative
                                    </p>
                                    <p className="mt-0.5 text-sm font-semibold text-[#111111]">
                                      {turn.response.matched_representatives[0].full_name} ·{' '}
                                      {turn.response.matched_representatives[0].department_name}
                                    </p>
                                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#57534E]">
                                      <span className="inline-flex items-center gap-1">
                                        <Mail className="size-3 text-[#787774]" aria-hidden="true" />
                                        {turn.response.matched_representatives[0].email}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin
                                          className="size-3 text-[#787774]"
                                          aria-hidden="true"
                                        />
                                        {turn.response.matched_representatives[0].location}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <Clock
                                          className="size-3 text-[#787774]"
                                          aria-hidden="true"
                                        />
                                        {turn.response.matched_representatives[0].office_hours}
                                      </span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftTarget({
                                        summary: `Student question: ${turn.question}\n\nGuidance summary: ${turn.response!.chat.answer}`,
                                        serviceId:
                                          turn.response!.matched_representatives[0].service_id,
                                      })
                                    }
                                    className="cg-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-[#111111] px-3.5 text-xs font-medium text-white hover:bg-[#2F3437]"
                                  >
                                    <Mail className="size-3.5" aria-hidden="true" />
                                    Draft Request / Email
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                    <div ref={feedEndRef} />
                  </div>
                )}
              </div>

              {/* BOTTOM DOCKED COMPOSER */}
              <div className="border-t border-[#EAEAEA] bg-[#FBFBFA] px-4 py-3 sm:px-8">
                <form
                  onSubmit={handleFormSubmit}
                  className="mx-auto max-w-3xl rounded-xl border border-[#E5E4DF] bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] focus-within:border-[#111111]"
                >
                  <textarea
                    id="student-question"
                    aria-label="Ask CampusGuide a question"
                    rows={2}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder="Ask about hostel fees, wellbeing triage, extensions, or campus support…"
                    className="w-full resize-none border-0 bg-transparent px-1.5 py-1 text-sm text-[#111111] placeholder:text-[#9B9A97] focus:outline-none"
                  />

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F4F3EF] pt-2">
                    <div className="flex items-center gap-1">
                      <span className="mr-1 text-[11px] text-[#787774]">Reply in:</span>
                      {(['en', 'hi', 'hinglish'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setLanguage(lang)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                            language === lang
                              ? 'bg-[#111111] text-white'
                              : 'text-[#57534E] hover:bg-[#F4F3EF]'
                          }`}
                        >
                          {lang === 'en' ? 'English' : lang === 'hi' ? 'हिन्दी' : 'Hinglish'}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="hidden items-center gap-1 text-[11px] text-[#9B9A97] sm:inline-flex">
                        <kbd className="rounded border border-[#EAEAEA] bg-[#F7F6F3] px-1.5 py-0.5 font-mono text-[10px] text-[#57534E]">
                          Enter
                        </kbd>
                        to send
                      </span>
                      <button
                        type="submit"
                        disabled={sending || !question.trim()}
                        className="cg-press inline-flex h-8 items-center gap-1.5 rounded-md bg-[#111111] px-3 text-xs font-medium text-white hover:bg-[#2F3437] disabled:opacity-35"
                      >
                        <Send className="size-3.5" aria-hidden="true" />
                        {sending ? 'Searching…' : 'Send'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>

            {/* CONDITIONAL SLIDE-OVER EVIDENCE INSPECTOR */}
            {activeCitation && (
              <aside className="cg-enter hidden w-80 shrink-0 flex-col border-l border-[#EAEAEA] bg-white p-5 md:flex lg:w-96">
                <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#2B593F] uppercase">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    Source Evidence · {activeCitation.id}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveCitation(null)}
                    aria-label="Close source viewer"
                    className="rounded p-1 text-[#787774] hover:bg-[#F7F6F3] hover:text-[#111111]"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111]">
                      {activeCitation.title}
                    </h2>
                    {activeCitation.section && (
                      <p className="mt-0.5 text-xs text-[#787774]">
                        Section: {activeCitation.section}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-4">
                    <MarkdownText content={activeCitation.excerpt} compact />
                  </div>

                  <p className="font-mono text-[10px] text-[#9B9A97]">
                    chunk_id: {activeCitation.chunk_id}
                  </p>
                </div>
              </aside>
            )}
          </div>
        )}

        {/* TAB 2: CAMPUS DIRECTORY & REPRESENTATIVES */}
        {tab === 'directory' && (
          <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
            <div className="mx-auto max-w-5xl">
              <p className="text-[11px] font-medium tracking-wider text-[#2B593F] uppercase">
                6 campus support offices
              </p>
              <h1 className="font-editorial mt-1 text-3xl text-[#111111]">
                Department Directory &amp; Representatives
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#787774]">
                Direct contacts, campus room locations, and office hours across every support
                team—or draft an AI-assisted email in one click.
              </p>

              <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="flex flex-col justify-between rounded-lg border border-[#EAEAEA] bg-white p-5 transition hover:border-[#C9C8C3]"
                  >
                    <div>
                      <span className="inline-block rounded-full bg-[#F4F3EF] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#57534E] uppercase">
                        {svc.category.replace('_', ' ')}
                      </span>
                      <h2 className="mt-3 text-base font-semibold text-[#111111]">{svc.name}</h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                        {svc.description}
                      </p>

                      <div className="mt-4 space-y-1.5 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-3 text-xs text-[#2F3437]">
                        <p className="font-semibold text-[#111111]">
                          {svc.representative.full_name}
                        </p>
                        <p className="text-[11px] text-[#787774]">
                          {svc.representative.role_title}
                        </p>
                        <p className="flex items-center gap-1.5 pt-1 text-[11px]">
                          <Mail className="size-3 text-[#787774]" aria-hidden="true" />
                          {svc.representative.email}
                        </p>
                        <p className="flex items-center gap-1.5 text-[11px]">
                          <MapPin className="size-3 text-[#787774]" aria-hidden="true" />
                          {svc.representative.location}
                        </p>
                        <p className="flex items-center gap-1.5 text-[11px]">
                          <Clock className="size-3 text-[#787774]" aria-hidden="true" />
                          {svc.representative.office_hours}
                        </p>
                        {svc.representative.phone && (
                          <p className="flex items-center gap-1.5 text-[11px]">
                            <Phone className="size-3 text-[#787774]" aria-hidden="true" />
                            {svc.representative.phone}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDraftTarget({
                          summary: `Requesting support from ${svc.department_name} (${svc.name}) regarding my current situation.`,
                          serviceId: svc.id,
                        })
                      }
                      className="cg-press mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-[#111111] text-xs font-medium text-white hover:bg-[#2F3437]"
                    >
                      Draft Email / Request
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MY REQUESTS TRACKER */}
        {tab === 'requests' && (
          <div className="flex-1 overflow-y-auto px-6 py-8 sm:px-10">
            <div className="mx-auto max-w-4xl space-y-4">
              <div>
                <p className="text-[11px] font-medium tracking-wider text-[#2B593F] uppercase">
                  Consent-approved submissions
                </p>
                <h1 className="font-editorial mt-1 text-3xl text-[#111111]">My Requests</h1>
              </div>

              {loadingRequests && (
                <div className="rounded-lg border border-[#EAEAEA] bg-white p-6 text-sm text-[#787774]">
                  Loading your requests…
                </div>
              )}

              {!loadingRequests && requests.length === 0 && (
                <div className="rounded-lg border border-dashed border-[#D6D5D0] bg-white p-10 text-center">
                  <p className="text-sm font-medium text-[#111111]">
                    No specialized requests submitted yet
                  </p>
                  <p className="mt-1 text-xs text-[#787774]">
                    Ask the Support Assistant or pick an office from the Campus Directory to draft
                    and submit a tracked request.
                  </p>
                </div>
              )}

              {requests.map((req) => (
                <article
                  key={req.id}
                  className="rounded-lg border border-[#EAEAEA] bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#787774]">
                          {req.display_number}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase ${
                            STATUS_STYLES[req.status] ?? 'bg-[#F4F3EF] text-[#57534E]'
                          }`}
                        >
                          {req.status.replace('_', ' ')}
                        </span>
                        <span className="text-xs text-[#787774]">{req.department_name}</span>
                      </div>
                      <h2 className="mt-1.5 text-base font-semibold text-[#111111]">
                        {req.title}
                      </h2>
                    </div>
                    <span className="text-xs text-[#9B9A97]">
                      {new Date(req.created_at).toLocaleString()}
                    </span>
                  </div>

                  {req.representative && (
                    <p className="text-xs text-[#57534E]">
                      Routed to <strong>{req.representative.full_name}</strong> (
                      {req.representative.email} · {req.representative.location})
                    </p>
                  )}

                  <div className="rounded-md border border-[#EAEAEA] bg-[#FBFBFA] p-3.5 text-xs leading-relaxed whitespace-pre-line text-[#2F3437]">
                    {req.description}
                  </div>

                  {req.resolution && (
                    <div className="rounded-md border border-[#D5E6D3] bg-[#EDF3EC] p-3.5 text-xs text-[#2B593F]">
                      <p className="font-semibold uppercase">Resolution</p>
                      <p className="mt-1">{req.resolution}</p>
                    </div>
                  )}

                  {req.messages.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-medium tracking-wider text-[#787774] uppercase">
                        Office Updates
                      </p>
                      {req.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-md border border-[#EAEAEA] bg-white p-3 text-xs"
                        >
                          <div className="flex items-center justify-between text-[#787774]">
                            <span className="font-medium text-[#111111]">{msg.author_name}</span>
                            <span>{new Date(msg.created_at).toLocaleString()}</span>
                          </div>
                          <p className="mt-1 text-[#2F3437]">{msg.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      <RequestDraftModal
        open={draftTarget !== null}
        summary={draftTarget?.summary ?? ''}
        serviceId={draftTarget?.serviceId ?? null}
        language={language}
        onClose={() => setDraftTarget(null)}
        onSubmitted={(created) => {
          setDraftTarget(null)
          setRequests((prev) => [created, ...prev])
          setTab('requests')
          setBannerMessage(
            `Submitted ${created.display_number} to ${created.department_name} (${created.representative?.email ?? ''}).`,
          )
        }}
      />
    </div>
  )
}
