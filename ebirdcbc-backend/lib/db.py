from collections.abc import Sequence

from sqlmodel import Session, col, create_engine, func, select

from .config import DATABASE_URL
from .models import DO_NOT_COUNT_GROUP, Checklist, Project, Species, User


class CBCDB:
    """
    Data access layer. Methods return None/False for missing rows and leave
    HTTP status codes to the route handlers.
    """

    def __init__(self, postgres_url: str):
        # pool_pre_ping replaces connections the Supabase pooler dropped while idle
        self.engine = create_engine(postgres_url, pool_pre_ping=True)

    # Users

    def get_user(self, username: str) -> User | None:
        with Session(self.engine) as session:
            return session.exec(select(User).where(User.username == username)).first()

    def add_user(self, user: User) -> None:
        with Session(self.engine) as session:
            session.add(user)
            session.commit()

    def add_user_to_project(self, user_id: int, project_id: int) -> bool:
        """Give a user access to a project. Returns False if the user doesn't exist."""
        with Session(self.engine) as session:
            user = session.get(User, user_id)
            if user is None:
                return False
            if project_id not in user.allowed_project_ids:
                # Assign a new list so SQLAlchemy notices the JSON column changed
                user.allowed_project_ids = [*user.allowed_project_ids, project_id]
                session.commit()
            return True

    # Projects

    def get_project(self, project_id: int) -> Project | None:
        with Session(self.engine) as session:
            return session.get(Project, project_id)

    def get_projects(self, project_ids: list[int]) -> Sequence[Project]:
        if not project_ids:
            return []
        with Session(self.engine) as session:
            statement = select(Project).where(col(Project.id).in_(project_ids))
            return session.exec(statement).all()

    def create_project_for_user(self, project: Project, user_id: int) -> Project:
        """Create a project and give `user_id` access to it in one transaction."""
        with Session(self.engine) as session:
            user = session.get(User, user_id)
            if user is None:
                raise ValueError(f"user {user_id} does not exist")
            session.add(project)
            session.flush()
            assert project.id is not None
            user.allowed_project_ids = [*user.allowed_project_ids, project.id]
            session.commit()
            session.refresh(project)
            return project

    def update_project(
        self,
        project_id: int,
        name: str,
        ebird_username: str,
        ebird_encrypted_password: str | None,
    ) -> Project | None:
        """Update a project. A None password leaves the stored one unchanged."""
        with Session(self.engine) as session:
            project = session.get(Project, project_id)
            if project is None:
                return None
            project.name = name
            project.ebird_username = ebird_username
            if ebird_encrypted_password is not None:
                project.ebird_encrypted_password = ebird_encrypted_password
            session.commit()
            session.refresh(project)
            return project

    # Checklists and species

    def get_checklist_ids(self, project_id: int) -> set[str]:
        """eBird checklist ids (S12345678) already imported into a project."""
        with Session(self.engine) as session:
            statement = select(Checklist.checklist_id).where(
                Checklist.project_id == project_id
            )
            return set(session.exec(statement).all())

    def add_checklist_with_species(
        self, checklist: Checklist, species: list[Species]
    ) -> None:
        """
        Insert a checklist and its observations in one transaction, so a failure
        can't leave a checklist without species. Each species' checklist_id is
        overwritten with the new checklist's id; ids stay readable afterwards.
        """
        with Session(self.engine, expire_on_commit=False) as session:
            session.add(checklist)
            session.flush()
            assert checklist.id is not None
            for sp in species:
                sp.checklist_id = checklist.id
                session.add(sp)
            session.commit()

    def get_checklists_by_project_id(self, project_id: int) -> Sequence[Checklist]:
        with Session(self.engine) as session:
            statement = select(Checklist).where(Checklist.project_id == project_id)
            return session.exec(statement).all()

    def get_species_for_project(self, project_id: int) -> Sequence[Species]:
        with Session(self.engine) as session:
            statement = (
                select(Species)
                .join(Checklist, col(Species.checklist_id) == col(Checklist.id))
                .where(Checklist.project_id == project_id)
                # Oldest first, so a split observation's parts keep their order
                .order_by(col(Species.id))
            )
            return session.exec(statement).all()

    @staticmethod
    def _project_species(
        session: Session, project_id: int, species_id: int
    ) -> Species | None:
        """An observation, or None if it doesn't exist or is in another project."""
        statement = (
            select(Species)
            .join(Checklist, col(Species.checklist_id) == col(Checklist.id))
            .where(Species.id == species_id, Checklist.project_id == project_id)
        )
        return session.exec(statement).first()

    def next_group_number(self, project_id: int) -> int:
        """A group number that no observation in the project uses yet."""
        with Session(self.engine) as session:
            statement = (
                select(func.max(Species.group_number))
                .join(Checklist, col(Species.checklist_id) == col(Checklist.id))
                .where(Checklist.project_id == project_id)
            )
            highest = session.exec(statement).one()
            return 0 if highest is None else max(highest, DO_NOT_COUNT_GROUP) + 1

    def update_species_group(
        self, project_id: int, species_id: int, new_group: int
    ) -> bool:
        """
        Set an observation's group. Returns False if the observation doesn't
        exist or belongs to a different project.
        """
        with Session(self.engine) as session:
            species = self._project_species(session, project_id, species_id)
            if species is None:
                return False
            species.group_number = new_group
            session.commit()
            return True

    def split_species(
        self, project_id: int, species_id: int, count: int
    ) -> Species | None:
        """
        Move `count` birds from an observation into a new part, in a group of
        its own. The checklist's total for the species doesn't change.

        Returns the new part, or None if the observation isn't in the project.
        Raises ValueError unless 1 <= count < the observation's count.
        """
        new_group = self.next_group_number(project_id)
        with Session(self.engine, expire_on_commit=False) as session:
            species = self._project_species(session, project_id, species_id)
            if species is None:
                return None
            if not 1 <= count < species.count:
                raise ValueError(
                    f"Can split off between 1 and {species.count - 1} birds"
                )
            species.count -= count
            part = Species(
                checklist_id=species.checklist_id,
                species_code=species.species_code,
                comments=None,
                count=count,
                group_number=new_group,
            )
            session.add(part)
            session.commit()
            return part

    def merge_species(self, project_id: int, species_id: int) -> Species | None:
        """
        Fold a part back into the oldest other part of the same species on the
        same checklist.

        Returns the part it was merged into, or None if the observation isn't
        in the project. Raises ValueError if it has no other part.
        """
        with Session(self.engine, expire_on_commit=False) as session:
            part = self._project_species(session, project_id, species_id)
            if part is None:
                return None
            target = session.exec(
                select(Species)
                .where(
                    Species.checklist_id == part.checklist_id,
                    Species.species_code == part.species_code,
                    Species.id != part.id,
                )
                .order_by(col(Species.id))
            ).first()
            if target is None:
                raise ValueError("This observation has not been split")
            target.count += part.count
            if part.comments and not target.comments:
                target.comments = part.comments
            session.delete(part)
            session.commit()
            return target


db = CBCDB(DATABASE_URL)
