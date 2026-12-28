'use client'

import { IconLayer, Layer, PathLayer, TextLayer } from 'deck.gl'
import distinctColors from 'distinct-colors'
import { Checklist, DO_NOT_COUNT_GROUP, Species } from '@/models/ebird'

type RGBA = [number, number, number, number]
type LngLat = [number, number]

// Checklists with fewer track points than this are drawn as a single marker
const MIN_TRACK_POINTS = 4

const DO_NOT_COUNT_COLOR: RGBA = [255, 0, 0, 128]

function hasTrack(check: Checklist): boolean {
  return (check.track_points?.length ?? 0) >= MIN_TRACK_POINTS
}

// Coordinates are stored as [lat, lon]; deck.gl wants [lon, lat]
function locationPosition(check: Checklist): LngLat {
  return [check.location_coords[1], check.location_coords[0]]
}

function trackPath(check: Checklist): LngLat[] {
  return (check.track_points ?? []).map(([lat, lon]) => [lon, lat])
}

function labelPosition(check: Checklist): LngLat {
  if (!check.track_points || !hasTrack(check)) {
    return locationPosition(check)
  }
  const [lat, lon] =
    check.track_points[Math.floor(check.track_points.length / 2)]
  return [lon, lat]
}

function clickHandler(
  checklist: Checklist,
  isPopupOpen: boolean,
  openModal: () => void,
  setSelectedChecklist: (checklist: Checklist) => void
) {
  return () => {
    if (isPopupOpen) return
    openModal()
    setSelectedChecklist(checklist)
  }
}

/** One colored track (or marker, if it has no track) per checklist. */
export function getTrackLayers(
  checklists: Checklist[],
  openModal: () => void,
  isPopupOpen: boolean,
  setSelectedChecklist: (checklist: Checklist) => void
): Layer[] {
  const colors = distinctColors({ count: Math.max(checklists.length, 1) })

  return checklists.map((checklist, i) => {
    const color = colors[i].rgb()
    const onClick = clickHandler(
      checklist,
      isPopupOpen,
      openModal,
      setSelectedChecklist
    )

    if (!hasTrack(checklist)) {
      return new IconLayer<Checklist>({
        id: `icon-${checklist.id}`,
        data: [checklist],
        getPosition: locationPosition,
        iconAtlas:
          'https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/icon-atlas.png',
        iconMapping:
          'https://raw.githubusercontent.com/visgl/deck.gl-data/master/website/icon-atlas.json',
        getColor: color,
        getIcon: () => 'marker',
        pickable: true,
        getSize: 60,
        onClick,
      })
    }

    return new PathLayer<Checklist>({
      id: `track-${checklist.id}`,
      data: [checklist],
      getPath: trackPath,
      getColor: color,
      getWidth: 12,
      // Width is in meters; keep tracks visible (and clickable) when zoomed out
      widthMinPixels: 3,
      pickable: true,
      onClick,
    })
  })
}

// One count label per part; still a Checklist so tooltips and clicks work
type PartLabel = Checklist & { part: Species; offset: [number, number] }

// Horizontal spacing between the labels of a split observation's parts
const PART_LABEL_SPACING_PX = 30

/**
 * Only the checklists containing `selectedSpecies`. Each track is colored by
 * the group of its largest part, and each part's count is drawn in the color
 * of its own group.
 */
export function getSpeciesModeTrackLayers(
  checklists: Checklist[],
  selectedSpecies: string,
  openModal: () => void,
  isPopupOpen: boolean,
  setSelectedChecklist: (checklist: Checklist) => void
): Layer[] {
  const maxGroup = Math.max(
    0,
    ...checklists.flatMap((c) => c.species.map((s) => s.group_number))
  )
  const palette = distinctColors({ count: maxGroup + 1 })

  function groupColor(group: number): RGBA {
    if (group === DO_NOT_COUNT_GROUP) return DO_NOT_COUNT_COLOR
    const [r, g, b] = palette[group]?.rgb() ?? [0, 0, 0]
    return [r, g, b, 255]
  }

  return checklists.flatMap((checklist) => {
    const parts = checklist.species.filter(
      (s) => s.species_name === selectedSpecies
    )
    if (parts.length === 0) return []

    const counted = parts.filter((p) => p.group_number !== DO_NOT_COUNT_GROUP)
    const largest = (counted.length > 0 ? counted : parts).reduce((a, b) =>
      b.count > a.count ? b : a
    )
    const color = groupColor(largest.group_number)
    const onClick = clickHandler(
      checklist,
      isPopupOpen,
      openModal,
      setSelectedChecklist
    )

    const labels: PartLabel[] = parts.map((part, i) => ({
      ...checklist,
      part,
      offset: [(i - (parts.length - 1) / 2) * PART_LABEL_SPACING_PX, 0],
    }))
    const label = new TextLayer<PartLabel>({
      id: `label-${checklist.id}`,
      data: labels,
      getPosition: labelPosition,
      getText: (d) => d.part.count.toString(),
      getPixelOffset: (d) => d.offset,
      getSize: 32,
      getColor: (d) => groupColor(d.part.group_number),
      outlineWidth: 2,
      fontSettings: { sdf: true },
      pickable: true,
      onClick,
    })

    if (!hasTrack(checklist)) {
      return [label]
    }

    const track = new PathLayer<Checklist>({
      id: `track-${checklist.id}`,
      data: [checklist],
      getPath: trackPath,
      getColor: color,
      getWidth: 12,
      // Width is in meters; keep tracks visible (and clickable) when zoomed out
      widthMinPixels: 3,
      pickable: true,
      onClick,
    })
    return [track, label]
  })
}
