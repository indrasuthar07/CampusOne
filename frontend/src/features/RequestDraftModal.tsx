import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Mail, MapPin, Send, ShieldAlert, X } from 'lucide-react'
import {
  createEmailDraft,
  submitStudentRequest,
  type EmailDraftResponse,
  type LanguageCode,
  type PortalRequestItem,
} from '@/lib/api-client'

interface RequestDraftModalProps {
  open: boolean
  summary: string
  serviceId: string | null
  language: LanguageCode
  onClose: () => void
  onSubmitted: (item: PortalRequestItem) => void
}

export function RequestDraftModal({
  open,
  summary,
  serviceId,
  language,
  onClose,
  onSubmitted,
}: RequestDraftModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const submission = useRef({ key: crypto.randomUUID(), payload: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<EmailDraftResponse | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [manual, setManual] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    createEmailDraft({ summary, service_id: serviceId, language, manual })
      .then((res) => {
        if (cancelled) return
        setError(null)
        setDraft(res)
        setSubject(res.subject)
        setBody(res.email_body)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Unable to generate request draft.')
      })
    return () => {
      cancelled = true
      setDraft(null)
      setError(null)
    }
  }, [open, summary, serviceId, language, manual])

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => previous?.focus()
  }, [open])

  if (!open) return null

  const loading = draft === null && error === null

  async function handleCopy() {
    if (!draft) return
    const text = `To: ${draft.representative.email}\nSubject: ${subject}\n\n${body}`
    try { await navigator.clipboard.writeText(text) } catch {
      setError('Copy failed. Select and copy the subject and message below.')
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function mailtoHref() {
    if (!draft) return '#'
    return `mailto:${encodeURIComponent(draft.representative.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  async function handleSubmit() {
    if (!draft) return
    setSubmitting(true)
    setError(null)
    try {
      const signature = JSON.stringify([draft.service_id, subject.trim(), body.trim()])
      if (submission.current.payload !== signature) {
        submission.current = { key: crypto.randomUUID(), payload: signature }
      }
      const created = await submitStudentRequest({
        service_id: draft.service_id,
        title: subject.trim(),
        description: body.trim(),
      }, submission.current.key)
      onSubmitted(created)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      ref={dialogRef}
      onKeyDown={event => {
        if (event.key === 'Escape' && !submitting) onClose()
        if (event.key !== 'Tab') return
        const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, textarea') ?? [])
        const first = items[0], last = items.at(-1)
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-modal-title"
    >
      <div className="cg-enter max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#EAEAEA] bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EAEAEA] pb-3.5">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-[#2B593F] uppercase">
              Review your request
            </p>
            <h2 id="draft-modal-title" className="font-editorial mt-0.5 text-xl text-[#111111] sm:text-2xl">
              Review your support request
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close draft dialog"
            className="cg-press rounded-md p-1.5 text-[#787774] hover:bg-[#F7F6F3] hover:text-[#111111]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-[#EFE2B8] bg-[#FBF3DB] p-3 text-xs leading-relaxed text-[#6E4900]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>You stay in control.</strong> Saving creates a demo tracking record; it does not send email. Copy or open the draft separately. All contacts are fictional.
          </p>
        </div>

        {serviceId && !manual && <button type="button" className="mt-4 text-sm underline" onClick={() => setManual(true)}>Write it myself without AI</button>}

        {loading && (
          <div className="mt-4 rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-5 text-sm text-[#787774]">
            Drafting structured email and matching department representative…
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-[#F5C6C8] bg-[#FDEBEC] p-3.5 text-xs text-[#9F2F2D]">
            {error}
          </div>
        )}

        {draft && (
          <div className="mt-4 space-y-3.5">
            <div className="rounded-lg border border-[#EAEAEA] bg-[#FBFBFA] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-medium tracking-wider text-[#787774] uppercase">
                    Matched representative
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#111111]">
                    {draft.representative.full_name} · {draft.department_name}
                  </p>
                  <p className="text-xs text-[#787774]">{draft.representative.role_title}</p>
                </div>
                <span className="rounded-full bg-[#EDF3EC] px-2.5 py-1 font-mono text-xs font-medium text-[#2B593F]">
                  {draft.representative.email}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#57534E]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-[#787774]" aria-hidden="true" />
                  {draft.representative.location}
                </span>
                <span>Hours: {draft.representative.office_hours}</span>
              </div>
            </div>

            <div>
              <label htmlFor="draft-subject" className="block text-xs font-medium text-[#2F3437]">
                Email / Request Subject
              </label>
              <input
                id="draft-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={160}
                className="mt-1 w-full rounded-md border border-[#E5E4DF] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="draft-body" className="block text-xs font-medium text-[#2F3437]">
                Message Body (editable)
              </label>
              <textarea
                id="draft-body"
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                className="mt-1 w-full rounded-md border border-[#E5E4DF] bg-white px-3 py-2 text-sm leading-relaxed text-[#2F3437] focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEAEA] pt-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="cg-press inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E4DF] bg-white px-3 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? 'Copied' : 'Copy email'}
                </button>
                <a
                  href={mailtoHref()}
                  className="cg-press inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E5E4DF] bg-white px-3 text-xs font-medium text-[#2F3437] hover:bg-[#F7F6F3]"
                >
                  <Mail className="size-3.5" aria-hidden="true" />
                  Open in Mail app
                </a>
              </div>

              <button
                type="button"
                disabled={submitting || subject.trim().length < 3 || body.trim().length < 5}
                onClick={handleSubmit}
                className="cg-press inline-flex h-9 items-center gap-2 rounded-md bg-[#111111] px-4 text-xs font-medium text-white hover:bg-[#2F3437] disabled:opacity-40"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {submitting ? 'Submitting…' : 'Save & Track Request'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
