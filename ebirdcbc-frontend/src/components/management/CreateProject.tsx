'use client'

import { Project } from '@/models/auth'
import { errorDetail, postServerRequest } from '@/networking/server_requests'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { setProject } from '../navigation/ProjectSelector'

export function CreateProject() {
  const [name, setName] = useState('')
  const [ebirdUsername, setEbirdUsername] = useState('')
  const [ebirdPassword, setEbirdPassword] = useState('')
  const [error, setError] = useState('')

  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    try {
      const res = await postServerRequest('add_project', {
        name,
        ebird_username: ebirdUsername,
        ebird_password: ebirdPassword,
      })

      if (res.ok) {
        const project: Project = await res.json()
        setProject(project)
        router.push('/')
      } else {
        setError(
          (await errorDetail(res)) ||
            'An error occurred during project creation'
        )
      }
    } catch (err) {
      setError('An error occurred during project creation')
      console.error(err)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='flex flex-col items-center h-full justify-center gap-3'
    >
      <input
        type='text'
        name='name'
        value={name}
        placeholder='Project Name'
        className='input w-full max-w-xs'
        onChange={(e) => setName(e.target.value)}
        required
      />
      <input
        type='text'
        name='ebirdUsername'
        autoComplete='off'
        value={ebirdUsername}
        placeholder='eBird Username'
        className='input w-full max-w-xs'
        onChange={(e) => setEbirdUsername(e.target.value)}
        required
      />
      <input
        type='password'
        name='ebirdPassword'
        autoComplete='new-password'
        value={ebirdPassword}
        placeholder='eBird Password'
        className='input w-full max-w-xs'
        onChange={(e) => setEbirdPassword(e.target.value)}
        required
      />
      <button
        type='submit'
        className='btn btn-primary'
        disabled={name === '' || ebirdUsername === '' || ebirdPassword === ''}
      >
        Create Project
      </button>
      {error && <p className='text-red-500'>{error}</p>}
    </form>
  )
}
