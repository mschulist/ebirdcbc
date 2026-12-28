// localStorage keys
export const TOKEN_KEY = 'token'
export const CURRENT_PROJECT_KEY = 'current_project'

/** Build "path?a=1&b=2" with every value URL-encoded. */
export function withQuery(
  path: string,
  params: Record<string, string | number>
): string {
  const query = new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)])
  )
  return `${path}?${query}`
}

export function getServerRequest(path: string): Promise<Response> {
  return fetch('/api/getServerRequest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: localStorage.getItem(TOKEN_KEY), path }),
  })
}

export function postServerRequest(
  path: string,
  body: unknown = {}
): Promise<Response> {
  return fetch('/api/postServerRequest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: localStorage.getItem(TOKEN_KEY),
      path,
      body,
    }),
  })
}

export function loginRequest(formData: URLSearchParams): Promise<Response> {
  return fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formData.toString(),
  })
}

export function getCurrentUser(): Promise<Response> {
  return getServerRequest('users/me')
}

/** The `detail` message from a FastAPI error response, if there is one. */
export async function errorDetail(response: Response): Promise<string | null> {
  try {
    const data = await response.json()
    return typeof data.detail === 'string' ? data.detail : null
  } catch {
    return null
  }
}
