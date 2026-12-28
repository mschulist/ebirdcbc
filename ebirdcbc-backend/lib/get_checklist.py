import asyncio
import logging
from typing import Any

import httpx

from .config import EBIRD_API_KEY
from .db import CBCDB
from .ebird_auth import decrypt_password
from .get_track import get_track
from .models import Checklist, Project, Species

logger = logging.getLogger(__name__)

EBIRD_API_URL = "https://api.ebird.org/v2"


async def add_checklists_information(
    checklist_ids: list[str], project: Project, db: CBCDB
) -> int:
    """
    Fetch the checklists that aren't already in the project (data from the
    eBird API, tracks scraped from the site) and save them.

    Each new checklist's observations start in their own group, numbered after
    the highest group already used in the project.

    Returns:
        The number of checklists added.
    """
    if project.id is None:
        raise ValueError("project id is None")
    if project.ebird_encrypted_password is None:
        raise ValueError("project has no eBird password")

    existing_ids = await asyncio.to_thread(db.get_checklist_ids, project.id)
    # dict.fromkeys removes duplicates while keeping the trip report's order
    new_ids = [c for c in dict.fromkeys(checklist_ids) if c not in existing_ids]
    logger.info(
        "%d checklists in trip report, %d new",
        len(checklist_ids),
        len(new_ids),
    )
    if not new_ids:
        return 0

    ebird_password = decrypt_password(project.ebird_encrypted_password)
    tracks = await get_track(project.ebird_username, ebird_password, new_ids)

    next_group = await asyncio.to_thread(db.next_group_number, project.id)
    added = 0
    async with httpx.AsyncClient(
        base_url=EBIRD_API_URL,
        headers={"X-eBirdApiToken": EBIRD_API_KEY},
        timeout=30,
    ) as client:
        for checklist_id in new_ids:
            try:
                checklist_info, location_info = await fetch_checklist(
                    client, checklist_id
                )
                checklist, species = build_checklist(
                    project.id,
                    checklist_id,
                    checklist_info,
                    location_info,
                    tracks.get(checklist_id),
                    next_group,
                )
            except (httpx.HTTPError, KeyError, ValueError):
                logger.exception("Skipping checklist %s", checklist_id)
                continue

            await asyncio.to_thread(db.add_checklist_with_species, checklist, species)
            next_group += 1
            added += 1

    return added


async def fetch_checklist(
    client: httpx.AsyncClient, checklist_id: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Get a checklist (species, effort, ...) and its location from the eBird API.
    """
    response = await client.get(f"/product/checklist/view/{checklist_id}")
    response.raise_for_status()
    checklist_info = response.json()

    response = await client.get(f"/ref/region/info/{checklist_info['locId']}")
    response.raise_for_status()
    location_info = response.json()

    return checklist_info, location_info


def build_checklist(
    project_id: int,
    checklist_id: str,
    checklist_info: dict[str, Any],
    location_info: dict[str, Any],
    track: list[tuple[float, float]] | None,
    group_number: int,
) -> tuple[Checklist, list[Species]]:
    bounds = location_info["bounds"]
    lon = (bounds["minX"] + bounds["maxX"]) / 2
    lat = (bounds["minY"] + bounds["maxY"]) / 2

    checklist = Checklist(
        project_id=project_id,
        checklist_id=checklist_id,
        location_name=location_info["result"],
        location_coords=[lat, lon],
        comments=checklist_info.get("comments"),
        track_points=[list(point) for point in track] if track else None,
        distance_km=checklist_info.get("effortDistanceKm"),
        duration_hr=checklist_info.get("durationHrs"),
        datetime=checklist_info.get("obsDt"),
        num_observers=checklist_info.get("numObservers"),
    )

    species = [
        Species(
            checklist_id=0,  # replaced with the real id when saved
            species_code=obs["speciesCode"],
            count=obs["howManyAtleast"],
            comments=obs.get("comments"),
            group_number=group_number,
        )
        for obs in checklist_info["obs"]
    ]

    return checklist, species
