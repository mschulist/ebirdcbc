import { Checklist } from '@/models/ebird'
import Link from 'next/link'
import { useState } from 'react'

type SingleChecklistProps = {
  checklist: Checklist
}

export function SingleChecklist(props: SingleChecklistProps) {
  const [confirmRefresh, setConfirmRefresh] = useState(false)

  return (
    <div className='flex gap-2 shadow-lg p-4 rounded-lg bg-base-200 items-center'>
      <Link
        href={`https://ebird.org/checklist/${props.checklist.checklist_id}`}
        target='_blank'
        className='hover:text-blue-500 transition-colors duration-200 whitespace-nowrap'
      >
        Checklist ID: {props.checklist.checklist_id}
      </Link>
      <div className='divider divider-horizontal m-0' />
      <span>{props.checklist.location_name}</span>
      <div className='divider divider-horizontal m-0' />
      {props.checklist.datetime && (
        <div>{new Date(props.checklist.datetime).toLocaleString()}</div>
      )}
      <div className='divider divider-horizontal m-0' />
      {!confirmRefresh && (
        <button
          onClick={() => setConfirmRefresh(true)}
          className='btn btn-outline'
        >
          Refresh Checklist
        </button>
      )}
      {confirmRefresh && (
        <>
          {/* TODO: call the backend's upsert_checklist once it's implemented */}
          <div className='tooltip' data-tip='Coming soon!'>
            <button className='btn btn-success' disabled>
              {"Yes, I'm sure"}
            </button>
          </div>
          <button
            onClick={() => setConfirmRefresh(false)}
            className='btn btn-error'
          >
            Cancel
          </button>
        </>
      )}
    </div>
  )
}
