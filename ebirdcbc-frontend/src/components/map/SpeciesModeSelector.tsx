import { SpeciesSelector } from './SpeciesSelector'

type SpeciesSelectorWithLabelProps = {
  selectedSpecies: string
  setSelectedSpecies: (species: string) => void
  // In taxonomic order
  uniqueSpecies: string[]
  totalForCurrentSpecies: number
}

export function SpeciesSelectorWithLabel(props: SpeciesSelectorWithLabelProps) {
  const { uniqueSpecies } = props

  function step(offset: number) {
    const currentIndex = uniqueSpecies.indexOf(props.selectedSpecies)
    const nextIndex =
      (currentIndex + offset + uniqueSpecies.length) % uniqueSpecies.length
    props.setSelectedSpecies(uniqueSpecies[nextIndex])
  }

  return (
    <div className='flex flex-col space-y-2'>
      <div className='flex items-center space-x-2'>
        <SpeciesSelector
          selectedSpecies={props.selectedSpecies}
          setSelectedSpecies={props.setSelectedSpecies}
          uniqueSpecies={uniqueSpecies}
        />
        <button
          onClick={() => step(-1)}
          className='btn btn-primary hover:bg-green-400'
        >
          Previous Species
        </button>
        <button
          onClick={() => step(1)}
          className='btn btn-primary hover:bg-green-400'
        >
          Next Species
        </button>
        <span className='text-black text-lg'>
          Selected Species: {props.selectedSpecies}
        </span>
        <span className='text-black text-lg'>
          ({props.totalForCurrentSpecies})
        </span>
      </div>
    </div>
  )
}
