"""Narrow, read-only client for Google's hosted Gmail MCP service."""
import json
import os
import re
import threading
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import anyio
import httpx
from cryptography.fernet import Fernet, InvalidToken

MCP_URL = 'https://gmailmcp.googleapis.com/mcp/v1'
GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
ALLOWED_TOOLS = frozenset({'search_threads', 'get_thread', 'get_message'})
_refresh_locks: dict[str, threading.Lock] = {}
_refresh_locks_guard = threading.Lock()


class GmailError(RuntimeError):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def configured() -> bool:
    return all(os.getenv(name) for name in ('GMAIL_MCP_CLIENT_ID', 'GMAIL_MCP_CLIENT_SECRET', 'GMAIL_TOKEN_ENCRYPTION_KEY'))


def _cipher() -> Fernet:
    key = os.getenv('GMAIL_TOKEN_ENCRYPTION_KEY', '')
    try:
        return Fernet(key.encode('ascii'))
    except (ValueError, UnicodeEncodeError) as exc:
        raise GmailError('gmail_not_configured') from exc


def encrypt_token(token: dict) -> str:
    return _cipher().encrypt(json.dumps(token, separators=(',', ':')).encode()).decode('ascii')


def decrypt_token(value: str) -> dict:
    try:
        token = json.loads(_cipher().decrypt(value.encode('ascii')))
    except (InvalidToken, ValueError, UnicodeEncodeError, json.JSONDecodeError) as exc:
        raise GmailError('gmail_token_unavailable') from exc
    if not isinstance(token, dict) or not token.get('access_token') or token.get('scope') != GMAIL_SCOPE:
        raise GmailError('gmail_token_unavailable')
    return token


def _lock_for(uid: str) -> threading.Lock:
    with _refresh_locks_guard:
        return _refresh_locks.setdefault(uid, threading.Lock())


def _refresh(uid: str, token: dict) -> dict:
    refresh = token.get('refresh_token')
    if not refresh:
        with _db(uid) as db:
            db.mark_gmail_reauth()
        raise GmailError('gmail_reauth_required')
    try:
        response = httpx.post('https://oauth2.googleapis.com/token', data={
            'client_id': os.environ['GMAIL_MCP_CLIENT_ID'],
            'client_secret': os.environ['GMAIL_MCP_CLIENT_SECRET'],
            'grant_type': 'refresh_token',
            'refresh_token': refresh,
        }, timeout=15, follow_redirects=False)
        response.raise_for_status()
        refreshed = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code == 429:
            raise GmailError('gmail_rate_limited') from exc
        if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (400, 401, 403):
            with _db(uid) as db:
                db.mark_gmail_reauth()
            raise GmailError('gmail_reauth_required') from exc
        raise GmailError('gmail_unavailable') from exc
    if not refreshed.get('access_token'):
        raise GmailError('gmail_unavailable')
    token['access_token'] = refreshed['access_token']
    token['expires_at'] = (datetime.now(timezone.utc) + timedelta(seconds=int(refreshed.get('expires_in', 3600)))).timestamp()
    token['refresh_token'] = refreshed.get('refresh_token') or refresh
    token['scope'] = GMAIL_SCOPE
    with _db(uid) as db:
        db.update_gmail_token(encrypt_token(token))
    return token


def _db(uid: str):
    from src.db import DB
    return DB(uid)


def access_token(uid: str) -> str:
    if not configured():
        raise GmailError('gmail_not_configured')
    with _db(uid) as db:
        connection = db.gmail_connection()
    if not connection:
        raise GmailError('gmail_not_connected')
    if connection['status'] != 'connected':
        raise GmailError('gmail_reauth_required')
    token = decrypt_token(connection['encrypted_token'])
    if float(token.get('expires_at', 0)) > datetime.now(timezone.utc).timestamp() + 60:
        return token['access_token']
    with _lock_for(uid):
        with _db(uid) as db:
            current = db.gmail_connection()
        if not current:
            raise GmailError('gmail_not_connected')
        token = decrypt_token(current['encrypted_token'])
        if float(token.get('expires_at', 0)) <= datetime.now(timezone.utc).timestamp() + 60:
            token = _refresh(uid, token)
    return token['access_token']


async def _call_mcp_async(token: str, tool: str, arguments: dict):
    import httpx2
    from mcp import Client
    from mcp.client.streamable_http import streamable_http_client

    client = httpx2.AsyncClient(
        headers={'Authorization': f'Bearer {token}', 'Accept': 'application/json, text/event-stream'},
        timeout=httpx2.Timeout(20, read=35),
    )
    async with client:
        transport = streamable_http_client(MCP_URL, http_client=client)
        async with Client(transport) as session:
            result = await session.call_tool(tool, arguments)
    if getattr(result, 'is_error', False):
        raise GmailError('gmail_unavailable')
    structured = getattr(result, 'structured_content', None)
    if isinstance(structured, dict):
        return structured
    texts = [item.text for item in (getattr(result, 'content', None) or []) if getattr(item, 'type', None) == 'text']
    if not texts:
        return {}
    try:
        parsed = json.loads('\n'.join(texts))
        return parsed if isinstance(parsed, dict) else {'value': parsed}
    except json.JSONDecodeError:
        return {'text': '\n'.join(texts)}


def call(uid: str, tool: str, arguments: dict) -> dict:
    if tool not in ALLOWED_TOOLS:
        raise GmailError('gmail_operation_not_allowed')
    if tool == 'search_threads':
        query = arguments.get('query', '')
        if not isinstance(query, str) or len(query) > 500:
            raise GmailError('gmail_invalid_query')
        page_token = arguments.get('pageToken')
        arguments = {'query': query, 'pageSize': max(1, min(int(arguments.get('pageSize', 5)), 50)), 'view': 'THREAD_VIEW_MINIMAL'}
        if isinstance(page_token, str) and page_token:
            arguments['pageToken'] = page_token[:2000]
    elif tool == 'get_thread':
        arguments = {'threadId': _valid_id(arguments.get('threadId')), 'messageFormat': 'PLAIN_TEXT' if arguments.get('include_body') else 'MINIMAL'}
    else:
        arguments = {'messageId': _valid_id(arguments.get('messageId')), 'messageFormat': 'PLAIN_TEXT' if arguments.get('include_body') else 'MINIMAL'}
    try:
        return anyio.run(_call_mcp_async, access_token(uid), tool, arguments)
    except GmailError:
        raise
    except Exception as exc:
        # MCP/HTTP exceptions may contain request material; never surface or log it.
        if '401' in str(exc) or '403' in str(exc):
            with _db(uid) as db:
                db.mark_gmail_reauth()
            raise GmailError('gmail_reauth_required') from exc
        if '429' in str(exc):
            raise GmailError('gmail_rate_limited') from exc
        raise GmailError('gmail_unavailable') from exc


def _valid_id(value) -> str:
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', value):
        raise GmailError('gmail_invalid_reference')
    return value


def _view_url(value) -> str | None:
    try:
        parsed = urlparse(value or '')
        return value if parsed.scheme == 'https' and parsed.hostname == 'mail.google.com' else None
    except (TypeError, ValueError):
        return None


def _email_item(message: dict, thread_id: str | None = None) -> dict:
    subject = str(message.get('subject') or '(no subject)')[:300]
    attachments = message.get('attachments') if isinstance(message.get('attachments'), list) else []
    recipients = lambda key: [str(value)[:300] for value in (message.get(key) or [])[:20] if isinstance(value, str)] if isinstance(message.get(key), list) else []
    return {
        'id': str(message.get('id') or '')[:200],
        'thread_id': str(message.get('threadId') or thread_id or '')[:200],
        'sender': str(message.get('sender') or '')[:300],
        'to_recipients': recipients('toRecipients'),
        'cc_recipients': recipients('ccRecipients'),
        'subject': subject,
        'date': str(message.get('date') or '')[:80],
        'snippet': re.sub(r'\s+', ' ', str(message.get('snippet') or ''))[:350],
        'has_attachments': bool(attachments or message.get('attachmentIds')),
        'attachments': [{'filename': str(item.get('filename') or '')[:200], 'mime_type': str(item.get('mimeType') or '')[:120]} for item in attachments[:10] if isinstance(item, dict)],
        'is_unread': 'UNREAD' in (message.get('labelIds') or []),
        'view_url': _view_url(message.get('viewUrl')),
    }


def search_threads(uid: str, query: str, limit: int = 5, page_token: str | None = None) -> dict:
    args = {'query': query, 'pageSize': max(1, min(int(limit), 50))}
    if page_token:
        args['pageToken'] = page_token
    raw = call(uid, 'search_threads', args)
    threads = []
    for thread in (raw.get('threads') if isinstance(raw.get('threads'), list) else [])[:50]:
        if not isinstance(thread, dict):
            continue
        thread_id = str(thread.get('id') or '')[:200]
        messages = thread.get('messages') if isinstance(thread.get('messages'), list) else []
        latest = next((message for message in reversed(messages) if isinstance(message, dict)), {})
        item = _email_item(latest, thread_id)
        if item['id'] and item['thread_id']:
            try:
                message_count = max(0, int(thread.get('messageCount') or 0))
            except (TypeError, ValueError):
                message_count = 0
            threads.append({'thread_id': item['thread_id'], 'message_count': message_count, 'email': item})
    try:
        count = max(0, int(raw.get('resultCountEstimate'))) if raw.get('resultCountEstimate') is not None else None
    except (TypeError, ValueError):
        count = None
    next_token = raw.get('nextPageToken')
    return {'threads': threads, 'result_count_estimate': count, 'next_page_token': next_token[:2000] if isinstance(next_token, str) else None}


def _clean_body(value: str) -> str:
    text = re.sub(r'<(script|style|head)\b[^>]*>.*?</\1>', ' ', value or '', flags=re.I | re.S)
    text = re.sub(r'<[^>]+>', ' ', text)
    text = re.sub(r'\s+', ' ', text).strip()
    delimiters = (r'\sOn .{1,160}wrote:\s', r'\s-{2,}\s*Original Message\s*-{2,}', r'\sFrom:\s.*?\sSent:\s')
    for delimiter in delimiters:
        text = re.split(delimiter, text, maxsplit=1, flags=re.IGNORECASE)[0]
    return text[:2500]


def get_thread(uid: str, thread_id: str, include_body: bool = False) -> dict:
    raw = call(uid, 'get_thread', {'threadId': thread_id, 'include_body': include_body})
    if not isinstance(raw, dict):
        raise GmailError('gmail_unavailable')
    thread_id = str(raw.get('id') or thread_id)[:200]
    all_messages = [item for item in raw.get('messages', []) if isinstance(item, dict)] if isinstance(raw.get('messages'), list) else []
    items = []
    for message in all_messages[-5:]:
        item = _email_item(message, thread_id)
        if include_body:
            item['body'] = _clean_body(message.get('plaintextBody') or message.get('snippet') or '')[:1800]
        items.append(item)
    try:
        message_count = max(0, int(raw.get('messageCount') or len(items)))
    except (TypeError, ValueError):
        message_count = len(items)
    return {'thread_id': thread_id, 'message_count': message_count, 'omitted_message_count': max(0, message_count - len(items)), 'view_url': _view_url(raw.get('viewUrl')), 'messages': items}


def get_message(uid: str, message_id: str, include_body: bool = False) -> dict:
    raw = call(uid, 'get_message', {'messageId': message_id, 'include_body': include_body})
    if not isinstance(raw, dict):
        raise GmailError('gmail_unavailable')
    item = _email_item(raw, str(raw.get('threadId') or ''))
    if include_body:
        item['body'] = _clean_body(raw.get('plaintextBody') or raw.get('snippet') or '')
    return item


def recent(uid: str, include_previews: bool = True) -> dict:
    messages = search_threads(uid, 'in:inbox', 5)['threads'] if include_previews else []
    unread = search_threads(uid, 'in:inbox is:unread', 1)
    try:
        unread_lower_bound = int(unread.get('result_count_estimate') or 0)
    except (TypeError, ValueError):
        unread_lower_bound = len(unread['threads'])
    return {'emails': [thread['email'] for thread in messages], 'unread_lower_bound': unread_lower_bound}
