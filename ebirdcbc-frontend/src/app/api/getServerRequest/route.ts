import { NextRequest } from 'next/server'
import { authHeaders, proxyToBackend } from '@/networking/proxy'

export async function POST(request: NextRequest) {
  const { token, path } = await request.json()
  return proxyToBackend(path, {
    method: 'GET',
    headers: authHeaders(token),
  })
}
