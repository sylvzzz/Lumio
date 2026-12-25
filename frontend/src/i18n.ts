// Central i18n module: the ONLY place with UI strings.
// All components read translations through useT() (hooks/useUser.ts),
// which derives the language from the user's configured settings.

export type Lang = 'pt' | 'en'

const pt = {
  // nav / sidebar
  navHome: 'Início',
  navCalendar: 'Calendário',
  navNotes: 'Notas',
  navDocuments: 'Documentos',
  navEmails: 'Emails',
  navTasks: 'Tarefas',
  navFitness: 'Fitness',
  navLumio: 'Lumio',
  navFaq: 'FAQ',
  navSettings: 'Definições',
  logout: 'Terminar sessão',

  // top header
  greetingMorning: 'Bom dia',
  greetingAfternoon: 'Boa tarde',
  greetingEvening: 'Boa noite',
  welcomeBack: 'Bem-vindo de volta!',
  searchPlaceholder: 'Pesquisar páginas, notas, documentos...',
  settingsTitle: 'Definições',
  lightTheme: 'Tema claro',
  darkTheme: 'Tema escuro',

  // AI panel / chat
  aiSubtitle: 'O teu assistente pessoal de IA',
  newChat: 'Nova conversa',
  closePanel: 'Fechar painel',
  send: 'Enviar mensagem',
  askAnything: 'Pergunta-me qualquer coisa sobre as tuas notas, documentos ou calendário.',
  askLumio: 'Pergunta ao Lumio qualquer coisa.',
  askLumioButton: 'Perguntar ao Lumio',
  askLumioPanel: 'Perguntar ao Lumio',
  openMenu: 'Abrir menu',
  closeMenu: 'Fechar menu',
  openChat: 'Abrir chat',
  chatAriaLabel: 'Chat do Lumio',
  menuAriaLabel: 'Menu',
  streamError: 'Desculpa, algo correu mal.',
  sendError: 'Desculpa, não consegui completar a resposta.',

  // source rows
  reading: 'A ler',
  read: 'Leu',

  // dashboard
  viewCalendar: 'Ver calendário',
  viewAll: 'Ver tudo',
  todaysEvents: 'Eventos hoje',
  pendingTasks: 'Tarefas pendentes',
  noPendingTasks: 'Sem tarefas pendentes',
  recentNotes: 'Notas recentes',
  noNotes: 'Sem notas',
  recentDocuments: 'Documentos recentes',
  noDocuments: 'Sem documentos',

  // notes
  notesTitle: 'Notas',
  notesSubtitle: 'Notas rápidas e lembretes.',
  newNote: 'Nova nota',
  noNotesYet: 'Ainda sem notas',
  createFirstNote: 'Cria a tua primeira nota para começar.',
  createNote: 'Criar nota',
  editNote: 'Editar nota',
  notePlaceholder: 'Escreve a tua nota...',

  // dialogs (shared)
  cancel: 'Cancelar',
  delete: 'Apagar',
  deleting: 'A apagar...',
  save: 'Guardar',
  saving: 'A guardar...',

  // action notifications
  actionFailed: 'Não foi possível concluir a ação',
  untitled: 'Sem título',
  notifyCalendarAdded: '{title} adicionado ao calendário',
  notifyNoteSaved: '{title} anotado',
  notifyNoteDeleted: '{title} apagado',
  notifyTaskSaved: '{title} guardado em tarefas',
  notifyTaskCompleted: '{title} concluída',
  notifyTaskReopened: '{title} reaberta',
  notifyTaskDeleted: '{title} apagada',
  notifyDocumentSaved: '{name} guardado com sucesso',
  notifyDocumentDeleted: '{name} apagado',

  // tasks
  tasksTitle: 'Tarefas',
  tasksSubtitle: 'Aponta as tuas tarefas.',
  filterAll: 'Todas',
  filterActive: 'Ativas',
  filterDone: 'Concluídas',
  yourTasks: 'As tuas tarefas',
  addTaskPlaceholder: 'Adiciona uma tarefa...',
  add: 'Adicionar',
  taskRemaining: 'pendente',
  tasksRemaining: 'pendentes',
  allDone: 'Tudo feito',
  taskCompleted: 'concluída',
  tasksCompleted: 'concluídas',
  noTasksYet: 'Ainda sem tarefas',
  nothingHere: 'Nada aqui',
  addFirstTask: 'Adiciona a tua primeira tarefa para começar.',
  noCompletedTasks: 'Ainda não tens tarefas concluídas.',
  tasksCaughtUp: 'Está tudo em ordem.',
  deleteTask: 'Apagar tarefa',

  // calendar
  calendarTitle: 'Calendário',
  calendarSubtitle: 'A tua agenda aqui.',
  newEvent: 'Novo evento',
  today: 'Hoje',
  tomorrow: 'Amanhã',
  yesterday: 'Ontem',
  prevMonth: 'Mês anterior',
  nextMonth: 'Mês seguinte',
  upcoming: 'Próximos',
  nothingScheduled: 'Nada agendado',
  calendarCaughtUp: 'Está tudo em ordem.',
  more: 'mais',
  allDay: 'Todo o dia',
  eventTitlePlaceholder: 'Título do evento',
  start: 'Início',
  end: 'Fim',
  descriptionOptional: 'Descrição (opcional)',
  adding: 'A adicionar...',
  addEvent: 'Adicionar evento',
  event: 'Evento',

  // documents
  documentsTitle: 'Documentos',
  documentsSubtitle: 'Carrega e gere os teus ficheiros.',
  dropFile: 'Larga um ficheiro aqui ou clica para procurar',
  fileTypesHint: 'PDF, CSV ou TXT — até 10 MB',
  uploading: 'A carregar',
  uploadFailed: 'Falha no upload',
  tryAgain: 'Tenta outra vez.',
  noDocumentsYet: 'Ainda sem documentos',
  uploadFirstDocument: 'Carrega um ficheiro acima para começar.',
  document: 'documento',
  documents: 'documentos',
  deleteFile: 'Apagar ficheiro?',
  deleteFileConfirm: 'será apagado permanentemente.',
  no: 'Não',
  download: 'Descarregar',
  noExtractedText: 'Não foi possível extrair texto deste ficheiro.',

  // inbox
  inboxTitle: 'Em desenvolvimento',
  inboxText: 'A funcionalidade de emails ainda está em desenvolvimento. Em breve estará disponível.',

  // settings
  settingsPageTitle: 'Definições',
  settingsSubtitle: 'Personaliza a tua experiência no Lumio',
  profile: 'Perfil',
  name: 'Nome',
  age: 'Idade',
  gender: 'Género',
  notSpecified: 'Não especificado',
  male: 'Masculino',
  female: 'Feminino',
  preferNotToSay: 'Prefiro não dizer',
  appearance: 'Aparência',
  theme: 'Tema',
  light: 'Claro',
  dark: 'Escuro',
  system: 'Sistema',
  language: 'Idioma',
  saveProfile: 'Guardar perfil',
  unsavedChanges: 'Tens alterações por guardar',
  apiKeyTitle: 'API Key',
  apiKeyDescription: 'Configura a tua chave API para usar o assistente IA',
  apiKeyPlaceholder: 'Insere a tua API key',
  provider: 'Provider',
  saveApiKey: 'Guardar API Key',
  settingsSaved: 'Alterações guardadas',
  settingsSavedDescription: 'As tuas definições foram guardadas com sucesso.',
  settingsError: 'Erro ao guardar definições',
  apiKeySaved: 'API Key guardada',
  apiKeySavedDescription: 'A tua chave foi guardada com sucesso.',
  apiKeyError: 'Erro ao guardar a API Key',

  // onboarding
  step: 'Passo',
  of: 'de',
  back: 'Voltar',
  whatsYourName: 'Como te chamas?',
  nameHelper: 'O nome que o Lumio vai usar para te tratar',
  namePlaceholder: 'Nome...',
  continue: 'Continuar',
  howOld: 'Qual a tua idade?',
  optional: 'Opcional',
  selectAge: 'Seleccionar idade',
  skip: 'Saltar',
  genderTitle: 'Género/Sexo',
  paidServiceTitle: 'Tens algum serviço de IA pago?',
  paidServiceHelper: 'Groq, OpenAI ou DeepSeek',
  yes: 'Sim',
  no2: 'Não',
  finalize: 'Finalizar',
  configureApiKey: 'Configurar API Key',
  apiKeyHelper: 'Escolhe o provider e insere a tua key',
  selectProvider: 'Seleccionar provider',
  apiKeyInputPlaceholder: 'API Key...',
  saveAndFinish: 'Guardar e finalizar',

  // intro
  introTagline: 'O teu espaço pessoal para organizar o dia — notas, documentos, emails, calendário, tarefas e Fitness, com Lumio a ajudar-te a compreender e preparar ações.',
  getStarted: 'Começar',
  startNow: 'Começar agora',
  whyTitle: 'Porquê usar o Lumio?',
  whyText: 'Em vez de ter tudo espalhado por diferentes apps, o Lumio junta organização, conhecimento e Fitness num único espaço. O assistente pode pesquisar informação autorizada e preparar ações para reveres antes de as aprovar.',
  privacyNote: 'Tu decides o que ligas e que propostas aprovas.',
  introMorning: 'Bom dia, Diogo',
  introReady: 'Tudo o que precisas está pronto.',
  introSearch: 'Pesquisar tudo...',
  quickAccess: 'Acesso rápido',
  introRecentNotes: 'Notas Recentes',
  introTodayAgenda: 'Agenda Hoje',
  introChatQuestion: 'Marca Amigo Secreto amanhã das 21:00 às 22:00.',
  introChatAnswer: 'Encontrei este horário livre. Revê a proposta e confirma para adicionar ao calendário.',
  introMockNote1: 'Reunião com equipa - discutir roadmap Q4',
  introMockNote2: 'Ideias para projeto Lumio',
  introMockEvent1: 'Reunião Equipa',
  introMockEvent2: 'Apresentação Cliente',
  introGenUITitle: 'Proposta de evento',
  introGenUIEvent: 'Amigo Secreto',
  introGenUITime: 'Amanhã · 21:00–22:00',
  introGenUIConfirm: 'Confirmar',
  introGenUICancel: 'Cancelar',
  featureAI: 'IA Inteligente',
  featureAIDesc: 'Assistente que entende todo o teu conteúdo e responde com contexto',
  featureDocs: 'Documentos',
  featureDocsDesc: 'Carrega PDFs, Word, TXT e pesquisa em todos eles',
  featureNotes: 'Notas',
  featureNotesDesc: 'Organiza as tuas ideias num só lugar',
  featureCalendar: 'Calendário',
  featureCalendarDesc: 'Gere os teus eventos e compromissos',
  featureEmails: 'Emails',
  featureEmailsDesc: 'Liga o Gmail em modo de leitura, pesquisa emails e pede resumos ao Lumio.',
  featureChat: 'Chat com contexto',
  featureChatDesc: 'Pergunta sobre notas, documentos, calendário e os teus dados de Fitness.',
  featureFitness: 'Fitness',
  featureFitnessDesc: 'Regista refeições, água, peso e treinos; acompanha os teus objetivos e progresso.',
  featureAgentic: 'Lumio trata das tarefas contigo',
  featureAgenticDesc: 'Pede planos e alterações entre tarefas, notas e calendário. Revês e aprovas antes de qualquer alteração.',

  // not found
  notFoundTitle: 'Página não encontrada',
  notFoundText: 'Esta página não existe ou foi movida.',
  goBack: 'Voltar',
  goHome: 'Ir para início',

  // auth error
  restrictedAccess: 'Acesso restrito',
  somethingWrong: 'Algo correu mal',
  restrictedText: 'Esta conta não tem acesso ao Lumio.',
  somethingWrongText: 'Algo correu mal... tenta outra vez.',
  tryAnotherAccount: 'Tentar outra conta',
  tryAgainShort: 'Tentar novamente',

  // login
  loginTitle: 'Iniciar sessão',
  loginSubtitle: 'Entra na tua conta Lumio',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  signIn: 'Entrar',
  signingIn: 'A entrar...',
  orDivider: 'ou',
  continueWithGoogle: 'Continuar com Google',
  showPassword: 'Mostrar password',
  hidePassword: 'Esconder password',
  backToIntro: 'Voltar',
  loginInvalid: 'Email ou password incorretos.',
  loginRateLimited: 'Demasiadas tentativas. Tenta outra vez dentro de alguns minutos.',
  loginFailed: 'Não foi possível iniciar sessão. Tenta outra vez.',
  registerTitle: 'Criar conta',
  registerSubtitle: 'Começa a usar o Lumio',
  createAccount: 'Criar conta',
  creatingAccount: 'A criar conta...',
  noAccountYet: 'Ainda não tens conta?',
  haveAccount: 'Já tens conta?',
  passwordHint: 'Mínimo 10 caracteres e força "ok".',
  strengthWeak: 'Fraca',
  strengthOk: 'Ok',
  strengthStrong: 'Forte',
  strengthPerfect: 'Perfeita',
  passwordTooWeak: 'Password demasiado fraca. Evita palavras comuns, sequências e o teu email.',
  registerNotAllowed: 'Este email não tem acesso ao Lumio.',
  registerEmailTaken: 'Já existe uma conta com este email. Inicia sessão.',
  registerInvalidEmail: 'Email inválido.',

  // settings: password
  securityTitle: 'Palavra-passe',
  securityDescription: 'Define uma password para entrares sem usar o Google.',
  securityDescriptionChange: 'Muda a password usada para entrar sem o Google.',
  currentPassword: 'Password atual',
  newPassword: 'Nova password',
  confirmPassword: 'Confirmar nova password',
  savePassword: 'Guardar password',
  passwordSaved: 'Password guardada',
  passwordSavedDescription: 'Já podes entrar com o teu email e esta password.',
  passwordMismatch: 'As passwords não coincidem.',
  passwordTooShort: 'A password tem de ter pelo menos 10 caracteres.',
  passwordTooLong: 'A password pode ter no máximo 128 caracteres.',
  passwordWrongCurrent: 'A password atual está incorreta.',
  passwordError: 'Não foi possível guardar a password.',

  // lumio page
  lumioHello: 'Olá',
  lumioGreeting: 'Como posso ajudar?',
  lumioSubtitle: 'Pergunta-me qualquer coisa sobre as tuas notas, documentos e calendário.',
  lumioPlaceholder: 'Escreve a tua mensagem...',

  // FAQ
  faqPageTitle: 'FAQ & Como Usar',
  faqPageSubtitle: 'Tudo o que precisas saber sobre o Lumio',
  howToUseTitle: 'Como usar o Lumio',
  faqQuestionsTitle: 'Perguntas Frequentes',
} as const

export type TextKey = keyof typeof pt

// Compile-time parity: `en` must define exactly the same keys as `pt`.
const en: Record<TextKey, string> = {
  navHome: 'Home',
  navCalendar: 'Calendar',
  navNotes: 'Notes',
  navDocuments: 'Documents',
  navEmails: 'Emails',
  navTasks: 'Tasks',
  navFitness: 'Fitness',
  navLumio: 'Lumio',
  navFaq: 'FAQ',
  navSettings: 'Settings',
  logout: 'Log out',

  greetingMorning: 'Good morning',
  greetingAfternoon: 'Good afternoon',
  greetingEvening: 'Good evening',
  welcomeBack: 'Welcome back!',
  searchPlaceholder: 'Search pages, notes, documents...',
  settingsTitle: 'Settings',
  lightTheme: 'Light theme',
  darkTheme: 'Dark theme',

  aiSubtitle: 'Your personal AI assistant',
  newChat: 'New Chat',
  closePanel: 'Close panel',
  send: 'Send message',
  askAnything: 'Ask me anything about your notes, documents, emails, or calendar.',
  askLumio: 'Ask Lumio anything.',
  askLumioButton: 'Ask Lumio',
  askLumioPanel: 'Ask Lumio',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  openChat: 'Open chat',
  chatAriaLabel: 'Lumio chat',
  menuAriaLabel: 'Menu',
  streamError: 'Sorry, something went wrong.',
  sendError: "Sorry, I couldn't complete that answer.",

  reading: 'Reading',
  read: 'Read',

  viewCalendar: 'View calendar',
  viewAll: 'View all',
  todaysEvents: "Today's events",
  pendingTasks: 'Pending tasks',
  noPendingTasks: 'No pending tasks',
  recentNotes: 'Recent notes',
  noNotes: 'No notes',
  recentDocuments: 'Recent documents',
  noDocuments: 'No documents',

  notesTitle: 'Notes',
  notesSubtitle: 'Quick thoughts and reminders.',
  newNote: 'New Note',
  noNotesYet: 'No notes yet',
  createFirstNote: 'Create your first note to get started.',
  createNote: 'Create Note',
  editNote: 'Edit Note',
  notePlaceholder: 'Write your note...',

  cancel: 'Cancel',
  delete: 'Delete',
  deleting: 'Deleting...',
  save: 'Save',
  saving: 'Saving...',

  // action notifications
  actionFailed: 'Could not complete the action',
  untitled: 'Untitled',
  notifyCalendarAdded: '{title} added to calendar',
  notifyNoteSaved: '{title} saved as a note',
  notifyNoteDeleted: '{title} deleted',
  notifyTaskSaved: '{title} saved to tasks',
  notifyTaskCompleted: '{title} completed',
  notifyTaskReopened: '{title} reopened',
  notifyTaskDeleted: '{title} deleted',
  notifyDocumentSaved: '{name} uploaded successfully',
  notifyDocumentDeleted: '{name} deleted',

  tasksTitle: 'Tasks',
  tasksSubtitle: 'Keep track of what matters.',
  filterAll: 'All',
  filterActive: 'Active',
  filterDone: 'Done',
  yourTasks: 'Your tasks',
  addTaskPlaceholder: 'Add a task...',
  add: 'Add',
  taskRemaining: 'remaining',
  tasksRemaining: 'remaining',
  allDone: 'All done',
  taskCompleted: 'completed',
  tasksCompleted: 'completed',
  noTasksYet: 'No tasks yet',
  nothingHere: 'Nothing here',
  addFirstTask: 'Add your first task to get started.',
  noCompletedTasks: 'No completed tasks yet.',
  tasksCaughtUp: "You're all caught up.",
  deleteTask: 'Delete task',

  calendarTitle: 'Calendar',
  calendarSubtitle: 'Your schedule here.',
  newEvent: 'New Event',
  today: 'Today',
  tomorrow: 'Tomorrow',
  yesterday: 'Yesterday',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  upcoming: 'Upcoming',
  nothingScheduled: 'Nothing scheduled',
  calendarCaughtUp: "You're all caught up.",
  more: 'more',
  allDay: 'All day',
  eventTitlePlaceholder: 'Event title',
  start: 'Start',
  end: 'End',
  descriptionOptional: 'Description (optional)',
  adding: 'Adding...',
  addEvent: 'Add Event',
  event: 'Event',

  documentsTitle: 'Documents',
  documentsSubtitle: 'Upload and manage your files.',
  dropFile: 'Drop a file here or click to browse',
  fileTypesHint: 'PDF, CSV or TXT — up to 10 MB',
  uploading: 'Uploading',
  uploadFailed: 'Upload failed',
  tryAgain: 'Please try again.',
  noDocumentsYet: 'No documents yet',
  uploadFirstDocument: 'Upload a file above to get started.',
  document: 'document',
  documents: 'documents',
  deleteFile: 'Delete file?',
  deleteFileConfirm: 'will be permanently deleted.',
  no: 'No',
  download: 'Download',
  noExtractedText: 'No text could be extracted from this file.',

  inboxTitle: 'Under development',
  inboxText: 'The email feature is still under development. It will be available soon.',

  settingsPageTitle: 'Settings',
  settingsSubtitle: 'Personalize your Lumio experience',
  profile: 'Profile',
  name: 'Name',
  age: 'Age',
  gender: 'Gender',
  notSpecified: 'Not specified',
  male: 'Male',
  female: 'Female',
  preferNotToSay: 'Prefer not to say',
  appearance: 'Appearance',
  theme: 'Theme',
  light: 'Light',
  dark: 'Dark',
  system: 'System',
  language: 'Language',
  saveProfile: 'Save profile',
  unsavedChanges: 'You have unsaved changes',
  apiKeyTitle: 'API Key',
  apiKeyDescription: 'Configure your API key to use the AI assistant',
  apiKeyPlaceholder: 'Enter your API key',
  provider: 'Provider',
  saveApiKey: 'Save API Key',
  settingsSaved: 'Changes saved',
  settingsSavedDescription: 'Your settings were saved successfully.',
  settingsError: 'Error saving settings',
  apiKeySaved: 'API Key saved',
  apiKeySavedDescription: 'Your key was saved successfully.',
  apiKeyError: 'Error saving API Key',

  step: 'Step',
  of: 'of',
  back: 'Back',
  whatsYourName: 'What´s your name?',
  nameHelper: 'The name Lumio will use to address you',
  namePlaceholder: 'Name...',
  continue: 'Continue',
  howOld: 'How old are you?',
  optional: 'Optional',
  selectAge: 'Select age',
  skip: 'Skip',
  genderTitle: 'Gender/Sex',
  paidServiceTitle: 'Do you have a paid AI service?',
  paidServiceHelper: 'Groq, OpenAI or DeepSeek',
  yes: 'Yes',
  no2: 'No',
  finalize: 'Finish',
  configureApiKey: 'Configure API Key',
  apiKeyHelper: 'Choose the provider and enter your key',
  selectProvider: 'Select provider',
  apiKeyInputPlaceholder: 'API Key...',
  saveAndFinish: 'Save and finish',

  introTagline: 'Your personal space to organize the day — notes, documents, email, calendar, tasks and Fitness, with Lumio helping you understand and prepare actions.',
  getStarted: 'Get started',
  startNow: 'Get started now',
  whyTitle: 'Why use Lumio?',
  whyText: 'Instead of switching between apps, Lumio brings organization, knowledge and Fitness into one workspace. The assistant can search authorized information and prepare actions for you to review before approving.',
  privacyNote: 'You choose what to connect and which proposals to approve.',
  introMorning: 'Good morning, Diogo',
  introReady: 'Everything you need is ready.',
  introSearch: 'Search everything...',
  quickAccess: 'Quick access',
  introRecentNotes: 'Recent Notes',
  introTodayAgenda: "Today's Schedule",
  introChatQuestion: 'Schedule Secret Santa tomorrow from 9:00 to 10:00 PM.',
  introChatAnswer: 'This time is free. Review the proposal and confirm to add it to your calendar.',
  introMockNote1: 'Team meeting - discuss Q4 roadmap',
  introMockNote2: 'Ideas for the Lumio project',
  introMockEvent1: 'Team Meeting',
  introMockEvent2: 'Client Presentation',
  introGenUITitle: 'Event proposal',
  introGenUIEvent: 'Secret Santa',
  introGenUITime: 'Tomorrow · 9:00–10:00 PM',
  introGenUIConfirm: 'Confirm',
  introGenUICancel: 'Cancel',
  featureAI: 'Smart AI',
  featureAIDesc: 'An assistant that understands all your content and answers with context',
  featureDocs: 'Documents',
  featureDocsDesc: 'Upload PDFs, Word, TXT and search across all of them',
  featureNotes: 'Notes',
  featureNotesDesc: 'Organize your ideas in one place',
  featureCalendar: 'Calendar',
  featureCalendarDesc: 'Manage your events and appointments',
  featureEmails: 'Emails',
  featureEmailsDesc: 'Connect Gmail in read-only mode, search messages and ask Lumio for summaries.',
  featureChat: 'Context-aware chat',
  featureChatDesc: 'Ask about notes, documents, calendar and your Fitness data.',
  featureFitness: 'Fitness',
  featureFitnessDesc: 'Log meals, water, weight and workouts; follow your goals and progress.',
  featureAgentic: 'Lumio helps get things done',
  featureAgenticDesc: 'Ask for plans and changes across tasks, notes and calendar. Review and approve before anything changes.',

  notFoundTitle: 'Page not found',
  notFoundText: 'This page does not exist or was moved.',
  goBack: 'Go back',
  goHome: 'Go home',

  restrictedAccess: 'Restricted Access',
  somethingWrong: 'Something went wrong',
  restrictedText: 'This account does not have access to Lumio.',
  somethingWrongText: 'Something went wrong... please try again.',
  tryAnotherAccount: 'Try another account',
  tryAgainShort: 'Try again',

  // login
  loginTitle: 'Sign in',
  loginSubtitle: 'Sign in to your Lumio account',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  signIn: 'Sign in',
  signingIn: 'Signing in...',
  orDivider: 'or',
  continueWithGoogle: 'Continue with Google',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  backToIntro: 'Back',
  loginInvalid: 'Incorrect email or password.',
  loginRateLimited: 'Too many attempts. Please try again in a few minutes.',
  loginFailed: 'Could not sign in. Please try again.',
  registerTitle: 'Create account',
  registerSubtitle: 'Start using Lumio',
  createAccount: 'Create account',
  creatingAccount: 'Creating account...',
  noAccountYet: "Don't have an account?",
  haveAccount: 'Already have an account?',
  passwordHint: 'At least 10 characters and "ok" strength.',
  strengthWeak: 'Weak',
  strengthOk: 'OK',
  strengthStrong: 'Strong',
  strengthPerfect: 'Perfect',
  passwordTooWeak: 'Password is too weak. Avoid common words, sequences and your email.',
  registerNotAllowed: 'This email does not have access to Lumio.',
  registerEmailTaken: 'An account with this email already exists. Please sign in.',
  registerInvalidEmail: 'Invalid email.',

  // settings: password
  securityTitle: 'Password',
  securityDescription: 'Set a password so you can sign in without Google.',
  securityDescriptionChange: 'Change the password you use to sign in without Google.',
  currentPassword: 'Current password',
  newPassword: 'New password',
  confirmPassword: 'Confirm new password',
  savePassword: 'Save password',
  passwordSaved: 'Password saved',
  passwordSavedDescription: 'You can now sign in with your email and this password.',
  passwordMismatch: 'Passwords do not match.',
  passwordTooShort: 'Password must be at least 10 characters.',
  passwordTooLong: 'Password can be at most 128 characters.',
  passwordWrongCurrent: 'The current password is incorrect.',
  passwordError: 'Could not save the password.',

  lumioHello: 'Hi',
  lumioGreeting: 'How can I help?',
  lumioSubtitle: 'Ask me anything about your notes, documents and calendar.',
  lumioPlaceholder: 'Type your message...',

  faqPageTitle: 'FAQ & How to Use',
  faqPageSubtitle: 'Everything you need to know about Lumio',
  howToUseTitle: 'How to use Lumio',
  faqQuestionsTitle: 'Frequently Asked Questions',
}

export const texts: Record<Lang, Record<TextKey, string>> = { pt, en }

// Pluralized helpers built on the dictionaries.
export function readSourcesLabel(lang: Lang, count: number): string {
  return lang === 'pt'
    ? `Leu ${count} ${count === 1 ? 'fonte' : 'fontes'}`
    : `Read ${count} ${count === 1 ? 'source' : 'sources'}`
}

export function documentsCountLabel(lang: Lang, count: number): string {
  return `${count} ${count === 1 ? texts[lang].document : texts[lang].documents}`
}

export function tasksRemainingLabel(lang: Lang, count: number): string {
  const t = texts[lang]
  return `${count} ${count === 1 ? t.taskRemaining : t.tasksRemaining}`
}

export function tasksCompletedLabel(lang: Lang, count: number): string {
  const t = texts[lang]
  return `${count} ${count === 1 ? t.taskCompleted : t.tasksCompleted}`
}

// Date/locale helpers: every component derives the locale from here.
export function localeOf(lang: Lang): string {
  return lang === 'pt' ? 'pt-PT' : 'en-US'
}

export function weekdayShorts(lang: Lang): string[] {
  // Nov 1-7, 2026 is a Sunday..Saturday week.
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 10, 1 + i).toLocaleDateString(localeOf(lang), { weekday: 'short' }),
  )
}

export function monthName(lang: Lang, month: number): string {
  return new Date(2026, month, 1).toLocaleDateString(localeOf(lang), { month: 'long' })
}

// FAQ content, per language.
export const faqHowToUse: Record<Lang, string> = {
  pt: `**Como usar o Lumio**

O Lumio junta organização pessoal, conhecimento, Fitness e um assistente de IA num único espaço. As integrações são opcionais e podes usar as funções principais sem IA.

**Primeiros passos**
1. Configura o teu perfil e idioma em Definições.
2. Cria tarefas, notas e eventos ou carrega documentos (.PDF, .DOCX, .TXT, .MD).
3. Se quiseres, liga o Gmail em Definições → Aplicações conectadas.
4. Abre o painel Lumio e pede uma pesquisa, explicação ou proposta.

**Notas, documentos e tarefas**
- Cria e edita notas e tarefas diretamente ou através do assistente.
- Carrega documentos para pesquisa contextual; o conteúdo recuperado é tratado como informação não fiável.
- Consulta tarefas pendentes e próximos eventos no dashboard.

**Calendário e propostas do Lumio**
- Cria eventos no calendário interno do Lumio.
- O assistente pode preparar ações relacionadas entre tarefas, notas e calendário.
- Revê a proposta e aprova as alterações antes de serem guardadas. Uma mensagem no chat não aprova alterações.
- O calendário Google não está ligado nesta integração Gmail.

**Fitness**
- Regista refeições, receitas, água, peso e treinos manualmente; estas funções não dependem de IA.
- Cria planos de refeições e listas de compras, bem como modelos e programas de treino.
- Agenda treinos no calendário interno e acompanha histórico, objetivos e gráficos de progresso.
- O dashboard mostra widgets e sugestões baseadas em regras e dados guardados; não faz chamadas automáticas ao LLM para gerar essas sugestões.

**Gmail conectado**
- A ligação é opcional e só pede permissão de leitura.
- Pesquisa mensagens, abre conversas e pede ao Lumio resumos ou ajuda com o conteúdo.
- O Lumio não envia, responde, cria rascunhos, apaga nem altera emails.
- O conteúdo só é enviado ao fornecedor de IA quando pedes uma análise. Os resultados de Gmail não ficam guardados no histórico de chat.
- Podes desligar o Gmail em Definições sem afetar a tua conta Lumio.

**Dicas**
- Sê específico e indica datas, quantidades ou o email a que te referes.
- Confirma sempre datas, valores e ações numa proposta antes de aprovar.
- Usa a pesquisa global para encontrar páginas e conteúdo do Lumio.
- O tema e idioma podem ser alterados em Definições.`,

  en: `**How to use Lumio**

Lumio brings personal organization, knowledge, Fitness and an AI assistant into one workspace. Integrations are optional, and core features work without AI.

**Getting started**
1. Set up your profile and language in Settings.
2. Create tasks, notes and events, or upload documents (.PDF, .DOCX, .TXT, .MD).
3. Optionally connect Gmail in Settings → Connected Apps.
4. Open the Lumio panel and ask it to search, explain or prepare a proposal.

**Notes, documents and tasks**
- Create and edit notes and tasks directly or through the assistant.
- Upload documents for contextual search; retrieved content is treated as untrusted information.
- Review pending tasks and upcoming events on Home.

**Calendar and Lumio proposals**
- Create events in Lumio's internal calendar.
- The assistant can prepare related actions across tasks, notes and calendar.
- Review and approve a proposal before changes are saved. A chat message does not approve changes.
- Google Calendar is not connected by the Gmail integration.

**Fitness**
- Manually log meals, recipes, water, weight and workouts; these features do not require AI.
- Create meal plans and shopping lists, plus workout templates and training programs.
- Schedule workouts in Lumio's internal calendar and review history, goals and progress charts.
- Home can show Fitness widgets and rule-based insights; those insights do not make automatic LLM calls.

**Connected Gmail**
- Gmail is optional and requests read-only access.
- Search messages, open threads and ask Lumio to summarize or help with their content.
- Lumio cannot send, reply, create drafts, delete or change email.
- Email content is sent to the AI provider only when you request analysis. Gmail results are not saved to chat history.
- You can disconnect Gmail in Settings without affecting your Lumio account.

**Tips**
- Be specific and include dates, quantities or which email you mean.
- Review dates, values and actions in a proposal before approving it.
- Use global search to find Lumio pages and content.
- Change the theme and language in Settings.`,
}

export interface FaqItem {
  q: string
  a: string
}

export const faqItems: Record<Lang, FaqItem[]> = {
  pt: [
    {
      q: 'O que é o Lumio?',
      a: 'O Lumio é um workspace pessoal com IA que centraliza notas, documentos, emails, calendário e tarefas, com um assistente que responde com base no teu conteúdo.',
    },
    {
      q: 'Preciso de internet para usar?',
      a: 'Precisas de internet para o chat com IA (usa API do Groq). As notas, documentos e calendário ficam guardados localmente.',
    },
    {
      q: 'Que formatos de ficheiro são suportados?',
      a: 'PDF, DOCX, TXT e MD.',
    },
    {
      q: 'O Lumio guarda os meus dados onde?',
      a: 'Os dados são guardados no backend e na base de dados da instalação Lumio. Os pedidos de chat podem enviar o contexto necessário ao fornecedor de IA configurado. O Gmail é opcional e as respostas/resultados Gmail não ficam guardados no histórico.',
    },
    {
      q: 'Como funciona o assistente?',
      a: 'Ao fazer perguntas, o Lumio pesquisa o teu conteúdo indexado e usa-o para dar respostas contextualizadas.',
    },
    {
      q: 'O que é que o Lumio consegue fazer por mim?',
      a: 'Pode pesquisar informação autorizada, explicar dados e preparar propostas para tarefas, notas e eventos do calendário interno. Revês e aprovas cada alteração antes de ser guardada.',
    },
    {
      q: 'Como funciona a integração Gmail?',
      a: 'Liga-a opcionalmente em Definições → Aplicações conectadas. A permissão é só de leitura: o Lumio pesquisa e abre emails, mas não envia, responde, cria rascunhos, apaga nem altera mensagens. O texto só é enviado ao fornecedor de IA quando pedes uma análise; resultados Gmail não ficam guardados no histórico do chat.',
    },
    {
      q: 'O Lumio liga-se ao Google Calendar?',
      a: 'Não. O Lumio tem o seu próprio calendário. A integração Gmail só permite leitura de emails e não pede acesso a outros serviços Google.',
    },
    {
      q: 'O que posso fazer em Fitness?',
      a: 'Podes registar alimentação, receitas, água, peso e treinos, criar planos de refeições, listas de compras e programas de treino, agendar sessões e consultar histórico e gráficos. O registo e os cálculos principais funcionam sem IA.',
    },
    {
      q: 'As sugestões do dashboard usam IA?',
      a: 'Não. As sugestões são calculadas por regras a partir dos teus dados guardados. Só a ação explícita “Perguntar ao Lumio” abre o assistente.',
    },
    {
      q: 'Posso apagar documentos?',
      a: 'Sim, podes apagar documentos na secção Documentos. Ao apagar, são removidos também do índice.',
    },
    {
      q: 'As notas aparecem nas respostas do chat?',
      a: 'Sim. Notas e eventos criados são automaticamente sincronizados e indexados para o assistente poder usá-los.',
    },
    {
      q: 'Como altero o tema?',
      a: 'Usa o botão de sol/lua no cabeçalho para alternar entre modo claro e escuro.',
    },
    {
      q: 'O que acontece se não tiver API key?',
      a: 'O chat com IA não funciona sem LLM_API_KEY configurada no backend/.env, mas podes continuar a usar notas, documentos e calendário normalmente.',
    },
    {
      q: 'Como mudo o idioma?',
      a: 'Vai a Definições e escolhe o idioma na secção Aparência. O idioma aplica-se a toda a aplicação, incluindo o assistente.',
    },
  ],
  en: [
    {
      q: 'What is Lumio?',
      a: 'Lumio is a personal AI workspace that centralizes notes, documents, emails, calendar and tasks, with an assistant that answers based on your content.',
    },
    {
      q: 'Do I need internet to use it?',
      a: 'You need internet for the AI chat (it uses the Groq API). Notes, documents and calendar are stored locally.',
    },
    {
      q: 'Which file formats are supported?',
      a: 'PDF, DOCX, TXT and MD.',
    },
    {
      q: 'Where does Lumio store my data?',
      a: 'Data is stored by the Lumio backend and its database. Chat requests may send the necessary context to the configured AI provider. Gmail is optional, and Gmail results and summaries are not saved to chat history.',
    },
    {
      q: 'How does the assistant work?',
      a: 'When you ask questions, Lumio searches your indexed content and uses it to give contextualized answers.',
    },
    {
      q: 'Can I delete documents?',
      a: 'Yes, you can delete documents in the Documents section. Deleting them also removes them from the index.',
    },
    {
      q: 'Do notes show up in chat answers?',
      a: 'Yes. Notes and events you create are automatically synced and indexed so the assistant can use them.',
    },
    {
      q: 'How do I change the theme?',
      a: 'Use the sun/moon button in the header to switch between light and dark mode.',
    },
    {
      q: 'What happens if I have no API key?',
      a: 'The AI chat needs an AI provider configured for your account. You can still use notes, documents, calendar, tasks and Fitness without the assistant.',
    },
    {
      q: 'What can Lumio do for me?',
      a: 'It can search authorized information, explain data and prepare proposals for tasks, notes and events in Lumio’s internal calendar. You review and approve each change before it is saved.',
    },
    {
      q: 'How does the Gmail integration work?',
      a: 'Connect it optionally in Settings → Connected Apps. Permission is read-only: Lumio can search and open email, but cannot send, reply, create drafts, delete or change messages. Email text is sent to the AI provider only when you request analysis; Gmail results are not saved to chat history.',
    },
    {
      q: 'Does Lumio connect to Google Calendar?',
      a: 'No. Lumio has its own calendar. The Gmail integration only reads email and does not request access to other Google services.',
    },
    {
      q: 'What can I do in Fitness?',
      a: 'Log food, recipes, water, weight and workouts; create meal plans, shopping lists and training programs; schedule sessions; and review history and charts. Logging and core calculations work without AI.',
    },
    {
      q: 'Do Home dashboard suggestions use AI?',
      a: 'No. Suggestions are generated by rules from your saved data. Only an explicit “Ask Lumio” action opens the assistant.',
    },
    {
      q: 'How do I change the language?',
      a: 'Go to Settings and choose the language in the Appearance section. The language applies to the whole app, including the assistant.',
    },
  ],
}
