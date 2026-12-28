'use client'

import { Checklist } from '@/models/ebird'
import { useState, useEffect } from 'react'
import { fetchChecklistsAndSpecies } from '@/networking/checklists'
import { SingleChecklist } from './SingleChecklist'

export function Checklists() {
  const [checklists, setChecklists] = useState<Checklist[] | null>(null)

  useEffect(() => {
    fetchChecklistsAndSpecies().then((data) => setChecklists(data.checklists))
  }, [])

  if (checklists === null) {
    return (
      <div className='flex h-full justify-center items-center'>
        <span className='loading loading-dots loading-lg'></span>
      </div>
    )
  }

  return (
    <div className='h-5/6 overflow-auto flex'>
      <div className='flex flex-col gap-2 mx-32 p-4 h-full'>
        {checklists.map((checklist) => (
          <SingleChecklist key={checklist.checklist_id} checklist={checklist} />
        ))}
      </div>
    </div>
  )
}
