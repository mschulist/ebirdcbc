'use client'

import { setProject, useCurrentProject } from '../navigation/ProjectSelector'
import { ProjectInfo } from './ProjectInfo'
import { postServerRequest, withQuery } from '@/networking/server_requests'
import { AddTripReport } from './AddTripReport'
import { useRouter } from 'next/navigation'
import { Project, UpdateProjectRequest } from '@/models/auth'

export function ManageProject() {
  const currentProject = useCurrentProject()

  const router = useRouter()

  async function handleProjectChange(update: UpdateProjectRequest) {
    if (!currentProject) return false
    return (await updateProject(currentProject.id, update)) !== null
  }

  return (
    <div className='h-full flex justify-evenly gap-16 p-16'>
      {currentProject && (
        <ProjectInfo
          key={currentProject.id}
          project={currentProject}
          onProjectChange={handleProjectChange}
        />
      )}
      <div className='divider divider-horizontal h-5/6'></div>
      <AddTripReport />
      <div className='divider divider-horizontal h-5/6'></div>
      <button
        className='btn btn-accent'
        onClick={() => router.push('/create-project')}
      >
        Create new project
      </button>
    </div>
  )
}

async function updateProject(
  projectId: number,
  update: UpdateProjectRequest
): Promise<Project | null> {
  const response = await postServerRequest(
    withQuery('update_project', { project_id: projectId }),
    update
  )
  if (!response.ok) {
    return null
  }
  const project: Project = await response.json()
  setProject(project)
  return project
}
