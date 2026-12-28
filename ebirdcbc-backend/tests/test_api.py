from fastapi.testclient import TestClient
from sqlmodel import Session

from lib.db import CBCDB
from lib.ebird_auth import decrypt_password
from lib.models import Checklist, Project, Species

from .conftest import create_project, signup


def add_checklist(db: CBCDB, project_id: int, code: str = "mallar3") -> int:
    """Insert a checklist with one observation; returns the observation's id."""
    checklist = Checklist(
        project_id=project_id,
        checklist_id=f"S{project_id}",
        location_name="Lake",
        location_coords=[37.5, -122.1],
        comments=None,
        track_points=None,
        datetime=None,
        num_observers=1,
        duration_hr=1.0,
        distance_km=1.0,
    )
    species = Species(
        checklist_id=0, species_code=code, comments=None, count=3, group_number=0
    )
    db.add_checklist_with_species(checklist, [species])
    assert species.id is not None
    return species.id


def test_login(client: TestClient):
    signup(client, "alice")
    ok = client.post("/token", data={"username": "alice", "password": "pw"})
    assert ok.status_code == 200

    wrong_password = client.post("/token", data={"username": "alice", "password": "x"})
    unknown_user = client.post("/token", data={"username": "nobody", "password": "x"})
    # Same response for both, so usernames can't be enumerated
    assert wrong_password.status_code == unknown_user.status_code == 401
    assert wrong_password.json() == unknown_user.json()


def test_duplicate_username_is_rejected(client: TestClient):
    signup(client, "alice")
    response = client.post(
        "/add_user", json={"name": "A", "username": "alice", "password": "pw"}
    )
    assert response.status_code == 409


def test_bad_token_is_401(client: TestClient):
    response = client.get("/users/me", headers={"Authorization": "Bearer nope"})
    assert response.status_code == 401


def test_projects_never_expose_password(client: TestClient):
    alice = signup(client, "alice")
    project_id = create_project(client, alice, "CBC")

    projects = client.post("/my_projects", headers=alice).json()
    assert projects == [{"id": project_id, "name": "CBC", "ebird_username": "birder"}]


def test_non_member_is_forbidden(client: TestClient):
    alice = signup(client, "alice")
    bob = signup(client, "bob")
    project_id = create_project(client, alice, "CBC")

    response = client.get(
        f"/get_checklists_and_species?project_id={project_id}", headers=bob
    )
    assert response.status_code == 403


def test_update_project_keeps_password_unless_given(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    project_id = create_project(client, alice, "CBC")

    response = client.post(
        f"/update_project?project_id={project_id}",
        headers=alice,
        json={"name": "Renamed", "ebird_username": "birder2", "ebird_password": ""},
    )
    assert response.status_code == 200
    project = db.get_project(project_id)
    assert project is not None and project.ebird_encrypted_password is not None
    assert project.name == "Renamed"
    assert decrypt_password(project.ebird_encrypted_password) == "secret"

    client.post(
        f"/update_project?project_id={project_id}",
        headers=alice,
        json={"name": "Renamed", "ebird_username": "birder2", "ebird_password": "new"},
    )
    project = db.get_project(project_id)
    assert project is not None and project.ebird_encrypted_password is not None
    assert decrypt_password(project.ebird_encrypted_password) == "new"


def test_update_project_cannot_touch_another_project(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    bob = signup(client, "bob")
    alice_project = create_project(client, alice, "Alice's")
    bob_project = create_project(client, bob, "Bob's")

    # An "id" in the body is ignored: only the authorized query param counts
    client.post(
        f"/update_project?project_id={bob_project}",
        headers=bob,
        json={"id": alice_project, "name": "pwned", "ebird_username": "x"},
    )
    project = db.get_project(alice_project)
    assert project is not None and project.name == "Alice's"


def test_species_group_update_is_scoped_to_project(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    bob = signup(client, "bob")
    alice_project = create_project(client, alice, "Alice's")
    bob_project = create_project(client, bob, "Bob's")
    alice_species = add_checklist(db, alice_project)

    response = client.post(
        f"/update_species_group?project_id={bob_project}"
        f"&species_id={alice_species}&new_group=5",
        headers=bob,
    )
    assert response.status_code == 404

    response = client.post(
        f"/update_species_group?project_id={alice_project}"
        f"&species_id={alice_species}&new_group=5",
        headers=alice,
    )
    assert response.status_code == 200
    with Session(db.engine) as session:
        species = session.get(Species, alice_species)
        assert species is not None and species.group_number == 5


def test_add_user_to_project(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    bob = signup(client, "bob")
    project_id = create_project(client, alice, "CBC")

    missing = client.post(
        f"/add_user_to_project?project_id={project_id}&username_to_add=nobody",
        headers=alice,
    )
    assert missing.status_code == 404

    for _ in range(2):
        response = client.post(
            f"/add_user_to_project?project_id={project_id}&username_to_add=bob",
            headers=alice,
        )
        assert response.status_code == 200

    user = db.get_user("bob")
    assert user is not None and user.allowed_project_ids == [project_id]
    assert client.post("/my_projects", headers=bob).json()[0]["id"] == project_id


def test_checklists_and_summary(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    project_id = create_project(client, alice, "Bay Area CBC!")

    empty = client.get(
        f"/get_checklists_and_species?project_id={project_id}", headers=alice
    )
    assert empty.json() == {"checklists": [], "species": []}

    add_checklist(db, project_id)
    data = client.get(
        f"/get_checklists_and_species?project_id={project_id}", headers=alice
    ).json()
    assert len(data["checklists"]) == 1
    assert data["species"][0]["species_name"] == "Mallard"

    csv = client.post(f"/get_summary_csv?project_id={project_id}", headers=alice)
    assert csv.status_code == 200
    assert 'filename="cbc_summary_Bay_Area_CBC_' in csv.headers["content-disposition"]
    assert "Mallard,mallar3,3" in csv.text
    assert "Party Hours: 1.00" in csv.text


def test_project_rows_are_created(db: CBCDB):
    """Sanity check that the fixture DB is isolated per test."""
    with Session(db.engine) as session:
        assert session.get(Project, 1) is None


def add_observation(
    db: CBCDB, project_id: int, checklist_id: str, count: int, group: int
) -> int:
    checklist = Checklist(
        project_id=project_id,
        checklist_id=checklist_id,
        location_name=checklist_id,
        location_coords=[37.5, -122.1],
        comments=None,
        track_points=None,
        datetime=None,
        num_observers=1,
        duration_hr=1.0,
        distance_km=1.0,
    )
    species = Species(
        checklist_id=0,
        species_code="amekes",
        comments="perched",
        count=count,
        group_number=group,
    )
    db.add_checklist_with_species(checklist, [species])
    assert species.id is not None
    return species.id


def test_split_and_merge_for_partial_overlap(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    project_id = create_project(client, alice, "CBC")
    c1 = add_observation(db, project_id, "S1", count=3, group=0)
    c2 = add_observation(db, project_id, "S2", count=2, group=1)

    def post(path: str, **params: int):
        query = "&".join(f"{k}={v}" for k, v in params.items())
        return client.post(f"/{path}?project_id={project_id}&{query}", headers=alice)

    # One of C1's birds and one of C2's are the same kestrel
    c1_shared = post("split_species", species_id=c1, count=1).json()["new_species_id"]
    c2_new = post("split_species", species_id=c2, count=1).json()["new_species_id"]
    # Split parts start in groups no one uses yet
    assert db.next_group_number(project_id) == 4

    post("update_species_group", species_id=c1_shared, new_group=7)
    post("update_species_group", species_id=c2, new_group=7)

    summary = post("get_summary").json()
    assert summary == [
        {"common_name": "American Kestrel", "species_code": "amekes", "count": 4}
    ]

    # Each checklist still reports its original total
    species = client.get(
        f"/get_checklists_and_species?project_id={project_id}", headers=alice
    ).json()["species"]
    by_checklist: dict[int, int] = {}
    for s in species:
        by_checklist[s["checklist_id"]] = (
            by_checklist.get(s["checklist_id"], 0) + s["count"]
        )
    assert sorted(by_checklist.values()) == [2, 3]

    # Merging undoes the split
    assert post("merge_species", species_id=c2_new).status_code == 200
    assert (
        post("merge_species", species_id=c2).status_code == 409
    )  # nothing left to merge
    with Session(db.engine) as session:
        merged = session.get(Species, c2)
        assert merged is not None and merged.count == 2


def test_split_validates_count_and_project(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    bob = signup(client, "bob")
    alice_project = create_project(client, alice, "Alice's")
    bob_project = create_project(client, bob, "Bob's")
    observation = add_observation(db, alice_project, "S1", count=3, group=0)

    for bad_count in (0, 3):
        response = client.post(
            f"/split_species?project_id={alice_project}"
            f"&species_id={observation}&count={bad_count}",
            headers=alice,
        )
        assert response.status_code == 422

    response = client.post(
        f"/split_species?project_id={bob_project}&species_id={observation}&count=1",
        headers=bob,
    )
    assert response.status_code == 404


def test_next_group_number_skips_manually_used_groups(client: TestClient, db: CBCDB):
    alice = signup(client, "alice")
    project_id = create_project(client, alice, "CBC")
    assert db.next_group_number(project_id) == 0
    add_observation(db, project_id, "S1", count=1, group=5)
    # An import numbering by checklist count would have reused a low group
    assert db.next_group_number(project_id) == 6
