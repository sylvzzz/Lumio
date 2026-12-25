"""Exercise the normal authenticated API entry points with a deterministic test provider."""
import importlib
import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from src.assistant.provider import InvalidProviderResponse, ProviderAdapter
from src.assistant.schema import AgentReply
from src.assistant.plans import prepare
from src.assistant.tools import timezone_for
from src.db import DB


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

    def test_fitness_authenticated_endpoints_and_user_isolation(self):
        day = datetime.now(ZoneInfo('Europe/Lisbon')).date().isoformat()
        default = self.client.get('/api/fitness/day/', params={'day': day})
        self.assertEqual(default.status_code, 200)
        self.assertIsNone(default.json()['goals']['calories'])
        preview = self.client.post('/api/fitness/goals/preview/', json={
            'age': 30, 'height_cm': 170, 'weight_kg': 70, 'equation': 'female',
            'activity_level': 'moderate', 'goal': 'maintain',
        })
        self.assertEqual(preview.status_code, 200, preview.text)
        self.assertEqual(self.client.get('/api/fitness/day/', params={'day': day}).json()['goals']['calories'], None)
        saved = self.client.put('/api/fitness/goals/', json={
            'calories': 2200, 'protein_g': 140, 'carbs_g': 240, 'fat_g': 70,
        })
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json()['protein_g'], 140)
        self.assertEqual(self.client.get('/api/fitness/goals/history/').json()[0]['source'], 'manual')
        self.assertEqual(self.client.put('/api/fitness/goals/', json={
            'calories': 100, 'protein_g': 140, 'carbs_g': 240, 'fat_g': 70,
        }).status_code, 422)
        meal = self.client.post('/api/fitness/meals/', json={
            'food_name': 'Arroz cozido', 'meal_type': 'lunch', 'quantity_g': 150,
            'eaten_at': f'{day}T13:00:00+00:00', 'source': 'manual',
            'nutrients_per_100g': {'calories': 130, 'protein_g': 2.7, 'carbs_g': 28, 'fat_g': 0.3},
        })
        self.assertEqual(meal.status_code, 200, meal.text)

        self.assertEqual(float(meal.json()['calories']), 195)
        summary = self.client.get('/api/fitness/day/', params={'day': day}).json()
        self.assertEqual(summary['totals']['calories'], 195)
        self.assertEqual(len(summary['meals']), 1)
        self.assertEqual(self.client.post('/api/fitness/meals/', json={
            'food_name': 'Unknown', 'meal_type': 'lunch', 'quantity_g': 100,
            'nutrients_per_100g': {'calories': -1, 'protein_g': 1, 'carbs_g': 1, 'fat_g': 1},
        }).status_code, 422)

        today = datetime.now(ZoneInfo('Europe/Lisbon')).date().isoformat()
        profile = self.client.patch('/api/fitness/profile/', json={
            'age': 31, 'height_cm': 174, 'weight_kg': 76, 'energy_equation': 'male',
            'goal_type': 'lose_weight', 'onboarding_step': 3,
        })
        self.assertEqual(profile.status_code, 200, profile.text)
        self.assertEqual(profile.json()['onboarding_step'], 3)
        self.assertEqual(profile.json()['energy_equation'], 'male')
        saved = self.client.post('/api/fitness/weights/', json={'recorded_on': today, 'weight_kg': 75.5})
        self.assertEqual(saved.status_code, 200, saved.text)
        edited = self.client.patch(f"/api/fitness/weights/{saved.json()['id']}/", json={'recorded_on': today, 'weight_kg': 75.2})
        self.assertEqual(float(edited.json()['weight_kg']), 75.2)
        self.assertEqual(len(self.client.get('/api/fitness/weights/').json()), 1)
        progress = self.client.get('/api/fitness/progress/', params={'period': '7'})
        self.assertEqual(progress.status_code, 200, progress.text)
        self.assertEqual(float(progress.json()['weights'][0]['weight_kg']), 75.2)
        water = self.client.post('/api/fitness/water/', json={'amount_ml': 300})
        self.assertEqual(water.status_code, 200, water.text)
        self.assertEqual(self.client.put('/api/fitness/water-goal/', json={'target_ml': 1800}).json()['target_ml'], 1800)
        water_day = self.client.get('/api/fitness/water/', params={'day': today}).json()
        self.assertEqual(water_day['total_ml'], 300)
        self.assertEqual(water_day['target_ml'], 1800)
        self.assertEqual(self.client.get('/api/fitness/progress/', params={'period': 'custom'}).status_code, 422)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/weights/').json(), [])
            self.assertEqual(foreign.get('/api/fitness/water/', params={'day': today}).json()['entries'], [])
            self.assertEqual(foreign.delete(f"/api/fitness/weights/{saved.json()['id']}/").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/fitness/weights/{saved.json()['id']}/").status_code, 204)
        self.assertEqual(self.client.patch(f"/api/fitness/water/{water.json()['id']}/", json={'amount_ml': 450}).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/fitness/water/{water.json()['id']}/").status_code, 204)
        workout = self.client.post('/api/fitness/workouts/', json={'title': 'Upper body'})
        self.assertEqual(workout.status_code, 200)
        self.assertIsNotNone(workout.json()['ended_at'])
        self.assertEqual(len(self.client.get('/api/fitness/workouts/').json()), 1)

        exercise = self.client.get('/api/fitness/exercises/', params={'q': 'bench'}).json()[0]
        for alias, expected in [('supino reto', 'Barbell Bench Press'), ('supino inclinado', 'Incline Bench Press'), ('rosca martelo', 'Hammer Curl'), ('agachamento', 'Squat'), ('peso morto', 'Deadlift'), ('elevacoes laterais', 'Lateral Raise')]:
            response = self.client.get('/api/fitness/exercises/', params={'q': alias})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertTrue(any(expected.lower() in item['name'].lower() for item in response.json()), alias)
        spider = self.client.get('/api/fitness/exercises/', params={'q': 'Spider Curl'}).json()[0]
        alternatives = self.client.get(f"/api/fitness/exercises/{spider['id']}/").json()['alternatives']
        self.assertNotIn('Alternating Hang Clean', [item['name'] for item in alternatives])
        active = self.client.post('/api/fitness/workouts/active/', json={'title': 'Push day', 'exercise_ids': [exercise['id']]})
        self.assertEqual(active.status_code, 200, active.text)
        session_id = active.json()['id']
        exercise_id = active.json()['exercises'][0]['id']
        self.assertEqual(self.client.get('/api/fitness/workouts/active/').json()['id'], session_id)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertIsNone(foreign.get('/api/fitness/workouts/active/').json())
            self.assertEqual(foreign.post(f'/api/fitness/workout-exercises/{exercise_id}/sets/', json={'set_number': 1, 'reps': 8, 'weight_kg': 50}).status_code, 404)
            self.assertEqual(foreign.delete(f'/api/fitness/workout-exercises/{exercise_id}/sets/1/').status_code, 404)
        logged_set = self.client.post(f'/api/fitness/workout-exercises/{exercise_id}/sets/', json={'set_number': 1, 'reps': 8, 'weight_kg': 50})
        self.assertEqual(logged_set.status_code, 200, logged_set.text)
        retried_set = self.client.post(f'/api/fitness/workout-exercises/{exercise_id}/sets/', json={'set_number': 1, 'reps': 9, 'weight_kg': 52.5})
        self.assertEqual(retried_set.json()['id'], logged_set.json()['id'])
        self.assertEqual(len(self.client.get('/api/fitness/workouts/active/').json()['exercises'][0]['sets']), 1)
        self.assertEqual(self.client.delete(f'/api/fitness/workout-exercises/{exercise_id}/sets/1/').status_code, 204)
        self.assertEqual(self.client.get('/api/fitness/workouts/active/').json()['exercises'][0]['sets'], [])
        self.assertEqual(self.client.post(f'/api/fitness/workout-exercises/{exercise_id}/sets/', json={'set_number': 1, 'reps': 8, 'weight_kg': 50}).status_code, 200)
        self.assertEqual(self.client.post(f'/api/fitness/workouts/{session_id}/finish/').status_code, 200)
        self.assertIsNone(self.client.get('/api/fitness/workouts/active/').json())
        self.assertEqual(self.client.get(f'/api/fitness/workouts/{session_id}/').json()['exercises'][0]['sets'][0]['weight_kg'], 50)

        favorite = self.client.post('/api/fitness/favorites/', json={
            'name': 'Rice', 'serving_size': 'Per 100 g', 'calories': 130,
            'protein_g': 2.7, 'carbs_g': 28, 'fat_g': 0.3,
            'source': 'open_food_facts', 'source_id': '1234567890123',
        })
        self.assertEqual(favorite.status_code, 200, favorite.text)
        self.assertEqual(len(self.client.get('/api/fitness/favorites/').json()), 1)
        custom = self.client.post('/api/fitness/foods/custom/', json={
            'name': 'My rice', 'serving_size': 'Per 100 g', 'calories': 100,
            'protein_g': 2, 'carbs_g': 22, 'fat_g': 0.2,
        })
        self.assertEqual(custom.status_code, 200, custom.text)
        custom_meal = self.client.post('/api/fitness/meals/', json={
            'food_name': 'Wrong client label', 'meal_type': 'dinner', 'quantity_g': 200,
            'nutrients_per_100g': {'calories': 999, 'protein_g': 1, 'carbs_g': 1, 'fat_g': 1},
            'source': 'manual', 'food_id': custom.json()['id'],
        })
        self.assertEqual(custom_meal.status_code, 200, custom_meal.text)
        self.assertEqual(custom_meal.json()['food_name'], 'My rice')
        self.assertEqual(custom_meal.json()['calories'], 200)
        edited = self.client.patch(f"/api/fitness/meals/{custom_meal.json()['id']}/", json={'quantity_g': 100, 'meal_type': 'snack'})
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(edited.json()['calories'], 100)
        repeated = self.client.post(f"/api/fitness/meals/{custom_meal.json()['id']}/repeat/")
        self.assertEqual(repeated.status_code, 200)

        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/day/', params={'day': day}).json()['meals'], [])
            self.assertEqual(foreign.get('/api/fitness/workouts/').json(), [])
            self.assertEqual(foreign.get('/api/fitness/favorites/').json(), [])
            self.assertEqual(foreign.delete(f"/api/fitness/meals/{meal.json()['id']}/").status_code, 200)
        self.assertEqual(len(self.client.get('/api/fitness/day/', params={'day': day}).json()['meals']), 3)
        self.client.delete(f"/api/fitness/meals/{custom_meal.json()['id']}/")
        self.client.delete(f"/api/fitness/meals/{repeated.json()['id']}/")
        self.assertEqual(self.client.delete(f"/api/fitness/meals/{meal.json()['id']}/").status_code, 200)
        self.assertEqual(self.client.get('/api/fitness/day/', params={'day': day}).json()['meals'], [])

    def test_gmail_stays_optional_without_affecting_lumio_login(self):
        with patch.dict(os.environ, {'GMAIL_MCP_CLIENT_ID': '', 'GMAIL_MCP_CLIENT_SECRET': '', 'GMAIL_TOKEN_ENCRYPTION_KEY': ''}):
            status = self.client.get('/api/gmail/status/')
            self.assertEqual(status.status_code, 200, status.text)
            self.assertFalse(status.json()['configured'])
            self.assertFalse(status.json()['connected'])
            unavailable = self.client.post('/api/gmail/search/', json={'query': 'subject:exam'})
            self.assertEqual(unavailable.status_code, 503)
            self.assertEqual(unavailable.json()['detail'], 'gmail_not_configured')

    def test_recipe_totals_logging_history_and_cross_user_isolation(self):
        day = datetime.now(ZoneInfo('Europe/Lisbon')).date().isoformat()
        body = {'name': 'Rice bowl', 'servings': 2, 'instructions': 'Cook and serve.', 'items': [
            {'food_name': 'Cooked rice', 'quantity_g': 200, 'source': 'usda_fdc', 'source_id': '168878',
             'nutrients_per_100g': {'calories': 130, 'protein_g': 2.7, 'carbs_g': 28, 'fat_g': 0.3}},
            {'food_name': 'Chicken breast', 'quantity_g': 200, 'source': 'manual',
             'nutrients_per_100g': {'calories': 165, 'protein_g': 31, 'carbs_g': 0, 'fat_g': 3.6}},
        ]}
        created = self.client.post('/api/fitness/recipes/', json=body)
        self.assertEqual(created.status_code, 200, created.text)
        recipe = created.json()
        self.assertEqual(recipe['total_weight_g'], 400)
        self.assertEqual(recipe['per_serving']['calories'], 295)
        logged = self.client.post(f"/api/fitness/recipes/{recipe['id']}/log/", json={'meal_type': 'lunch', 'servings': 2, 'eaten_at': f'{day}T13:00:00+00:00'})
        self.assertEqual(logged.status_code, 200, logged.text)
        self.assertEqual(logged.json()['calories'], 590)
        proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {'kind': 'meal', 'operation': 'create', 'fields': {'recipe_id': recipe['id'], 'recipe_servings': 1, 'meal_type': 'snack', 'eaten_at': f'{day}T15:00:00+00:00'}}})
        self.assertEqual(proposal.status_code, 200, proposal.text)
        planned = proposal.json()
        self.assertEqual(planned['actions'][0]['after']['food_name'], 'Rice bowl')
        self.assertEqual(planned['actions'][0]['after']['calories'], 295)
        confirmed = self.client.post(f"/api/agent/plans/{planned['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [planned['actions'][0]['id']]})
        self.assertEqual(confirmed.json()['results'][0]['status'], 'success')
        changed = self.client.put(f"/api/fitness/recipes/{recipe['id']}/", json={**body, 'name': 'Updated rice bowl'})
        self.assertEqual(changed.status_code, 200, changed.text)
        history = self.client.get('/api/fitness/day/', params={'day': day}).json()['meals']
        self.assertEqual(sum(float(meal['calories']) for meal in history if meal['food_name'] == 'Rice bowl'), 885)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/recipes/').json(), [])
            self.assertEqual(foreign.get(f"/api/fitness/recipes/{recipe['id']}/").status_code, 404)
            self.assertEqual(foreign.delete(f"/api/fitness/recipes/{recipe['id']}/").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/fitness/recipes/{recipe['id']}/").status_code, 200)

    def test_progress_periods_return_only_real_weight_history(self):
        today = datetime.now(ZoneInfo('Europe/Lisbon')).date()
        for days_ago in range(0, 91, 7):
            recorded_on = (today - timedelta(days=days_ago)).isoformat()
            response = self.client.post('/api/fitness/weights/', json={'recorded_on': recorded_on, 'weight_kg': 75 - days_ago * 0.01})
            self.assertEqual(response.status_code, 200, response.text)
        expected = {'7': 1, '30': 5, '90': 13, '180': 13}
        for period, count in expected.items():
            with self.subTest(period=period):
                result = self.client.get('/api/fitness/progress/', params={'period': period})
                self.assertEqual(result.status_code, 200, result.text)
                self.assertEqual(len(result.json()['weights']), count)
                self.assertTrue(all(row['weight_kg'] is not None for row in result.json()['weights']))
                self.assertIn('water', result.json())
        logged = self.client.post('/api/fitness/water/', json={'amount_ml': 250})
        self.assertEqual(logged.status_code, 200, logged.text)
        self.assertEqual(self.client.get('/api/fitness/progress/', params={'period': '7'}).json()['water'][0]['amount_ml'], 250)

    def test_onboarding_progress_accepts_single_question_steps(self):
        response = self.client.patch('/api/fitness/profile/', json={'onboarding_step': 13})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['onboarding_step'], 13)

    def test_food_search_remains_available_from_local_catalogue_offline(self):
        with patch('src.fitness.search_open_food_facts', side_effect=OSError('provider offline')):
            response = self.client.get('/api/fitness/foods/', params={'q': 'arroz cozido'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn('USDA FoodData Central SR Legacy (public domain)', response.json()['attribution'])
        self.assertTrue(response.json()['foods'])
        self.assertEqual(response.json()['foods'][0]['name'], 'White rice, cooked')
        self.assertIn('Rice, white, long-grain', response.json()['foods'][0]['source_name'])

    def test_assistant_fitness_meal_batch_uses_approval_and_verified_snapshots(self):
        foods = []
        for name, calories, protein in [('Cooked rice', 130, 2.7), ('Grilled chicken breast', 165, 31)]:
            response = self.client.post('/api/fitness/foods/custom/', json={
                'name': name, 'serving_size': 'Per 100 g', 'calories': calories,
                'protein_g': protein, 'carbs_g': 0, 'fat_g': 2,
            })
            self.assertEqual(response.status_code, 200)
            foods.append(response.json())
        reply = {'text': 'Preparei o almoço para confirmação.', 'actions': [
            {'kind': 'meal', 'operation': 'create', 'fields': {'food_id': foods[0]['id'], 'quantity_g': 200, 'meal_type': 'lunch', 'eaten_at': '2026-12-22T13:00:00+00:00'}},
            {'kind': 'meal', 'operation': 'create', 'fields': {'food_id': foods[1]['id'], 'quantity_g': 150, 'meal_type': 'lunch', 'eaten_at': '2026-12-22T13:00:00+00:00'}},
        ]}
        uid = self.client.get('/api/me').json()['id']
        with DB(uid) as db:
            prepared = prepare(db, AgentReply.model_validate(reply).actions, timezone_for('Europe/Lisbon'))
        self.assertEqual(len(prepared), 2)
        with patch.object(self.api, '_interpret_request', return_value=(True, '')), patch.object(self.api, '_rag', side_effect=RuntimeError('test retrieval unavailable')), patch.object(ProviderAdapter, 'turn', return_value=test_turn(reply)):
            response = self.client.post('/api/chat-messages/stream/', json={'session': self.chat, 'content': 'Regista este almoço', 'timezone': 'Europe/Lisbon'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn('event: done', response.text, response.text)
        event = next(block for block in response.text.split('\n\n') if block.startswith('event: done'))
        message = json.loads(event.split('data: ', 1)[1])['ai_response']
        plan_id = message['structured']['components'][0]['plan_id']
        self.assertEqual(self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['meals'], [])
        plan = self.client.get(f'/api/agent/plans/{plan_id}/').json()
        self.assertEqual(len(plan['actions']), 2)
        self.assertAlmostEqual(plan['actions'][0]['after']['calories'], 260)
        self.assertAlmostEqual(plan['actions'][1]['after']['calories'], 247.5)
        decision = {'revision': plan['revision'], 'decision': 'confirm', 'approved': [action['id'] for action in plan['actions']]}
        confirmed = self.client.post(f'/api/agent/plans/{plan_id}/decision/', json=decision)
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        self.assertEqual([result['status'] for result in confirmed.json()['results']], ['success', 'success'])
        self.assertEqual(len(self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['meals']), 2)
        self.assertEqual(self.client.post(f'/api/agent/plans/{plan_id}/decision/', json=decision).json()['results'], confirmed.json()['results'])
        meals = self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['meals']
        expected_calories = float(meals[0]['calories']) * 300 / float(meals[0]['quantity_g'])
        edited_plan = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {'kind': 'meal', 'operation': 'update', 'entity_id': meals[0]['id'], 'fields': {'quantity_g': 300}}}).json()
        self.assertIn('id', edited_plan, edited_plan)
        edited_result = self.client.post(f"/api/agent/plans/{edited_plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [edited_plan['actions'][0]['id']]})
        self.assertAlmostEqual(edited_result.json()['results'][0]['after']['calories'], expected_calories)
        deleted_plan = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {'kind': 'meal', 'operation': 'delete', 'entity_id': meals[1]['id'], 'fields': {}}}).json()
        deleted_result = self.client.post(f"/api/agent/plans/{deleted_plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [deleted_plan['actions'][0]['id']]})
        self.assertEqual(len(self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['meals']), 1)
        undo_plan = self.client.post(f"/api/agent/plans/{deleted_plan['id']}/undo/", json={'request_id': str(uuid4()), 'action_id': deleted_plan['actions'][0]['id']})
        self.assertEqual(undo_plan.status_code, 200, undo_plan.text)
        undo = undo_plan.json()
        restored = self.client.post(f"/api/agent/plans/{undo['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [undo['actions'][0]['id']]})
        self.assertEqual(restored.json()['results'][0]['status'], 'success')
        self.assertEqual(len(self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['meals']), 2)
        self.client.put('/api/fitness/goals/', json={'calories': 2100, 'protein_g': 120, 'carbs_g': 250, 'fat_g': 70})
        goals = self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['goals']
        goal_plan = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {'kind': 'nutrition_goals', 'operation': 'update', 'entity_id': goals['id'], 'fields': {'protein_g': 150}}}).json()
        goal_result = self.client.post(f"/api/agent/plans/{goal_plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [goal_plan['actions'][0]['id']]})
        self.assertEqual(goal_result.json()['results'][0]['status'], 'success')
        self.assertEqual(self.client.get('/api/fitness/day/', params={'day': '2026-12-22'}).json()['goals']['protein_g'], 150)

    def test_meal_plan_is_separate_from_diary_and_consumption_is_idempotent(self):
        start = datetime.now(ZoneInfo('Europe/Lisbon')).date()
        end = start + timedelta(days=6)
        plan_start, plan_end = start.isoformat(), end.isoformat()
        foods = []
        for name, calories in [('Ovos', 143), ('Banana', 89)]:
            foods.append(self.client.post('/api/fitness/foods/custom/', json={
                'name': name, 'calories': calories, 'protein_g': 10, 'carbs_g': 20, 'fat_g': 5,
            }).json())
        payload = {'title': 'Semana simples', 'start_date': plan_start, 'end_date': plan_end, 'meals': [
            {'planned_date': plan_start, 'meal_type': 'breakfast', 'title': 'Pequeno-almoço', 'items': [
                {'food_id': foods[0]['id'], 'quantity_g': 100}, {'food_id': foods[1]['id'], 'quantity_g': 120}]}]}
        created = self.client.post('/api/fitness/meal-plans/', json=payload)
        self.assertEqual(created.status_code, 200, created.text)
        plan = created.json()
        self.assertEqual(len(plan['meals']), 1)
        self.assertEqual(self.client.get('/api/fitness/day/', params={'day': plan_start}).json()['meals'], [])
        shopping = self.client.get('/api/fitness/shopping-list/', params={'start': plan_start, 'end': plan_end}).json()
        self.assertEqual(len(shopping), 2)
        planned_meal = plan['meals'][0]
        quantities = {planned_meal['items'][0]['id']: 80}
        consumed = self.client.post(f"/api/fitness/planned-meals/{planned_meal['id']}/consume/", json={'quantities': quantities})
        self.assertEqual(consumed.status_code, 200, consumed.text)
        self.assertEqual(float(consumed.json()[0]['quantity_g']), 80)
        again = self.client.post(f"/api/fitness/planned-meals/{planned_meal['id']}/consume/", json={'quantities': quantities})
        self.assertEqual([x['id'] for x in again.json()], [x['id'] for x in consumed.json()])
        self.assertEqual(len(self.client.get('/api/fitness/day/', params={'day': plan_start}).json()['meals']), 2)
        duplicate = self.client.post(f"/api/fitness/meal-plans/{plan['id']}/duplicate/")
        self.assertEqual(duplicate.status_code, 200, duplicate.text)
        self.assertNotEqual(duplicate.json()['id'], plan['id'])

        shopping_list = self.client.post('/api/fitness/shopping-lists/', json={'title': 'Compras semanais', 'start_date': plan_start, 'end_date': plan_end, 'plan_id': plan['id']})
        self.assertEqual(shopping_list.status_code, 200, shopping_list.text)
        shopping_id = shopping_list.json()['id']
        self.assertEqual(len(shopping_list.json()['items']), 2)
        rice_item = next(item for item in shopping_list.json()['items'] if item['food_name'] == 'Ovos')
        unwanted_item = next(item for item in shopping_list.json()['items'] if item['food_name'] == 'Banana')
        checked = self.client.patch(f"/api/fitness/shopping-list-items/{rice_item['id']}/", json={'purchased': True})
        self.assertEqual(checked.status_code, 200, checked.text)
        self.assertEqual(self.client.delete(f"/api/fitness/shopping-list-items/{unwanted_item['id']}/").status_code, 200)
        changed_quantity = self.client.patch(f"/api/fitness/planned-meal-items/{planned_meal['items'][0]['id']}/", json={'quantity_g': 90})
        self.assertEqual(changed_quantity.status_code, 200, changed_quantity.text)
        refreshed = self.client.get(f"/api/fitness/shopping-lists/{shopping_id}/").json()
        self.assertEqual([item['food_name'] for item in refreshed['items']], ['Ovos'])
        preserved = next(item for item in refreshed['items'] if item['food_name'] == 'Ovos')
        self.assertTrue(preserved['purchased'])
        self.assertEqual(float(preserved['quantity_g']), 90)
        note_result = self.client.post(f"/api/fitness/shopping-lists/{shopping_id}/note/")
        self.assertEqual(note_result.status_code, 200, note_result.text)
        self.assertIn('- [x] Ovos — 90 g', note_result.json()['note']['content'])
        self.assertEqual(self.client.post(f"/api/fitness/shopping-lists/{shopping_id}/note/").json()['note']['id'], note_result.json()['note']['id'])
        manual_item = self.client.post(f"/api/fitness/shopping-lists/{shopping_id}/items/", json={'food_name': 'Azeite'})
        self.assertEqual(manual_item.status_code, 200, manual_item.text)
        linked_note = next(note for note in self.client.get('/api/notes/').json() if note['id'] == note_result.json()['note']['id'])
        self.assertIn('- [ ] Azeite — quantity to choose (manual)', linked_note['content'])
        edited_note = self.client.patch(f"/api/notes/{linked_note['id']}/", json={'content': linked_note['content'] + '\nManual note from user', 'is_pinned': False})
        self.assertEqual(edited_note.status_code, 200, edited_note.text)
        self.assertEqual(self.client.patch(f"/api/fitness/planned-meal-items/{planned_meal['items'][0]['id']}/", json={'quantity_g': 95}).status_code, 200)
        preserved_note = next(note for note in self.client.get('/api/notes/').json() if note['id'] == linked_note['id'])
        self.assertIn('Manual note from user', preserved_note['content'])
        self.assertEqual(self.client.delete(f"/api/fitness/shopping-list-items/{manual_item.json()['id']}/").status_code, 200)
        self.assertEqual(len([note for note in self.client.get('/api/notes/').json() if note['id'] == note_result.json()['note']['id']]), 1)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get(f"/api/fitness/meal-plans/{plan['id']}/").status_code, 404)
            self.assertEqual(foreign.post(f"/api/fitness/planned-meals/{planned_meal['id']}/consume/", json={}).status_code, 404)
            self.assertEqual(foreign.get(f"/api/fitness/shopping-lists/{shopping_id}/").status_code, 404)
            self.assertEqual(foreign.patch(f"/api/fitness/shopping-list-items/{rice_item['id']}/", json={'purchased': False}).status_code, 404)

    def test_assistant_meal_plan_uses_existing_approval_and_cancellation(self):
        foods = [self.client.post('/api/fitness/foods/custom/', json={
            'name': name, 'calories': 100, 'protein_g': 5, 'carbs_g': 10, 'fat_g': 2,
        }).json() for name in ('Oats', 'Apple')]
        action = {'kind': 'meal_plan', 'operation': 'create', 'fields': {
            'title': 'Plano de teste', 'start_date': '2026-12-22', 'end_date': '2026-12-23',
            'meals': [{'planned_date': '2026-12-22', 'meal_type': 'breakfast', 'title': 'Breakfast', 'items': [
                {'food_id': foods[0]['id'], 'quantity_g': 40}, {'food_id': foods[1]['id'], 'quantity_g': 120}]}]}}
        proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': action})
        self.assertEqual(proposal.status_code, 200, proposal.text)
        plan = proposal.json()
        self.assertEqual(plan['actions'][0]['after']['meals'][0]['items'][0]['calories_per_100g'], 100)
        self.assertEqual(self.client.get('/api/fitness/meal-plans/').json(), [])
        cancelled = self.client.post(f"/api/agent/plans/{plan['id']}/decision/", json={'revision': 1, 'decision': 'cancel', 'approved': []})
        self.assertEqual(cancelled.status_code, 200, cancelled.text)
        self.assertEqual(self.client.get('/api/fitness/meal-plans/').json(), [])
        approved = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': action}).json()
        confirmed = self.client.post(f"/api/agent/plans/{approved['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [approved['actions'][0]['id']]})
        self.assertEqual(confirmed.json()['results'][0]['status'], 'success')
        saved = self.client.get('/api/fitness/meal-plans/').json()
        self.assertEqual(len(saved), 1)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get(f"/api/fitness/meal-plans/{saved[0]['id']}/").status_code, 404)

    def test_assistant_shopping_list_saves_deterministic_notes_checklist(self):
        food = self.client.post('/api/fitness/foods/custom/', json={'name': 'Arroz cozido', 'calories': 130, 'protein_g': 2.7, 'carbs_g': 28, 'fat_g': 0.3}).json()
        saved = self.client.post('/api/fitness/meal-plans/', json={'title': 'Semana leve', 'start_date': '2026-12-22', 'end_date': '2026-12-23', 'meals': [
            {'planned_date': '2026-12-22', 'meal_type': 'lunch', 'title': 'Almoço', 'items': [{'food_id': food['id'], 'quantity_g': 250}]}]}).json()
        reply = {'text': 'Preparei a lista de compras para guardares.', 'actions': [{'kind': 'shopping_list', 'operation': 'create', 'fields': {
            'title': 'Compras · Semana leve', 'start_date': '2026-12-22', 'end_date': '2026-12-23', 'plan_id': saved['id'], 'save_note': True}}]}
        call = {'id': 'shopping', 'name': 'generate_shopping_list', 'arguments': json.dumps({'plan_id': saved['id'], 'start_date': '2026-12-22', 'end_date': '2026-12-23'})}
        assistant_message = {'content': '', 'tool_calls': [{'id': call['id'], 'type': 'function', 'function': {'name': call['name'], 'arguments': call['arguments']}}]}
        turns = [([call], '', assistant_message), test_turn(reply)]
        with patch.object(self.api, '_interpret_request', return_value=(True, '')), patch.object(self.api, '_rag', side_effect=RuntimeError('test retrieval unavailable')), patch.object(ProviderAdapter, 'turn', side_effect=turns):
            response = self.client.post('/api/chat-messages/stream/', json={'session': self.chat, 'content': 'Cria uma lista de compras para esta semana e guarda nas notas', 'timezone': 'Europe/Lisbon'})
        self.assertEqual(response.status_code, 200, response.text)
        event = next(block for block in response.text.split('\n\n') if block.startswith('event: done'))
        plan_id = json.loads(event.split('data: ', 1)[1])['ai_response']['structured']['components'][0]['plan_id']
        proposal = self.client.get(f'/api/agent/plans/{plan_id}/').json()
        self.assertEqual(proposal['actions'][0]['after']['plan_id'], saved['id'])
        self.assertTrue(proposal['actions'][0]['after']['save_note'])
        self.assertIsNone(self.client.get('/api/fitness/shopping-lists/', params={'plan_id': saved['id'], 'start': '2026-12-22', 'end': '2026-12-23'}).json())
        confirmed = self.client.post(f'/api/agent/plans/{plan_id}/decision/', json={'revision': 1, 'decision': 'confirm', 'approved': [proposal['actions'][0]['id']]})
        self.assertEqual(confirmed.json()['results'][0]['status'], 'success')
        shopping = self.client.get('/api/fitness/shopping-lists/', params={'plan_id': saved['id'], 'start': '2026-12-22', 'end': '2026-12-23'}).json()
        self.assertEqual(shopping['items'][0]['food_name'], 'Arroz cozido')
        self.assertEqual(float(shopping['items'][0]['quantity_g']), 250)
        self.assertIsNotNone(shopping['note_id'])
        note = next(item for item in self.client.get('/api/notes/').json() if item['id'] == shopping['note_id'])
        self.assertIn('- [ ] Arroz cozido — 250 g (manual)', note['content'])
        retry = self.client.post(f'/api/agent/plans/{plan_id}/decision/', json={'revision': 1, 'decision': 'confirm', 'approved': [proposal['actions'][0]['id']]})
        self.assertEqual(retry.json()['results'], confirmed.json()['results'])
        self.assertEqual(self.client.get('/api/fitness/shopping-lists/', params={'plan_id': saved['id'], 'start': '2026-12-22', 'end': '2026-12-23'}).json()['id'], shopping['id'])

    def test_training_program_persists_verified_exercise_targets_and_starts_session(self):
        exercise = self.client.get('/api/fitness/exercises/', params={'q': 'bench'}).json()[0]
        payload = {'title': 'Upper lower', 'objective': 'Hypertrophy', 'starts_on': '2026-12-28', 'duration_weeks': 8, 'sessions': [
            {'week_number': 1, 'weekday': 0, 'title': 'Upper A', 'estimated_minutes': 45, 'exercises': [
                {'exercise_id': exercise['id'], 'target_sets': 3, 'rep_min': 8, 'rep_max': 12, 'target_weight_kg': None, 'rest_seconds': 90}]}]}
        created = self.client.post('/api/fitness/training-plans/', json=payload)
        self.assertEqual(created.status_code, 200, created.text)
        program = created.json()
        self.assertEqual(program['sessions'][0]['exercises'][0]['exercise_id'], exercise['id'])
        started = self.client.post(f"/api/fitness/training-plans/{program['id']}/sessions/{program['sessions'][0]['id']}/start/")
        self.assertEqual(started.status_code, 200, started.text)
        self.assertEqual(started.json()['title'], 'Upper A')
        self.assertEqual(started.json()['exercises'][0]['exercise_id'], exercise['id'])
        self.assertEqual(self.client.post(f"/api/fitness/workouts/{started.json()['id']}/finish/").status_code, 200)
        starts_at = datetime.now(timezone.utc) + timedelta(days=2)
        event_action = {'kind': 'event', 'operation': 'create', 'fields': {
            'title': 'Upper A', 'description': 'Linked training plan session',
            'start_time': starts_at.isoformat(), 'end_time': (starts_at + timedelta(minutes=45)).isoformat(),
            'all_day': False, 'training_session_id': program['sessions'][0]['id']}}
        event_proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': event_action})
        self.assertEqual(event_proposal.status_code, 200, event_proposal.text)
        event_plan = event_proposal.json()
        event_result = self.client.post(f"/api/agent/plans/{event_plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [event_plan['actions'][0]['id']]})
        self.assertEqual(event_result.json()['results'][0]['status'], 'success', event_result.text)
        event_id = event_result.json()['results'][0]['entity_id']
        duplicate = self.client.post('/api/calendar-events/', json={**event_action['fields']})
        self.assertEqual(duplicate.status_code, 409)
        saved = self.client.get(f"/api/fitness/training-plans/{program['id']}/").json()
        self.assertEqual(saved['sessions'][0]['calendar_event_id'], event_id)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get(f"/api/fitness/training-plans/{program['id']}/").status_code, 404)
            self.assertEqual(foreign.post(f"/api/fitness/training-plans/{program['id']}/sessions/{program['sessions'][0]['id']}/start/").status_code, 404)
            self.assertEqual(foreign.post(f'/api/calendar-events/{event_id}/start-workout/').status_code, 404)
        started_from_calendar = self.client.post(f'/api/calendar-events/{event_id}/start-workout/')
        self.assertEqual(started_from_calendar.status_code, 200, started_from_calendar.text)
        self.assertEqual(started_from_calendar.json()['title'], 'Upper A')
        repeated_start = self.client.post(f'/api/calendar-events/{event_id}/start-workout/')
        self.assertEqual(repeated_start.json()['id'], started_from_calendar.json()['id'])
        self.assertEqual(self.client.post(f"/api/fitness/workouts/{started_from_calendar.json()['id']}/finish/").status_code, 200)
        linked_after_finish = self.client.get('/api/calendar-events/').json()
        workout_event = next(item for item in linked_after_finish if item['id'] == event_id)
        self.assertEqual(workout_event['workout_session_id'], started_from_calendar.json()['id'])
        move_start = starts_at + timedelta(days=1)
        moved = self.client.patch(f'/api/calendar-events/{event_id}/', json={'start_time': move_start.isoformat(), 'end_time': (move_start + timedelta(minutes=45)).isoformat()})
        self.assertEqual(moved.status_code, 200, moved.text)
        self.assertEqual(self.client.get(f"/api/fitness/training-plans/{program['id']}/").json()['sessions'][0]['scheduled_start_time'], move_start.isoformat())
        edit_payload = {**payload, 'title': 'Upper lower revised'}
        edited = self.client.put(f"/api/fitness/training-plans/{program['id']}/", json=edit_payload)
        self.assertEqual(edited.status_code, 200, edited.text)
        self.assertEqual(edited.json()['sessions'][0]['calendar_event_id'], event_id)
        self.assertEqual(edited.json()['sessions'][0]['workout_session_id'], started_from_calendar.json()['id'])
        conflict_move = self.client.post('/api/calendar-events/', json={'title': 'Blocking event', 'start_time': starts_at.isoformat(), 'end_time': (starts_at + timedelta(minutes=45)).isoformat()})
        self.assertEqual(conflict_move.status_code, 200, conflict_move.text)
        conflicting_reschedule = self.client.patch(f'/api/calendar-events/{event_id}/', json={'start_time': starts_at.isoformat(), 'end_time': (starts_at + timedelta(minutes=45)).isoformat()})
        self.assertEqual(conflicting_reschedule.status_code, 409)
        canceled = self.client.delete(f"/api/fitness/training-sessions/{program['sessions'][0]['id']}/schedule/")
        self.assertEqual(canceled.status_code, 200, canceled.text)
        preserved = self.client.get(f"/api/fitness/training-plans/{program['id']}/").json()['sessions'][0]
        self.assertIsNone(preserved['calendar_event_id'])
        self.assertEqual(len([row for row in self.client.get('/api/fitness/workouts/').json() if row['id'] == started_from_calendar.json()['id']]), 1)
        self.assertFalse(any(row['id'] == event_id for row in self.client.get('/api/calendar-events/').json()))
        proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {'kind': 'training_plan', 'operation': 'create', 'fields': payload}})
        self.assertEqual(proposal.status_code, 200, proposal.text)
        proposed = proposal.json()
        confirmed = self.client.post(f"/api/agent/plans/{proposed['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [proposed['actions'][0]['id']]})
        self.assertEqual(confirmed.json()['results'][0]['status'], 'success', confirmed.text)
        self.assertEqual(self.client.get('/api/fitness/training-plans/').status_code, 200)

    def test_global_search_finds_fitness_destinations_and_completed_workout_edits_are_owned(self):
        nutrition = self.client.get('/api/search/', params={'q': 'protein'}).json()['results']
        self.assertTrue(any(row['url'] == '/fitness?tab=nutrition' and row['type'] == 'fitness' for row in nutrition))
        training = self.client.get('/api/search/', params={'q': 'spider curl'}).json()['results']
        self.assertTrue(any(row['url'] == '/fitness?tab=workouts' for row in training))
        progress = self.client.get('/api/search/', params={'q': 'weight'}).json()['results']
        self.assertTrue(any(row['url'] == '/fitness?tab=progress' for row in progress))

        started = datetime.now(timezone.utc) - timedelta(minutes=45)
        workout = self.client.post('/api/fitness/workouts/', json={'title': 'Push day', 'started_at': started.isoformat(), 'notes': 'Original'}).json()
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.patch(f"/api/fitness/workouts/{workout['id']}/", json={'title': 'Changed', 'notes': ''}).status_code, 404)
            self.assertEqual(foreign.delete(f"/api/fitness/workouts/{workout['id']}/").status_code, 404)
        updated = self.client.patch(f"/api/fitness/workouts/{workout['id']}/", json={'title': 'Push day A', 'notes': 'Edited'})
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()['title'], 'Push day A')
        self.assertEqual(self.client.delete(f"/api/fitness/workouts/{workout['id']}/").status_code, 204)

    def test_calendar_slots_bulk_preview_confirmation_and_stale_conflict(self):
        exercise = self.client.get('/api/fitness/exercises/', params={'q': 'bench'}).json()[0]
        start = (datetime.now(ZoneInfo('Europe/Lisbon')).date() + timedelta(days=7))
        payload = {'title': 'Four week program', 'objective': 'Strength', 'starts_on': start.isoformat(), 'duration_weeks': 2, 'sessions': [
            {'week_number': week, 'weekday': weekday, 'title': f'Day {week}-{weekday}', 'estimated_minutes': 50, 'exercises': [
                {'exercise_id': exercise['id'], 'target_sets': 3, 'rep_min': 6, 'rep_max': 8, 'target_weight_kg': None, 'rest_seconds': 90}]}
            for week in (1, 2) for weekday in (0, 2)]}
        plan = self.client.post('/api/fitness/training-plans/', json=payload).json()
        pref = {'start_date': start.isoformat(), 'duration_minutes': 60, 'weekdays': [0, 2], 'window_start': '18:00', 'window_end': '21:00', 'timezone': 'Europe/Lisbon'}
        slots = self.client.post('/api/fitness/calendar/available-slots/', json={**pref, 'end_date': (start + timedelta(days=6)).isoformat()})
        self.assertEqual(slots.status_code, 200, slots.text)
        self.assertTrue(slots.json()['slots'])
        preview = self.client.post(f"/api/fitness/training-plans/{plan['id']}/schedule-preview/", json=pref)
        self.assertEqual(preview.status_code, 200, preview.text)
        self.assertEqual(len(preview.json()['scheduled']), 4)
        confirmed = self.client.post(f"/api/fitness/training-plans/{plan['id']}/schedule/", json={'timezone': 'Europe/Lisbon', 'events': preview.json()['scheduled']})
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        self.assertEqual(confirmed.json()['scheduled_count'], 4)
        already_scheduled = self.client.post(f"/api/fitness/training-plans/{plan['id']}/schedule-preview/", json=pref)
        self.assertEqual(already_scheduled.status_code, 200, already_scheduled.text)
        self.assertEqual(len(already_scheduled.json()['already_scheduled']), 4)
        self.assertEqual(already_scheduled.json()['scheduled'], [])
        duplicate = self.client.post(f"/api/fitness/training-plans/{plan['id']}/schedule/", json={'timezone': 'Europe/Lisbon', 'events': preview.json()['scheduled']})
        self.assertEqual(duplicate.status_code, 409)
        saved = self.client.get(f"/api/fitness/training-plans/{plan['id']}/").json()
        self.assertTrue(all(session['calendar_event_id'] for session in saved['sessions']))

        one = {**payload, 'title': 'Stale proposal test', 'duration_weeks': 1, 'sessions': [payload['sessions'][0]]}
        stale_plan = self.client.post('/api/fitness/training-plans/', json=one).json()
        stale_preview = self.client.post(f"/api/fitness/training-plans/{stale_plan['id']}/schedule-preview/", json=pref).json()
        proposed = stale_preview['scheduled'][0]
        block = self.client.post('/api/calendar-events/', json={'title': 'New meeting', 'start_time': proposed['start_time'], 'end_time': proposed['end_time']})
        self.assertEqual(block.status_code, 200, block.text)
        stale_confirm = self.client.post(f"/api/fitness/training-plans/{stale_plan['id']}/schedule/", json={'timezone': 'Europe/Lisbon', 'events': [proposed]})
        self.assertEqual(stale_confirm.status_code, 409, stale_confirm.text)
        untouched = self.client.get(f"/api/fitness/training-plans/{stale_plan['id']}/").json()
        self.assertIsNone(untouched['sessions'][0]['calendar_event_id'])
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.post(f"/api/fitness/training-plans/{plan['id']}/schedule-preview/", json=pref).status_code, 404)
            self.assertEqual(foreign.delete(f"/api/fitness/training-sessions/{saved['sessions'][0]['id']}/schedule/").status_code, 404)

        race_plan = self.client.post('/api/fitness/training-plans/', json=one).json()
        race_preview = self.client.post(f"/api/fitness/training-plans/{race_plan['id']}/schedule-preview/", json=pref).json()
        payload = {'timezone': 'Europe/Lisbon', 'events': race_preview['scheduled']}
        clients = [TestClient(self.api.app), TestClient(self.api.app)]
        for client in clients:
            client.cookies.update(self.client.cookies)
        try:
            with ThreadPoolExecutor(max_workers=2) as pool:
                statuses = list(pool.map(lambda client: client.post(f"/api/fitness/training-plans/{race_plan['id']}/schedule/", json=payload).status_code, clients))
            self.assertCountEqual(statuses, [200, 409])
        finally:
            for client in clients:
                client.close()

    def test_assistant_fitness_profile_update_is_approved_cancelled_and_isolated(self):
        profile = self.client.get('/api/fitness/profile/')
        self.assertEqual(profile.status_code, 200)
        original = profile.json()
        proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {
            'kind': 'fitness_profile', 'operation': 'update', 'entity_id': original['id'],
            'fields': {'objectives': ['strength'], 'available_equipment': ['dumbbells'], 'preferred_training_days': [0, 3]},
        }})
        self.assertEqual(proposal.status_code, 200, proposal.text)
        plan = proposal.json()
        self.assertEqual(self.client.get('/api/fitness/profile/').json()['objectives'], [])
        self.client.post(f"/api/agent/plans/{plan['id']}/decision/", json={'revision': 1, 'decision': 'cancel', 'approved': []})
        self.assertEqual(self.client.get('/api/fitness/profile/').json()['objectives'], [])
        approved = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': {
            'kind': 'fitness_profile', 'operation': 'update', 'entity_id': original['id'], 'fields': {'objectives': ['strength']},
        }})
        plan = approved.json()
        result = self.client.post(f"/api/agent/plans/{plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [plan['actions'][0]['id']]})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(self.client.get('/api/fitness/profile/').json()['objectives'], ['strength'])
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/profile/').json()['objectives'], [])

    def test_assistant_workout_template_approval_start_and_user_isolation(self):
        exercises = self.client.get('/api/fitness/exercises/').json()
        self.assertGreaterEqual(len(exercises), 2)
        action = {'kind': 'workout_template', 'operation': 'create', 'fields': {
            'title': 'Upper body', 'exercise_ids': [exercises[0]['id'], exercises[1]['id']],
        }}
        proposal = self.client.post('/api/agent/proposals/', json={'chat_id': self.chat, 'request_id': str(uuid4()), 'timezone': 'Europe/Lisbon', 'action': action})
        self.assertEqual(proposal.status_code, 200, proposal.text)
        plan = proposal.json()
        self.assertEqual(plan['actions'][0]['after']['exercise_names'], [exercises[0]['name'], exercises[1]['name']])
        self.assertEqual(self.client.get('/api/fitness/workout-templates/').json(), [])
        confirmed = self.client.post(f"/api/agent/plans/{plan['id']}/decision/", json={'revision': 1, 'decision': 'confirm', 'approved': [plan['actions'][0]['id']]})
        self.assertEqual(confirmed.json()['results'][0]['status'], 'success', confirmed.text)
        template = self.client.get('/api/fitness/workout-templates/').json()[0]
        self.assertEqual(template['exercise_ids'], [exercises[0]['id'], exercises[1]['id']])
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/workout-templates/').json(), [])
            self.assertEqual(foreign.post(f"/api/fitness/workout-templates/{template['id']}/start/").status_code, 409)
        started = self.client.post(f"/api/fitness/workout-templates/{template['id']}/start/")
        self.assertEqual(started.status_code, 200, started.text)
        self.assertEqual([item['exercise_id'] for item in started.json()['exercises']], template['exercise_ids'])

    def test_large_exercise_catalogue_favorites_templates_and_active_sets(self):
        filters = self.client.get('/api/fitness/exercises/filters/').json()
        self.assertGreaterEqual(filters['count'], 900)
        spider = self.client.get('/api/fitness/exercises/', params={'q': 'Spider Curl'}).json()
        bayesian = self.client.get('/api/fitness/exercises/', params={'q': 'Bayesian Curl'}).json()
        bench = self.client.get('/api/fitness/exercises/', params={'q': 'supino'}).json()
        calf = self.client.get('/api/fitness/exercises/', params={'q': 'elevacao de gemeos sentado'}).json()
        cable_curl = self.client.get('/api/fitness/exercises/', params={'q': 'Cable Curl'}).json()
        hammer_curl = self.client.get('/api/fitness/exercises/', params={'q': 'Hammer Curl'}).json()
        rope_pushdown = self.client.get('/api/fitness/exercises/', params={'q': 'Rope Pushdown'}).json()
        single_pushdown = self.client.get('/api/fitness/exercises/', params={'q': 'Single Arm Pushdown'}).json()
        self.assertTrue(any(item['name'] == 'Spider Curl' for item in spider))
        self.assertTrue(any(item['name'] == 'Bayesian Curl' for item in bayesian))
        self.assertTrue(any(item['name'] == 'Barbell Bench Press' for item in bench))
        self.assertTrue(any(item['source_name'] == 'Seated Calf Raise' for item in calf))
        self.assertTrue(any(item['name'] == 'Cable Curl' for item in cable_curl))
        self.assertTrue(any(item['name'] == 'Hammer Curl' for item in hammer_curl))
        self.assertTrue(any(item['name'] == 'Rope Triceps Pushdown' for item in rope_pushdown))
        self.assertTrue(any(item['name'] == 'Single Arm Triceps Pushdown' for item in single_pushdown))
        exercise = spider[0]
        detail = self.client.get(f"/api/fitness/exercises/{exercise['id']}/")
        self.assertEqual(detail.status_code, 200, detail.text)
        self.assertEqual(detail.json()['source'], 'free-exercise-db')
        favorite = self.client.put(f"/api/fitness/exercises/{exercise['id']}/favorite/", json={'favorite': True})
        self.assertTrue(favorite.json()['favorite'])
        self.assertTrue(self.client.get('/api/fitness/exercises/', params={'favorites_only': True}).json())
        template = self.client.post('/api/fitness/workout-templates/', json={
            'title': 'Push day', 'exercise_ids': [exercise['id']],
            'exercise_configs': [{'target_sets': 4, 'rep_min': 6, 'rep_max': 10, 'target_weight_kg': 42.5, 'rest_seconds': 120}],
        })
        self.assertEqual(template.status_code, 200, template.text)
        self.assertEqual(template.json()['exercise_configs'][0]['target_sets'], 4)
        started = self.client.post(f"/api/fitness/workout-templates/{template.json()['id']}/start/")
        self.assertEqual(started.status_code, 200, started.text)
        active_exercise = started.json()['exercises'][0]
        self.assertEqual(active_exercise['rep_min'], 6)
        logged = self.client.post(f"/api/fitness/workout-exercises/{active_exercise['id']}/sets/", json={
            'set_number': 1, 'reps': 8, 'weight_kg': 40, 'set_type': 'warmup', 'rpe': 6, 'rir': 4,
        })
        self.assertEqual(logged.status_code, 200, logged.text)
        self.assertEqual(logged.json()['set_type'], 'warmup')
        self.assertEqual(logged.json()['rpe'], 6)
        with TestClient(self.api.app) as foreign:
            register(foreign)
            self.assertEqual(foreign.get('/api/fitness/exercises/', params={'favorites_only': True}).json(), [])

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
        persisted_blocks = [block for message in chats[0]['messages'] if message.get('structured') for block in message['structured'].get('components', [])]
        self.assertTrue(any(block.get('type') == 'confirmation' for block in persisted_blocks))
        self.assertTrue(any(block.get('type') == 'action_result' for block in persisted_blocks))
        confirmation_message = next(message for message in chats[0]['messages'] if message.get('structured') and any(block.get('type') == 'confirmation' for block in message['structured'].get('components', [])))
        self.assertEqual(confirmation_message['structured']['version'], 2)
        pending = self.client.post('/api/agent/proposals/', json={'request_id': str(uuid4()), 'chat_id': self.chat, 'action': {'kind': 'task', 'operation': 'update', 'entity_id': tasks[0]['id'], 'fields': {'done': True}}}).json()
        cancelled = self.client.post(f"/api/agent/plans/{pending['id']}/decision/", json={'decision': 'cancel', 'revision': pending['revision']}).json()
        self.assertEqual(cancelled['status'], 'cancelled')
        self.assertFalse(self.client.get('/api/tasks/').json()[0]['done'])

    def test_invalid_provider_response_retries_after_compacting_context(self):
        attempts = []
        def fake_run_agent(*args, force_compact=False):
            attempts.append(force_compact)
            if not force_compact:
                raise InvalidProviderResponse('Malformed structured provider response')
            yield 'reply', (AgentReply(text='Recovered answer.'), [], [], timezone_for('Europe/Lisbon'))
        with patch.object(self.api, '_interpret_request', return_value=(False, '')), patch.object(self.api, '_rag', side_effect=RuntimeError('test retrieval unavailable')), patch.object(self.api, 'run_agent', side_effect=fake_run_agent):
            response = self.client.post('/api/chat-messages/stream/', json={'session': self.chat, 'content': 'Hello', 'timezone': 'Europe/Lisbon'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('Organizing the conversation and retrying', response.text)
        self.assertIn('Recovered answer.', response.text)
        self.assertEqual(attempts, [False, True])
