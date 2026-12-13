const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

export type Category = 'finance' | 'academics' | 'hostel' | 'wellbeing' | 'careers' | 'it_admin'
export type LanguageCode = 'auto' | 'en' | 'hi' | 'hinglish'
export type RequestStatus =
  | 'submitted'
  | 'in_progress'
  | 'waiting_on_student'
  | 'resolved'
  | 'closed'
  | 'cancelled'

export interface DbHealth {
  status: string
  database: string
  pgvector: boolean
  tables: number
}

export interface RepresentativeInfo {
  id: string | null
  full_name: string
  role_title: string
  email: string
  location: string
  office_hours: string
  phone: string
}

export interface ServiceDirectoryItem {
  id: string
  slug: string
  category: Category
  name: string
  description: string
  eligibility: string
  accepts_requests: boolean
  department_id: string
  department_name: string
  representative: RepresentativeInfo
}

export interface Citation {
  id: string
  document_version_id: string
  chunk_id: string
  title: string
  page: number | null
  section: string | null
  excerpt: string
}

export interface NextStep {
  text: string
  citation_ids: string[]
}

export interface ChatAnswer {
  answer_id: string
  outcome: 'answered' | 'insufficient_evidence' | 'conflicting_sources' | 'service_unavailable'
  answer: string
  citations: Citation[]
  next_steps: NextStep[]
  recommended_service_ids: string[]
}

export interface MatchedRepresentative {
  service_id: string
  service_name: string
  category: Category
  department_id: string
  department_name: string
  representative_id: string | null
  full_name: string
  role_title: string
  email: string
  location: string
  office_hours: string
  phone: string
}

export interface EnrichedChatResponse {
  chat: ChatAnswer
  topic_label: string
  primary_category: Category | null
  needs_human_support: boolean
  matched_representatives: MatchedRepresentative[]
}

export interface HistoryMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface EmailDraftResponse {
  service_id: string
  service_name: string
  department_id: string
  department_name: string
  representative: RepresentativeInfo
  subject: string
  email_body: string
  requires_review: true
}

export interface RequestMessageItem {
  id: string
  author_name: string
  body: string
  request_revision: number
  created_at: string
}

export interface RequestTimelineEvent {
  id: string
  kind: string
  from_status: string | null
  to_status: string | null
  request_revision: number
  created_at: string
}

export interface PortalRequestItem {
  id: string
  display_number: string
  service_id: string
  service_name: string
  department_id: string
  department_name: string
  representative: RepresentativeInfo | null
  student_name: string
  title: string
  description: string
  status: RequestStatus
  sensitive: boolean
  resolution: string | null
  revision: number
  created_at: string
  updated_at: string
  messages: RequestMessageItem[]
  events: RequestTimelineEvent[]
}

export interface TopicSignalSummary {
  topic_label: string
  category: string | null
  total_queries: number
  unanswered_count: number
  last_seen: string
}

export interface AdminOverviewResponse {
  requests: PortalRequestItem[]
  counts_by_status: Record<string, number>
  counts_by_department: Record<string, number>
  topic_signals: TopicSignalSummary[]
}

export interface DocumentVersionItem {
  id: string
  version_number: number
  file_name: string
  mime_type: string
  state: string
  chunk_count: number
  valid_from: string
  valid_until: string | null
  published_at: string | null
  created_at: string
}

export interface AdminDocumentItem {
  id: string
  slug: string | null
  title: string
  category: Category
  current_version_id: string | null
  revision: number
  versions: DocumentVersionItem[]
}

export interface ConflictCandidate {
  document_id: string
  title: string
  slug: string | null
  category: string
  current_version_number: number
  similarity: number
}

export interface IngestResponse {
  status: 'published' | 'conflict_detected'
  action: string
  document_id: string | null
  version_id: string | null
  version_number: number | null
  title: string | null
  chunk_count: number
  superseded_version_number: number | null
  conflicts: ConflictCandidate[]
}

function demoHeaders(): Record<string, string> {
  const account = sessionStorage.getItem('campusguide-demo-account')
  return account ? { Authorization: `Bearer demo-${account}` } : {}
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    signal: AbortSignal.timeout(90000),
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...demoHeaders(),
      ...(init?.headers ?? {}),
    },
  })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const err = (await response.json()) as { detail?: string; error?: { message?: string } }
      message = err.detail || err.error?.message || message
    } catch {
      // Ignore invalid JSON error bodies.
    }
    throw new Error(message)
  }
  return (await response.json()) as T
}

export async function checkHealth(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/health/live`, {
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Health check failed')
  const body: unknown = await response.json()
  if (
    typeof body !== 'object' || body === null ||
    !('status' in body) || body.status !== 'ok' ||
    !('service' in body) || body.service !== 'campusguide-api'
  ) throw new Error('Unexpected health response')
}

export async function checkDbHealth(): Promise<DbHealth> {
  const response = await fetch(`${apiBaseUrl}/health/db`, {
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Database health check failed')
  return (await response.json()) as DbHealth
}

export function fetchServices(): Promise<ServiceDirectoryItem[]> {
  return apiJson('/api/v1/portal/services')
}

export function sendChatQuery(
  question: string,
  language: LanguageCode,
  history: HistoryMessage[],
): Promise<EnrichedChatResponse> {
  return apiJson('/api/v1/portal/chat', {
    method: 'POST',
    body: JSON.stringify({ question, language, history }),
  })
}

export function createEmailDraft(payload: {
  manual?: boolean
  summary: string
  service_id?: string | null
  language?: LanguageCode
}): Promise<EmailDraftResponse> {
  return apiJson('/api/v1/portal/request-drafts', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function submitStudentRequest(payload: {
  service_id: string
  title: string
  description: string
}, idempotencyKey: string): Promise<PortalRequestItem> {
  return apiJson('/api/v1/portal/requests', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(payload),
  })
}

export function fetchMyRequests(): Promise<PortalRequestItem[]> {
  return apiJson('/api/v1/portal/requests/me')
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiJson('/api/v1/portal/admin/requests')
}

export function updateAdminRequest(
  requestId: string,
  payload: { expected_revision: number; status: RequestStatus; resolution?: string; reply_message?: string },
): Promise<PortalRequestItem> {
  return apiJson(`/api/v1/portal/admin/requests/${requestId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function fetchAdminDocuments(): Promise<AdminDocumentItem[]> {
  return apiJson('/api/v1/portal/admin/documents')
}

export async function ingestAdminDocument(formData: FormData): Promise<IngestResponse> {
  const response = await fetch(`${apiBaseUrl}/api/v1/portal/admin/documents/ingest`, {
    method: 'POST',
    body: formData,
    headers: demoHeaders(),
    signal: AbortSignal.timeout(120000),
  })
  if (!response.ok) {
    let message = `Upload failed (${response.status})`
    try {
      const err = (await response.json()) as { detail?: string; error?: { message?: string } }
      message = err.detail || err.error?.message || message
    } catch {
      // Ignore invalid JSON error bodies.
    }
    throw new Error(message)
  }
  return (await response.json()) as IngestResponse
}

export function archiveDocumentVersion(
  documentId: string,
  versionId: string,
): Promise<{ status: string }> {
  return apiJson(`/api/v1/portal/admin/documents/${documentId}/versions/${versionId}/archive`, {
    method: 'POST',
  })
}

export function fetchSourceStatus(versionId: string): Promise<{ state: string; current: boolean }> {
  return apiJson(`/api/v1/portal/sources/${versionId}`)
}
