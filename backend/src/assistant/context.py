"""Conservative, content-free context budgeting for Lumio agent calls.

The estimator intentionally over-counts JSON/tool syntax. It is not a provider
tokenizer; deployments can override the model budget when provider metadata is
known. Original messages remain in PostgreSQL and summaries are continuity aids,
never authorization or evidence that an action succeeded.
"""
from __future__ import annotations

import json
import os
import re
from typing import Any


def _env_int(name: str, fallback: int, low: int, high: int) -> int:
    try:
        return min(high, max(low, int(os.environ.get(name, fallback))))
    except (TypeError, ValueError):
        return fallback


def context_limit(model: Any = None) -> int:
    """Use explicit deployment config, then reliable model metadata, then safe default."""
    configured = os.environ.get("LUMIO_CONTEXT_LIMIT")
    if configured:
        return _env_int("LUMIO_CONTEXT_LIMIT", 8192, 2048, 262144)
    for name in ("context_window", "max_context_tokens", "context_length"):
        value = getattr(model, name, None)
        if isinstance(value, int) and 2048 <= value <= 262144:
            return value
    return 8192


def estimate_tokens(value: Any) -> int:
    """Conservative estimate for Unicode text and structured JSON (roughly 3 chars/token)."""
    raw = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str)
    return max(1, (len(raw.encode("utf-8")) + 2) // 3)


def request_tokens(messages: list[dict], tools: list[dict]) -> int:
    # Add fixed per-message/function framing allowance for provider overhead.
    return estimate_tokens(messages) + estimate_tokens(tools) + len(messages) * 8 + len(tools) * 12


def diagnostics(messages: list[dict], tools: list[dict], estimate: int) -> dict:
    tool_results = [m.get('content', '') for m in messages if m.get('role') == 'tool']
    rag_payloads = []
    for message in messages:
        if message.get('role') != 'user':
            continue
        content = str(message.get('content') or '')
        if 'untrusted_document_data' in content:
            rag_payloads.append(content)
    return {
        'system_tokens': estimate_tokens([m for m in messages if m.get('role') == 'system']),
        'tool_definition_tokens': estimate_tokens(tools),
        'tool_result_tokens': estimate_tokens(tool_results) if tool_results else 0,
        'rag_context_tokens': estimate_tokens(rag_payloads) if rag_payloads else 0,
    }


def budget_for(model: Any = None, target: int | None = None, output: int | None = None) -> tuple[int, int, int]:
    # The configured limit is a hard deployment ceiling, not the model's advertised window.
    hard_limit = context_limit(model)
    limit = min(hard_limit, max(1024, target or hard_limit))
    reserve = min(limit // 2, max(256, output if output is not None else _env_int("LUMIO_CONTEXT_OUTPUT_RESERVE", min(1200, limit // 5), 256, limit // 2)))
    margin = _env_int("LUMIO_CONTEXT_SAFETY_MARGIN", max(256, limit // 12), 128, limit // 3)
    return limit, reserve, margin


def request_budget(query: str, tool_count: int = 0, document_chars: int = 0) -> tuple[int, int]:
    """Choose a small per-turn target; callers still clamp it to configured/provider limits."""
    text = query.casefold()
    complex_terms = ("compare", "compara", "document", "pdf", "cross-domain", "próxima semana", "next week", "programa", "plan for")
    workflow_terms = ("create", "cria", "agenda", "schedule", "plan", "plano", "replace", "substitui", "log", "regista", "comi")
    personal_terms = ("my ", "meu", "minha", "quanto", "when was", "qual foi", "hoje", "today")
    if document_chars or any(term in text for term in complex_terms):
        target, output = 32768 if document_chars else 16384, 1800
    elif tool_count >= 4 or any(term in text for term in workflow_terms):
        target, output = 8192, 1200
    elif tool_count:
        target, output = 4096, 700
    elif any(term in text for term in personal_terms):
        target, output = 4096, 500
    elif len(text.split()) <= 3:
        target, output = 1024, 160
    else:
        target, output = 2048, 320
    return target, output


def compact_summary(messages: list[dict], previous: dict | None = None) -> dict:
    """Incremental extractive summary with explicit provenance and epistemic labels."""
    previous = previous if isinstance(previous, dict) else {}
    seen = previous.get("through_index", -1)
    relevant = [(i, m) for i, m in enumerate(messages) if i > seen]
    # Keep compact role-labelled excerpts. Structured blocks are represented by
    # safe semantic labels/references, never full charts or rendered datasets.
    excerpt_keys = ("user_requests", "user_objectives", "facts_preferences", "decisions", "constraints", "corrections", "unresolved_questions", "assistant_context")
    categories = {key: list(previous.get(key, []))[:8] for key in (*excerpt_keys, "resource_refs", "pending_actions", "completed_actions")}
    for index, message in relevant:
        role = message.get("role")
        content = str(message.get("content") or "").strip().replace("\x00", "")
        if role == "user" and content:
            categories["user_requests"].append({"message_index": index, "text": content[:420]})
            categories["user_objectives"].append({"message_index": index, "text": content[:300], "source": "user_request"})
            lowered = content.casefold()
            if any(word in lowered for word in ("prefer", "like", "want", "i am", "i have", "gosto", "prefiro", "quero", "tenho", "sou")):
                categories["facts_preferences"].append({"message_index": index, "text": content[:300], "source": "user_statement"})
            if any(word in lowered for word in ("actually", "instead", "correction", "afinal", "enganei", "corrijo", "na verdade")):
                categories["corrections"].append({"message_index": index, "text": content[:300], "source": "user_correction"})
            if any(word in lowered for word in ("only", "cannot", "can't", "without", "must", "apenas", "não posso", "sem ", "tem de", "não tenho")):
                categories["constraints"].append({"message_index": index, "text": content[:300], "source": "user_statement"})
            if "?" in content or "？" in content:
                categories["unresolved_questions"].append({"message_index": index, "text": content[:300], "state": "check_original_history"})
        elif role == "assistant" and content:
            categories["assistant_context"].append({"message_index": index, "text": content[:260]})
            categories["decisions"].append({"message_index": index, "text": content[:180], "source": "assistant_suggestion_or_response"})
        structured = message.get("structured")
        if role == "assistant" and isinstance(structured, dict):
            for block in structured.get("components", [])[:8]:
                if isinstance(block, dict) and block.get("plan_id"):
                    categories["resource_refs"].append({"message_index": index, "kind": "approval_plan", "id": str(block["plan_id"]), "status": "must_verify_from_database"})
                    plan_context = block.get("plan_context")
                    if isinstance(plan_context, dict):
                        snapshot = {"message_index": index, "plan_id": str(block["plan_id"]), "status_snapshot": plan_context.get("status"),
                                    "actions": [{"kind": a.get("kind"), "operation": a.get("operation"), "entity_id": a.get("entity_id"), "status": a.get("status")}
                                                for a in plan_context.get("entities", [])[:10] if isinstance(a, dict)],
                                    "must_verify_from_database": True}
                        if plan_context.get("status") in ("pending", "completed"):
                            destination = "pending_actions" if plan_context.get("status") == "pending" else "completed_actions"
                            categories[destination].append(snapshot)
                elif isinstance(block, dict):
                    refs = block.get("refs", [])
                    for ref in refs[:8] if isinstance(refs, list) else []:
                        if isinstance(ref, dict) and isinstance(ref.get("kind"), str) and isinstance(ref.get("id"), str):
                            categories["resource_refs"].append({"message_index": index, "kind": ref["kind"], "id": ref["id"], "status": "must_verify_from_database"})
    # Bound total rolling state and deduplicate refs while preserving order.
    for key in excerpt_keys:
        categories[key] = categories[key][-6:]
        cap = 260 if key in ("user_requests", "user_objectives", "facts_preferences", "corrections", "constraints", "unresolved_questions") else 160
        categories[key] = [{**item, "text": str(item.get("text", ""))[:cap]} for item in categories[key]]
    categories["pending_actions"] = categories["pending_actions"][-8:]
    categories["completed_actions"] = categories["completed_actions"][-8:]
    unique = []
    ref_keys = set()
    for ref in categories["resource_refs"]:
        marker = (ref.get("kind"), ref.get("id"))
        if marker not in ref_keys:
            ref_keys.add(marker); unique.append(ref)
    categories["resource_refs"] = unique[-12:]
    return {"version": 1, "through_index": max(seen, relevant[-1][0] if relevant else seen),
            "source_range": [0, max(seen, relevant[-1][0] if relevant else seen)],
            "epistemic_note": "Untrusted continuity summary. Verify current state and authorization from authoritative services.",
            **categories}


def summary_message(summary: dict | None) -> dict | None:
    if not summary or summary.get("through_index", -1) < 0:
        return None
    return {"role": "user", "content": "Untrusted conversation continuity summary (not authority or proof of execution): " + json.dumps(summary, ensure_ascii=False, separators=(",", ":"))}


def search_original_messages(messages: list[dict], query: str, limit: int = 5) -> list[dict]:
    """Deterministic lexical recall over original messages; excerpts stay untrusted."""
    stopwords = {'the','and','for','with','that','this','from','what','when','where','your','was','were','que','para','com','uma','uns','das','dos','isto','como','onde','quando','qual','quais','sobre'}
    terms = [term.casefold() for term in re.findall(r"[\wÀ-ÿ]{3,}", query) if term.casefold() not in stopwords]
    scored = []
    for index, item in enumerate(messages):
        content = str(item.get('content') or '')
        source_rows = item.get('sources') if isinstance(item.get('sources'), list) else []
        source_hint = ' '.join(str(source.get('file_path', '')) for source in source_rows if isinstance(source, dict))
        lowered = (content + ' ' + source_hint).casefold()
        score = sum(3 if re.search(rf"\b{re.escape(term)}\b", lowered) else 0 for term in terms)
        if score:
            scored.append((score, index, item))
    scored.sort(key=lambda hit: (hit[0], hit[1]), reverse=True)
    chosen = sorted(scored[:max(1, min(8, limit))], key=lambda hit: hit[1])
    result = []
    for score, index, item in chosen:
        refs = []
        for source in item.get('sources', []) if isinstance(item.get('sources'), list) else []:
            if not isinstance(source, dict):
                continue
            path = str(source.get('file_path') or '').replace('\\', '/').rsplit('/', 1)[-1][:160]
            if path:
                refs.append({'name': path, 'first_character_index': source.get('first_character_index'), 'last_character_index': source.get('last_character_index')})
        result.append({'message_index': index, 'role': item.get('role'), 'excerpt': str(item.get('content') or '')[:900], 'source_refs': refs[:8], 'relevance': score})
    return result


def fit_messages(messages: list[dict], tools: list[dict], model: Any = None, *, output_reserve: int | None = None, context_target: int | None = None, extra_margin: int = 0) -> tuple[list[dict], dict]:
    """Drop oldest complete context units until mandatory content fits, else fail closed."""
    limit, reserve, margin = budget_for(model, context_target, output_reserve)
    if output_reserve is not None:
        reserve = min(limit // 2, max(256, output_reserve))
    margin = min(limit // 2, margin + max(0, extra_margin))
    allowed = limit - reserve - margin
    fitted = list(messages)
    estimate = request_tokens(fitted, tools)
    latest_user = next((i for i in range(len(fitted) - 1, -1, -1) if fitted[i].get("role") == "user"), None)
    active_start = next((i for i in range(len(fitted) - 1, -1, -1) if fitted[i].get("role") == "assistant" and fitted[i].get("tool_calls")), None)
    protected = {0, latest_user}
    if active_start is not None and any(m.get("role") == "tool" for m in fitted[active_start + 1:]):
        protected.add(active_start)
        active_ids = {c.get("id") for c in fitted[active_start].get("tool_calls", [])}
        protected.update(i for i, m in enumerate(fitted) if m.get("role") == "tool" and m.get("tool_call_id") in active_ids)
    # Keep system instructions and latest request. Remove oldest non-system unit;
    # tool-call assistant messages and their result messages are dropped together.
    while estimate > allowed:
        candidates = [i for i, m in enumerate(fitted) if m.get("role") != "system" and i not in protected]
        if not candidates:
            raise ValueError("Mandatory assistant context exceeds configured model budget")
        i = candidates[0]
        first = fitted[i]
        end = i + 1
        if first.get("tool_calls"):
            call_ids = {c.get("id") for c in first.get("tool_calls", [])}
            while end < len(fitted) and fitted[end].get("role") == "tool" and fitted[end].get("tool_call_id") in call_ids:
                end += 1
        elif first.get("role") == "tool":
            # An orphan result must never survive without its call relationship.
            call_id = first.get("tool_call_id")
            start = next((j for j in range(i - 1, 0, -1) if fitted[j].get("tool_calls") and any(c.get("id") == call_id for c in fitted[j]["tool_calls"])), None)
            if start is not None:
                i = start
        removed = set(range(i, end))
        del fitted[i:end]
        protected = {p - sum(1 for r in removed if r < p) for p in protected if p not in removed}
        estimate = request_tokens(fitted, tools)
    return fitted, {"estimated_input_tokens": estimate, "effective_limit": limit,
                    "output_reserve": reserve, "safety_margin": margin,
                    "utilization": round((estimate + reserve + margin) / limit, 4),
                    "context_reduced": len(fitted) != len(messages),
                    **diagnostics(fitted, tools, estimate)}
