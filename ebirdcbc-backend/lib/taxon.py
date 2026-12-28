from collections.abc import Sequence
from functools import lru_cache
from pathlib import Path
from typing import Any

import polars as pl

from .models import Species

TAXONOMY_PATH = Path(__file__).parent.parent / "data" / "eBird_Taxonomy_v2026-october-2026.csv"

SPECIES_SCHEMA = {
    "id": pl.Int64,
    "checklist_id": pl.Int64,
    "species_code": pl.String,
    "comments": pl.String,
    "count": pl.Int64,
    "group_number": pl.Int64,
}


@lru_cache(maxsize=1)
def load_taxonomy() -> pl.DataFrame:
    """The eBird taxonomy (species_code, taxon_order, common_name), read once."""
    return pl.read_csv(TAXONOMY_PATH).select(
        pl.col("SPECIES_CODE").alias("species_code"),
        pl.col("TAXON_ORDER").alias("taxon_order"),
        pl.col("PRIMARY_COM_NAME").alias("common_name"),
    )


def species_frame(species: Sequence[Species]) -> pl.DataFrame:
    """Observations as a DataFrame. Has the right columns even when empty."""
    return pl.DataFrame([sp.model_dump() for sp in species], schema=SPECIES_SCHEMA)


def with_taxonomy(df: pl.DataFrame) -> pl.DataFrame:
    """
    Add taxon_order and common_name. Codes missing from the taxonomy file (e.g.
    from a newer eBird taxonomy) are kept with the code as their name and a null
    taxon_order, instead of being silently dropped.
    """
    return df.join(load_taxonomy(), on="species_code", how="left").with_columns(
        pl.col("common_name").fill_null(pl.col("species_code"))
    )


def add_order_and_species(species: Sequence[Species]) -> list[dict[str, Any]]:
    return (
        with_taxonomy(species_frame(species))
        .rename({"common_name": "species_name"})
        .to_dicts()
    )
