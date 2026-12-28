from pydantic import BaseModel
from sqlmodel import JSON, Column, Field, SQLModel

# Species.group_number value meaning "do not count this observation"
DO_NOT_COUNT_GROUP = -1


class Checklist(SQLModel, table=True):
    __tablename__ = "checklists"  # type: ignore

    id: int | None = Field(default=None, primary_key=True)
    project_id: int = Field(index=True, foreign_key="projects.id")
    checklist_id: str = Field(index=True)
    location_name: str = Field()
    location_coords: list[float] = Field(sa_column=Column(JSON))
    comments: str | None = Field()
    track_points: list[list[float]] | None = Field(sa_column=Column(JSON))
    datetime: str | None = Field()
    num_observers: int | None = Field()
    duration_hr: float | None = Field()
    distance_km: float | None = Field()


class Species(SQLModel, table=True):
    __tablename__ = "species"  # type: ignore

    id: int | None = Field(default=None, primary_key=True)
    checklist_id: int = Field(foreign_key="checklists.id")
    species_code: str = Field()
    comments: str | None = Field()
    count: int = Field()
    group_number: int = Field()


class Project(SQLModel, table=True):
    __tablename__ = "projects"  # type: ignore

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field()
    ebird_username: str = Field()
    ebird_encrypted_password: str | None = Field()


class User(SQLModel, table=True):
    __tablename__ = "users"  # type: ignore

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field()
    username: str = Field(unique=True)
    hashed_password: str = Field()
    allowed_project_ids: list[int] = Field(sa_column=Column(JSON))


class Token(BaseModel):
    access_token: str
    token_type: str


class UserResponse(BaseModel):
    name: str
    username: str


class ProjectResponse(BaseModel):
    """A project as sent to the client: never includes the eBird password."""

    id: int
    name: str
    ebird_username: str


class CreateUserRequest(BaseModel):
    name: str
    username: str
    password: str


class CreateProjectRequest(BaseModel):
    name: str
    ebird_username: str
    ebird_password: str


class UpdateProjectRequest(BaseModel):
    name: str
    ebird_username: str
    # Empty or missing keeps the stored password
    ebird_password: str | None = None
