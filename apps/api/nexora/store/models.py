"""Rows of the evidence store and the audit trail. Part A: Advait.

These records belong to the store, not to the shared agent contracts: agents
return plain Evidence, and the orchestrator adds the run and the agent when it
saves them. So they live here rather than in nexora/schemas/. The consent store
needs no model: it keeps one encrypted Goal per run.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Self

from pydantic import AwareDatetime, Field, field_validator, model_validator

from nexora.schemas import AgentName, Evidence, NexoraModel


def _to_utc(value: datetime) -> datetime:
    """Same moment, written in UTC, whatever time zone the caller or the database used."""
    return value.astimezone(UTC)


class EvidenceRecord(Evidence):
    """One Evidence record as saved in the evidence store, tagged with its run and agent."""

    run_id: str = Field(min_length=1, description="Run the evidence belongs to.")
    agent: AgentName = Field(description="Agent that produced the evidence.")

    @field_validator("retrieved_at")
    @classmethod
    def _retrieved_at_in_utc(cls, value: datetime) -> datetime:
        return _to_utc(value)

    @classmethod
    def from_evidence(cls, evidence: Evidence, run_id: str, agent: AgentName) -> EvidenceRecord:
        return cls(**evidence.model_dump(), run_id=run_id, agent=agent)


class ToolCall(NexoraModel):
    """One tool a node used. Names and ids only: never goal inputs or other personal data."""

    name: str = Field(
        min_length=1,
        description="Tool or function called, e.g. 'bayanat.get_resource' or 'engine.simulate'.",
    )
    resource_id: str | None = Field(
        default=None, description="Bayanat resource GUID the call read, if it read one."
    )


class AuditEntry(NexoraModel):
    """One node of one run: what ran, with which model and prompt, which tools, and when."""

    run_id: str = Field(min_length=1, description="Run the node belongs to.")
    node: str = Field(min_length=1, description="Graph node name, e.g. 'market' or 'quality_gate'.")
    model: str | None = Field(
        default=None, description="LLM_MODEL the node called; None when it called no model."
    )
    prompt_version: str | None = Field(
        default=None,
        description="Version label of the prompt the node sent; None when it called no model.",
    )
    tool_calls: list[ToolCall] = Field(
        default_factory=list, description="Tools the node used, in call order."
    )
    started_at: AwareDatetime = Field(description="When the node started (UTC).")
    finished_at: AwareDatetime = Field(description="When the node finished (UTC).")

    @field_validator("started_at", "finished_at")
    @classmethod
    def _times_in_utc(cls, value: datetime) -> datetime:
        return _to_utc(value)

    @model_validator(mode="after")
    def _finished_after_start(self) -> Self:
        if self.finished_at < self.started_at:
            raise ValueError("finished_at is before started_at")
        return self
