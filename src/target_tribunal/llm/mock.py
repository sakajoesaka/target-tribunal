"""Offline stand-in for a real model.

Fills any Pydantic schema with placeholder text, citing evidence IDs it finds
in the prompt. Use it to exercise the full pipeline (data fetching, citation
checking, reports) without spending API quota: `--provider mock`.
"""

from __future__ import annotations

import itertools
import re
import types as pytypes
from typing import Any, Literal, Union, get_args, get_origin

from pydantic import BaseModel

from .base import LLM, T

EVIDENCE_ID = re.compile(r"\[([A-Z]+-[A-Za-z0-9._-]+)\]")


class MockLLM(LLM):
    name = "mock"

    def _complete(self, system: str, prompt: str, schema: type[T], temperature: float) -> T:
        ids = list(dict.fromkeys(EVIDENCE_ID.findall(prompt))) or ["NONE-1"]
        role = system.split("\n", 1)[0][:60]
        return schema.model_validate(_fill(schema, itertools.cycle(ids), role))


def _fill(model: type[BaseModel], ids, role: str) -> dict[str, Any]:
    return {name: _value(f.annotation, name, ids, role) for name, f in model.model_fields.items()}


def _value(tp: Any, name: str, ids, role: str) -> Any:
    origin = get_origin(tp)
    if origin is Literal:
        return get_args(tp)[0]
    if origin in (Union, pytypes.UnionType):
        return _value(next(a for a in get_args(tp) if a is not type(None)), name, ids, role)
    if origin is list:
        (inner,) = get_args(tp)
        if name == "evidence_ids":
            return [next(ids), next(ids)]
        return [_value(inner, name, ids, role) for _ in range(2)]
    if isinstance(tp, type) and issubclass(tp, BaseModel):
        return _fill(tp, ids, role)
    if tp is float:
        return 0.5
    if tp is int:
        return 1
    if tp is bool:
        return False
    return f"[mock {name}] placeholder from: {role}"
