from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils import validators as v


class EventRsvpIn(BaseModel):
    """Body of ``POST /event-rsvps``.

    The event DATE is never accepted from the client: it is derived on the server from ``event_id``.
    ``extra="forbid"`` rejects an ``event_date`` (or any unknown field) with a 422.
    """

    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(..., max_length=40, examples=["12-december-2026"])
    response: Literal["YES", "NO"]
    full_name: str | None = Field(None, examples=["Rahul Sharma"])
    mobile_number: str | None = Field(None, examples=["9876543210"])
    age: int | None = Field(None, examples=[42])
    member_count: int | None = Field(None, examples=[3], description="People coming, including the respondent (default 1).")

    @field_validator("full_name", "mobile_number", mode="before")
    @classmethod
    def _blank_is_none(cls, value: Any) -> Any:
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        return value

    @field_validator("age", "member_count", mode="before")
    @classmethod
    def _blank_number(cls, value: Any) -> Any:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                return None
            if not value.isascii() or not value.isdigit():
                raise ValueError("must be a whole number")
            return int(value)
        if isinstance(value, bool) or (isinstance(value, float) and not value.is_integer()):
            raise ValueError("must be a whole number")
        return value

    @model_validator(mode="after")
    def _check_details(self) -> EventRsvpIn:
        details = (self.full_name, self.mobile_number, self.age, self.member_count)
        if self.response == "NO":
            if any(d is not None for d in details):
                raise ValueError("A NO response must not contain personal details")
            return self
        if self.full_name is None:
            raise ValueError("Full name is required")
        self.full_name = v.validate_person_name(self.full_name, field="Full name")
        if self.mobile_number is None:
            raise ValueError("Mobile number is required")
        self.mobile_number = v.normalize_mobile(self.mobile_number)
        if self.age is None:
            raise ValueError("Age is required")
        if not 1 <= self.age <= 110:
            raise ValueError("Age must be between 1 and 110")
        if self.member_count is None:
            self.member_count = 1
        if not 1 <= self.member_count <= 20:
            raise ValueError("Number of attendees must be between 1 and 20")
        return self


class EventRsvpReceipt(BaseModel):
    """What the public gets back. Deliberately no id and no echo of personal data."""

    event_id: str
    event_date: str
    response: Literal["YES", "NO"]
    status: Literal["RECORDED"] = "RECORDED"
