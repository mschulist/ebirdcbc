import { NextRequest } from 'next/server'
import { authHeaders, proxyToBackend } from '@/networking/proxy'

export async function POST(request: NextRequest) {
  const { token, path, body } = await request.json()
  return proxyToBackend(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(body ?? {}),
  })
}
