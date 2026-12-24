BEGIN;
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Supino reto','supino reto','bench press','flat bench','BP']::TEXT[]) AS u(value)) WHERE source='free-exercise-db' AND source_id='Barbell_Bench_Press_-_Medium_Grip';
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Supino inclinado','supino inclinado','incline bench press','incline press']::TEXT[]) AS u(value)) WHERE source='free-exercise-db' AND source_id='Barbell_Incline_Bench_Press_-_Medium_Grip';
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Agachamento','agachamento','squat','back squat']::TEXT[]) AS u(value)) WHERE source='free-exercise-db' AND source_id='Barbell_Squat';
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Peso morto','peso morto','deadlift','levantamento terra']::TEXT[]) AS u(value)) WHERE source='free-exercise-db' AND source_id='Barbell_Deadlift';
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Elevações laterais','elevações laterais','elevacoes laterais','lateral raise','side raise']::TEXT[]) AS u(value)) WHERE source='free-exercise-db' AND source_id='Side_Lateral_Raise';
UPDATE exercises SET aliases=ARRAY(SELECT DISTINCT value FROM unnest(aliases || ARRAY['Rosca martelo','rosca martelo','hammer curl','dumbbell hammer curl']::TEXT[]) AS u(value)) WHERE source='lumio-curated' AND source_id='hammer-curl';
COMMIT;
