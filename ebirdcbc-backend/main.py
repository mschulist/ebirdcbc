import logging
import re
from datetime import datetime
from typing import Annotated

import polars as pl
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.security import OAuth2PasswordRequestForm

from lib.auth import (
    authenticate_user,
    create_access_token,
    get_current_user,
    hash_password,
)
from lib.config import CORS_ORIGINS
from lib.db import db
from lib.ebird_auth import encrypt_password
from lib.get_checklist import add_checklists_information
from lib.models import (
    DO_NOT_COUNT_GROUP,
    Checklist,
    CreateProjectRequest,
    CreateUserRequest,
    Project,
    ProjectResponse,
    Token,
    UpdateProjectRequest,
    User,
    UserResponse,
)
from lib.summary import create_effort_summary, create_species_summary
from lib.taxon import add_order_and_species
from lib.trip_report import get_trip_report_checklists

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

if CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
    )

CurrentUser = Annotated[User, Depends(get_current_user)]


def authorize_project_access(project_id: int, current_user: CurrentUser) -> int:
    """
    Dependency that checks the current user may access `project_id`.

    Returns the project id.
    """
    # Membership is checked first so non-members can't probe which ids exist
    if project_id not in current_user.allowed_project_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    if db.get_project(project_id) is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return project_id


AuthorizedProjectId = Annotated[int, Depends(authorize_project_access)]


def to_response(project: Project) -> ProjectResponse:
    return ProjectResponse.model_validate(project, from_attributes=True)


@app.post("/token")
def login_for_access_token(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
) -> Token:
    user = authenticate_user(db, form_data.username, form_data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(access_token=create_access_token(user.username), token_type="Bearer")


@app.get("/users/me")
def read_users_me(current_user: CurrentUser) -> UserResponse:
    return UserResponse(name=current_user.name, username=current_user.username)


@app.post("/add_user")
def add_user(user_details: CreateUserRequest) -> Token:
    if db.get_user(user_details.username) is not None:
        raise HTTPException(status_code=409, detail="Username is already taken")

    db.add_user(
        User(
            name=user_details.name,
            username=user_details.username,
            hashed_password=hash_password(user_details.password),
            allowed_project_ids=[],
        )
    )
    return Token(
        access_token=create_access_token(user_details.username), token_type="Bearer"
    )


@app.post("/my_projects")
def my_projects(current_user: CurrentUser) -> list[ProjectResponse]:
    return [to_response(p) for p in db.get_projects(current_user.allowed_project_ids)]


@app.post("/add_project")
def add_project(
    current_user: CurrentUser, new_project: CreateProjectRequest
) -> ProjectResponse:
    if current_user.id is None:
        raise HTTPException(status_code=500, detail="User has no id")

    project = Project(
        name=new_project.name,
        ebird_username=new_project.ebird_username,
        ebird_encrypted_password=encrypt_password(new_project.ebird_password),
    )
    return to_response(db.create_project_for_user(project, current_user.id))


@app.post("/update_project")
def update_project(
    project_id: AuthorizedProjectId, update: UpdateProjectRequest
) -> ProjectResponse:
    encrypted_password = (
        encrypt_password(update.ebird_password) if update.ebird_password else None
    )
    project = db.update_project(
        project_id, update.name, update.ebird_username, encrypted_password
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return to_response(project)


@app.post("/add_user_to_project")
def add_user_to_project(project_id: AuthorizedProjectId, username_to_add: str):
    user_to_add = db.get_user(username_to_add)
    if user_to_add is None or user_to_add.id is None:
        raise HTTPException(
            status_code=404, detail=f"No user with username {username_to_add}"
        )

    db.add_user_to_project(user_to_add.id, project_id)
    return {"message": f"added user {username_to_add} to {project_id}"}


async def import_trip_report(project_id: int, trip_report_id: int) -> None:
    try:
        checklist_ids = await get_trip_report_checklists(trip_report_id)
        project = db.get_project(project_id)
        if project is None:
            return
        added = await add_checklists_information(checklist_ids, project, db)
        logger.info(
            "Added %d checklists from trip report %d to project %d",
            added,
            trip_report_id,
            project_id,
        )
    except Exception:
        logger.exception(
            "Failed to import trip report %d into project %d",
            trip_report_id,
            project_id,
        )


@app.post("/add_trip_report")
def add_trip_report(
    project_id: AuthorizedProjectId,
    trip_report_id: int,
    background_tasks: BackgroundTasks,
):
    background_tasks.add_task(import_trip_report, project_id, trip_report_id)
    return {"message": "started to add checklists"}


@app.get("/get_checklists_and_species")
def get_checklists_and_species(project_id: AuthorizedProjectId):
    checklists = db.get_checklists_by_project_id(project_id)
    species = db.get_species_for_project(project_id)
    return {"checklists": checklists, "species": add_order_and_species(species)}


@app.post("/update_species_group")
def update_species_group(
    project_id: AuthorizedProjectId, species_id: int, new_group: int
):
    if new_group < DO_NOT_COUNT_GROUP:
        raise HTTPException(status_code=422, detail="Invalid group number")
    if not db.update_species_group(project_id, species_id, new_group):
        raise HTTPException(status_code=404, detail="Species not found in project")
    return {"message": "updated species group"}


@app.post("/split_species")
def split_species(project_id: AuthorizedProjectId, species_id: int, count: int):
    """
    Split `count` birds off an observation into a new part with its own group,
    for when only some of a checklist's birds were also seen on another one.
    """
    try:
        part = db.split_species(project_id, species_id, count)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    if part is None:
        raise HTTPException(status_code=404, detail="Species not found in project")
    return {"message": "split species", "new_species_id": part.id}


@app.post("/merge_species")
def merge_species(project_id: AuthorizedProjectId, species_id: int):
    """Undo a split: fold a part back into the observation it came from."""
    try:
        merged = db.merge_species(project_id, species_id)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    if merged is None:
        raise HTTPException(status_code=404, detail="Species not found in project")
    return {"message": "merged species", "species_id": merged.id}


def project_summary(project_id: int) -> tuple[pl.DataFrame, list[Checklist]]:
    checklists = list(db.get_checklists_by_project_id(project_id))
    species = db.get_species_for_project(project_id)
    return create_species_summary(species), checklists


@app.post("/get_summary")
def get_summary(project_id: AuthorizedProjectId):
    """
    Get the final output summary for the project
    """
    summary, _ = project_summary(project_id)
    return summary.to_dicts()


@app.post("/get_summary_csv")
def get_summary_csv(project_id: AuthorizedProjectId) -> Response:
    """
    Get the final output summary for the project as a CSV download
    """
    project = db.get_project(project_id)
    assert project is not None  # checked by authorize_project_access

    summary, checklists = project_summary(project_id)
    effort_hrs, effort_kms = create_effort_summary(checklists)

    csv = summary.write_csv()
    csv += f"\nParty Hours: {effort_hrs:.2f}\nParty Kilometers: {effort_kms:.2f}\n"

    safe_name = re.sub(r"[^A-Za-z0-9_-]+", "_", project.name).strip("_") or "project"
    filename = f"cbc_summary_{safe_name}_{datetime.now():%Y-%m-%d_%H-%M}.csv"
    return Response(
        content=csv,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/upsert_checklist")
def upsert_checklist(project_id: AuthorizedProjectId, checklist_id: str):
    """
    "Re add" a checklist to a project.

    If the checklist is already in the project, we will update it
    although this will remove all of the species groupings for the checklist
    that we are updating.

    If the checklist does not exist, we will get the data for it and add it to the
    database.
    """
    raise HTTPException(
        status_code=501, detail="Upsert checklist is not yet implemented"
    )
