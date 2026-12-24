"""Optional Playwright test against the built SPA, actual API and test database."""
import json
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import socket
import subprocess
import threading
import time
import unittest
from unittest.mock import patch

from starlette.responses import FileResponse
from starlette.staticfiles import StaticFiles
import uvicorn

from test_api import test_environment, test_turn
from src.assistant.provider import ProviderAdapter

ROOT = Path(__file__).resolve().parents[2]


def scripted_turn(adapter, messages):
    question = next(json.loads(m['content'])['user_request'] for m in reversed(messages) if m['role'] == 'user')
    if any(term in question.lower() for term in ('calorie', 'protein')):
        if messages[-1]['role'] == 'tool':
            return test_turn({'text': 'You have a verified nutrition summary for today.'})
        call = {'id': 'nutrition-day', 'name': 'get_daily_nutrition', 'arguments': json.dumps({'day': '2026-12-23'})}
        return [call], '', {'tool_calls': [{'id': call['id'], 'type': 'function', 'function': {'name': call['name'], 'arguments': call['arguments']}}]}
    if any(term in question.lower() for term in ('fitness', 'aveia', 'oats')):
        if messages[-1]['role'] == 'tool':
            verified = json.loads(messages[-1]['content'])['foods'][0]
            return test_turn({'text': 'Preparei a tua refeição para confirmação.', 'actions': [
                {'kind': 'meal', 'operation': 'create', 'fields': {'food_id': verified['id'], 'quantity_g': 100, 'meal_type': 'lunch'}},
            ]})
        call = {'id': 'food-search', 'name': 'search_food', 'arguments': json.dumps({'query': 'aveia'})}
        return [call], '', {'tool_calls': [{'id': call['id'], 'type': 'function', 'function': {'name': call['name'], 'arguments': call['arguments']}}]}
    if 'productivity' in question:
        if messages[-1]['role'] == 'tool':
            return test_turn({'text': 'Your current task totals.', 'components': [
                {'type': 'line_chart', 'title': 'Productivity trend'},
                {'type': 'pie_chart', 'title': 'Task distribution'},
                {'type': 'area_chart', 'title': 'Activity over time'},
                {'type': 'bar_chart', 'title': 'Daily workload'},
                {'type': 'donut_chart', 'title': 'Task balance'},
                {'type': 'kpi_card', 'title': 'Productivity statistics'},
            ]})
        start = datetime.now(timezone.utc) - timedelta(days=7)
        end = datetime.now(timezone.utc) + timedelta(days=1)
        arguments = json.dumps({'start': start.isoformat(), 'end': end.isoformat()})
        call = {'id': 'metrics', 'name': 'productivity', 'arguments': arguments}
        return [call], '', {'tool_calls': [{'id': call['id'], 'type': 'function', 'function': {'name': call['name'], 'arguments': arguments}}]}
    start = datetime.now(timezone.utc) + timedelta(days=1)
    return test_turn({'actions': [
        {'kind': 'note', 'operation': 'create', 'fields': {'content': 'Browser note\nReal stored content'}},
        {'kind': 'task', 'operation': 'create', 'fields': {'title': 'Browser task', 'priority': 'high'}},
        {'kind': 'event', 'operation': 'create', 'fields': {'title': 'Browser event', 'start_time': start.isoformat(), 'end_time': (start + timedelta(hours=1)).isoformat()}},
    ]})


@unittest.skipUnless(os.environ.get('LUMIO_TEST_DATABASE_URL') and os.environ.get('LUMIO_BROWSER_TEST'), 'Optional browser test')
class BrowserTests(unittest.TestCase):
    def test_browser(self):
        with patch.dict(os.environ, test_environment()):
            import api
            dist = ROOT / 'frontend/dist'
            self.assertTrue((dist / 'index.html').exists(), 'Run npm run build first')
            assets = StaticFiles(directory=dist)

            async def app(scope, receive, send):
                path = scope.get('path', '')
                if path.startswith('/api/') or scope['type'] != 'http':
                    await api.app(scope, receive, send)
                elif path.startswith('/assets/') or path.startswith('/favicon'):
                    await assets(scope, receive, send)
                else:
                    await FileResponse(dist / 'index.html')(scope, receive, send)

            sock = socket.socket()
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
            server = uvicorn.Server(uvicorn.Config(app, log_level='warning', lifespan='off'))
            import agent
            sample_food = {'id': '1234567890123', 'source_id': '1234567890123', 'source': 'open_food_facts', 'name': 'Aveia E2E', 'serving_size': 'Per 100 g', 'calories': 380, 'protein_g': 13, 'carbs_g': 68, 'fat_g': 7}
            with patch.object(api, 'model_for', return_value=None), patch.object(api, '_interpret_request', return_value=(True, '')), patch.object(api, '_rag', side_effect=RuntimeError('test retrieval unavailable')), patch.object(api, '_rebuild_index'), patch.object(agent, 'search_food_providers', return_value=([sample_food], 'Test provider fixture')), patch.object(ProviderAdapter, 'turn', scripted_turn):
                thread = threading.Thread(target=lambda: server.run(sockets=[sock]), daemon=True)
                thread.start()
                try:
                    deadline = time.monotonic() + 10
                    while not server.started and time.monotonic() < deadline:
                        time.sleep(0.05)
                    self.assertTrue(server.started)
                    if os.environ.get('LUMIO_FITNESS_BROWSER_ONLY') != '1':
                        subprocess.run(['node', ROOT / 'frontend/tests/assistant.e2e.mjs'], env={**os.environ, 'LUMIO_TEST_BASE_URL': f'http://127.0.0.1:{port}'}, check=True, timeout=100)
                    if os.environ.get('LUMIO_ASSISTANT_BROWSER_ONLY') != '1':
                        subprocess.run(['node', ROOT / 'frontend/tests/fitness.e2e.mjs'], env={**os.environ, 'LUMIO_TEST_BASE_URL': f'http://127.0.0.1:{port}'}, check=True, timeout=180)
                finally:
                    server.should_exit = True
                    thread.join(timeout=10)
