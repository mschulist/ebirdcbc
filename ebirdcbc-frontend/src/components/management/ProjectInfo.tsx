import { useState } from 'react'
import { Project, UpdateProjectRequest } from '@/models/auth'
import { AddUser } from './AddUser'

type ProjectInfoProps = {
  project: Project
  onProjectChange: (update: UpdateProjectRequest) => Promise<boolean>
}

export function ProjectInfo(props: ProjectInfoProps) {
  const [projectName, setProjectName] = useState(props.project.name)
  const [ebirdUsername, setEbirdUsername] = useState(
    props.project.ebird_username
  )
  // Never pre-filled: the server doesn't send the stored password back
  const [ebirdPassword, setEbirdPassword] = useState('')
  const [success, setSuccess] = useState<boolean | null>(null)

  async function handleSave() {
    const saved = await props.onProjectChange({
      name: projectName,
      ebird_username: ebirdUsername,
      ebird_password: ebirdPassword,
    })
    setSuccess(saved)
    if (saved) {
      setEbirdPassword('')
    }
  }

  return (
    <div className='flex flex-col gap-4 w-1/3'>
      <div>
        <label htmlFor='projectName' className='block text-sm font-medium mb-1'>
          Project Name
        </label>
        <input
          id='projectName'
          type='text'
          placeholder='Project Name'
          className='input w-full'
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
        />
      </div>
      <div>
        <label
          htmlFor='ebirdUsername'
          className='block text-sm font-medium mb-1'
        >
          eBird Username
        </label>
        <input
          id='ebirdUsername'
          type='text'
          autoComplete='off'
          placeholder='eBird Username'
          className='input w-full'
          value={ebirdUsername}
          onChange={(e) => setEbirdUsername(e.target.value)}
        />
      </div>
      <div>
        <label
          htmlFor='ebirdPassword'
          className='block text-sm font-medium mb-1'
        >
          eBird Password
        </label>
        <input
          id='ebirdPassword'
          type='password'
          autoComplete='new-password'
          placeholder='Leave blank to keep the current password'
          className='input w-full'
          value={ebirdPassword}
          onChange={(e) => setEbirdPassword(e.target.value)}
        />
      </div>
      <p className='text-sm text-gray-500 text-wrap'>
        Note: eBird password is encrypted and stored securely. We never display
        the password on the client, so it will not appear above even if you have
        already entered it.
      </p>
      <button onClick={handleSave} className='btn btn-primary'>
        Save
      </button>
      {success !== null && (
        <div
          className={`text-sm ${success ? 'text-green-500' : 'text-red-500'} self-center`}
        >
          {success ? 'Project saved successfully' : 'Failed to save project'}
        </div>
      )}
      <div className='divider divider-vertical' />
      <AddUser projectId={props.project.id} />
    </div>
  )
}
