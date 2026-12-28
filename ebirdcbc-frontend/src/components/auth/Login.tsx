'use client'

import { loginRequest, TOKEN_KEY } from '@/networking/server_requests'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      const res = await loginRequest(
        new URLSearchParams({ username, password })
      )
      const data = await res.json()

      if (res.ok) {
        localStorage.setItem(TOKEN_KEY, data.access_token)
        router.push('/')
      } else {
        setError(data.detail || 'Invalid credentials')
      }
    } catch (err) {
      setError('An error occurred during login')
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='flex flex-col items-center justify-center gap-3'
    >
      <input
        type='text'
        name='username'
        autoComplete='username'
        value={username}
        placeholder='Username'
        className='input w-full max-w-xs'
        onChange={(e) => setUsername(e.target.value)}
        disabled={isLoading}
        required
      />
      <input
        type='password'
        name='password'
        autoComplete='current-password'
        value={password}
        placeholder='Password'
        className='input w-full max-w-xs'
        onChange={(e) => setPassword(e.target.value)}
        disabled={isLoading}
        required
      />
      <button type='submit' className='btn btn-primary' disabled={isLoading}>
        {isLoading ? (
          <span className='loading loading-dots loading-lg'></span>
        ) : (
          'Login'
        )}
      </button>
      {error && <p className='text-red-500'>{error}</p>}
    </form>
  )
}
