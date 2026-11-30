"""HTTP API for the web app.

    POST /api/trial   {target, disease?, rounds?, accessCode?}  -> text/event-stream
    GET  /api/screen?disease=...   -> the neglect docket (no LLM, no quota)
    GET  /api/health

Each server-sent event is one pipeline event (see pipeline.stream_case):
phase, log, case, investigating, report, warning, turn, verdict, error.

Live trials spend LLM quota, so when TRIBUNAL_ACCESS_CODE is set, requests
must include it. Run locally with:  uv run uvicorn target_tribunal.server:app --reload
"""

from __future__ import annotations

import hmac
import json
import os
import re
from collections.abc import Iterator
from dataclasses import asdict

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from .config import Settings
from .llm import get_llm
from .pipeline import stream_case
from .screen import screen

app = FastAPI(title="Target Tribunal API", docs_url="/api/docs", openapi_url="/api/openapi.json")


class TrialRequest(BaseModel):
    target: str = Field(min_length=1, max_length=30)
    disease: str | None = Field(default=None, max_length=120)
    rounds: int = Field(default=2, ge=1, le=3)
    accessCode: str | None = None
    # True when the target came off the neglect docket. Only a flag: the server
    # re-runs the screen itself, so no number or sentence from the browser ever
    # reaches an agent's prompt.
    fromScreen: bool = False

    @field_validator("target")
    @classmethod
    def gene_symbol(cls, v: str) -> str:
        v = v.strip()
        if not re.fullmatch(r"[A-Za-z0-9-]{1,30}", v):
            raise ValueError("target must be a gene symbol, e.g. PCSK9")
        return v.upper()


@app.get("/api/health")
def health() -> dict:
    s = Settings.from_env()
    return {"ok": True, "provider": s.provider, "model": s.model,
            "llmConfigured": s.provider == "mock" or bool(s.gemini_api_key),
            "accessCodeRequired": bool(os.getenv("TRIBUNAL_ACCESS_CODE"))}


@app.get("/api/screen")
def screen_disease(disease: str, top: int = 50) -> dict:
    """Rank a disease's targets by neglect. Deterministic, so no access code and
    no LLM quota: this is database arithmetic, and a client may call it freely."""
    disease = disease.strip()
    if not 2 <= len(disease) <= 120:
        raise HTTPException(status_code=422, detail="disease must be 2-120 characters")
    top = max(10, min(100, top))

    settings = Settings.from_env()
    try:
        efo_id, name, rows, warning = screen(disease, settings, top=top, log=lambda *_: None)
    except SystemExit as e:  # unknown disease name
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:  # noqa: BLE001 - Open Targets down or changed
        raise HTTPException(status_code=502, detail=f"Open Targets could not be screened: {type(e).__name__}")

    return {
        "diseaseId": efo_id, "disease": name, "warning": warning,
        "rows": [asdict(r) for r in rows],
    }


def _sse(event: dict) -> str:
    return f"event: {event['type']}\ndata: {json.dumps(event, default=str)}\n\n"


@app.post("/api/trial")
def trial(req: TrialRequest) -> StreamingResponse:
    required = os.getenv("TRIBUNAL_ACCESS_CODE")
    if required and not hmac.compare_digest((req.accessCode or "").encode(), required.encode()):
        raise HTTPException(status_code=401, detail="Wrong or missing access code")

    settings = Settings.from_env()
    try:
        llm = get_llm(settings)
    except SystemExit:  # e.g. GEMINI_API_KEY not set on the server
        raise HTTPException(status_code=503, detail="Live trials are not configured on this server yet (no AI key).")

    def events() -> Iterator[str]:
        try:
            for ev in stream_case(req.target, req.disease, llm, settings, rounds=req.rounds,
                                  from_screen=req.fromScreen):
                yield _sse(ev)
        except SystemExit as e:  # raised for user-facing problems, e.g. unknown gene
            yield _sse({"type": "error", "message": str(e)})
        except Exception as e:  # noqa: BLE001 - report anything else to the client, then stop
            yield _sse({"type": "error", "message": f"{type(e).__name__}: {e}"})

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
