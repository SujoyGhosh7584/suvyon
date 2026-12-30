from typing import Literal

from pydantic import Field, field_validator

from app.schemas.base import BaseSchema

ThemeId = Literal["midnight", "dawn", "ocean", "forest", "ember", "aurora", "orchid"]


class UserAppearanceResponse(BaseSchema):
    theme: ThemeId = "midnight"
    font_scale: float = 1.0
    text_color: str | None = None


class UserAppearanceUpdate(BaseSchema):
    theme: ThemeId | None = None
    font_scale: float | None = Field(default=None, ge=0.85, le=1.3)
    text_color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")

    @field_validator("theme", "font_scale")
    @classmethod
    def fields_cannot_be_null(cls, value):
        if value is None:
            raise ValueError("This field cannot be null.")
        return value
