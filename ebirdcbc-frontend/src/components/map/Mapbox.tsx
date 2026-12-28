'use client'

import { Map as MapGL, MapRef } from 'react-map-gl/maplibre'
import { DeckGL } from '@deck.gl/react/maplibre'
import { PickingInfo } from 'deck.gl'
import { maplibregl } from './maplibre'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { getSpeciesModeTrackLayers, getTrackLayers } from './tracks'
import { Checklist, Species } from '@/models/ebird'
import {
  fetchChecklistsAndSpecies,
  mergeSpecies,
  splitSpecies,
  updateGroupOfSpecies,
} from '@/networking/checklists'
import { getTotalForSpecies } from './parts'
import { ChecklistPopupModal } from './ChecklistPopupModal'
import { SpeciesModeCheckbox } from './SpeciesModeCheckbox'
import { SpeciesPopupModal } from './SpeciesPopupModal'
import { SpeciesSelectorWithLabel } from './SpeciesModeSelector'

// MapTiler key (the env var name is historical)
const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || 'get_your_own_key'

// Shown until the checklists load, then the map centers on them
const INITIAL_VIEW_STATE = {
  longitude: -122.4,
  latitude: 37.8,
  zoom: 11,
}

function getTooltip({ object }: PickingInfo<Checklist>) {
  // `text`, not `html`: location names are written by eBird users and must
  // never be parsed as HTML
  return object ? { text: object.location_name, className: 'rounded-xl' } : null
}

export function Mapbox() {
  const [checklists, setChecklists] = useState<Checklist[]>([])
  const [species, setSpecies] = useState<Species[]>([])
  // Stored by id so the open popup always shows the latest checklist data
  const [selectedChecklistId, setSelectedChecklistId] = useState<number | null>(
    null
  )
  const [speciesMode, setSpeciesMode] = useState<boolean>(false)
  const [selectedSpecies, setSelectedSpecies] = useState<string>()
  // deck.gl draws as an overlay on this MapLibre map once it exists
  const [map, setMap] = useState<MapRef | null>(null)
  const hasCenteredOnChecklists = useRef(false)

  const uniqueSpecies = useMemo(() => uniqueSpeciesNames(species), [species])

  useEffect(() => {
    fetchChecklistsAndSpecies().then((data) => {
      setChecklists(data.checklists)
      setSpecies(data.species)
      setSelectedSpecies(uniqueSpeciesNames(data.species)[0])
    })
  }, [])

  // Once both the map and the checklists exist, jump to the checklists (only
  // the first time, so later updates such as group changes don't move the view)
  useEffect(() => {
    if (hasCenteredOnChecklists.current || !map) return
    const center = checklistsCenter(checklists)
    if (!center) return
    map.jumpTo({ center })
    hasCenteredOnChecklists.current = true
  }, [map, checklists])

  const selectedChecklist =
    checklists.find((c) => c.id === selectedChecklistId) ?? null

  const setSelectedChecklist = useCallback(
    (checklist: Checklist | null) =>
      setSelectedChecklistId(checklist?.id ?? null),
    []
  )

  const openModal = useCallback(() => {
    const modal = document.getElementById('modal')
    if (modal instanceof HTMLDialogElement) {
      modal.showModal()
    }
  }, [])

  const isPopupOpen = selectedChecklistId !== null

  const layers = useMemo(
    () =>
      speciesMode && selectedSpecies
        ? getSpeciesModeTrackLayers(
            checklists,
            selectedSpecies,
            openModal,
            isPopupOpen,
            setSelectedChecklist
          )
        : getTrackLayers(
            checklists,
            openModal,
            isPopupOpen,
            setSelectedChecklist
          ),
    [
      speciesMode,
      selectedSpecies,
      checklists,
      openModal,
      isPopupOpen,
      setSelectedChecklist,
    ]
  )

  const totalForCurrentSpecies = useMemo(
    () => (selectedSpecies ? getTotalForSpecies(species, selectedSpecies) : 0),
    [species, selectedSpecies]
  )

  async function handleUpdateGroup(specie: Species, newGroup: number) {
    const withNewGroup = (s: Species) =>
      s.id === specie.id ? { ...s, group_number: newGroup } : s

    // Update the UI immediately, then save
    setSpecies((prev) => prev.map(withNewGroup))
    setChecklists((prev) =>
      prev.map((c) => ({ ...c, species: c.species.map(withNewGroup) }))
    )

    try {
      await updateGroupOfSpecies(specie, newGroup)
    } catch (err) {
      console.error(err)
      // Roll back to whatever the server has
      await reload()
    }
  }

  async function reload() {
    const data = await fetchChecklistsAndSpecies()
    setChecklists(data.checklists)
    setSpecies(data.species)
  }

  // Splitting creates a row on the server, so reload rather than guess its id
  async function handleSplit(specie: Species, count: number) {
    try {
      await splitSpecies(specie, count)
    } catch (err) {
      console.error(err)
    }
    await reload()
  }

  async function handleMerge(specie: Species) {
    try {
      await mergeSpecies(specie)
    } catch (err) {
      console.error(err)
    }
    await reload()
  }

  return (
    <div className='relative h-full'>
      <div className='absolute top-2 left-4 z-10 flex space-y-2 gap-4 items-baseline'>
        <SpeciesModeCheckbox
          speciesMode={speciesMode}
          toggleSpeciesMode={() => setSpeciesMode(!speciesMode)}
        />
        {speciesMode && selectedSpecies && (
          <SpeciesSelectorWithLabel
            selectedSpecies={selectedSpecies}
            setSelectedSpecies={setSelectedSpecies}
            uniqueSpecies={uniqueSpecies}
            totalForCurrentSpecies={totalForCurrentSpecies}
          />
        )}
      </div>
      <MapGL
        ref={setMap}
        mapLib={maplibregl}
        initialViewState={INITIAL_VIEW_STATE}
        style={{ width: '100%', height: '100%' }}
        mapStyle={`https://api.maptiler.com/maps/streets/style.json?key=${MAPTILER_KEY}`}
        dragRotate={false}
        touchPitch={false}
        dragPan={!isPopupOpen}
        scrollZoom={!isPopupOpen}
        touchZoomRotate={!isPopupOpen}
      />
      <DeckGL
        map={map}
        layers={layers}
        pickingRadius={10}
        getTooltip={getTooltip}
      />
      {!speciesMode ? (
        <ChecklistPopupModal
          selectedChecklist={selectedChecklist}
          setSelectedChecklist={setSelectedChecklist}
        />
      ) : (
        <SpeciesPopupModal
          selectedChecklist={selectedChecklist}
          setSelectedChecklist={setSelectedChecklist}
          selectedSpecies={selectedSpecies}
          handleUpdateGroup={handleUpdateGroup}
          handleSplit={handleSplit}
          handleMerge={handleMerge}
        />
      )}
    </div>
  )
}

/** Center of the bounding box around all checklist locations, as [lon, lat]. */
function checklistsCenter(checklists: Checklist[]): [number, number] | null {
  if (checklists.length === 0) return null
  const lats = checklists.map((c) => c.location_coords[0])
  const lons = checklists.map((c) => c.location_coords[1])
  return [
    (Math.min(...lons) + Math.max(...lons)) / 2,
    (Math.min(...lats) + Math.max(...lats)) / 2,
  ]
}

/** Distinct species names in taxonomic order (unknown species last). */
function uniqueSpeciesNames(species: Species[]): string[] {
  const order = new Map<string, number>()
  for (const s of species) {
    order.set(s.species_name, s.taxon_order ?? Number.POSITIVE_INFINITY)
  }
  return [...order.keys()].sort(
    (a, b) => order.get(a)! - order.get(b)! || a.localeCompare(b)
  )
}
