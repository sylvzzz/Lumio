REVOKE ALL PRIVILEGES ON DATABASE :"db_name" FROM :"app_user";
GRANT CONNECT ON DATABASE :"db_name" TO :"app_user";
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM :"app_user";
GRANT USAGE ON SCHEMA public TO :"app_user";
REVOKE CREATE ON SCHEMA public FROM :"app_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    users, chats, messages, notes, tasks, calendar_events, document_folders, documents,
    agent_plans, nutrition_goals, meal_entries, workout_sessions, fitness_foods, exercises,
    workout_exercises, workout_sets, fitness_profiles, workout_templates,
    workout_template_exercises, meal_plans, planned_meals, planned_meal_items,
    training_plans, training_plan_sessions, training_plan_exercises,
    nutrition_shopping_lists, nutrition_shopping_items, nutrition_goal_history,
    fitness_weight_entries, fitness_water_goals, fitness_water_entries,
    fitness_recipes, fitness_recipe_items, fitness_exercise_favorites, gmail_connections
TO :"app_user";
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM :"app_user";
GRANT EXECUTE ON FUNCTION lumio_login(TEXT, TEXT), lumio_get_credentials(TEXT),
    lumio_set_password(TEXT, TEXT), lumio_register(TEXT, TEXT, TEXT)
TO :"app_user";
