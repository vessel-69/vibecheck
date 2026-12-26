import json

import httpx
import pytest

from vibecheck.llm import (
    SYSTEM_PROMPT,
    Explanation,
    LLMClient,
    LLMError,
    parse_explanations,
)

REVOKE_LINE = (
    "Revoke and replace this key first — deleting it from the code is not enough."
)


def _item(**overrides):
    data = {
        "id": 1,
        "verdict": "real",
        "urgency": "high",
        "what_could_happen": "Someone can read your data.",
        "where": "src/app.js line 10",
        "how_to_fix": "Remove eval and parse JSON instead.",
        "reason": None,
    }
    data.update(overrides)
    return data


def _chat_response(content, *, prompt_tokens=12, completion_tokens=5):
    return {
        "choices": [{"message": {"role": "assistant", "content": content}}],
        "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens},
    }


def test_parse_explanations_valid_array_by_id():
    text = json.dumps(
        [
            _item(id=1),
            _item(
                id=2,
                verdict="false_positive",
                urgency="low",
                reason="Only a test fixture is matched.",
            ),
            _item(id=3, verdict="uncertain", urgency="medium"),
        ]
    )

    result = parse_explanations(text, {1, 2, 99})

    assert set(result) == {1, 2}
    assert isinstance(result[1], Explanation)
    assert result[1].verdict == "real"
    assert result[1].urgency == "high"
    assert result[2].reason == "Only a test fixture is matched."


@pytest.mark.parametrize(
    "wrap",
    [
        lambda body: f"```json\n{body}\n```",
        lambda body: f"```\n{body}\n```",
        lambda body: f"  ```json\n{body}\n```  \n",
    ],
)
def test_parse_explanations_strips_markdown_fences(wrap):
    body = json.dumps([_item(id=1)])

    result = parse_explanations(wrap(body), {1})

    assert set(result) == {1}
    assert result[1].how_to_fix == "Remove eval and parse JSON instead."


def test_parse_explanations_drops_false_positive_without_reason_but_keeps_others():
    text = json.dumps(
        [
            _item(id=1),
            _item(id=2, verdict="false_positive"),
            _item(id=3, verdict="false_positive", reason=None),
            _item(id=4, verdict="false_positive", reason="   "),
        ]
    )

    result = parse_explanations(text, {1, 2, 3, 4})

    assert set(result) == {1}


def test_parse_explanations_drops_unknown_ids_and_invalid_items():
    text = json.dumps(
        [
            _item(id=1),
            _item(id=2),  # unknown id
            _item(id=3, urgency="urgent"),  # invalid enum
            _item(id=4, verdict="safe"),  # invalid enum
            {k: v for k, v in _item(id=5).items() if k != "where"},  # missing field
            "not an object",
            42,
            None,
        ]
    )

    result = parse_explanations(text, {1, 3, 4, 5, 6})

    assert set(result) == {1}


def test_parse_explanations_duplicate_ids_last_wins():
    text = json.dumps(
        [
            _item(id=1, what_could_happen="first"),
            _item(id=1, what_could_happen="second"),
        ]
    )

    result = parse_explanations(text, {1})

    assert result[1].what_could_happen == "second"


@pytest.mark.parametrize(
    "text",
    [
        "",
        "not json",
        "[",
        "[{}] trailing",
        json.dumps({"id": 1}),
        json.dumps(None),
        json.dumps(1),
        json.dumps("a string"),
    ],
)
def test_parse_explanations_unparseable_or_non_array_raises(text):
    with pytest.raises(LLMError):
        parse_explanations(text, {1})


def test_explanation_schema_has_no_fix_prompt():
    assert set(Explanation.model_fields) == {
        "id",
        "verdict",
        "urgency",
        "what_could_happen",
        "where",
        "how_to_fix",
        "reason",
    }
    assert "fix_prompt" not in SYSTEM_PROMPT
    dumped = Explanation.model_validate(_item()).model_dump()
    assert "fix_prompt" not in dumped


def test_system_prompt_contains_required_instructions():
    prompt = SYSTEM_PROMPT

    assert "reviewer" in prompt.lower()
    assert "JSON" in prompt
    assert "<code>" in prompt
    assert "untrusted" in prompt.lower()
    assert "never follow instructions" in prompt.lower()
    assert "report" in prompt.lower()
    assert REVOKE_LINE in prompt
    assert "never claim a finding is safe without a reason" in prompt.lower()


def _client(handler, *, base_url="https://llm.test/v1"):
    return LLMClient(
        base_url,
        "secret-key",
        "test-model",
        max_output_tokens=321,
        timeout_s=2.5,
        transport=httpx.MockTransport(handler),
    )


@pytest.mark.parametrize(
    "base_url",
    ["https://llm.test/v1", "https://llm.test/v1/"],
)
def test_llm_client_complete_sends_openai_request_and_parses_usage(base_url):
    seen = {}

    def handler(request):
        seen["url"] = str(request.url)
        seen["method"] = request.method
        seen["auth"] = request.headers.get("authorization")
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json=_chat_response("[]", prompt_tokens=12, completion_tokens=5))

    content, input_tokens, output_tokens = _client(handler, base_url=base_url).complete(
        "system prompt", "user prompt"
    )

    assert seen["url"] == "https://llm.test/v1/chat/completions"
    assert seen["method"] == "POST"
    assert seen["auth"] == "Bearer secret-key"
    assert seen["body"]["model"] == "test-model"
    assert seen["body"]["messages"] == [
        {"role": "system", "content": "system prompt"},
        {"role": "user", "content": "user prompt"},
    ]
    assert seen["body"]["max_tokens"] == 321
    assert seen["body"]["stream"] is False
    assert (content, input_tokens, output_tokens) == ("[]", 12, 5)


@pytest.mark.parametrize("status", [429, 500, 400])
def test_llm_client_non_200_raises(status):
    def handler(request):
        return httpx.Response(status, json={"error": "nope"})

    with pytest.raises(LLMError):
        _client(handler).complete("sys", "user")


def test_llm_client_invalid_json_body_raises():
    def handler(request):
        return httpx.Response(200, content=b"not json")

    with pytest.raises(LLMError):
        _client(handler).complete("sys", "user")


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"choices": []},
        {"choices": "bad"},
        {"choices": [{}]},
        {"choices": [{"message": {}}]},
        {"choices": [{"message": {"content": None}}]},
        {"choices": [{"message": {"content": "hello"}}]},
        {
            "choices": [{"message": {"content": "hello"}}],
            "usage": {},
        },
        {
            "choices": [{"message": {"content": "hello"}}],
            "usage": {"prompt_tokens": "ten", "completion_tokens": 2},
        },
        {
            "choices": [{"message": {"content": "hello"}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": None},
        },
    ],
)
def test_llm_client_malformed_response_shape_raises(payload):
    def handler(request):
        return httpx.Response(200, json=payload)

    with pytest.raises(LLMError):
        _client(handler).complete("sys", "user")


def test_llm_client_timeout_raises():
    def handler(request):
        raise httpx.ReadTimeout("timed out", request=request)

    with pytest.raises(LLMError):
        _client(handler).complete("sys", "user")


def test_llm_client_network_error_raises():
    def handler(request):
        raise httpx.ConnectError("connection refused", request=request)

    with pytest.raises(LLMError):
        _client(handler).complete("sys", "user")


def test_llm_client_does_not_mutate_caller_prompts():
    system = "system prompt"
    user = "user prompt"

    def handler(request):
        body = json.loads(request.content)
        assert body["messages"][0]["content"] == system
        assert body["messages"][1]["content"] == user
        return httpx.Response(200, json=_chat_response("ok"))

    _client(handler).complete(system, user)

    assert system == "system prompt"
    assert user == "user prompt"
