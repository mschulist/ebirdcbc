import { Checklist } from '@/models/ebird'
import { SingleSpecies } from './SingleSpecies'
import { observationsOf } from './parts'

/** "2 hours 15 minutes" */
function formatDuration(hours: number): string {
  const totalMinutes = Math.round(hours * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return [h > 0 && `${h} hours`, m > 0 && `${m} minutes`]
    .filter(Boolean)
    .join(' ')
}

/** Location, time, effort and comments of a checklist. */
export function ChecklistDetails(props: { checklist: Checklist }) {
  const c = props.checklist
  return (
    <div className='flex flex-col gap-1 p-4 items-center'>
      <span className='text-2xl'>{c.location_name}</span>
      {c.datetime && (
        <span className='text-lg'>{new Date(c.datetime).toLocaleString()}</span>
      )}
      {c.distance_km != null && (
        <span className='text-lg'>{c.distance_km} km</span>
      )}
      {c.duration_hr != null && c.duration_hr > 0 && (
        <span className='text-lg'>{formatDuration(c.duration_hr)}</span>
      )}
      {c.num_observers != null && (
        <span className='text-lg'>{c.num_observers} observer(s)</span>
      )}
      {c.comments && (
        <div className='pt-3'>
          <span className='text-green-400'>Comments: </span>
          <span>{c.comments}</span>
        </div>
      )}
    </div>
  )
}

export function ChecklistBox(props: { checklist: Checklist }) {
  return (
    <div className='relative text-foreground w-full rounded-xl p-1 shadow-lg'>
      <ChecklistDetails checklist={props.checklist} />
      {observationsOf(props.checklist.species).map((observation) => (
        <SingleSpecies
          key={observation.speciesCode}
          observation={observation}
        />
      ))}
    </div>
  )
}
