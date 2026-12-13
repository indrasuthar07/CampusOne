import type { components } from '@/types/api.generated'
import type { Account } from '@/demo-session'

export type RequestDetail = components['schemas']['RequestDetail']
export type RequestSummary = components['schemas']['RequestSummary']
export type Message = components['schemas']['StaffMessage']
export type Event = components['schemas']['PublicEvent']
export type Status = RequestDetail['status']
type Page<T> = { items: T[]; has_more: boolean; offset: number; limit: number }
const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

export const departments = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Finance Office' },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Academic Office' },
  { id: '10000000-0000-4000-8000-000000000003', name: 'Hostel Office' },
]
export const serviceIds: Record<string, string> = {
  'financial-assistance': '20000000-0000-4000-8000-000000000001',
  'academic-support': '20000000-0000-4000-8000-000000000002',
  'hostel-support': '20000000-0000-4000-8000-000000000003',
}
export function label(value: string) { return value.replaceAll('_', ' ') }

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export async function requestApi<T>(account: Account, path: string, method = 'GET', body?: unknown, key?: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${base}/api/v1${path}`, {
      method, cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer demo-${account}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch { throw new RequestError(0, 'The API could not be reached. Check the local backend and try again.') }
  if (!response.ok) {
    const messages: Record<number, string> = {
      401: 'Choose a demo account to continue.', 403: 'This account cannot perform that action.',
      404: 'This request is unavailable to this account, or the demo API is disabled.',
      409: 'This request changed or the action is no longer allowed. Refresh and review it before retrying.',
      422: 'Check the required fields and selected service.', 503: 'The demo database is unavailable. Start it and try again.',
    }
    throw new RequestError(response.status, messages[response.status] ?? 'The request could not be completed. Try again.')
  }
  return response.json() as Promise<T>
}

export async function allPages<T>(account: Account, path: string): Promise<T[]> {
  const items: T[] = []
  for (let offset = 0; offset <= 10000; offset += 100) {
    const page = await requestApi<Page<T>>(account, `${path}?limit=100&offset=${offset}`)
    items.push(...page.items)
    if (!page.has_more) return items
  }
  throw new Error('This timeline is too large to display. Please contact the demo maintainer.')
}

export function listRequests(account: Account, staff: boolean, status: string, offset: number) {
  return requestApi<Page<RequestSummary>>(account, `${staff ? '/staff/requests' : '/requests/me'}?limit=20&offset=${offset}${status ? `&status=${status}` : ''}`)
}
