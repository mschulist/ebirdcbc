'use client'

import { useState } from 'react'
import {
  errorDetail,
  postServerRequest,
  withQuery,
} from '@/networking/server_requests'

export function AddUser(props: { projectId: number }) {
  const [username, setUsername] = useState('')
  const [error, setError] = useState('')
  const [added, setAdded] = useState('')

  async function handleSubmit() {
    setError('')
    setAdded('')
    const response = await postServerRequest(
      withQuery('add_user_to_project', {
        project_id: props.projectId,
        username_to_add: username,
      })
    )
    if (response.ok) {
      setAdded(`Added ${username} to the project`)
      setUsername('')
    } else {
      setError((await errorDetail(response)) || 'Failed to add user')
    }
  }

  return (
    <div className='flex flex-col gap-4 items-center'>
      <div className='text-lg'>Add user to project</div>
      <div>
        <label className='block text-sm font-medium mb-1'>Username</label>
        <input
          type='text'
          placeholder='username'
          className='input w-full'
          onChange={(e) => setUsername(e.target.value)}
          value={username}
        />
      </div>
      <button
        className='btn btn-primary'
        onClick={handleSubmit}
        disabled={!username}
      >
        Add User
      </button>
      {error && <div className='text-red-500'>{error}</div>}
      {added && <div className='text-green-500'>{added}</div>}
    </div>
  )
}
