"""Opt-in live development-provider checks; always use disposable DB users.

Run with ``LUMIO_LIVE_AI_TEST=1`` through ``tests/run_postgres.py``. The
provider key is read from the ignored local backend/.env or the process
environment and is never printed or written to test records.
"""
import os
from pathlib import Path
import time
import unittest
from unittest.mock import patch
from uuid import uuid4

from dotenv import dotenv_values
from openai import AuthenticationError

from src.db import DB
from src.qwen import Model
from src.assistant import plans
from src.assistant.schema import Decision
from src.assistant.tools import timezone_for
from agent import persist_reply, run_agent
from src.assistant.provider import ProviderAdapter


ROOT = Path(__file__).resolve().parents[2]
LOCAL = dotenv_values(ROOT / 'backend/.env')
LIVE_KEY = os.getenv('LLM_API_KEY') or os.getenv('GROQ_API_KEY') or os.getenv('OPENAI_API_KEY') or LOCAL.get('LLM_API_KEY') or LOCAL.get('GROQ_API_KEY')
LIVE_ENABLED = os.getenv('LUMIO_LIVE_AI_TEST') == '1' and bool(LIVE_KEY) and bool(os.getenv('LUMIO_TEST_DATABASE_URL'))


@unittest.skipUnless(LIVE_ENABLED, 'Set LUMIO_LIVE_AI_TEST=1 with a configured development LLM key and disposable PostgreSQL test DB')
class LiveFitnessAgentTests(unittest.TestCase):
    def test_minimal_authenticated_provider_request(self):
        provider_env = {
            'LLM_API_KEY': LIVE_KEY,
            'LLM_BASE_URL': os.getenv('LLM_BASE_URL') or LOCAL.get('LLM_BASE_URL') or 'https://api.groq.com/openai/v1',
            'LLM_MODEL': os.getenv('LLM_MODEL') or LOCAL.get('LLM_MODEL') or 'qwen/qwen3.8-27b',
            'DATABASE_URL': os.environ['LUMIO_TEST_DATABASE_URL'],
        }
        model = Model(provider_env['LLM_MODEL'], api_key=LIVE_KEY, base_url=provider_env['LLM_BASE_URL'])
        with patch.dict(os.environ, provider_env):
            with DB() as db:
                uid = db.login(f'lumio-live-smoke-{uuid4()}@test.invalid', None)
            with DB(uid) as db:
                chat_id = db.create_chat('Synthetic provider smoke test')['chat_id']
            adapter_turn = ProviderAdapter.turn
            measured = {'calls': 0, 'input_tokens': 0, 'output_tokens': 0, 'latency_ms': 0}

            def observed_turn(adapter, messages):
                started = time.perf_counter()
                try:
                    result = adapter_turn(adapter, messages)
                except AuthenticationError as exc:
                    raise unittest.SkipTest('Configured development Groq provider returned HTTP 401 for a synthetic authenticated request.') from exc
                measured['calls'] += 1
                measured['latency_ms'] += round((time.perf_counter() - started) * 1000)
                usage = adapter.last_usage or {}
                measured['input_tokens'] += usage.get('prompt_tokens') or 0
                measured['output_tokens'] += usage.get('completion_tokens') or 0
                return result

            with patch.object(ProviderAdapter, 'turn', observed_turn):
                result = next(value for event, value in run_agent(uid, chat_id, 'Olá.', 'Europe/Lisbon', 'pt', model, [], False) if event == 'reply')
            self.assertTrue(result[0].text or result[0].actions or result[1])
            self.assertLessEqual(measured['calls'], 2)
            print('LIVE_AI_SMOKE=' + __import__('json').dumps({'model': provider_env['LLM_MODEL'], **measured}))

    def test_live_nutrition_question_reads_authoritative_account_data(self):
        provider_env = {
            'LLM_API_KEY': LIVE_KEY,
            'LLM_BASE_URL': os.getenv('LLM_BASE_URL') or LOCAL.get('LLM_BASE_URL') or 'https://api.groq.com/openai/v1',
            'LLM_MODEL': os.getenv('LLM_MODEL') or LOCAL.get('LLM_MODEL') or 'qwen/qwen3.8-27b',
            'DATABASE_URL': os.environ['LUMIO_TEST_DATABASE_URL'],
        }
        model = Model(provider_env['LLM_MODEL'], api_key=LIVE_KEY, base_url=provider_env['LLM_BASE_URL'])
        with patch.dict(os.environ, provider_env):
            with DB() as db:
                uid = db.login(f'lumio-live-nutrition-{uuid4()}@test.invalid', None)
            with DB(uid) as db:
                chat_id = db.create_chat('Synthetic nutrition retrieval')['chat_id']
            original = ProviderAdapter.turn
            measured = {'calls': 0, 'input_tokens': 0, 'output_tokens': 0, 'latency_ms': 0, 'tools': []}

            def observed_turn(adapter, messages):
                started = time.perf_counter()
                try:
                    result = original(adapter, messages)
                except AuthenticationError as exc:
                    raise unittest.SkipTest('Configured development Groq provider returned HTTP 401 for a synthetic nutrition request.') from exc
                measured['calls'] += 1
                measured['latency_ms'] += round((time.perf_counter() - started) * 1000)
                measured['tools'].extend(call['name'] for call in result[0])
                usage = adapter.last_usage or {}
                measured['input_tokens'] += usage.get('prompt_tokens') or 0
                measured['output_tokens'] += usage.get('completion_tokens') or 0
                return result

            with patch.object(ProviderAdapter, 'turn', observed_turn):
                reply = next(value for event, value in run_agent(uid, chat_id, 'Quanto me falta de proteína hoje?', 'Europe/Lisbon', 'pt', model, [], False) if event == 'reply')
            self.assertTrue(reply[0].text or reply[1])
            self.assertIn('get_daily_nutrition', measured['tools'])
            self.assertLessEqual(measured['calls'], 3)
            print('LIVE_AI_NUTRITION=' + __import__('json').dumps({'model': provider_env['LLM_MODEL'], **measured}))

    def test_portuguese_fitness_and_productivity_turns(self):
        provider_env = {
            'LLM_API_KEY': LIVE_KEY,
            'LLM_BASE_URL': os.getenv('LLM_BASE_URL') or LOCAL.get('LLM_BASE_URL') or 'https://api.groq.com/openai/v1',
            'LLM_MODEL': os.getenv('LLM_MODEL') or LOCAL.get('LLM_MODEL') or 'qwen/qwen3.8-27b',
        }
        if os.getenv('USDA_FDC_API_KEY') or LOCAL.get('USDA_FDC_API_KEY'):
            provider_env['USDA_FDC_API_KEY'] = os.getenv('USDA_FDC_API_KEY') or LOCAL.get('USDA_FDC_API_KEY')
        model = Model(provider_env['LLM_MODEL'], api_key=LIVE_KEY, base_url=provider_env['LLM_BASE_URL'])
        provider_env['DATABASE_URL'] = os.environ['LUMIO_TEST_DATABASE_URL']
        with patch.dict(os.environ, provider_env):
            with DB() as db:
                uid = db.login(f'lumio-live-{uuid4()}@test.invalid', None)
            with DB(uid) as db:
                chat_id = db.create_chat('Synthetic AI Fitness verification')['chat_id']
                db.update_nutrition_goals({'calories': 2200, 'protein_g': 150, 'carbs_g': 250, 'fat_g': 70})
                db.update_fitness_profile({'age': 32, 'height_cm': 178, 'weight_kg': 77, 'objectives': ['hipertrofia'], 'training_experience': 'intermediate', 'available_equipment': ['halteres', 'barra', 'polia'], 'preferred_training_days': [0, 1, 3, 5], 'preferred_workout_minutes': 45})
                catalogue = {item['name']: item['id'] for item in db.list_exercises()}
                seeded = db.start_active_workout('Synthetic push workout', [catalogue['Barbell bench press'], catalogue['Cable triceps pressdown']])
            with DB(uid) as db:
                for exercise in seeded['exercises']:
                    db.log_workout_set(exercise['id'], 1, 8, 40)
            with DB(uid) as db:
                db.finish_workout(seeded['id'])
            stats = {'calls': 0, 'latencies_ms': [], 'tool_names': [], 'toolsets': []}
            original_turn = ProviderAdapter.turn

            def observed_turn(adapter, messages):
                start = time.perf_counter()
                try:
                    result = original_turn(adapter, messages)
                except AuthenticationError as exc:
                    raise unittest.SkipTest('Configured development AI provider rejected the configured key with HTTP 401; live prompts were not processed.') from exc
                stats['calls'] += 1
                stats['latencies_ms'].append(round((time.perf_counter() - start) * 1000))
                stats['tool_names'].extend(call['name'] for call in result[0])
                stats['toolsets'].append(sorted(adapter.tool_models))
                return result

            def converse(query):
                final = None
                for event, value in run_agent(uid, chat_id, query, 'Europe/Lisbon', 'pt', model, [], True):
                    if event == 'reply':
                        final = value
                if final is None:
                    self.fail(f'No assistant reply for synthetic request: {query}')
                reply, components, sources, zone = final
                with DB(uid) as db:
                    stored = persist_reply(uid, chat_id, query, reply, components, sources, zone, 'pt')
                    plan_component = next((item for item in (stored['ai_response'].get('structured') or {}).get('components', []) if item.get('plan_id')), None)
                    plan = plans.get_plan(db, plan_component['plan_id']) if plan_component else None
                if plan and plan['status'] == 'pending':
                    with DB(uid) as db:
                        result, _ = plans.decide(db, plan['id'], Decision(revision=plan['revision'], decision='confirm', approved=[action['id'] for action in plan['actions']]), 'pt')
                    self.assertIn(result['status'], ('completed', 'partial'), result)
                return stored['ai_response']['content'], [action.kind for action in reply.actions]

            prompts = [
                'Comi dois ovos e uma banana ao pequeno-almoço.',
                'Adiciona 150g de arroz cozido ao almoço.',
                'Enganei-me, afinal eram 200g.',
                'Quanto me falta para atingir a proteína de hoje?',
                'Cria um treino de peito e tríceps.',
                'Quero treinar quatro vezes por semana.',
                'Que treino fiz da última vez?',
            ]
            observed = []
            with patch.object(ProviderAdapter, 'turn', observed_turn):
                for prompt in prompts:
                    text, kinds = converse(prompt)
                    observed.append({'request': prompt, 'reply': text[:500], 'proposed_kinds': kinds})

                with DB(uid) as db:
                    productivity_chat = db.create_chat('Synthetic productivity context check')['chat_id']
                # A new conversation prevents the recent Fitness messages from
                # making this ordinary request look Fitness-related.
                response = None
                for event, value in run_agent(uid, productivity_chat, 'Cria uma tarefa para rever o orçamento amanhã.', 'Europe/Lisbon', 'pt', model, [], True):
                    if event == 'reply':
                        response = value[0].text
                self.assertTrue(stats['toolsets'])
                productivity_toolset = stats['toolsets'][-1]
                observed.append({'request': 'Cria uma tarefa para rever o orçamento amanhã.', 'reply': (response or '')[:500], 'fitness_tools_selected': any(name in productivity_toolset for name in ('search_food', 'search_exercises'))})
                self.assertFalse(observed[-1]['fitness_tools_selected'], productivity_toolset)
            print('LIVE_AI_SUMMARY=' + __import__('json').dumps({
                'provider_model': provider_env['LLM_MODEL'],
                'provider_calls': stats['calls'],
                'provider_call_latency_ms': stats['latencies_ms'],
                'tools_called': stats['tool_names'],
                'toolsets_by_provider_call': stats['toolsets'],
                'turns': observed,
                'tokens_available_from_current_agent_telemetry': False,
            }, ensure_ascii=False))
