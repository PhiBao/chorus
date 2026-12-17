from voice.script import CallContext, build_instructions, mask_phone, should_end_call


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
    assert should_end_call("No thanks, I don't want to be recorded") == "declined_or_minor"
    assert should_end_call("I'm a minor") == "declined_or_minor"
    assert should_end_call("I think you have the wrong number") == "wrong_number"
    assert should_end_call("He once fixed my bike in the rain") is None


def test_mask_phone():
    assert mask_phone("+17814838665") == "+1***8665"
    assert mask_phone("12") == "***"
