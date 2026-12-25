import os
import sys
import types
import unittest
from unittest.mock import patch

import anyio
from cryptography.fernet import Fernet

from src import gmail


class GmailReadOnlyTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            'GMAIL_MCP_CLIENT_ID': 'test-client',
            'GMAIL_MCP_CLIENT_SECRET': 'test-secret',
            'GMAIL_TOKEN_ENCRYPTION_KEY': Fernet.generate_key().decode(),
        })
        self.env.start()

    def tearDown(self):
        self.env.stop()

    def test_encrypted_token_round_trip_and_exact_read_scope(self):
        token = {'access_token': 'synthetic', 'refresh_token': 'synthetic-refresh', 'scope': gmail.GMAIL_SCOPE}
        stored = gmail.encrypt_token(token)
        self.assertNotIn('synthetic', stored)
        self.assertEqual(gmail.decrypt_token(stored), token)
        with self.assertRaises(gmail.GmailError):
            gmail.decrypt_token(gmail.encrypt_token({**token, 'scope': gmail.GMAIL_SCOPE + ' https://www.googleapis.com/auth/gmail.modify'}))

    def test_write_tools_are_rejected_before_any_connection(self):
        for operation in ('send_message', 'create_draft', 'modify_message', 'delete_message', 'archive_message'):
            with self.subTest(operation=operation), self.assertRaises(gmail.GmailError) as error:
                gmail.call('synthetic-user', operation, {})
            self.assertEqual(error.exception.code, 'gmail_operation_not_allowed')

    def test_search_returns_thirty_threads_in_one_bounded_request(self):
        response = {'threads': [{'id': f'thread_{i}', 'messageCount': 1, 'messages': [{'id': f'msg_{i}', 'threadId': f'thread_{i}', 'subject': 'Exam', 'sender': 'Teacher', 'toRecipients': ['me@example.test'], 'ccRecipients': ['class@example.test'], 'snippet': 'Date'}]} for i in range(30)], 'resultCountEstimate': 30}
        with patch.object(gmail, 'access_token', return_value='synthetic-token'), patch.object(gmail, '_call_mcp_async', return_value=response) as mcp_call:
            result = gmail.search_threads('synthetic-user', 'subject:exam', 30)
        self.assertEqual(mcp_call.call_args.args[1], 'search_threads')
        self.assertEqual(mcp_call.call_args.args[2]['pageSize'], 30)
        self.assertEqual(len(result['threads']), 30)
        self.assertEqual(result['threads'][0]['email']['thread_id'], 'thread_0')
        self.assertEqual(result['threads'][0]['email']['to_recipients'], ['me@example.test'])
        self.assertEqual(gmail.ALLOWED_TOOLS, {'search_threads', 'get_thread', 'get_message'})

    def test_mcp_page_size_never_exceeds_official_limit(self):
        response = {'threads': [], 'resultCountEstimate': 0}
        with patch.object(gmail, 'access_token', return_value='synthetic-token'), patch.object(gmail, '_call_mcp_async', return_value=response) as mcp_call:
            gmail.search_threads('synthetic-user', 'in:inbox', 100)
        self.assertEqual(mcp_call.call_args.args[2]['pageSize'], 50)

    def test_official_mcp_v2_client_uses_authenticated_streamable_http(self):
        calls = []
        class Client:
            def __init__(self, transport):
                self.transport = transport
            async def __aenter__(self): return self
            async def __aexit__(self, *_): return None
            async def call_tool(self, name, arguments):
                calls.append((name, arguments))
                return types.SimpleNamespace(is_error=False, structured_content={'threads': []}, content=[])
        def streamable_http_client(url, http_client):
            self.assertEqual(url, gmail.MCP_URL)
            self.assertIn('Authorization', http_client.headers)
            return object()
        mcp_module = types.ModuleType('mcp')
        mcp_module.Client = Client
        client_module = types.ModuleType('mcp.client')
        transport_module = types.ModuleType('mcp.client.streamable_http')
        transport_module.streamable_http_client = streamable_http_client
        with patch.dict(sys.modules, {'mcp': mcp_module, 'mcp.client': client_module, 'mcp.client.streamable_http': transport_module}):
            result = anyio.run(gmail._call_mcp_async, 'synthetic-token', 'search_threads', {'query': 'subject:exam'})
        self.assertEqual(result, {'threads': []})
        self.assertEqual(calls, [('search_threads', {'query': 'subject:exam'})])

    def test_rejects_malformed_thread_ids_and_untrusted_open_urls(self):
        with self.assertRaises(gmail.GmailError):
            gmail.get_thread('synthetic-user', '../../other-user')
        self.assertIsNone(gmail._view_url('https://example.com/message'))
        self.assertEqual(gmail._view_url('https://mail.google.com/mail/u/0/#all/abc'), 'https://mail.google.com/mail/u/0/#all/abc')


if __name__ == '__main__':
    unittest.main()
