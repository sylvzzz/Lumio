import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const baseURL = process.env.LUMIO_TEST_BASE_URL
const output = process.env.FITNESS_SCREENSHOT_DIR || '/tmp/lumio-fitness-review'
await mkdir(output, { recursive: true })
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 }, colorScheme: 'light', locale: 'en-US', timezoneId: 'Europe/Lisbon' })
  const registration = await context.request.post('/api/auth/register', { data: { email: `fitness-${crypto.randomUUID()}@test.invalid`, name: 'Fitness Review', password: 'f8a.Candle-91-Bicycle!W' } })
  assert.equal(registration.status(), 200, await registration.text())
  await context.request.put('/api/user/', { data: { name: 'Fitness Review', language: 'en' } })
  const auth = await context.request.get('/api/me')
  assert.equal(auth.status(), 200, await auth.text())
  const planFood = await context.request.post('/api/fitness/foods/custom/', { data: { name: 'Planned oats', serving_size: 'Per 100 g', calories: 380, protein_g: 13, carbs_g: 68, fat_g: 7 } })
  assert.equal(planFood.status(), 200, await planFood.text())
  const planFoodData = await planFood.json()
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  const mealPlan = await context.request.post('/api/fitness/meal-plans/', { data: { title: 'Review week', start_date: today, end_date: today, meals: [{ planned_date: today, meal_type: 'breakfast', title: 'Breakfast', items: [{ food_id: planFoodData.id, quantity_g: 60 }] }] } })
  assert.equal(mealPlan.status(), 200, await mealPlan.text())
  const exerciseResponse = await context.request.get('/api/fitness/exercises/', { params: { q: 'bench' } })
  assert.equal(exerciseResponse.status(), 200)
  const exercise = (await exerciseResponse.json())[0]
  const trainingPlan = await context.request.post('/api/fitness/training-plans/', { data: { title: 'Review strength plan', objective: 'Strength', starts_on: today, duration_weeks: 2, sessions: [{ week_number: 1, weekday: 0, title: 'Upper A', estimated_minutes: 45, exercises: [{ exercise_id: exercise.id, target_sets: 3, rep_min: 6, rep_max: 8, target_weight_kg: null, rest_seconds: 120 }] }] } })
  assert.equal(trainingPlan.status(), 200, await trainingPlan.text())
  const savedTrainingPlan = await trainingPlan.json()
  const savedTrainingPlanDetail = await context.request.get(`/api/fitness/training-plans/${savedTrainingPlan.id}/`)
  assert.equal(savedTrainingPlanDetail.status(), 200, await savedTrainingPlanDetail.text())
  assert.equal((await savedTrainingPlanDetail.json()).sessions[0].title, 'Upper A')
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => { if (response.url().includes('/fitness/training-plans/')) console.log('Training plan response', response.status(), response.url()) })
  await page.addInitScript(() => { localStorage.setItem('language', 'en'); localStorage.setItem('theme', 'light') })
  const pages = [
    ['notes', '/notes', 'Notes'], ['tasks', '/tasks', 'Tasks'], ['calendar', '/calendar', 'Calendar'],
    ['documents', '/documents', 'Documents'], ['chat', '/lumio', null],
  ]
  for (const [name, path, heading] of pages) {
    await page.goto(path)
    if (heading) await page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 10000 })
    else await page.getByPlaceholder('Type your message...').waitFor({ timeout: 10000 })
    await page.screenshot({ path: `${output}/${name}-desktop-light.png`, fullPage: true })
  }

  await page.goto('/fitness')
  try { await page.getByRole('heading', { name: 'Fitness', exact: true }).waitFor({ timeout: 10000 }) } catch (error) {
    console.error('Fitness route diagnostics', { url: page.url(), errors, body: (await page.locator('body').innerText()).slice(0, 1500) })
    await page.screenshot({ path: `${output}/fitness-route-failure.png`, fullPage: true })
    throw error
  }
  await page.getByRole('button', { name: 'Create custom food' }).click()
  await page.getByLabel('Food name').fill('Review oats')
  await page.getByLabel('Calories · kcal').last().fill('380')
  await page.getByLabel('Protein · g').last().fill('13')
  await page.getByLabel('Carbs · g').last().fill('68')
  await page.getByLabel('Fat · g').last().fill('7')
  await page.getByRole('button', { name: 'Save food', exact: true }).click()
  await page.getByRole('button', { name: 'Log food', exact: true }).click()
  await page.getByText('Review oats', { exact: true }).waitFor()
  await page.getByRole('heading', { name: 'Meal plans' }).waitFor()
  await page.getByText('Planned oats', { exact: true }).waitFor()
  await page.screenshot({ path: `${output}/fitness-meal-plan-desktop-light.png`, fullPage: true })
  await page.getByRole('button', { name: 'Log meal' }).click()
  await page.getByText('Planned meal added to your diary').waitFor()
  await page.screenshot({ path: `${output}/fitness-meal-plan-consumed-desktop-light.png`, fullPage: true })
  const dayState = await context.request.get('/api/fitness/day/', { params: { day: today } })
  assert.equal(dayState.status(), 200)
  const dayStateData = await dayState.json()
  assert.ok(dayStateData.meals.some(meal => meal.food_name === 'Planned oats'))
  await page.screenshot({ path: `${output}/fitness-desktop-light.png`, fullPage: true })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.screenshot({ path: `${output}/fitness-desktop-dark.png`, fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${output}/fitness-mobile-dark.png`, fullPage: true })
  await page.getByRole('tab', { name: /Workouts/ }).click()
  await page.getByRole('heading', { name: 'Training programs' }).waitFor()
  await page.locator('summary').filter({ hasText: 'Review strength plan' }).click()
  await page.waitForTimeout(1000)
  if (!(await page.getByText(/Upper A/).count())) {
    console.error('Training plan UI diagnostics', { body: (await page.locator('body').innerText()).slice(0, 4000), errors })
    await page.screenshot({ path: `${output}/training-plan-failure.png`, fullPage: true })
    assert.fail('Saved training session did not render')
  }
  await page.locator('details').filter({ hasText: 'Review strength plan' }).getByRole('button', { name: 'Start', exact: true }).click()
  await page.getByRole('heading', { name: 'Barbell bench press' }).waitFor()
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await page.getByText('Completed', { exact: true }).waitFor()
  await page.getByRole('tab', { name: /Workouts/ }).click()
  await page.getByRole('heading', { name: 'Start a workout' }).waitFor()
  await page.getByLabel('Workout name').fill('Push day review')
  await page.getByRole('button', { name: /Barbell bench press/ }).click()
  await page.locator('form').getByRole('button', { name: 'Start', exact: true }).click()
  await page.getByRole('heading', { name: 'Barbell bench press' }).waitFor()
  await page.getByLabel('Barbell bench press reps').fill('8')
  await page.getByLabel('Barbell bench press weight').fill('40')
  await page.getByRole('button', { name: 'Log set' }).click()
  await page.getByText('40 kg × 8').waitFor()
  await page.reload()
  await page.getByRole('tab', { name: /Workouts/ }).click()
  await page.getByText('40 kg × 8').waitFor()
  await page.screenshot({ path: `${output}/workout-active-mobile-dark.png`, fullPage: true })
  assert.ok(await page.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth), 'active workout overflows mobile viewport')
  await page.getByRole('button', { name: 'Finish', exact: true }).click()
  await page.getByText('Completed', { exact: true }).waitFor()

  for (const [name, path, heading] of pages) {
    await page.goto(path)
    if (heading) await page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 10000 })
    else await page.getByPlaceholder('Type your message...').waitFor({ timeout: 10000 })
    assert.ok(await page.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth), `${name} overflows mobile viewport`)
  }
  assert.deepEqual(errors, [])
  console.log(`Fitness visual review passed; screenshots saved in ${output}`)
  await context.close()
} finally {
  await browser.close()
}
