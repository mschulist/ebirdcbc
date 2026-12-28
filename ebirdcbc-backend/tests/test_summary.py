from lib.get_track import parse_track
from lib.models import DO_NOT_COUNT_GROUP, Checklist, Species
from lib.summary import create_effort_summary, create_species_summary
from lib.taxon import add_order_and_species


def obs(code: str, count: int, group: int, checklist_id: int = 1) -> Species:
    return Species(
        checklist_id=checklist_id,
        species_code=code,
        comments=None,
        count=count,
        group_number=group,
    )


def test_summary_takes_max_within_group_and_sums_groups():
    species = [
        obs("mallar3", 4, group=0),
        obs("mallar3", 6, group=0, checklist_id=2),  # same birds as above: max is 6
        obs("mallar3", 3, group=1),  # different birds: +3
        obs("mallar3", 100, group=DO_NOT_COUNT_GROUP),  # excluded
    ]
    rows = create_species_summary(species).to_dicts()
    assert rows == [{"common_name": "Mallard", "species_code": "mallar3", "count": 9}]


def test_summary_is_in_taxonomic_order():
    species = [obs("mallar3", 1, 0), obs("ostric2", 1, 0)]
    codes = [r["species_code"] for r in create_species_summary(species).to_dicts()]
    assert codes == ["ostric2", "mallar3"]


def test_summary_keeps_species_missing_from_taxonomy():
    species = [obs("notarealcode", 2, 0), obs("mallar3", 1, 0)]
    rows = create_species_summary(species).to_dicts()
    assert rows[-1] == {
        "common_name": "notarealcode",
        "species_code": "notarealcode",
        "count": 2,
    }


def test_summary_of_no_species_is_empty():
    assert create_species_summary([]).height == 0


def test_add_order_and_species_handles_empty_and_unknown():
    assert add_order_and_species([]) == []
    [row] = add_order_and_species([obs("notarealcode", 1, 0)])
    assert row["species_name"] == "notarealcode"
    assert row["taxon_order"] is None


def test_effort_summary_ignores_missing_values():
    checklists = [
        Checklist(
            project_id=1,
            checklist_id="S1",
            location_name="A",
            location_coords=[0, 0],
            comments=None,
            track_points=None,
            datetime=None,
            num_observers=1,
            duration_hr=1.5,
            distance_km=None,
        ),
        Checklist(
            project_id=1,
            checklist_id="S2",
            location_name="B",
            location_coords=[0, 0],
            comments=None,
            track_points=None,
            datetime=None,
            num_observers=1,
            duration_hr=None,
            distance_km=2.0,
        ),
    ]
    assert create_effort_summary(checklists) == (1.5, 2.0)


def test_parse_track_swaps_to_lat_lon():
    assert parse_track("-122.1,37.5,-122.2,37.6") == [(37.5, -122.1), (37.6, -122.2)]


def test_parse_track_rejects_malformed():
    assert parse_track("-122.1,37.5,-122.2") is None
    assert parse_track("abc,def") is None


def test_split_parts_handle_partial_overlap():
    # Checklist 1 saw 3 kestrels, checklist 2 saw 2, and one bird was on both:
    # C1 = 2 new (group 0) + 1 shared (group 1); C2 = 1 shared (group 1) + 1 new
    species = [
        obs("amekes", 2, group=0, checklist_id=1),
        obs("amekes", 1, group=1, checklist_id=1),
        obs("amekes", 1, group=1, checklist_id=2),
        obs("amekes", 1, group=2, checklist_id=2),
    ]
    [row] = create_species_summary(species).to_dicts()
    assert row["count"] == 4


def test_parts_of_one_checklist_in_one_group_add_up():
    # Birds on the same checklist are never the same birds
    species = [
        obs("amekes", 2, group=0, checklist_id=1),
        obs("amekes", 1, group=0, checklist_id=1),
        obs("amekes", 2, group=0, checklist_id=2),
    ]
    [row] = create_species_summary(species).to_dicts()
    assert row["count"] == 3
