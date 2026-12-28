import { getCurrentProject } from '@/components/navigation/ProjectSelector'
import { Checklist, ChecklistResponse, Species } from '@/models/ebird'
import {
  getServerRequest,
  postServerRequest,
  withQuery,
} from './server_requests'

export type ChecklistsAndSpecies = {
  checklists: Checklist[]
  species: Species[]
}

/** All checklists in the current project, each with its observations attached. */
export async function fetchChecklistsAndSpecies(): Promise<ChecklistsAndSpecies> {
  const projectId = getCurrentProject()?.id
  if (!projectId) {
    return { checklists: [], species: [] }
  }

  const response = await getServerRequest(
    withQuery('get_checklists_and_species', { project_id: projectId })
  )
  if (!response.ok) {
    console.error(
      `Failed to fetch checklists and species: HTTP ${response.status}`
    )
    return { checklists: [], species: [] }
  }

  const data: { checklists: ChecklistResponse[]; species: Species[] } =
    await response.json()

  const speciesByChecklist = new Map<number, Species[]>()
  for (const s of data.species) {
    const list = speciesByChecklist.get(s.checklist_id) ?? []
    list.push(s)
    speciesByChecklist.set(s.checklist_id, list)
  }

  return {
    checklists: data.checklists.map((checklist) => ({
      ...checklist,
      species: speciesByChecklist.get(checklist.id) ?? [],
    })),
    species: data.species,
  }
}

export async function updateGroupOfSpecies(species: Species, group: number) {
  const projectId = getCurrentProject()?.id
  if (!projectId) {
    throw new Error('No project selected')
  }
  const res = await postServerRequest(
    withQuery('update_species_group', {
      project_id: projectId,
      species_id: species.id,
      new_group: group,
    })
  )
  if (!res.ok) {
    throw new Error(`Failed to update group of species: HTTP ${res.status}`)
  }
}

/** Move `count` birds of an observation into a new part with its own group. */
export async function splitSpecies(species: Species, count: number) {
  const projectId = getCurrentProject()?.id
  if (!projectId) {
    throw new Error('No project selected')
  }
  const res = await postServerRequest(
    withQuery('split_species', {
      project_id: projectId,
      species_id: species.id,
      count,
    })
  )
  if (!res.ok) {
    throw new Error(`Failed to split species: HTTP ${res.status}`)
  }
}

/** Fold a part back into the observation it was split from. */
export async function mergeSpecies(species: Species) {
  const projectId = getCurrentProject()?.id
  if (!projectId) {
    throw new Error('No project selected')
  }
  const res = await postServerRequest(
    withQuery('merge_species', {
      project_id: projectId,
      species_id: species.id,
    })
  )
  if (!res.ok) {
    throw new Error(`Failed to merge species: HTTP ${res.status}`)
  }
}
