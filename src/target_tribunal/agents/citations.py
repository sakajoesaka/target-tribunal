"""Citation enforcement.

After every LLM call we walk the output, strip any evidence ID that is not in
the case file (a hallucinated citation) and record a warning. The judge is
shown the audit, so an agent that fabricates citations loses credibility.
"""

from __future__ import annotations

from pydantic import BaseModel

from ..models import CitationWarning


def enforce(obj: BaseModel, valid_ids: set[str], agent: str) -> CitationWarning | None:
    invalid: list[str] = []

    def walk(node):
        if isinstance(node, BaseModel):
            if "evidence_ids" in type(node).model_fields:
                kept = [i.strip("[] ") for i in node.evidence_ids]
                invalid.extend(i for i in kept if i not in valid_ids)
                node.evidence_ids = [i for i in dict.fromkeys(kept) if i in valid_ids]
            for name in type(node).model_fields:
                walk(getattr(node, name))
        elif isinstance(node, (list, tuple)):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            for item in node.values():
                walk(item)

    walk(obj)
    return CitationWarning(agent=agent, invalid_ids=sorted(set(invalid))) if invalid else None


def cite(ids: list[str]) -> str:
    return " " + " ".join(f"[{i}]" for i in ids) if ids else " (uncited)"
