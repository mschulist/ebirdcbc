from collections.abc import Sequence

import polars as pl

from .models import DO_NOT_COUNT_GROUP, Checklist, Species
from .taxon import species_frame, with_taxonomy


def create_species_summary(species: Sequence[Species]) -> pl.DataFrame:
    """
    Total count per species, in taxonomic order.

    Observations in the same group, on different checklists, are the same
    birds, so a group counts as its largest checklist. Parts of one checklist's
    count (from splitting it) are always different birds, so within a group
    they add up first. The groups are then summed.
    """
    totals = (
        species_frame(species)
        .filter(pl.col("group_number") != DO_NOT_COUNT_GROUP)
        .group_by("species_code", "group_number", "checklist_id")
        .agg(pl.col("count").sum())
        .group_by("species_code", "group_number")
        .agg(pl.col("count").max())
        .group_by("species_code")
        .agg(pl.col("count").sum())
    )
    return (
        with_taxonomy(totals)
        .sort("taxon_order", "species_code", nulls_last=True)
        .select("common_name", "species_code", "count")
    )


def create_effort_summary(checklists: Sequence[Checklist]) -> tuple[float, float]:
    """Total (party hours, party kilometers) across checklists."""
    hours = sum(check.duration_hr or 0.0 for check in checklists)
    kms = sum(check.distance_km or 0.0 for check in checklists)
    return hours, kms
