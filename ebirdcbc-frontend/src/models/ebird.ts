// Species.group_number value meaning "do not count this observation"
export const DO_NOT_COUNT_GROUP = -1

export type ChecklistResponse = {
  id: number
  project_id: number
  checklist_id: string
  location_name: string
  location_coords: number[]
  comments: string | null
  track_points: number[][] | null
  datetime: string | null
  num_observers: number | null
  duration_hr: number | null
  distance_km: number | null
}

export type Checklist = ChecklistResponse & {
  species: Species[]
}

export type Species = {
  id: number
  checklist_id: number
  species_code: string
  comments: string | null
  count: number
  group_number: number
  species_name: string
  // null for species missing from the backend's taxonomy file
  taxon_order: number | null
}
