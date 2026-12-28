import { useState } from 'react'
import { Checklist, Species } from '@/models/ebird'
import { SingleSpecies } from './SingleSpecies'
import { GroupSelector } from './GroupSelector'
import { ChecklistDetails } from './Checklist'
import { observationsOf } from './parts'

type SpeciesPopupModalProps = {
  selectedChecklist: Checklist | null
  setSelectedChecklist: (checklist: Checklist | null) => void
  selectedSpecies: string | undefined
  handleUpdateGroup: (species: Species, newGroup: number) => void
  handleSplit: (species: Species, count: number) => Promise<void>
  handleMerge: (species: Species) => Promise<void>
}

const NUM_GROUPS = 10

export function SpeciesPopupModal(props: SpeciesPopupModalProps) {
  const observation = props.selectedChecklist
    ? observationsOf(props.selectedChecklist.species).find(
        (o) => o.speciesName === props.selectedSpecies
      )
    : undefined
  const isSplit = (observation?.parts.length ?? 0) > 1

  return (
    <dialog
      id='modal'
      className='modal'
      onClose={() => props.setSelectedChecklist(null)}
    >
      <div className='modal-box md:max-w-[75vw] max-w-[90vw] p-1 md:p-6 z-100'>
        {props.selectedChecklist && (
          <div className='flex flex-col gap-3 items-center'>
            <ChecklistDetails checklist={props.selectedChecklist} />
            {observation && (
              <>
                <SingleSpecies observation={observation} />
                {observation.parts.map((part, i) => (
                  <PartRow
                    key={part.id}
                    part={part}
                    label={isSplit ? `Part ${i + 1}` : undefined}
                    canMerge={isSplit}
                    handleUpdateGroup={props.handleUpdateGroup}
                    handleSplit={props.handleSplit}
                    handleMerge={props.handleMerge}
                  />
                ))}
              </>
            )}
          </div>
        )}
      </div>
      <form method='dialog' className='modal-backdrop'>
        <button />
      </form>
    </dialog>
  )
}

type PartRowProps = {
  part: Species
  // Shown only when the observation has more than one part
  label: string | undefined
  canMerge: boolean
  handleUpdateGroup: (species: Species, newGroup: number) => void
  handleSplit: (species: Species, count: number) => Promise<void>
  handleMerge: (species: Species) => Promise<void>
}

/** One part of an observation: its group, and controls to split or merge it. */
function PartRow(props: PartRowProps) {
  const { part } = props
  const [splitCount, setSplitCount] = useState(1)
  const [busy, setBusy] = useState(false)
  const maxSplit = part.count - 1
  const validSplit =
    Number.isInteger(splitCount) && splitCount >= 1 && splitCount <= maxSplit

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='w-full rounded-xl bg-base-200 p-2 flex flex-col items-center gap-1'>
      <span className='text-lg'>
        {props.label && <span className='font-bold'>{props.label}: </span>}
        {part.count} {part.count === 1 ? 'bird' : 'birds'}
      </span>
      <GroupSelector
        maxGroups={NUM_GROUPS}
        species={part}
        handleUpdateGroup={props.handleUpdateGroup}
      />
      <div className='flex flex-row flex-wrap justify-center items-center gap-2 p-1'>
        {maxSplit >= 1 && (
          <form
            className='join'
            onSubmit={(e) => {
              e.preventDefault()
              if (validSplit) {
                run(() => props.handleSplit(part, splitCount))
              }
            }}
            title='Move some of these birds into a new group, e.g. when only some of them were also seen on another checklist'
          >
            <button
              type='submit'
              className='btn btn-sm btn-outline join-item'
              disabled={busy || !validSplit}
            >
              Split off
            </button>
            <input
              type='number'
              className='input input-sm join-item w-20'
              min={1}
              max={maxSplit}
              value={Number.isNaN(splitCount) ? '' : splitCount}
              onChange={(e) => setSplitCount(e.target.valueAsNumber)}
              aria-label='Number of birds to split off'
            />
            <span className='btn btn-sm join-item no-animation pointer-events-none'>
              {splitCount === 1 ? 'bird' : 'birds'}
            </span>
          </form>
        )}
        {props.canMerge && (
          <button
            className='btn btn-sm btn-outline'
            disabled={busy}
            onClick={() => run(() => props.handleMerge(part))}
          >
            Merge back
          </button>
        )}
      </div>
    </div>
  )
}
