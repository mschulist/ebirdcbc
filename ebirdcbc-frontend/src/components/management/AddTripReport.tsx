import { useState } from 'react'
import { getCurrentProject } from '../navigation/ProjectSelector'
import { postServerRequest, withQuery } from '@/networking/server_requests'
import { useRouter } from 'next/navigation'

export function AddTripReport() {
  const [tripReport, setTripReport] = useState<string>('')
  const [status, setStatus] = useState<string | null>(null)

  const router = useRouter()

  return (
    <div className='flex flex-col w-1/3 items-center gap-3'>
      <h1 className='text-2xl font-semibold'>Add Trip Report</h1>
      <p className='text-sm text-gray-500'>
        Adds every checklist from the trip report to the project. If a checklist
        from the trip report already exists in the project, it will be skipped.
      </p>

      <p className='text-sm text-red-500'>
        Warning: if the eBird username and password are incorrect, this is
        undefined behavior and the tracks may not appear on the checklists. We
        need to sign in under the owner of the checklist to get the tracks.
      </p>

      <input
        type='text'
        placeholder='Trip report number or link'
        className='input w-full'
        value={tripReport}
        onChange={(e) => setTripReport(e.target.value)}
      />
      <button
        className='btn btn-primary'
        disabled={tripReport.trim() === ''}
        onClick={() => addTripReport(tripReport).then(setStatus)}
      >
        Add Trip Report
      </button>
      {status !== null && (
        <p className='text-sm text-center text-secondary'>{status}</p>
      )}
      <button
        onClick={() => router.push('/manage-project/checklists')}
        className='btn btn-secondary'
      >
        View checklists in more detail
      </button>
    </div>
  )
}

/** Accepts "123456" or a link like "https://ebird.org/tripreport/123456". */
export function parseTripReportId(input: string): string | null {
  const trimmed = input.trim()
  if (/^\d+$/.test(trimmed)) {
    return trimmed
  }
  return trimmed.match(/tripreport\/(\d+)/)?.[1] ?? null
}

async function addTripReport(input: string) {
  const projectId = getCurrentProject()?.id
  if (!projectId) {
    return 'No project selected'
  }

  const tripReportId = parseTripReportId(input)
  if (!tripReportId) {
    return 'Invalid trip report number'
  }

  const response = await postServerRequest(
    withQuery('add_trip_report', {
      project_id: projectId,
      trip_report_id: tripReportId,
    })
  )
  if (!response.ok) {
    return 'Failed to add trip report'
  }
  return 'Adding trip report...may take a few minutes...'
}
