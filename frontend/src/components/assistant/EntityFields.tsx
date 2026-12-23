import type { Fields, Kind } from '@/lib/assistant'
import { useLabel } from './labels'

const inputClass = 'w-full min-w-0 rounded-lg border border-border/60 bg-background px-2.5 py-2 text-sm focus:ring-2 focus:ring-accent/20'

function localInput(iso?: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function FieldEditor({ kind, value, onChange }: { kind: Kind; value: Fields; onChange: (value: Fields) => void }) {
  const l = useLabel()
  const patch = (fields: Fields) => onChange({ ...value, ...fields })
  const checkbox = (label: string, field: 'done' | 'is_pinned' | 'all_day') => <label className="flex items-center gap-2 min-h-9"><input type="checkbox" checked={!!value[field]} onChange={e => patch({ [field]: e.target.checked })} className="accent-accent size-4" />{label}</label>
  return <div className="space-y-2 text-xs">
    {kind === 'note' ? <>
      <label className="block">{l('Título e conteúdo', 'Title and content')}<textarea className={`${inputClass} mt-1 min-h-28 resize-y`} value={value.content ?? ''} onChange={e => patch({ content: e.target.value })} /></label>
      {checkbox(l('Fixar nota', 'Pin note'), 'is_pinned')}
    </> : kind === 'task' || kind === 'event' ? <label className="block">{l('Título', 'Title')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label> : null}
    {kind === 'task' && <>
      <label className="block">{l('Prioridade', 'Priority')}<select className={`${inputClass} mt-1`} value={value.priority ?? 'normal'} onChange={e => patch({ priority: e.target.value as Fields['priority'] })}><option value="low">{l('Baixa', 'Low')}</option><option value="normal">{l('Normal', 'Normal')}</option><option value="high">{l('Alta', 'High')}</option></select></label>
      <label className="block">{l('Prazo', 'Due date')}<input type="date" className={`${inputClass} mt-1`} value={value.due_date ?? ''} onChange={e => patch({ due_date: e.target.value || null })} /></label>
      {checkbox(l('Concluída', 'Completed'), 'done')}
    </>}
    {kind === 'event' && <>
      <label className="block">{l('Descrição', 'Description')}<textarea className={`${inputClass} mt-1 resize-y`} value={value.description ?? ''} onChange={e => patch({ description: e.target.value })} /></label>
      {checkbox(l('Dia inteiro', 'All day'), 'all_day')}
      {(['start_time', 'end_time'] as const).map(field => <label className="block" key={field}>{field === 'start_time' ? l('Início', 'Start') : l('Fim', 'End')}<input type="datetime-local" className={`${inputClass} mt-1`} value={localInput(value[field])} onChange={e => { if (e.target.value) patch({ [field]: new Date(e.target.value).toISOString() }) }} /></label>)}
      <label className="flex items-center justify-between">{l('Cor', 'Color')}<input aria-label={l('Cor', 'Color')} type="color" value={value.color ?? '#0071e3'} onChange={e => patch({ color: e.target.value })} /></label>
    </>}
    {kind === 'meal' && <>
      <p className="font-medium">{value.food_name} · {Math.round(value.calories ?? 0)} kcal</p>
      <label className="block">{l('Quantidade', 'Quantity')} · g<input type="number" min="1" max="20000" className={`${inputClass} mt-1`} value={value.quantity_g ?? 100} onChange={e => patch({ quantity_g: Number(e.target.value) })} /></label>
      <label className="block">{l('Refeição', 'Meal')}<select className={`${inputClass} mt-1`} value={value.meal_type ?? 'lunch'} onChange={e => patch({ meal_type: e.target.value as Fields['meal_type'] })}><option value="breakfast">{l('Pequeno-almoço', 'Breakfast')}</option><option value="lunch">{l('Almoço', 'Lunch')}</option><option value="dinner">{l('Jantar', 'Dinner')}</option><option value="snack">{l('Lanche', 'Snack')}</option></select></label>
      <label className="block">{l('Data e hora', 'Date and time')}<input type="datetime-local" className={`${inputClass} mt-1`} value={localInput(value.eaten_at)} onChange={e => { if (e.target.value) patch({ eaten_at: new Date(e.target.value).toISOString() }) }} /></label>
      <p className="text-muted-foreground">P {Math.round(value.protein_g ?? 0)} g · C {Math.round(value.carbs_g ?? 0)} g · F {Math.round(value.fat_g ?? 0)} g</p>
    </>}
    {kind === 'meal_plan' && <>
      <label className="block">{l('Nome do plano', 'Plan name')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label>
      <p className="rounded-lg bg-secondary/60 px-3 py-2 text-muted-foreground">{value.meals?.length ?? 0} {l('refeições planeadas', 'planned meals')} · {value.start_date}–{value.end_date}</p>
    </>}
    {kind === 'shopping_list' && <>
      <label className="block">{l('Nome da lista', 'List name')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-2">{(['start_date','end_date'] as const).map(field => <label key={field} className="block">{field === 'start_date' ? l('Início', 'Start') : l('Fim', 'End')}<input type="date" className={`${inputClass} mt-1`} value={value[field] ?? ''} onChange={e => patch({ [field]: e.target.value })} /></label>)}</div>
      <label className="flex items-center gap-2 min-h-9"><input type="checkbox" checked={!!value.save_note} onChange={e => patch({ save_note: e.target.checked })} className="accent-accent size-4" />{l('Guardar lista nas Notas', 'Save the list to Notes')}</label>
    </>}
    {kind === 'training_plan' && <>
      <label className="block">{l('Nome do programa', 'Program name')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label>
      <p className="rounded-lg bg-secondary/60 px-3 py-2 text-muted-foreground">{value.duration_weeks} {l('semanas', 'weeks')} · {value.sessions?.length ?? 0} {l('sessões planeadas', 'planned sessions')}</p>
    </>}
    {kind === 'workout_template' && <>
      <label className="block">{l('Nome do treino', 'Workout name')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label>
      <p className="text-muted-foreground">{value.exercise_names?.join(' · ') || `${value.exercise_ids?.length ?? 0} ${l('exercícios', 'exercises')}`}</p>
      <p className="text-muted-foreground">{l('Para substituir exercícios, pede ao Lumio para ajustar o modelo.', 'Ask Lumio to change the template exercises when you want to replace movements.')}</p>
    </>}
    {kind === 'nutrition_goals' && <div className="grid grid-cols-2 gap-2">{([['calories', l('Calorias · kcal', 'Calories · kcal')], ['protein_g', l('Proteína · g', 'Protein · g')], ['carbs_g', l('Hidratos · g', 'Carbohydrates · g')], ['fat_g', l('Gordura · g', 'Fat · g')]] as const).map(([field, label]) => <label key={field} className="block">{label}<input type="number" min="0" className={`${inputClass} mt-1`} value={value[field] ?? 0} onChange={e => patch({ [field]: Number(e.target.value) })} /></label>)}</div>}
    {kind === 'fitness_profile' && <div className="grid grid-cols-2 gap-2">
      {([['age', l('Idade', 'Age')], ['height_cm', l('Altura · cm', 'Height · cm')], ['weight_kg', l('Peso · kg', 'Weight · kg')], ['preferred_workout_minutes', l('Duração · min', 'Duration · min')]] as const).map(([field, label]) => <label key={field} className="block">{label}<input type="number" min="0" className={`${inputClass} mt-1`} value={value[field] ?? ''} onChange={e => patch({ [field]: e.target.value ? Number(e.target.value) : null })} /></label>)}
      <label className="block">{l('Objetivos', 'Objectives')}<input className={`${inputClass} mt-1`} value={(value.objectives ?? []).join(', ')} onChange={e => patch({ objectives: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /></label>
      <label className="block">{l('Alergias', 'Allergies')}<input className={`${inputClass} mt-1`} value={(value.allergies ?? []).join(', ')} onChange={e => patch({ allergies: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /></label>
      <label className="block">{l('Restrições alimentares', 'Dietary restrictions')}<input className={`${inputClass} mt-1`} value={(value.dietary_restrictions ?? []).join(', ')} onChange={e => patch({ dietary_restrictions: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /></label>
      <label className="block">{l('Preferências alimentares', 'Dietary preferences')}<input className={`${inputClass} mt-1`} value={(value.dietary_preferences ?? []).join(', ')} onChange={e => patch({ dietary_preferences: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /></label>
      <label className="block">{l('Nível de atividade', 'Activity level')}<select className={`${inputClass} mt-1`} value={value.activity_level ?? ''} onChange={e => patch({ activity_level: e.target.value || null })}><option value="">—</option>{['sedentary','light','moderate','active','very_active'].map(x => <option key={x} value={x}>{x}</option>)}</select></label>
      <label className="block">{l('Experiência', 'Experience')}<select className={`${inputClass} mt-1`} value={value.training_experience ?? ''} onChange={e => patch({ training_experience: e.target.value || null })}><option value="">—</option><option value="beginner">{l('Iniciante', 'Beginner')}</option><option value="intermediate">{l('Intermédio', 'Intermediate')}</option><option value="advanced">{l('Avançado', 'Advanced')}</option></select></label>
      <label className="block">{l('Equipamento disponível', 'Available equipment')}<input className={`${inputClass} mt-1`} value={(value.available_equipment ?? []).join(', ')} onChange={e => patch({ available_equipment: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /></label>
      <label className="block">{l('Sistema de medidas', 'Measurement system')}<select className={`${inputClass} mt-1`} value={value.measurement_system ?? 'metric'} onChange={e => patch({ measurement_system: e.target.value as Fields['measurement_system'] })}><option value="metric">Metric</option><option value="imperial">Imperial</option></select></label>
    </div>}
  </div>
}

export function EntityPreview({ kind, value, previous }: { kind: Kind; value: Fields; previous?: Fields | null }) {
  const l = useLabel()
  const labels: Partial<Record<keyof Fields, string>> = { title: l('Título', 'Title'), content: l('Conteúdo', 'Content'), is_pinned: l('Fixada', 'Pinned'), done: l('Concluída', 'Completed'), priority: l('Prioridade', 'Priority'), due_date: l('Prazo', 'Due date'), description: l('Descrição', 'Description'), start_time: l('Início', 'Start'), end_time: l('Fim', 'End'), start_date: l('Início', 'Start'), end_date: l('Fim', 'End'), starts_on: l('Começa em', 'Starts on'), duration_weeks: l('Duração · semanas', 'Duration · weeks'), objective: l('Objetivo', 'Objective'), sessions: l('Sessões', 'Sessions'), meals: l('Refeições', 'Meals'), shopping_items: l('Ingredientes', 'Ingredients'), save_note: l('Guardar nas Notas', 'Save to Notes'), all_day: l('Dia inteiro', 'All day'), color: l('Cor', 'Color'), training_session_id: l('Treino planeado associado', 'Linked planned workout'), food_name: l('Alimento', 'Food'), quantity_g: l('Quantidade', 'Quantity · g'), meal_type: l('Refeição', 'Meal'), eaten_at: l('Consumido em', 'Consumed at'), calories: l('Calorias · kcal', 'Calories · kcal'), protein_g: l('Proteína · g', 'Protein · g'), carbs_g: l('Hidratos · g', 'Carbohydrates · g'), fat_g: l('Gordura · g', 'Fat · g'), age: l('Idade', 'Age'), height_cm: l('Altura · cm', 'Height · cm'), weight_kg: l('Peso · kg', 'Weight · kg'), objectives: l('Objetivos', 'Objectives'), activity_level: l('Atividade', 'Activity'), dietary_restrictions: l('Restrições', 'Restrictions'), allergies: l('Alergias', 'Allergies'), dietary_preferences: l('Preferências', 'Preferences'), training_experience: l('Experiência', 'Experience'), available_equipment: l('Equipamento', 'Equipment'), preferred_training_days: l('Dias de treino', 'Training days'), preferred_workout_minutes: l('Duração · min', 'Duration · min'), measurement_system: l('Unidades', 'Units'), exercise_ids: l('Exercícios', 'Exercises'), exercise_names: l('Exercícios', 'Exercises') }
  const keys: (keyof Fields)[] = kind === 'note' ? ['content', 'is_pinned'] : kind === 'task' ? ['title', 'done', 'priority', 'due_date'] : kind === 'event' ? ['title', 'description', 'start_time', 'end_time', 'all_day', 'color', 'training_session_id'] : kind === 'meal' ? ['food_name','quantity_g','meal_type','eaten_at','calories','protein_g','carbs_g','fat_g'] : kind === 'meal_plan' ? ['title','start_date','end_date','meals'] : kind === 'shopping_list' ? ['title','start_date','end_date','save_note','shopping_items'] : kind === 'training_plan' ? ['title','objective','starts_on','duration_weeks','sessions'] : kind === 'nutrition_goals' ? ['calories','protein_g','carbs_g','fat_g'] : kind === 'workout_template' ? ['title','exercise_names'] : ['age','height_cm','weight_kg','objectives','activity_level','dietary_restrictions','allergies','dietary_preferences','training_experience','available_equipment','preferred_training_days','preferred_workout_minutes','measurement_system']
  const format = (key: keyof Fields, data: Fields) => {
    const v = data[key]
    if (typeof v === 'boolean') return v ? l('Sim', 'Yes') : l('Não', 'No')
    if (key === 'meals' && Array.isArray(v)) return `${v.length} ${l('refeições planeadas', 'planned meals')}`
    if (key === 'sessions' && Array.isArray(v)) return `${v.length} ${l('sessões planeadas', 'planned sessions')}`
    if (key === 'shopping_items' && Array.isArray(v)) return `${v.length} ${l('ingredientes', 'ingredients')}`
    if (key === 'training_session_id' && typeof v === 'string') return l('Ligado ao treino planeado', 'Linked to planned workout')
    if (Array.isArray(v)) return v.length ? v.join(', ') : '—'
    if (key === 'priority') return v === 'high' ? l('Alta', 'High') : v === 'low' ? l('Baixa', 'Low') : l('Normal', 'Normal')
    if ((key === 'start_time' || key === 'end_time') && typeof v === 'string') return new Date(v).toLocaleString()
    return v || '—'
  }
  return <dl className="space-y-2 text-xs min-w-0">{keys.map(key => <div key={key} className="min-w-0">
    <dt className="text-muted-foreground">{labels[key]}</dt>
    {previous && previous[key] !== value[key] && <dd className="whitespace-pre-wrap break-words line-through text-muted-foreground/90 mt-0.5">{format(key, previous)}</dd>}
    <dd className="whitespace-pre-wrap break-words font-medium mt-0.5">{format(key, value)}</dd>
    {key === 'shopping_items' && Array.isArray(value.shopping_items) && <ul className="mt-1 list-disc pl-4 text-muted-foreground">{value.shopping_items.map((item, index) => <li key={`${item.food_id ?? item.food_name}-${index}`}>{item.food_name} · {item.quantity_g === null ? l('quantidade indisponível', 'quantity unavailable') : `${item.quantity_g} g`}</li>)}</ul>}
  </div>)}</dl>
}
