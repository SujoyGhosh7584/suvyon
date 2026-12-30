from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.dependencies import get_user_settings_service
from app.api.security import get_current_active_user
from app.api.v1.routes.users import router
from app.models.user import User
from app.models.user_settings import UserSettings
from app.repositories.user_settings_repository import UserSettingsRepository
from app.services.user_settings_service import UserSettingsService


def test_appearance_preferences_are_isolated_by_user_and_validated():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    User.__table__.create(engine)
    UserSettings.__table__.create(engine)
    factory = sessionmaker(engine, expire_on_commit=False)

    with factory() as session:
        first_user = User(
            full_name="First User",
            email="first@example.com",
            hashed_password="unused",
        )
        second_user = User(
            full_name="Second User",
            email="second@example.com",
            hashed_password="unused",
        )
        session.add_all([first_user, second_user])
        session.commit()

        app = FastAPI()
        app.include_router(router)
        active_user = [first_user]
        app.dependency_overrides[get_current_active_user] = lambda: active_user[0]
        app.dependency_overrides[get_user_settings_service] = lambda: UserSettingsService(
            UserSettingsRepository(session)
        )

        with TestClient(app) as client:
            first_settings = client.get("/users/me/settings/appearance")
            assert first_settings.status_code == 200
            assert first_settings.json() == {
                "theme": "midnight",
                "font_scale": 1.0,
                "text_color": None,
            }

            updated = client.patch(
                "/users/me/settings/appearance",
                json={
                    "theme": "dawn",
                    "font_scale": 1.2,
                    "text_color": "#aa22cc",
                },
            )
            assert updated.status_code == 200
            assert updated.json() == {
                "theme": "dawn",
                "font_scale": 1.2,
                "text_color": "#aa22cc",
            }

            active_user[0] = second_user
            second_settings = client.get("/users/me/settings/appearance")
            assert second_settings.status_code == 200
            assert second_settings.json()["theme"] == "midnight"

            invalid = client.patch(
                "/users/me/settings/appearance",
                json={"font_scale": 2},
            )
            assert invalid.status_code == 422

            active_user[0] = first_user
            saved_settings = client.get("/users/me/settings/appearance")
            assert saved_settings.status_code == 200
            assert saved_settings.json()["theme"] == "dawn"
            assert saved_settings.json()["text_color"] == "#aa22cc"

    engine.dispose()
