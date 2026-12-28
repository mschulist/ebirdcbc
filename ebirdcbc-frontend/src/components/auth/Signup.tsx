'use client'

import {
  errorDetail,
  postServerRequest,
  TOKEN_KEY,
} from '@/networking/server_requests'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function Signup() {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    try {
      const res = await postServerRequest('add_user', {
        name,
        username,
        password,
      })

      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(TOKEN_KEY, data.access_token)
        router.push('/')
      } else {
        setError((await errorDetail(res)) || 'Signup failed')
      }
    } catch (err) {
      setError('An error occurred during signup')
      console.error(err)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='flex flex-col items-center justify-center gap-3'
    >
      <input
        type='text'
        name='name'
        autoComplete='name'
        value={name}
        placeholder='Name'
        className='input w-full max-w-xs'
        onChange={(e) => setName(e.target.value)}
        required
      />
      <input
        type='text'
        name='username'
        autoComplete='username'
        value={username}
        placeholder='Username'
        className='input w-full max-w-xs'
        onChange={(e) => setUsername(e.target.value)}
        required
      />
      <input
        type='password'
        name='password'
        autoComplete='new-password'
        value={password}
        placeholder='Password'
        className='input w-full max-w-xs'
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <button
        type='submit'
        className='btn btn-primary'
        disabled={username === '' || password === '' || name === ''}
      >
        Signup
      </button>
      {error && <p className='text-red-500'>{error}</p>}
    </form>
  )
}
