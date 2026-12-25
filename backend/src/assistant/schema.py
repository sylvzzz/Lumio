"""Versioned contracts for the provider, approval API and chat renderer."""
from datetime import date as Date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Kind = Literal['note', 'task', 'event', 'meal', 'meal_plan', 'shopping_list', 'training_plan', 'nutrition_goals', 'fitness_profile', 'workout_template']
Text = Annotated[str, Field(max_length=20000)]
Title = Annotated[str, Field(min_length=1, max_length=500)]


class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=False)


class NoteFields(Contract):
    content: str | None = None
    is_pinned: bool | None = None


class NoteInputFields(NoteFields):
    content: Text | None = None
    title: Title | None = None


class TaskFields(Contract):
    title: Title | None = None
    done: bool | None = None
    priority: Literal['low', 'normal', 'high'] | None = None
    due_date: Date | None = None


class EventFields(Contract):
    title: Title | None = None
    description: Text | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    all_day: bool | None = None
    color: Annotated[str, Field(pattern=r'^#[0-9a-fA-F]{6}$')] | None = None
    training_session_id: UUID | None = None


class MealFields(Contract):
    food_id: UUID | None = None
    recipe_id: UUID | None = None
    recipe_servings: float | None = Field(default=None, gt=0, le=100)
    quantity_g: float | None = Field(default=None, gt=0, le=20000)
    meal_type: Literal['breakfast', 'lunch', 'dinner', 'snack'] | None = None
    eaten_at: datetime | None = None
    food_name: str | None = Field(default=None, min_length=1, max_length=200)
    calories: float | None = Field(default=None, ge=0)
    protein_g: float | None = Field(default=None, ge=0)
    carbs_g: float | None = Field(default=None, ge=0)
    fat_g: float | None = Field(default=None, ge=0)
    source: Literal['manual', 'open_food_facts', 'usda_fdc'] | None = None
    source_id: str | None = Field(default=None, max_length=80)
    source_planned_item_id: UUID | None = None


class PlannedFoodFields(Contract):
    food_id: UUID
    quantity_g: float = Field(gt=0, le=20000)


class PlannedMealFields(Contract):
    planned_date: Date
    meal_type: Literal['breakfast', 'lunch', 'dinner', 'snack']
    title: str = Field(default='', max_length=160)
    items: list[PlannedFoodFields] = Field(min_length=1, max_length=20)


class MealPlanFields(Contract):
    title: Title | None = None
    start_date: Date | None = None
    end_date: Date | None = None
    source_document_id: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    meals: list[PlannedMealFields] | None = Field(default=None, max_length=100)


class ShoppingListFields(Contract):
    title: Title | None = None
    start_date: Date | None = None
    end_date: Date | None = None
    plan_id: UUID | None = None
    save_note: bool = False


class TrainingExerciseFields(Contract):
    exercise_id: UUID
    target_sets: int = Field(ge=1, le=10)
    rep_min: int = Field(ge=1, le=100)
    rep_max: int = Field(ge=1, le=100)
    target_weight_kg: float | None = Field(default=None, ge=0, le=1000)
    rest_seconds: int = Field(ge=0, le=600)

    @model_validator(mode='after')
    def reps_valid(self):
        if self.rep_max < self.rep_min:
            raise ValueError('Maximum repetitions must be greater than or equal to minimum')
        return self


class TrainingSessionFields(Contract):
    week_number: int = Field(ge=1, le=52)
    weekday: int = Field(ge=0, le=6)
    title: Title
    estimated_minutes: int = Field(ge=10, le=240)
    exercises: list[TrainingExerciseFields] = Field(min_length=1, max_length=30)


class TrainingPlanFields(Contract):
    title: Title | None = None
    objective: str = Field(default='', max_length=200)
    starts_on: Date | None = None
    duration_weeks: int | None = Field(default=None, ge=1, le=52)
    sessions: list[TrainingSessionFields] | None = Field(default=None, max_length=364)


class NutritionGoalsFields(Contract):
    calories: int | None = Field(default=None, ge=500, le=10000)
    protein_g: float | None = Field(default=None, ge=0, le=1000)
    carbs_g: float | None = Field(default=None, ge=0, le=2000)
    fat_g: float | None = Field(default=None, ge=0, le=1000)


class FitnessProfileFields(Contract):
    age: int | None = Field(default=None, ge=13, le=110)
    height_cm: float | None = Field(default=None, ge=50, le=260)
    weight_kg: float | None = Field(default=None, ge=20, le=500)
    objectives: list[Annotated[str, Field(min_length=1, max_length=100)]] | None = Field(default=None, max_length=12)
    activity_level: Literal['sedentary','light','moderate','active','very_active'] | None = None
    dietary_restrictions: list[Annotated[str, Field(min_length=1, max_length=100)]] | None = Field(default=None, max_length=20)
    allergies: list[Annotated[str, Field(min_length=1, max_length=100)]] | None = Field(default=None, max_length=20)
    dietary_preferences: list[Annotated[str, Field(min_length=1, max_length=100)]] | None = Field(default=None, max_length=20)
    training_experience: Literal['beginner','intermediate','advanced'] | None = None
    available_equipment: list[Annotated[str, Field(min_length=1, max_length=100)]] | None = Field(default=None, max_length=30)
    preferred_training_days: list[Annotated[int, Field(ge=0, le=6)]] | None = Field(default=None, max_length=7)
    preferred_workout_minutes: int | None = Field(default=None, ge=10, le=240)
    measurement_system: Literal['metric','imperial'] | None = None


class WorkoutTemplateFields(Contract):
    title: Title | None = None
    exercise_ids: list[UUID] | None = Field(default=None, min_length=1, max_length=30)
    exercise_names: list[str] = Field(default_factory=list, max_length=30)


FIELD_MODELS = {'note': NoteFields, 'task': TaskFields, 'event': EventFields, 'meal': MealFields, 'meal_plan': MealPlanFields, 'shopping_list': ShoppingListFields, 'training_plan': TrainingPlanFields, 'nutrition_goals': NutritionGoalsFields, 'fitness_profile': FitnessProfileFields, 'workout_template': WorkoutTemplateFields}
DEFAULT_FIELDS = {
    'note': {'content': '', 'is_pinned': False},
    'task': {'title': '', 'done': False, 'priority': 'normal', 'due_date': None},
    'event': {'title': '', 'description': '', 'all_day': False, 'color': '#0071e3'},
    'meal': {}, 'meal_plan': {}, 'shopping_list': {}, 'training_plan': {}, 'nutrition_goals': {}, 'fitness_profile': {}, 'workout_template': {},
}


class ActionInput(Contract):
    kind: Kind
    operation: Literal['create', 'update', 'append', 'delete']
    entity_id: UUID | None = None
    fields: dict = Field(default_factory=dict)
    depends_on: list[Annotated[int, Field(ge=0, le=9)]] = Field(default_factory=list, max_length=10)

    @model_validator(mode='after')
    def validate_action(self):
        if (self.operation == 'create') != (self.entity_id is None):
            raise ValueError('Existing entities require an ID; creations do not accept one')
        if self.operation == 'delete' and self.fields:
            raise ValueError('Deletion does not accept fields')
        if self.operation == 'append' and (self.kind != 'note' or set(self.fields) != {'content'}):
            raise ValueError('Append requires note content')
        model = (NoteInputFields if self.kind == 'note' else FIELD_MODELS[self.kind]).model_validate(self.fields)
        self.fields = model.model_dump(mode='json', exclude_unset=True)
        if self.kind == 'meal' and self.operation == 'create' and not ({'food_id', 'quantity_g', 'meal_type'} <= set(self.fields) or {'recipe_id', 'recipe_servings', 'meal_type'} <= set(self.fields) or {'source_planned_item_id'} == set(self.fields)):
            raise ValueError('Meal creation requires a verified food or recipe, quantity and meal type')
        if self.kind == 'meal':
            allowed = {'food_id', 'quantity_g', 'recipe_id', 'recipe_servings', 'meal_type', 'eaten_at', 'source_planned_item_id'}
            if not set(self.fields) <= allowed or (self.operation == 'update' and not self.fields):
                raise ValueError('Meal actions only accept verified food, quantity, type and date')
        if self.kind == 'meal_plan' and self.operation != 'delete' and not {'title','start_date','end_date','meals'} <= set(self.fields):
            raise ValueError('Meal plans require title, date range and planned meals')
        if self.kind == 'shopping_list' and self.operation not in ('create','delete'):
            raise ValueError('Shopping lists support create or delete operations')
        if self.kind == 'shopping_list' and self.operation == 'create' and not {'title','start_date','end_date'} <= set(self.fields):
            raise ValueError('Shopping lists require a title and date range')
        if self.kind == 'training_plan' and self.operation != 'delete' and not {'title','objective','starts_on','duration_weeks','sessions'} <= set(self.fields):
            raise ValueError('Training plans require an objective, start date, duration and sessions')
        if self.kind in ('nutrition_goals', 'fitness_profile') and (self.operation != 'update' or not self.fields):
            raise ValueError('Profile and nutrition goals require a non-empty update')
        if self.kind == 'workout_template' and self.operation != 'delete' and not {'title', 'exercise_ids'} <= set(self.fields):
            raise ValueError('A workout template requires a title and verified exercise IDs')
        if self.kind == 'workout_template' and 'exercise_names' in self.fields:
            raise ValueError('Exercise names are resolved by the server')
        if self.kind == 'nutrition_goals' and self.operation == 'update' and not self.fields:
            raise ValueError('Nutrition goal update cannot be empty')
        nullable = {'due_date', 'age', 'height_cm', 'weight_kg', 'activity_level', 'training_experience', 'preferred_workout_minutes'} if self.kind == 'fitness_profile' else {'due_date'}
        if self.kind == 'meal_plan':
            nullable.add('source_document_id')
        if self.kind == 'shopping_list':
            nullable.add('plan_id')
        if self.kind == 'training_plan':
            nullable.add('target_weight_kg')
        if any(value is None and key not in nullable for key, value in self.fields.items()):
            raise ValueError('Null is only supported for due_date')
        return self


class ReadInput(Contract):
    kind: Kind
    query: Annotated[str, Field(max_length=500)] = ''
    ids: list[UUID] = Field(default_factory=list, max_length=50)
    start: datetime | None = None
    end: datetime | None = None
    done: bool | None = None
    limit: int = Field(default=30, ge=1, le=50)
    offset: int = Field(default=0, ge=0, le=10000)


class HistoryInput(Contract):
    offset: int = Field(default=0, ge=0, le=10000)
    limit: int = Field(default=15, ge=1, le=25)


class ConversationSearchInput(Contract):
    query: Annotated[str, Field(min_length=2, max_length=300)]
    limit: int = Field(default=5, ge=1, le=8)


class FoodSearchInput(Contract):
    query: Annotated[str, Field(min_length=2, max_length=100)]


class NutritionDayInput(Contract):
    day: Date


class NutritionHistoryInput(Contract):
    start: Date
    end: Date

    @model_validator(mode='after')
    def bounded_range(self):
        if self.end < self.start or (self.end - self.start).days > 90:
            raise ValueError('Nutrition history range must be within 90 days')
        return self


class ComparisonInput(Contract):
    current_start: Date
    current_end: Date
    previous_start: Date
    previous_end: Date
    domain: Literal['all', 'nutrition', 'workouts', 'productivity'] = 'all'

    @model_validator(mode='after')
    def ranges_valid(self):
        if self.current_end < self.current_start or self.previous_end < self.previous_start:
            raise ValueError('Comparison date ranges are invalid')
        if (self.current_end - self.current_start).days > 365 or (self.previous_end - self.previous_start).days > 365:
            raise ValueError('Comparison ranges are limited to one year')
        if (self.current_end - self.current_start).days != (self.previous_end - self.previous_start).days:
            raise ValueError('Matched comparison ranges must cover the same number of days')
        return self


class AgentPlanInput(Contract):
    plan_id: UUID | None = None

class ExerciseSearchInput(Contract):
    query: Annotated[str, Field(max_length=80)] = ''


class WorkoutHistoryInput(Contract):
    limit: int = Field(default=10, ge=1, le=30)
    exercise_query: Annotated[str, Field(max_length=80)] = ''


class MealPlansInput(Contract):
    plan_id: UUID | None = None
    start_date: Date | None = None
    end_date: Date | None = None


class Period(Contract):
    start: datetime
    end: datetime


class WorkoutSlotSearchInput(Contract):
    start_date: Date
    end_date: Date
    duration_minutes: int = Field(ge=10, le=240)
    weekdays: list[int] = Field(min_length=1, max_length=7)
    window_start: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')
    window_end: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')
    limit: int = Field(default=8, ge=1, le=24)


class GmailSearchInput(Contract):
    query: Annotated[str, Field(min_length=1, max_length=500)]
    limit: int = Field(default=5, ge=1, le=10)
    page_token: str | None = Field(default=None, max_length=2000)


class GmailThreadInput(Contract):
    thread_id: Annotated[str, Field(pattern=r'^[A-Za-z0-9_-]{1,200}$')]
    include_body: bool = False


class GmailMessageInput(Contract):
    message_id: Annotated[str, Field(pattern=r'^[A-Za-z0-9_-]{1,200}$')]
    include_body: bool = False


class Ref(Contract):
    kind: Kind
    id: UUID


class VisualRequest(Contract):
    type: Literal['text', 'info_card', 'note_card', 'note_preview', 'document_preview', 'source_citation', 'task_card', 'task_list', 'checklist', 'event_card', 'calendar_view', 'agenda_view', 'available_slots', 'bar_chart', 'line_chart', 'area_chart', 'pie_chart', 'donut_chart', 'diagram', 'timeline', 'data_table', 'comparison_table', 'progress', 'kpi_card', 'workout_plan', 'meal_plan', 'shopping_list', 'form', 'quick_actions', 'nutrition_summary', 'gmail_results', 'gmail_thread', 'email_reply', 'connect_gmail']
    title: Annotated[str, Field(max_length=200)] = ''
    text: Annotated[str, Field(max_length=4000)] = ''
    refs: list[Ref] = Field(default_factory=list, max_length=50)
    source_ids: list[Annotated[int, Field(ge=0, le=9)]] = Field(default_factory=list, max_length=10)
    date: Date | None = None
    items: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=30)
    columns: list[Annotated[str, Field(max_length=100)]] = Field(default_factory=list, max_length=8)
    rows: list[list[str]] = Field(default_factory=list, max_length=30)
    thread_id: str | None = Field(default=None, pattern=r'^[A-Za-z0-9_-]{1,200}$')
    query: str | None = Field(default=None, max_length=500)
    next_page_token: str | None = Field(default=None, max_length=2000)
    result_count_estimate: int | None = Field(default=None, ge=0)

    @model_validator(mode='after')
    def validate_rows(self):
        if any(len(row) != len(self.columns) or any(len(cell) > 500 for cell in row) for row in self.rows):
            raise ValueError('Invalid table dimensions')
        return self


class GmailAttachmentItem(Contract):
    filename: Annotated[str, Field(max_length=200)] = ''
    mime_type: Annotated[str, Field(max_length=120)] = ''


class GmailEmailItem(Contract):
    id: Annotated[str, Field(min_length=1, max_length=200)]
    thread_id: Annotated[str, Field(min_length=1, max_length=200)]
    sender: Annotated[str, Field(max_length=300)] = ''
    to_recipients: list[Annotated[str, Field(max_length=300)]] = Field(default_factory=list, max_length=20)
    cc_recipients: list[Annotated[str, Field(max_length=300)]] = Field(default_factory=list, max_length=20)
    subject: Annotated[str, Field(max_length=300)] = ''
    date: Annotated[str, Field(max_length=80)] = ''
    snippet: Annotated[str, Field(max_length=350)] = ''
    has_attachments: bool = False
    attachments: list[GmailAttachmentItem] = Field(default_factory=list, max_length=10)
    is_unread: bool = False
    view_url: Annotated[str, Field(max_length=500)] | None = None
    body: Annotated[str, Field(max_length=2500)] | None = None


class AgentReply(Contract):
    text: Annotated[str, Field(max_length=20000)] = ''
    actions: list[ActionInput] = Field(default_factory=list, max_length=10)
    revise_plan_id: UUID | None = None
    plan_revision: int | None = Field(default=None, ge=1)
    components: list[VisualRequest] = Field(default_factory=list, max_length=12)
    source_ids: list[int] = Field(default_factory=list, max_length=10)

    @field_validator('components', mode='before')
    @classmethod
    def validate_components(cls, value):
        if not isinstance(value, list):
            return value
        validated = []
        for component in value[:12]:
            try:
                validated.append(VisualRequest.model_validate(component))
            except ValueError:
                validated.append(VisualRequest(type='text', text='Componente indisponível / Component unavailable.'))
        return validated

    @model_validator(mode='after')
    def valid_plan_revision(self):
        if (self.revise_plan_id is None) != (self.plan_revision is None) or (self.revise_plan_id and not self.actions):
            raise ValueError('A plan revision requires its ID, revision number and replacement actions')
        return self


class DataPoint(Contract):
    label: str
    value: float = Field(ge=0, le=100000000)


class ChartSeries(Contract):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    points: list[DataPoint] = Field(max_length=90)


class KPIValue(Contract):
    label: Annotated[str, Field(min_length=1, max_length=80)]
    value: float = Field(ge=0, le=100000000)
    unit: Annotated[str, Field(max_length=20)] = ''


class SlotOption(Contract):
    start_time: datetime
    end_time: datetime
    timezone: Annotated[str, Field(min_length=1, max_length=80)]


class Metrics(Contract):
    completed: int = Field(ge=0)
    pending: int = Field(ge=0)
    completed_in_period: int = Field(ge=0)
    unknown_completion_date: int = Field(ge=0)
    start: datetime
    end: datetime
    daily: list[DataPoint] = Field(max_length=366)


class Component(VisualRequest):
    """Frontend payload. Numeric workspace metrics originate only in tools."""
    metrics: Metrics | None = None
    chart_series: list[ChartSeries] | None = Field(default=None, max_length=8)
    kpis: list[KPIValue] | None = Field(default=None, max_length=6)
    slot_options: list[SlotOption] | None = Field(default=None, max_length=24)
    calories_consumed: float | None = Field(default=None, ge=0, le=100000)
    calories_target: float | None = Field(default=None, gt=0, le=100000)
    protein_g: float | None = Field(default=None, ge=0, le=10000)
    protein_target_g: float | None = Field(default=None, gt=0, le=10000)
    carbs_g: float | None = Field(default=None, ge=0, le=20000)
    carbs_target_g: float | None = Field(default=None, gt=0, le=20000)
    fat_g: float | None = Field(default=None, ge=0, le=10000)
    fat_target_g: float | None = Field(default=None, gt=0, le=10000)
    emails: list[GmailEmailItem] = Field(default_factory=list, max_length=10)

    @model_validator(mode='after')
    def validate_component_data(self):
        if self.type == 'nutrition_summary':
            required = (self.calories_consumed, self.protein_g, self.carbs_g, self.fat_g)
            if any(value is None for value in required):
                raise ValueError('Nutrition summaries require verified intake values')
        if self.type in ('bar_chart', 'line_chart', 'area_chart', 'pie_chart', 'donut_chart') and not (self.chart_series or self.metrics):
            raise ValueError('Charts require data from an authenticated backend tool')
        if self.type == 'kpi_card' and not self.kpis:
            raise ValueError('KPI cards require data from an authenticated backend tool')
        if self.type == 'available_slots' and not self.slot_options:
            raise ValueError('Available slots require deterministic Calendar data')
        return self


class PlanComponent(Contract):
    type: Literal['confirmation', 'action_result']
    plan_id: UUID


class StructuredMessage(Contract):
    version: Literal[1, 2] = 2
    components: list[Component | PlanComponent] = Field(default_factory=list, max_length=13)


class Decision(Contract):
    revision: int = Field(ge=1)
    decision: Literal['confirm', 'cancel']
    approved: list[UUID] = Field(default_factory=list, max_length=10)


class Revision(Contract):
    timezone: str | None = None
    revision: int = Field(ge=1)
    actions: list[ActionInput] = Field(min_length=1, max_length=10)


class Proposal(Contract):
    timezone: str | None = None
    request_id: UUID
    chat_id: UUID
    action: ActionInput


class UndoInput(Contract):
    request_id: UUID
    action_id: UUID
