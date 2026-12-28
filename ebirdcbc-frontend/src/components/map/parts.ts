import { DO_NOT_COUNT_GROUP, Species } from '@/models/ebird'

/**
 * A species on one checklist. Usually it has one part; the compiler can split
 * it into several (e.g. 2 new birds + 1 also seen on another checklist), each
 * with its own group.
 */
export type Observation = {
  speciesCode: string
  speciesName: string
  count: number
  comments: string | null
  parts: Species[]
}

/** Combine one checklist's species rows into observations, keeping order. */
export function observationsOf(species: Species[]): Observation[] {
  const byCode = new Map<string, Observation>()
  for (const s of species) {
    const existing = byCode.get(s.species_code)
    if (existing) {
      existing.count += s.count
      existing.comments ??= s.comments
      existing.parts.push(s)
    } else {
      byCode.set(s.species_code, {
        speciesCode: s.species_code,
        speciesName: s.species_name,
        count: s.count,
        comments: s.comments,
        parts: [s],
      })
    }
  }
  return [...byCode.values()]
}

/**
 * Same rule as the backend summary: parts of one checklist in the same group
 * add up, the max is taken within each group, and groups are summed.
 * "Do not count" parts are ignored.
 */
export function getTotalForSpecies(
  species: Species[],
  selectedSpecies: string
): number {
  const perChecklistAndGroup = new Map<string, { group: number; n: number }>()
  for (const s of species) {
    if (
      s.species_name !== selectedSpecies ||
      s.group_number === DO_NOT_COUNT_GROUP
    ) {
      continue
    }
    const key = `${s.checklist_id}:${s.group_number}`
    const entry = perChecklistAndGroup.get(key) ?? {
      group: s.group_number,
      n: 0,
    }
    entry.n += s.count
    perChecklistAndGroup.set(key, entry)
  }

  const maxByGroup = new Map<number, number>()
  for (const { group, n } of perChecklistAndGroup.values()) {
    maxByGroup.set(group, Math.max(maxByGroup.get(group) ?? 0, n))
  }

  let total = 0
  for (const n of maxByGroup.values()) {
    total += n
  }
  return total
}
