"""Exercise the normal authenticated API entry points with a deterministic test provider."""
import importlib
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from src.assistant.provider import ProviderAdapter


def test_environment():
    return {
        'DATABASE_URL': os.environ['LUMIO_TEST_DATABASE_URL'],
        'OAUTH_REDIRECT_URI': 'http://localhost/api/auth/callback',
        'GOOGLE_CLIENT_ID': 'test-client', 'GOOGLE_CLIENT_SECRET': 'test-secret',
        'SESSION_SECRET': 'isolated-agent-test-session-secret', 'DEV': '1',
        'ALLOWED_EMAILS': '', 'LLM_API_KEY': 'test-only', 'LLM_BASE_URL': 'https://example.invalid',
    }


def register(client):
    email = f'{uuid4()}@test.invalid'
    response = client.post('/api/auth/register', json={'email': email, 'name': 'Test User', 'password': 'f8a.Candle-91-Bicycle!W'})
    if response.status_code != 200:
        raise AssertionError(f'Could not register test user: {response.status_code} {response.text}')
    client.put('/api/user/', json={'name': 'Test User', 'language': 'en'})


def test_turn(reply):
    call = {'id': 'submit', 'name': 'submit_response', 'arguments': json.dumps(reply)}
    return [call], '', {'tool_calls': [{'id': call['id'], 'type': 'function', 'function': {'name': call['name'], 'arguments': call['arguments']}}]}


@unittest.skipUnless(os.environ.get('LUMIO_TEST_DATABASE_URL'), 'Temporary PostgreSQL test database required')
class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env = patch.dict(os.environ, test_environment())
        cls.env.start()
        cls.api = importlib.import_module('api')

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()

    def setUp(self):
        self.client = TestClient(self.api.app)
        register(self.client)
        self.chat = self.client.post('/api/chat-sessions/', json={'title': 'Agent test'}).json()['id']

    def tearDown(self):
        self.client.close()

    def test_stream_confirm_restore_edit_cancel_and_isolation(self):
        reply = {'text': 'I created a task', 'actions': [{'kind': 'task', 'operation': 'create', 'fields': {'title': 'Prepare presentation', 'priority': 'high', 'due_date': '2026-12-25'}}]}
        with patch.object(self.api, 'model_for', return_value=SimpleNamespace()), patch.object(self.api, '_interpret_request', return_value=(True, '')), patch.object(self.api, '_rag', side_effect=RuntimeError('test retrieval unavailable')), patch.object(ProviderAdapter, 'turn', return_value=test_turn(reply)):
            response = self.client.post('/api/chat-messages/stream/', json={'session': self.chat, 'content': 'Create a task to prepare the presentation', 'timezone': 'Europe/Lisbon'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('event: status', response.text)
        event = next(block for block in response.text.split('\n\n') if block.startswith('event: done'))
        message = json.loads(event.split('data: ', 1)[1])['ai_response']
        self.assertNotEqual(message['content'], reply['text'])
        plan_id = message['structured']['components'][0]['plan_id']
        self.assertEqual(self.client.get('/api/tasks/').json(), [])
        plan = self.client.get(f'/api/agent/plans/{plan_id}/').json()
        # A foreign authenticated session and an unauthenticated request cannot approve.
        with TestClient(self.api.app) as foreign:
            self.assertEqual(foreign.get(f'/api/agent/plans/{plan_id}/').status_code, 401)
            register(foreign)
            self.assertEqual(foreign.get(f'/api/agent/plans/{plan_id}/').status_code, 404)
            self.assertEqual(foreign.post(f'/api/agent/plans/{plan_id}/decision/', json={'decision': 'confirm', 'revision': 1, 'approved': [plan['actions'][0]['id']]}).status_code, 404)
        revised = self.client.patch(f'/api/agent/plans/{plan_id}/', json={'revision': 1, 'actions': [{'kind': 'task', 'operation': 'create', 'fields': {'title': 'Edited presentation', 'priority': 'high', 'due_date': '2026-12-25'}}]}).json()
        self.assertEqual(revised['revision'], 2)
        stale = self.client.post(f'/api/agent/plans/{plan_id}/decision/', json={'decision': 'confirm', 'revision': 1, 'approved': [plan['actions'][0]['id']]})
        self.assertEqual(stale.status_code, 409)
        body = {'decision': 'confirm', 'revision': 2, 'approved': [revised['actions'][0]['id']]}
        for _ in range(2):
            result = self.client.post(f'/api/agent/plans/{plan_id}/decision/', json=body)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()['status'], 'completed')
        tasks = self.client.get('/api/tasks/').json()
        self.assertEqual(len(tasks), 1)
        self.assertEqual(tasks[0]['title'], 'Edited presentation')
        assert tasks[0]['priority'] == 'high'
        chats = self.client.get('/api/chat-sessions/').json()
        self.assertEqual(len(chats[0]['messages']), 3)
        self.assertEqual(chats[0]['messages'][1]['structured']['version'], 1)
        self.assertEqual(chats[0]['messages'][2]['structured']['components'][0]['type'], 'action_result')
        pending = self.client.post('/api/agent/proposals/', json={'request_id': str(uuid4()), 'chat_id': self.chat, 'action': {'kind': 'task', 'operation': 'update', 'entity_id': tasks[0]['id'], 'fields': {'done': True}}}).json()
        cancelled = self.client.post(f"/api/agent/plans/{pending['id']}/decision/", json={'decision': 'cancel', 'revision': pending['revision']}).json()
        self.assertEqual(cancelled['status'], 'cancelled')
        self.assertFalse(self.client.get('/api/tasks/').json()[0]['done'])
