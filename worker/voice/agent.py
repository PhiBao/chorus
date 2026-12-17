"""Chorus voice worker: places one outbound call and runs the consent-first interview.

Run as CLI (spike):
    python -m voice.agent --phone +1... --name "Aunt Mai" --recipient "Dad" --organizer "Linh"
Run as HTTP service (T06):
    uvicorn voice.agent:app --host 0.0.0.0 --port 8080
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import time
import wave
from datetime import timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from livekit import api, rtc
from livekit.agents import Agent, AgentSession
from livekit.agents.utils import http_context
from livekit.plugins import assemblyai
from livekit.plugins import openai as lk_openai

import sentry_sdk
from .events import post_call_complete, post_event, upload_recording
from render.server import router as render_router
from .script import (
    CallContext,
    DISCLOSURE_VERSION,
    MAX_SECONDS_DEFAULT,
    assistant_asked_recording,
    build_instructions,
    consent_response,
    mask_phone,
    should_end_call,
)

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
if os.getenv("SENTRY_DSN"):
    sentry_sdk.init(dsn=os.getenv("SENTRY_DSN"), traces_sample_rate=0)
log = logging.getLogger("chorus.voice")


def _env(name: str, default: str | None = None) -> str:
    value = os.getenv(name, default)
    if value is None or value == "":
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


class RemoteAudioRecorder:
    """Records the remote (phone) participant's audio to a 16k mono WAV."""

    def __init__(self, out_path: Path):
        self.out_path = out_path
        self._pcm = bytearray()
        self._tasks: set[asyncio.Task[None]] = set()
        self._sample_rate = 16000
        self._enabled = False

    def enable(self) -> None:
        """Start retaining audio only after explicit recording consent."""
        self._enabled = True

    def discard(self) -> None:
        """Drop any retained audio and stop retaining more (consent revoked/declined)."""
        self._enabled = False
        self._pcm.clear()

    def attach(self, room: rtc.Room, agent_identity: str) -> None:
        def on_track(track: rtc.RemoteTrack, publication: rtc.RemoteTrackPublication, participant: rtc.RemoteParticipant):
            if track.kind == rtc.TrackKind.KIND_AUDIO and participant.identity != agent_identity:
                log.info("recording remote audio from %s", participant.identity)
                self._tasks.add(asyncio.create_task(self._drain(track)))

        room.on("track_subscribed", on_track)

    async def _drain(self, track: rtc.RemoteTrack) -> None:
        try:
            stream = rtc.AudioStream(track, sample_rate=self._sample_rate, num_channels=1)
            async for event in stream:
                if not self._enabled:
                    continue
                frame = event.frame
                self._pcm.extend(bytes(frame.data))
        except Exception as exc:  # noqa: BLE001
            log.warning("recording stream ended: %s", exc.__class__.__name__)

    async def close(self) -> int:
        for task in list(self._tasks):
            task.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)
        if not self._enabled or not self._pcm:
            self._pcm.clear()
            return 0
        self.out_path.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(self.out_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(self._sample_rate)
            wf.writeframes(bytes(self._pcm))
        return len(self._pcm) // 2 // self._sample_rate


async def run_call(payload: dict[str, Any]) -> dict[str, Any]:
    """Place one outbound call and run the interview. Returns a summary dict."""
    call_id = str(payload.get("callId") or f"spike-{int(time.time())}")
    phone = payload["phone"]
    ctx = CallContext(
        contributor_name=payload.get("contributorName", "there"),
        recipient_name=payload.get("recipientName", "someone special"),
        organizer_name=payload.get("organizerName", "a friend"),
        occasion=payload.get("occasion", "a celebration"),
        prompt=payload.get("prompt", "a favorite memory"),
        tone=payload.get("tone", "warm"),
        relationship=payload.get("relationship", ""),
        memories=list(payload.get("memories") or []),
    )
    max_seconds = int(payload.get("maxSeconds") or os.getenv("CALL_MAX_SECONDS") or MAX_SECONDS_DEFAULT)
    room_name = payload.get("roomName") or f"chorus-{call_id}"
    out_dir = Path(payload.get("outDir") or "/tmp/opencode/voice-spike")
    out_dir.mkdir(parents=True, exist_ok=True)
    wav_path = out_dir / f"{call_id}.wav"
    summary_path = out_dir / f"{call_id}.json"
    callback_url = payload.get("callbackUrl")
    shared_secret = payload.get("workerSecret") or os.getenv("WORKER_SHARED_SECRET")

    livekit_url = _env("LIVEKIT_URL")
    livekit_key = _env("LIVEKIT_API_KEY")
    livekit_secret = _env("LIVEKIT_API_SECRET")
    trunk_id = _env("LIVEKIT_SIP_TRUNK_ID")
    assembly_key = _env("ASSEMBLYAI_API_KEY")
    llm_key = _env("FIREWORKS_API_KEY")
    llm_base = os.getenv("LLM_BASE_URL", "https://api.fireworks.ai/inference/v1")
    llm_model = os.getenv("CALL_AGENT_MODEL", "auto")

    summary: dict[str, Any] = {
        "callId": call_id,
        "status": "failed",
        "disclosureVersion": DISCLOSURE_VERSION,
        "phoneMasked": mask_phone(phone),
        "startedAt": time.time(),
        "events": [],
    }

    async def emit(event_type: str, data: dict[str, Any] | None = None) -> None:
        event = {"type": event_type, "callId": call_id, "at": time.time(), "data": data or {}}
        summary["events"].append(event)
        await post_event(
            (callback_url.rstrip("/") + "/api/worker/call-event") if callback_url else None,
            shared_secret,
            event,
        )

    room = rtc.Room()
    session: AgentSession | None = None
    recorder = RemoteAudioRecorder(wav_path)
    lkapi = api.LiveKitAPI(livekit_url, livekit_key, livekit_secret)
    transcript: list[dict[str, Any]] = []
    consent_state = {"asked": False, "recording": False, "declined": False, "reason": None}

    try:
        async with http_context.open():
            token = (
                api.AccessToken(livekit_key, livekit_secret)
                .with_identity("chorus-agent")
                .with_name("Chorus")
                .with_grants(api.VideoGrants(room_join=True, room=room_name))
                .to_jwt()
            )
            await room.connect(livekit_url, token)
            recorder.attach(room, "chorus-agent")

            session = AgentSession(
                stt=assemblyai.STT(api_key=assembly_key),
                tts=assemblyai.TTS(api_key=assembly_key),
                llm=lk_openai.LLM(model=llm_model, api_key=llm_key, base_url=llm_base),
            )

            @session.on("user_input_transcribed")
            def on_user_input(ev: Any) -> None:
                if not getattr(ev, "is_final", False):
                    return
                text = getattr(ev, "transcript", "") or ""
                if not text:
                    return
                transcript.append({"role": "user", "text": text, "at": time.time()})
                asyncio.create_task(emit("transcript.turn", {"role": "user", "text": text}))
                reason = should_end_call(text)
                if reason:
                    if not consent_state["declined"]:
                        consent_state["declined"] = True
                        consent_state["reason"] = reason
                        if consent_state["recording"]:
                            consent_state["recording"] = False
                            recorder.discard()
                        if reason == "opt_out":
                            asyncio.create_task(emit("optout.requested", {"reason": "call_request"}))
                        if reason == "wrong_number":
                            asyncio.create_task(emit("wrong_number.detected", {}))
                        else:
                            asyncio.create_task(emit("consent.declined", {"reason": reason}))
                    return
                if not consent_state["recording"]:
                    decision = consent_response(text, bool(consent_state["asked"]))
                    if decision is True:
                        consent_state["recording"] = True
                        consent_state["reason"] = None
                        recorder.enable()
                        asyncio.create_task(emit("consent.recorded", {"recordingConsent": True}))
                    elif decision is False:
                        consent_state["declined"] = True
                        consent_state["reason"] = "declined"
                        asyncio.create_task(emit("consent.declined", {"reason": "declined"}))

            @session.on("conversation_item_added")
            def on_item(ev: Any) -> None:
                item = getattr(ev, "item", None)
                if item is None:
                    return
                role = getattr(item, "role", None)
                text = getattr(item, "text_content", None)
                if role == "assistant" and text:
                    transcript.append({"role": "assistant", "text": text, "at": time.time()})
                    asyncio.create_task(emit("transcript.turn", {"role": "assistant", "text": text}))
                    if assistant_asked_recording(text):
                        consent_state["asked"] = True

            @session.on("error")
            def on_error(ev: Any) -> None:
                log.warning("session error: %s", ev)

            instructions = build_instructions(ctx, max_seconds=max_seconds)
            await session.start(agent=Agent(instructions=instructions), room=room)
            await emit("call.dialing", {"roomName": room_name})

            dial = api.CreateSIPParticipantRequest(
                sip_trunk_id=trunk_id,
                sip_call_to=phone,
                room_name=room_name,
                participant_identity="contributor",
                participant_name=ctx.contributor_name,
                wait_until_answered=True,
                ringing_timeout=timedelta(seconds=30),
                max_call_duration=timedelta(seconds=max_seconds + 30),
            )
            participant = await lkapi.sip.create_sip_participant(dial)
            summary["sipParticipantId"] = getattr(participant, "participant_id", None)
            summary["answeredAt"] = time.time()
            await emit("call.connected", {"sipParticipantId": summary["sipParticipantId"]})

            # Begin the disclosure + consent script only after someone answers.
            session.generate_reply(
                instructions=(
                    f"Someone just answered the phone. Greet {ctx.contributor_name} now, say you are an AI "
                    f"helper calling for {ctx.organizer_name}, ask if now is an okay time, explain you want "
                    f"one memory of {ctx.recipient_name}. Ask permission to record as a separate question and "
                    f"wait for a clear yes or no before recording or starting the interview."
                )
            )

            deadline = time.time() + max_seconds
            while time.time() < deadline:
                await asyncio.sleep(0.5)
                if not room.isconnected() or room.num_participants <= 1:
                    break
                if consent_state["declined"]:
                    await asyncio.sleep(2.0)
                    break

            summary["status"] = "completed"
            summary["endedAt"] = time.time()
            summary["durationSec"] = round(summary["endedAt"] - summary["startedAt"], 1)
            summary["consent"] = consent_state
            await emit("call.completed", {"durationSec": summary["durationSec"], "consent": consent_state})
    except Exception as exc:  # noqa: BLE001
        sentry_sdk.capture_exception(exc)
        log.exception("call failed")
        summary["status"] = "failed"
        summary["error"] = f"{exc.__class__.__name__}: {exc}"
        summary["endedAt"] = time.time()
        await emit("call.failed", {"error": summary["error"]})
    finally:
        try:
            if session is not None:
                await session.shutdown()
        except Exception:  # noqa: BLE001
            pass
        try:
            await room.disconnect()
        except Exception:  # noqa: BLE001
            pass
        try:
            await lkapi.aclose()
        except Exception:  # noqa: BLE001
            pass
        summary["recordingSeconds"] = await recorder.close()
        if consent_state.get("recording"):
            summary["recordingPath"] = str(wav_path)
        else:
            wav_path.unlink(missing_ok=True)
            summary["recordingPath"] = None
        summary["transcript"] = transcript
        summary_path.write_text(json.dumps(summary, indent=2))
        log.info("call %s finished status=%s duration=%s", call_id, summary.get("status"), summary.get("durationSec"))
        if callback_url:
            storage_id = None
            if consent_state.get("recording") and summary.get("recordingSeconds", 0) > 0:
                storage_id = await upload_recording(callback_url, shared_secret, call_id, str(wav_path))
            if summary.get("status") == "failed":
                final_status = "failed"
            else:
                reason = consent_state.get("reason")
                final_status = {
                    "opt_out": "declined",
                    "minor_declined": "minor_declined",
                    "wrong_number": "wrong_number",
                    "declined": "declined",
                }.get(str(reason or ""), "completed")
            transcript_text = " ".join(f"{t['role']}: {t['text']}" for t in transcript)
            payload = {
                "callId": call_id,
                "status": final_status,
                "durationSec": summary.get("durationSec"),
                "recordingStorageId": storage_id,
                "recordingSeconds": summary.get("recordingSeconds"),
                "transcript": transcript,
                "transcriptText": transcript_text,
                "consentRecording": bool(consent_state.get("recording")),
                "outcome": consent_state.get("reason"),
                "error": summary.get("error"),
            }
            await post_call_complete(callback_url, shared_secret, {k: v for k, v in payload.items() if v is not None})

    return summary


# ---- HTTP service for Convex dispatch (T06) ----

app = FastAPI(title="chorus-voice-worker")
app.include_router(render_router)
_active: dict[str, asyncio.Task[Any]] = {}


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "service": "chorus-voice"}


@app.post("/call")
async def start_call(payload: dict[str, Any], x_worker_secret: str | None = Header(default=None)) -> dict[str, Any]:
    """Runs the call and holds the HTTP request open so Fly keeps the machine awake until the call ends."""
    expected = os.getenv("WORKER_SHARED_SECRET")
    if not expected or x_worker_secret != expected:
        raise HTTPException(status_code=401, detail="unauthorized")
    call_id = str(payload.get("callId") or "")
    if not call_id or not payload.get("phone"):
        raise HTTPException(status_code=400, detail="callId and phone required")
    if call_id in _active:
        return {"accepted": True, "duplicate": True}
    task = asyncio.create_task(run_call(payload))
    _active[call_id] = task
    try:
        summary = await task
    finally:
        _active.pop(call_id, None)
    return {"accepted": True, "callId": call_id, "summary": summary}


@app.get("/twiml/forward")
async def twiml_forward():
    """Optional Twilio bridge: forward a Twilio number to the founder's phone for validation calls."""
    from fastapi.responses import Response
    target = os.getenv("TWILIO_FORWARD_TO", "")
    if not target:
        return Response(content="<Response><Say>Not configured.</Say></Response>", media_type="application/xml")
    xml = f"<Response><Dial callerId='+18043151987'>{target}</Dial></Response>"
    return Response(content=xml, media_type="application/xml")


def main() -> None:
    parser = argparse.ArgumentParser(description="Place one Chorus contributor call (spike CLI)")
    parser.add_argument("--phone", required=True)
    parser.add_argument("--name", default="there")
    parser.add_argument("--recipient", default="Dad")
    parser.add_argument("--organizer", default="Linh")
    parser.add_argument("--occasion", default="birthday")
    parser.add_argument("--prompt", default="a favorite memory")
    parser.add_argument("--tone", default="warm")
    parser.add_argument("--relationship", default="")
    parser.add_argument("--max-seconds", type=int, default=MAX_SECONDS_DEFAULT)
    parser.add_argument("--out-dir", default="/tmp/opencode/voice-spike")
    args = parser.parse_args()
    payload = {
        "callId": f"spike-{int(time.time())}",
        "phone": args.phone,
        "contributorName": args.name,
        "recipientName": args.recipient,
        "organizerName": args.organizer,
        "occasion": args.occasion,
        "prompt": args.prompt,
        "tone": args.tone,
        "relationship": args.relationship,
        "maxSeconds": args.max_seconds,
        "outDir": args.out_dir,
    }
    result = asyncio.run(run_call(payload))
    print(json.dumps({k: v for k, v in result.items() if k != "transcript"}, indent=2))
    print(f"transcript_turns={len(result.get('transcript', []))}")


if __name__ == "__main__":
    main()
