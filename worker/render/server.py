"""Render endpoints mounted into the worker FastAPI app."""
from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path
from typing import Any

import sentry_sdk
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask

from .ffmpeg_plan import render_film, validate_manifest

router = APIRouter()


def _check_secret(x_worker_secret: str | None) -> None:
    expected = os.getenv('WORKER_SHARED_SECRET')
    if not expected or x_worker_secret != expected:
        raise HTTPException(status_code=401, detail='unauthorized')


@router.get('/render/health')
async def render_health() -> dict[str, Any]:
    return {'ok': True, 'service': 'chorus-render'}


@router.post('/render')
async def render_endpoint(payload: dict[str, Any], x_worker_secret: str | None = Header(default=None)):
    _check_secret(x_worker_secret)
    manifest = payload.get('manifest') if isinstance(payload, dict) else None
    if not isinstance(manifest, dict):
        raise HTTPException(status_code=400, detail='manifest required')
    errors = validate_manifest(manifest)
    if errors:
        return JSONResponse(status_code=400, content={'ok': False, 'errors': errors})
    out = Path(tempfile.mkdtemp(prefix='chorus-out-')) / 'film.mp4'
    try:
        await render_film(manifest, out)
    except Exception as exc:  # noqa: BLE001
        sentry_sdk.capture_exception(exc)
        return JSONResponse(status_code=500, content={'ok': False, 'error': str(exc)[:500]})
    return FileResponse(
        str(out),
        media_type='video/mp4',
        filename='chorus-film.mp4',
        background=BackgroundTask(shutil.rmtree, out.parent, True),
    )
