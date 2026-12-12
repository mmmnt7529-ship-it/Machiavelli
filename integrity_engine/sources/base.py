"""Common provider result type: data plus an honest connection status."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any

from ..models import Evidence


class Status(str, Enum):
    OK = "connected"
    NOT_CONFIGURED = "not configured"
    UNAVAILABLE = "unavailable"
    NO_MATCH = "connected, nothing found for this match"


@dataclass
class ProviderResult:
    provider: str
    status: Status
    evidence: list[Evidence] = field(default_factory=list)
    data: Any = None
    message: str = ""

    @property
    def queried(self) -> bool:
        return self.status in (Status.OK, Status.NO_MATCH)
