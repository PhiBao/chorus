"""Signed event posting from the worker to Convex HTTP endpoints."""
from __future__ import annotations

import logging
from typing import Any

import httpx

log = logging.getLogger("chorus.events")


async def post_event(
    callback_url: str | None,
    shared_secret: str | None,
    payload: dict[str, Any],
    timeout: float = 10.0,
) -> bool:
    """POST a worker event to Convex. Returns True on 2xx; never raises."""
    if not callback_url:
        log.info("no callback url; event=%s", payload.get("type"))
        return False
    headers = {"content-type": "application/json"}
    if shared_secret:
        headers["x-worker-secret"] = shared_secret
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(callback_url, json=payload, headers=headers)
            if res.status_code >= 300:
                log.warning("callback failed status=%s", res.status_code)
                return False
            return True
    except Exception as exc:  # noqa: BLE001
        log.warning("callback error: %s", exc.__class__.__name__)
        return False


async def upload_recording(
    callback_url: str | None,
    shared_secret: str | None,
    call_id: str,
    wav_path: str,
    timeout: float = 120.0,
) -> str | None:
    """Upload the WAV recording to Convex storage. Returns storageId or None."""
    if not callback_url:
        return None
    try:
        data = open(wav_path, "rb").read()
        if not data:
            return None
        headers = {
            "content-type": "audio/wav",
            "x-call-id": call_id,
        }
        if shared_secret:
            headers["x-worker-secret"] = shared_secret
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(callback_url.rstrip("/") + "/api/worker/recording", content=data, headers=headers)
            if res.status_code >= 300:
                log.warning("recording upload failed status=%s", res.status_code)
                return None
            body = res.json()
            return body.get("storageId") if isinstance(body, dict) else None
    except Exception as exc:  # noqa: BLE001
        log.warning("recording upload error: %s", exc.__class__.__name__)
        return None


async def post_call_complete(
    callback_url: str | None,
    shared_secret: str | None,
    payload: dict,
    timeout: float = 30.0,
) -> bool:
    if not callback_url:
        return False
    headers = {"content-type": "application/json"}
    if shared_secret:
        headers["x-worker-secret"] = shared_secret
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(callback_url.rstrip("/") + "/api/worker/call-complete", json=payload, headers=headers)
            return res.status_code < 300
    except Exception as exc:  # noqa: BLE001
        log.warning("call-complete error: %s", exc.__class__.__name__)
        return False
