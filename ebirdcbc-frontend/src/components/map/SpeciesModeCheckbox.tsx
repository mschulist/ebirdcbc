type SpeciesModeCheckboxProps = {
  speciesMode: boolean
  toggleSpeciesMode: () => void
}

export function SpeciesModeCheckbox(props: SpeciesModeCheckboxProps) {
  return (
    <label className='label cursor-pointer gap-2'>
      <span className='text-black'>Species Mode</span>
      <input
        type='checkbox'
        className='checkbox checkbox-primary'
        onChange={props.toggleSpeciesMode}
        checked={props.speciesMode}
      />
    </label>
  )
}
