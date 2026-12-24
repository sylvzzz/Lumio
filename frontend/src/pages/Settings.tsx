import { useState, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { Settings as SettingsIcon, User, Moon, Sun, Monitor, Globe, Key, Palette, Lock } from 'lucide-react'
import { useUser, useT } from '@/hooks/useUser'
import { texts, type Lang } from '@/i18n'
import { toast } from 'sonner'
import { api, PasswordError } from '@/lib/api'
import { PasswordStrength, MIN_ACCEPTED_SCORE } from '@/components/PasswordStrength'
import { useLabel } from '@/components/assistant/labels'

const ages = Array.from({ length: 83 }, (_, i) => i + 13)

export function Settings() {
  const { user, updateUser } = useUser()
  const t = useT()

  // Language SELECTED in the dropdown (only applied when Save is clicked)
  const [selectedLanguage, setSelectedLanguage] = useState<Lang>(() => (user?.language as Lang) ?? 'pt')

  const [name, setName] = useState(user?.name || '')
  const [age, setAge] = useState<number | ''>(user?.age || '')
  const [gender, setGender] = useState(user?.gender || '')
  const [theme, setTheme] = useState(() => {
    const stored = localStorage.getItem('theme')
    if (stored) return stored
    return 'system'
  })
  const [provider, setProvider] = useState('groq')
  const [apiKey, setApiKey] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Login password (Argon2id on the backend). null = still loading.
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwScore, setPwScore] = useState<number | null>(null)
  const [pwSaving, setPwSaving] = useState(false)

  useEffect(() => {
    api.auth.hasPassword().then(setHasPassword).catch(() => setHasPassword(null))
  }, [])

  // Last saved values: used to compare and detect changes
  const [saved, setSaved] = useState<{
    name: string
    age: number | ''
    gender: string
    language: Lang
  }>({
    name: user?.name || '',
    age: user?.age || '',
    gender: user?.gender || '',
    language: (user?.language as Lang) ?? 'pt',
  })

  const isDirty =
    name !== saved.name ||
    age !== saved.age ||
    gender !== saved.gender ||
    selectedLanguage !== saved.language

  // Sync everything when the user loads/refreshes
  useEffect(() => {
    const lang = (user?.language as Lang) ?? 'pt'
    const next = {
      name: user?.name || '',
      age: (user?.age || '') as number | '',
      gender: user?.gender || '',
      language: lang,
    }
    setName(next.name)
    setAge(next.age)
    setGender(next.gender)
    setSelectedLanguage(lang)
    setSaved(next)
  }, [user])

  useEffect(() => {
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
      document.documentElement.classList.toggle('dark', prefersDark)
      localStorage.removeItem('theme')
    } else {
      document.documentElement.classList.toggle('dark', theme === 'dark')
      localStorage.setItem('theme', theme)
    }
    window.dispatchEvent(new Event('lumio-theme-change'))
  }, [theme])

  const saveProfile = async () => {
    if (isSaving) return
    setIsSaving(true)
    try {
      const res = await fetch('/api/user/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          gender,
          age: age === '' ? null : age,
          language: selectedLanguage,
        }),
      })
      if (!res.ok) throw new Error('Falha ao guardar')

      // Propagate the language (and profile) to the whole app instantly
      updateUser({ name, gender, age: age === '' ? null : age, language: selectedLanguage })
      setSaved({ name, age, gender, language: selectedLanguage })

      toast.success(texts[selectedLanguage].settingsSaved, {
        description: texts[selectedLanguage].settingsSavedDescription,
      })
    } catch (e) {
      console.error(e)
      toast.error(t.settingsError)
    } finally {
      setIsSaving(false)
    }
  }

  const saveApiKey = async () => {
    if (!apiKey.trim()) return
    try {
      const res = await fetch('/api/api-key/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, api_key: apiKey.trim() }),
      })
      if (!res.ok) throw new Error('Falha ao guardar')
      setApiKey('')
      toast.success(t.apiKeySaved, {
        description: t.apiKeySavedDescription,
      })
    } catch (e) {
      console.error(e)
      toast.error(t.apiKeyError)
    }
  }

  const savePassword = async () => {
    if (pwSaving) return
    const fail = (message: string) => {
      setPwError(message)
      toast.error(t.actionFailed, { description: message })
    }
    setPwError(null)
    if (newPw.length < 10) return fail(t.passwordTooShort)
    if (pwScore === null || pwScore < MIN_ACCEPTED_SCORE) return fail(t.passwordTooWeak)
    if (newPw !== confirmPw) return fail(t.passwordMismatch)
    setPwSaving(true)
    try {
      await api.auth.setPassword(newPw, hasPassword ? currentPw : undefined)
      setCurrentPw('')
      setNewPw('')
      setConfirmPw('')
      setHasPassword(true)
      toast.success(t.passwordSaved, { description: t.passwordSavedDescription })
    } catch (e) {
      const code = e instanceof PasswordError ? e.code : 'failed'
      fail(
        code === 'too_short' ? t.passwordTooShort
        : code === 'too_long' ? t.passwordTooLong
        : code === 'too_weak' ? t.passwordTooWeak
        : code === 'wrong_current_password' ? t.passwordWrongCurrent
        : code === 'rate_limited' ? t.loginRateLimited
        : t.passwordError,
      )
    } finally {
      setPwSaving(false)
    }
  }

  const pwInputClass =
    'w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20'

  return (
    <div className="max-w-3xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <div className="flex items-center gap-3 mb-2">
          <SettingsIcon className="w-6 h-6 text-accent" />
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t.settingsPageTitle}</h1>
        </div>
        <p className="text-muted-foreground">{t.settingsSubtitle}</p>
      </motion.div>

      <div className="space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center gap-2 p-4 border-b border-border/50">
            <User className="w-4 h-4 text-accent" />
            <h2 className="font-medium">{t.profile}</h2>
          </div>
          <div className="p-4 space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">{t.name}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium mb-2 block">{t.age}</label>
                <select
                  value={age}
                  onChange={(e) => setAge(e.target.value === '' ? '' : parseInt(e.target.value))}
                  className="w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  <option value="">{t.notSpecified}</option>
                  {ages.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium mb-2 block">{t.gender}</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  <option value="">{t.notSpecified}</option>
                  <option value="male">{t.male}</option>
                  <option value="female">{t.female}</option>
                  <option value="prefer_not_to_say">{t.preferNotToSay}</option>
                </select>
              </div>
            </div>
          </div>
        </motion.div>

        <FitnessPreferences />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center gap-2 p-4 border-b border-border/50">
            <Palette className="w-4 h-4 text-accent" />
            <h2 className="font-medium">{t.appearance}</h2>
          </div>
          <div className="p-4 space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">{t.theme}</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setTheme('light')}
                  className={`flex items-center justify-center gap-2 h-11 sm:h-10 rounded-xl border transition-colors ${
                    theme === 'light' ? 'border-accent bg-accent/10' : 'border-border hover:bg-accent/5'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span className="text-sm">{t.light}</span>
                </button>
                <button
                  onClick={() => setTheme('dark')}
                  className={`flex items-center justify-center gap-2 h-11 sm:h-10 rounded-xl border transition-colors ${
                    theme === 'dark' ? 'border-accent bg-accent/10' : 'border-border hover:bg-accent/5'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span className="text-sm">{t.dark}</span>
                </button>
                <button
                  onClick={() => setTheme('system')}
                  className={`flex items-center justify-center gap-2 h-11 sm:h-10 rounded-xl border transition-colors ${
                    theme === 'system' ? 'border-accent bg-accent/10' : 'border-border hover:bg-accent/5'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span className="text-sm">{t.system}</span>
                </button>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">{t.language}</label>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-muted-foreground" />
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value as Lang)}
                  className="flex-1 h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  <option value="pt">Português</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center gap-2 p-4 border-b border-border/50">
            <Key className="w-4 h-4 text-accent" />
            <h2 className="font-medium">{t.apiKeyTitle}</h2>
          </div>
          <div className="p-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.apiKeyDescription}
            </p>
            <div>
              <label className="text-sm font-medium mb-2 block">{t.provider}</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="groq">Groq</option>
                <option value="openai">OpenAI</option>
                <option value="deepseek">DeepSeek</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">{t.apiKeyTitle}</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={t.apiKeyPlaceholder}
                className="w-full h-11 sm:h-10 px-3 bg-background rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
            <button
              onClick={saveApiKey}
              disabled={!apiKey.trim()}
              className="px-4 py-2 bg-accent text-white rounded-xl hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
            >
              {t.saveApiKey}
            </button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center gap-2 p-4 border-b border-border/50">
            <Lock className="w-4 h-4 text-accent" />
            <h2 className="font-medium">{t.securityTitle}</h2>
          </div>
          <form
            className="p-4 space-y-4"
            onSubmit={(e) => { e.preventDefault(); savePassword() }}
          >
            <p className="text-sm text-muted-foreground">
              {hasPassword ? t.securityDescriptionChange : t.securityDescription}
            </p>
            {/* Hidden username field: helps password managers associate the password with the email */}
            <input type="text" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
            {hasPassword && (
              <div>
                <label htmlFor="pw-current" className="text-sm font-medium mb-2 block">{t.currentPassword}</label>
                <input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  className={pwInputClass}
                />
              </div>
            )}
            <div>
              <label htmlFor="pw-new" className="text-sm font-medium mb-2 block">{t.newPassword}</label>
              <input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className={pwInputClass}
              />
            </div>
            <PasswordStrength password={newPw} email={user?.email ?? ''} onScore={setPwScore} />
            <div>
              <label htmlFor="pw-confirm" className="text-sm font-medium mb-2 block">{t.confirmPassword}</label>
              <input
                id="pw-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className={pwInputClass}
              />
            </div>
            {pwError && <p role="alert" className="text-sm text-destructive">{pwError}</p>}
            <button
              type="submit"
              disabled={
                pwSaving || !newPw || !confirmPw || (hasPassword === true && !currentPw) ||
                pwScore === null || pwScore < MIN_ACCEPTED_SCORE
              }
              className="px-4 py-2 bg-accent text-white rounded-xl hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
            >
              {t.savePassword}
            </button>
          </form>
        </motion.div>

        {/*
          Save bar: sits INSIDE the page column (sticky, not fixed), so it never
          leaves the column and does not cover the button or the chat panel.
          It only exists when there are changes.
        */}
        <AnimatePresence>
          {isDirty && (
            <motion.div
              key="save-bar"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.15 }}
              className="sticky bottom-[calc(1rem_+_env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 p-3 pl-4 bg-card rounded-2xl border border-border shadow-lg"
            >
              <span className="text-sm text-muted-foreground">{t.unsavedChanges}</span>
              <button
                onClick={saveProfile}
                disabled={isSaving}
                className="px-6 py-2.5 min-h-11 bg-accent text-white rounded-xl hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                title={t.saveProfile}
              >
                {isSaving ? t.saving : t.saveProfile}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function FitnessPreferences() {
  const l = useLabel()
  const queryClient = useQueryClient()
  const profile = useQuery({ queryKey: ['fitness-profile'], queryFn: api.fitness.profile })
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [objectives, setObjectives] = useState('')
  const [activity, setActivity] = useState('')
  const [restrictions, setRestrictions] = useState('')
  const [allergies, setAllergies] = useState('')
  const [preferences, setPreferences] = useState('')
  const [experience, setExperience] = useState('')
  const [equipment, setEquipment] = useState('')
  const [days, setDays] = useState<number[]>([])
  const [duration, setDuration] = useState('')
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric')
  useEffect(() => {
    const data = profile.data
    if (!data) return
    setHeight(data.height_cm == null ? '' : String(data.height_cm)); setWeight(data.weight_kg == null ? '' : String(data.weight_kg))
    setObjectives(data.objectives.join(', ')); setActivity(data.activity_level ?? '')
    setRestrictions(data.dietary_restrictions.join(', ')); setAllergies(data.allergies.join(', ')); setPreferences(data.dietary_preferences.join(', '))
    setExperience(data.training_experience ?? ''); setEquipment(data.available_equipment.join(', ')); setDays(data.preferred_training_days)
    setDuration(data.preferred_workout_minutes == null ? '' : String(data.preferred_workout_minutes)); setUnits(data.measurement_system)
  }, [profile.data])
  const save = useMutation({
    mutationFn: () => api.fitness.updateProfile({
      height_cm: height ? Number(height) : null, weight_kg: weight ? Number(weight) : null,
      objectives: objectives.split(',').map(x => x.trim()).filter(Boolean), activity_level: activity || null,
      dietary_restrictions: restrictions.split(',').map(x => x.trim()).filter(Boolean), allergies: allergies.split(',').map(x => x.trim()).filter(Boolean),
      dietary_preferences: preferences.split(',').map(x => x.trim()).filter(Boolean), training_experience: experience || null,
      available_equipment: equipment.split(',').map(x => x.trim()).filter(Boolean), preferred_training_days: days,
      preferred_workout_minutes: duration ? Number(duration) : null, measurement_system: units,
    }),
    onSuccess: data => { queryClient.setQueryData(['fitness-profile'], data); queryClient.invalidateQueries({ queryKey: ['fitness'] }); toast.success(l('Preferências de fitness guardadas', 'Fitness preferences saved')) },
    onError: () => toast.error(l('Não foi possível guardar as preferências', 'Could not save your preferences')),
  })
  const input = 'mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/20'
  const listInput = (label: string, value: string, set: (value: string) => void) => <label className="block text-xs font-medium text-muted-foreground">{label}<input className={input} value={value} onChange={event => set(event.target.value)} placeholder={l('Separar por vírgulas', 'Separate with commas')} /></label>
  return <section className="overflow-hidden rounded-2xl border border-border/50 bg-card">
    <div className="border-b border-border/50 p-4"><h2 className="font-medium">{l('Fitness e nutrição', 'Fitness & nutrition')}</h2><p className="mt-1 text-xs text-muted-foreground">{l('Opcional. Usado apenas quando pedes ajuda com alimentação ou treino.', 'Optional. Used only when you ask for nutrition or workout help.')}</p></div>
    {profile.isLoading ? <div className="m-4 h-32 animate-pulse rounded-xl bg-muted/60" /> : profile.isError ? <p role="status" className="p-4 text-sm text-muted-foreground">{l('As preferências não estão disponíveis neste momento.', 'Preferences are unavailable right now.')}</p> : <form className="space-y-4 p-4" onSubmit={event => { event.preventDefault(); save.mutate() }}>
      <div className="grid grid-cols-2 gap-3"><label className="text-xs font-medium text-muted-foreground">{l('Altura · cm', 'Height · cm')}<input className={input} type="number" min="50" max="260" step="0.1" value={height} onChange={event => setHeight(event.target.value)} /></label><label className="text-xs font-medium text-muted-foreground">{l('Peso · kg', 'Weight · kg')}<input className={input} type="number" min="20" max="500" step="0.1" value={weight} onChange={event => setWeight(event.target.value)} /></label></div>
      {listInput(l('Objetivos', 'Objectives'), objectives, setObjectives)}
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted-foreground">{l('Atividade diária', 'Daily activity')}<select className={input} value={activity} onChange={event => setActivity(event.target.value)}><option value="">{l('Não indicado', 'Not specified')}</option><option value="sedentary">{l('Sedentária', 'Sedentary')}</option><option value="light">{l('Leve', 'Light')}</option><option value="moderate">{l('Moderada', 'Moderate')}</option><option value="active">{l('Ativa', 'Active')}</option><option value="very_active">{l('Muito ativa', 'Very active')}</option></select></label><label className="text-xs font-medium text-muted-foreground">{l('Experiência de treino', 'Training experience')}<select className={input} value={experience} onChange={event => setExperience(event.target.value)}><option value="">{l('Não indicado', 'Not specified')}</option><option value="beginner">{l('Iniciante', 'Beginner')}</option><option value="intermediate">{l('Intermédia', 'Intermediate')}</option><option value="advanced">{l('Avançada', 'Advanced')}</option></select></label></div>
      <div className="grid gap-3 sm:grid-cols-2">{listInput(l('Restrições alimentares', 'Dietary restrictions'), restrictions, setRestrictions)}{listInput(l('Alergias', 'Allergies'), allergies, setAllergies)}{listInput(l('Preferências alimentares', 'Dietary preferences'), preferences, setPreferences)}{listInput(l('Equipamento disponível', 'Available equipment'), equipment, setEquipment)}</div>
      <fieldset><legend className="mb-2 text-xs font-medium text-muted-foreground">{l('Dias preferidos de treino', 'Preferred training days')}</legend><div className="flex flex-wrap gap-2">{[l('Seg', 'Mon'),l('Ter', 'Tue'),l('Qua', 'Wed'),l('Qui', 'Thu'),l('Sex', 'Fri'),l('Sáb', 'Sat'),l('Dom', 'Sun')].map((label, index) => <label key={label} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs"><input type="checkbox" checked={days.includes(index)} onChange={() => setDays(current => current.includes(index) ? current.filter(day => day !== index) : [...current, index].sort())} className="accent-accent" />{label}</label>)}</div></fieldset>
      <div className="grid grid-cols-2 gap-3"><label className="text-xs font-medium text-muted-foreground">{l('Duração do treino · min', 'Workout duration · min')}<input className={input} type="number" min="10" max="240" value={duration} onChange={event => setDuration(event.target.value)} /></label><label className="text-xs font-medium text-muted-foreground">{l('Unidades', 'Units')}<select className={input} value={units} onChange={event => setUnits(event.target.value as 'metric' | 'imperial')}><option value="metric">{l('Métrico', 'Metric')}</option><option value="imperial">{l('Imperial', 'Imperial')}</option></select></label></div>
      <div className="flex justify-end"><button disabled={save.isPending} className="h-10 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-50">{save.isPending ? l('A guardar…', 'Saving…') : l('Guardar preferências', 'Save preferences')}</button></div>
    </form>}
  </section>
}
