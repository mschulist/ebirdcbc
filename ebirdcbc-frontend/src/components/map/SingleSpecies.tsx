import { Observation } from './parts'

type SingleSpeciesProps = {
  observation: Observation
}

export function SingleSpecies(props: SingleSpeciesProps) {
  const o = props.observation
  return (
    <div className='relative text-foreground w-full rounded-xl p-2 shadow-lg flex flex-col items-center'>
      <div className='flex flex-row justify-between items-baseline w-full p-2'>
        <span className='text-xl font-bold'>{o.speciesName}</span>
        <span className='text-lg'>
          {o.count}
          {o.parts.length > 1 && (
            <span className='text-sm opacity-70'>
              {' '}
              (split {o.parts.map((p) => p.count).join(' + ')})
            </span>
          )}
        </span>
      </div>
      {o.comments && (
        <div className='p-2 w-full'>
          <span className='text-green-400'>Comments: </span>
          <span>{o.comments}</span>
        </div>
      )}
    </div>
  )
}
