'use client'

import { Project } from '@/models/auth'
import {
  CURRENT_PROJECT_KEY,
  postServerRequest,
} from '@/networking/server_requests'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

// Fired by setProject so every useCurrentProject() in this tab updates
const PROJECT_CHANGE_EVENT = 'current-project-change'

export function ProjectSelector() {
  const [projects, setProjects] = useState<Project[]>([])
  const currentProject = useCurrentProject()

  const router = useRouter()

  useEffect(() => {
    fetchProjects(router).then(setProjects)
  }, [router])

  return (
    <div className='dropdown'>
      <div tabIndex={0} role='button' className='btn m-1'>
        Current Project: {currentProject?.name}
      </div>
      <ul
        tabIndex={0}
        className='dropdown-content menu bg-base-100 rounded-box z-1 w-52 p-2 shadow-sm'
      >
        {projects.map((project) => (
          <li key={project.id}>
            <a
              onClick={() => {
                setProject(project)
                // Reload so every page refetches for the new project
                window.location.reload()
              }}
            >
              {project.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function getCurrentProject(): Project | null {
  const project = localStorage.getItem(CURRENT_PROJECT_KEY)
  return project ? JSON.parse(project) : null
}

export function setProject(project: Project) {
  localStorage.setItem(CURRENT_PROJECT_KEY, JSON.stringify(project))
  window.dispatchEvent(new Event(PROJECT_CHANGE_EVENT))
}

function subscribeToProject(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(PROJECT_CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(PROJECT_CHANGE_EVENT, onChange)
  }
}

/** The selected project, kept in sync with localStorage. Null during SSR. */
export function useCurrentProject(): Project | null {
  const raw = useSyncExternalStore(
    subscribeToProject,
    () => localStorage.getItem(CURRENT_PROJECT_KEY),
    () => null
  )
  return useMemo(() => (raw ? JSON.parse(raw) : null), [raw])
}

export async function fetchProjects(router: {
  push: (href: string) => void
}): Promise<Project[]> {
  const response = await postServerRequest('my_projects')
  if (response.ok) {
    return response.json()
  }
  router.push('/login')
  return []
}
