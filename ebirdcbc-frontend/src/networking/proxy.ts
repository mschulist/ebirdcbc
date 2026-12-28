// Server-only helper for the /api/* routes that forward requests to the backend.

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:8000'

// Response headers the browser needs from the backend
const FORWARDED_HEADERS = ['content-type', 'content-disposition']

export async function proxyToBackend(
  path: string,
  init: RequestInit
): Promise<Response> {
  let upstream: Response
  try {
    upstream = await fetch(`${SERVER_URL}/${path}`, {
      ...init,
      cache: 'no-store',
    })
  } catch (err) {
    console.error(`Backend request to ${path} failed`, err)
    return Response.json({ detail: 'Backend unreachable' }, { status: 502 })
  }

  // Keep the backend's status code (e.g. 401 for an expired login) instead of
  // collapsing every error into a 500
  const headers = new Headers()
  for (const name of FORWARDED_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  return new Response(upstream.body, { status: upstream.status, headers })
}

export function authHeaders(token: unknown): Record<string, string> {
  return typeof token === 'string' && token
    ? { Authorization: `Bearer ${token}` }
    : {}
}
