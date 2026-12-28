'use client'

import { DO_NOT_COUNT_GROUP, Species } from '@/models/ebird'

type GroupSelectorProps = {
  species: Species
  maxGroups: number
  handleUpdateGroup: (species: Species, newGroup: number) => void
}

export function GroupSelector(props: GroupSelectorProps) {
  const current = props.species.group_number

  const groups = Array.from({ length: props.maxGroups }, (_, i) => i + 1)
  // Imported checklists start in their own group, which can be 0 or above
  // maxGroups, so always offer the current group
  if (current !== DO_NOT_COUNT_GROUP && !groups.includes(current)) {
    groups.push(current)
    groups.sort((a, b) => a - b)
  }

  // daisyUI theme colors, so the buttons stay readable in light and dark mode
  function buttonClass(group: number) {
    const selectedColor =
      group === DO_NOT_COUNT_GROUP ? 'btn-error' : 'btn-primary'
    return `btn ${current === group ? selectedColor : 'btn-outline'}`
  }

  return (
    <div className='flex flex-row justify-center gap-2 w-full p-2 flex-wrap'>
      {groups.map((group) => (
        <button
          key={group}
          onClick={() => props.handleUpdateGroup(props.species, group)}
          className={buttonClass(group)}
        >
          Group {group}
        </button>
      ))}
      <button
        onClick={() =>
          props.handleUpdateGroup(props.species, DO_NOT_COUNT_GROUP)
        }
        className={buttonClass(DO_NOT_COUNT_GROUP)}
      >
        Do not count
      </button>
    </div>
  )
}
