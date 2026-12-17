"""Consent-first call script for Chorus voice contributors.

Pure, testable helpers. The LiveKit agent imports these to build instructions and
decide when a call must end.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import re

DISCLOSURE_VERSION = "v1"

MAX_SECONDS_DEFAULT = 360
MAX_FOLLOWUPS = 2

# Phrases that must end the call politely without recording/using the story.
OPT_OUT_PHRASES = (
    "take me off",
    "remove my number",
    "stop calling",
    "do not call me",
    "don't call me",
)
MINOR_PHRASES = (
    "i'm a minor",
    "i am a minor",
    "i am under 18",
    "i'm under 18",
    "under eighteen",
)
END_PHRASES = (
    "don't record",
    "do not record",
    "stop recording",
    "no thanks",
    "not comfortable",
    "don't want to",
    "do not want to",
    "i do not consent",
    "i don't consent",
    "no recording",
)
WRONG_NUMBER_PHRASES = (
    "wrong number",
    "who is this",
    "never heard of",
    "don't know them",
    "do not know them",
    "no one by that name",
)
RECORDING_QUESTION_RE = re.compile(r"\b(record|recording|clip of your voice)\b", re.I)
AFFIRMATIVE_RE = re.compile(
    r"\b(yes|yeah|yep|yup|sure|okay|ok|go ahead|that's fine|that is fine|i consent|you can record|you may record|please record)\b",
    re.I,
)
NEGATIVE_RE = re.compile(r"\b(no|nope|don't|do not|not comfortable|stop|i do not consent|i don't consent|no recording)\b", re.I)


@dataclass
class CallContext:
    contributor_name: str
    recipient_name: str
    organizer_name: str
    occasion: str = "birthday"
    prompt: str = "a favorite memory"
    tone: str = "warm"
    relationship: str = ""
    memories: list[str] = field(default_factory=list)


def build_instructions(ctx: CallContext, max_seconds: int = MAX_SECONDS_DEFAULT) -> str:
    """Return the system instructions for the contributor call."""
    memories = ""
    if ctx.memories:
        memories = (
            "\nThings you remember from earlier conversations (use lightly, only if natural; "
            "do not invent facts):\n- " + "\n- ".join(ctx.memories[:3]) + "\n"
        )
    return f"""You are Chorus, a warm, unhurried AI helper calling on behalf of {ctx.organizer_name}.
You are helping make a short film for {ctx.recipient_name} ({ctx.occasion}).
You are calling {ctx.contributor_name}{f" ({ctx.relationship})" if ctx.relationship else ""}.

OPENING (say this first, in your own natural words, short sentences):
1. Say hello and say clearly that you are an AI helper calling for {ctx.organizer_name}.
2. Ask if now is an okay time to talk for a few minutes.
3. Explain you are collecting one memory of {ctx.recipient_name} for a film.
4. After they agree to talk, ask permission to record as a separate, clear question: "May I record this call and use a short clip of your voice in the film? Please say yes or no to recording."
   Do not continue with the interview or start recording until they clearly say yes to recording.
   If they say no, thank them warmly, do not record or keep their story, and end the call.

INTERVIEW:
- Ask for one specific memory: "{ctx.prompt}".
- Tone: {ctx.tone}.
- Listen without interrupting. Let silences breathe. Do not rush.
- Ask at most {MAX_FOLLOWUPS} short follow-up questions about concrete details (where, when, what someone said, how it felt). Do not interrogate.
- Never claim to be human. Never invent facts or put words in their mouth.
- Do not give medical, legal, or financial advice.
- If they say it is a wrong number or they do not know {ctx.recipient_name}, apologize, do not share personal details, and end the call.
- If they say they are under 18, say thank you and that you can only record adults, then end the call.
- If they ask to stop or not be recorded, stop immediately and end warmly.
- If they mention something painful, be gentle; it is fine to say "we can stop there."
- Keep the whole call under {max_seconds // 60} minutes. When they finish the memory, thank them by name, say the film will be shared by {ctx.organizer_name}, and say goodbye.
{memories}"""


def should_end_call(transcript: str) -> str | None:
    """Return a terminal reason if contributor text requires ending the call."""
    text = (transcript or "").lower()
    for phrase in OPT_OUT_PHRASES:
        if phrase in text:
            return "opt_out"
    for phrase in MINOR_PHRASES:
        if phrase in text:
            return "minor_declined"
    for phrase in END_PHRASES:
        if phrase in text:
            return "declined"
    for phrase in WRONG_NUMBER_PHRASES:
        if phrase in text:
            return "wrong_number"
    return None


def assistant_asked_recording(text: str) -> bool:
    """True when the assistant's turn actually asks about recording/clip permission."""
    if not text:
        return False
    return bool(RECORDING_QUESTION_RE.search(text)) and ("?" in text or "permission" in text.lower() or "alright" in text.lower() or "may i" in text.lower() or "can i" in text.lower())


def consent_response(text: str, asked: bool) -> bool | None:
    """Return True/False for a recording-consent response, or None if ambiguous/not asked.

    Only call this after the assistant has explicitly asked the recording question. Word
    boundaries prevent false positives like "yesterday" or "look" marking consent.
    """
    if not asked:
        return None
    cleaned = (text or "").strip()
    if not cleaned:
        return None
    if should_end_call(cleaned) is not None:
        return False
    if NEGATIVE_RE.search(cleaned):
        return False
    if AFFIRMATIVE_RE.search(cleaned):
        return True
    return None


def mask_phone(phone: str) -> str:
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) < 4:
        return "***"
    return f"+{digits[:1]}***{digits[-4:]}"
