from voice.script import CallContext, assistant_asked_recording, build_instructions, consent_response, mask_phone, should_end_call


def _ctx() -> CallContext:
    return CallContext(
        contributor_name="Aunt Mai",
        recipient_name="Dad",
        organizer_name="Linh",
        occasion="70th birthday",
        prompt="a favorite memory of Dad",
        tone="warm",
        relationship="sister",
    )


def test_instructions_disclose_ai_and_ask_recording_consent():
    text = build_instructions(_ctx()).lower()
    assert "ai helper" in text
    assert "permission to record" in text
    assert "do not continue" in text
    assert "under 18" in text
    assert "never claim to be human" in text


def test_instructions_include_recipient_and_occasion():
    text = build_instructions(_ctx())
    assert "Dad" in text
    assert "70th birthday" in text
    assert "Linh" in text


def test_should_end_on_decline_and_minor_and_wrong_number():
    assert should_end_call("No thanks, I don't want to be recorded") == "declined"
    assert should_end_call("Stop recording") == "declined"
    assert should_end_call("I'm a minor") == "minor_declined"
    assert should_end_call("Please take me off your list") == "opt_out"
    assert should_end_call("I think you have the wrong number") == "wrong_number"
    assert should_end_call("He once fixed my bike in the rain") is None


def test_consent_requires_question_and_explicit_answer():
    assert consent_response("yes", asked=False) is None
    assert consent_response("yesterday was fun", asked=True) is None
    assert consent_response("look, I loved him", asked=True) is None
    assert consent_response("Yes, you can record", asked=True) is True
    assert consent_response("No thanks, don't record me", asked=True) is False
    assert consent_response("I do not consent", asked=True) is False
    assert consent_response("Okay, that's fine", asked=True) is True


def test_assistant_asked_recording_detection():
    assert assistant_asked_recording("May I record this call and use a short clip of your voice in the film?") is True
    assert assistant_asked_recording("Is now an okay time to talk?") is False
    assert assistant_asked_recording("I am an AI helper calling for the organizer.") is False


def test_mask_phone():
    assert mask_phone("+17814838665") == "+1***8665"
    assert mask_phone("12") == "***"
