import { NextRequest } from 'next/server'
import { proxyToBackend } from '@/networking/proxy'

export async function POST(request: NextRequest) {
  return proxyToBackend('token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: await request.text(),
  })
}
