"""Request bodies for the staff-only Find / Recover Pass workflow (app/api/v1/pass_recovery.py)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils import validators as v

# The kind of photo ID the volunteer looked at. Only the TYPE is recorded, never an ID number.
IdType = Literal["AADHAAR", "VOTER_ID", "DRIVING_LICENCE", "PAN", "PASSPORT", "OTHER"]


class RecoverySearchIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mobile: str = Field(..., min_length=10, max_length=20, description="Registered mobile number (+91 accepted)")

    @field_validator("mobile")
    @classmethod
    def _mobile(cls, value: str) -> str:
        return v.normalize_mobile(value, field="Mobile number")


class RecoveryVerifyIn(BaseModel):
    """What the family told the volunteer, plus the volunteer's statement that photo ID was checked.

    At least TWO of the four details must match the booking. None of them is shown by the search step.
    """

    model_config = ConfigDict(extra="forbid")
    ref: str = Field(..., min_length=20, max_length=1500)
    id_checked: bool = Field(..., description="The volunteer has seen a photo ID of the person asking")
    id_type: IdType
    coordinator_name: str | None = Field(None, max_length=100)
    member_name: str | None = Field(None, max_length=100, description="Any one family member's full name")
    city: str | None = Field(None, max_length=100)
    pincode: str | None = Field(None, max_length=6)

    @field_validator("id_checked")
    @classmethod
    def _must_be_checked(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Confirm that you have checked a photo ID before verifying")
        return value


class RecoveryGrantIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    grant: str = Field(..., min_length=20, max_length=1500)


class RecoveryImageIn(RecoveryGrantIn):
    format: Literal["png", "svg"] = "png"
    scale: int = Field(8, ge=2, le=20)


class RecoveryReissueIn(RecoveryGrantIn):
    confirm: bool = Field(..., description="The volunteer confirms the old pass will stop working")

    @field_validator("confirm")
    @classmethod
    def _must_confirm(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Confirm that the old pass will stop working")
        return value
