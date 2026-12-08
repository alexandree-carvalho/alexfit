const STORAGE_KEY = 'alexfit-data-v1';
const SUPABASE_URL = 'https://rnnzvntvdidquvraizdy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_nHxVxAWehevHOCGssMx99w_lN_M9JFI';
const cloudClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
let cloudSession = null;
let cloudStatus = 'Entre com seu e-mail para ativar a sincronização.';
let cloudTimer = null;
let pendingAuthEmail = sessionStorage.getItem('alexfit-pending-auth-email') || '';
let loginMethod = 'password';
let passwordRecoveryMode = false;
const dayNames = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo'
];
const defaultDays = [
  {
    name: 'Superior A',
    exercises: [
      [
        'Supino reto com halteres',
        '4',
        '8–10'
      ],
      [
        'Puxada frontal',
        '4',
        '8–12'
      ],
      [
        'Supino inclinado',
        '3',
        '10–12'
      ],
      [
        'Remada baixa',
        '3',
        '10–12'
      ],
      [
        'Elevação lateral',
        '3',
        '12–15'
      ],
      [
        'Tríceps na polia',
        '3',
        '10–12'
      ],
      [
        'Rosca direta',
        '3',
        '10–12'
      ]
    ]
  },
  {
    name: 'Inferior A',
    exercises: [
      [
        'Agachamento',
        '4',
        '6–10'
      ],
      [
        'Leg press',
        '3',
        '10–12'
      ],
      [
        'Cadeira extensora',
        '3',
        '10–12'
      ],
      [
        'Mesa flexora',
        '3',
        '10–12'
      ],
      [
        'Panturrilha',
        '4',
        '12–15'
      ]
    ]
  },
  {
    name: 'Descanso',
    exercises: []
  },
  {
    name: 'Superior B',
    exercises: [
      [
        'Remada articulada',
        '4',
        '8–12'
      ],
      [
        'Puxada aberta',
        '4',
        '8–12'
      ],
      [
        'Supino máquina',
        '3',
        '10–12'
      ],
      [
        'Crucifixo na máquina',
        '3',
        '10–12'
      ],
      [
        'Desenvolvimento com halteres',
        '3',
        '8–12'
      ],
      [
        'Rosca martelo',
        '3',
        '10–12'
      ],
      [
        'Tríceps francês',
        '3',
        '10–12'
      ]
    ]
  },
  {
    name: 'Inferior B',
    exercises: [
      [
        'Cadeira flexora',
        '3',
        '10–12'
      ],
      [
        'Stiff com halteres',
        '4',
        '8–12'
      ],
      [
        'Agachamento no Smith',
        '3',
        '8–12'
      ],
      [
        'Cadeira extensora',
        '3',
        '10–12'
      ],
      [
        'Mesa abdutora',
        '3',
        '12–15'
      ],
      [
        'Panturrilha',
        '4',
        '12–15'
      ]
    ]
  },
  {
    name: 'Corpo inteiro',
    exercises: [
      [
        'Supino máquina',
        '3',
        '8–12'
      ],
      [
        'Remada baixa',
        '3',
        '8–12'
      ],
      [
        'Leg press',
        '3',
        '10–12'
      ],
      [
        'Elevação lateral',
        '3',
        '12–15'
      ],
      [
        'Rosca direta',
        '3',
        '10–12'
      ],
      [
        'Tríceps na polia',
        '3',
        '10–12'
      ],
      [
        'Abdominal',
        '3',
        '12–20'
      ]
    ]
  },
  {
    name: 'Descanso',
    exercises: []
  }
];
function freshData() {
  return {
    days: defaultDays.map((day, index) => ({
      name: day.name,
      exercises: day.exercises.map((e, i) => ({
        id: `${index}-${i}`,
        name: e[0],
        sets: e[1],
        reps: e[2],
        load: '',
        notes: '',
        done: false
      }))
    })),
    dayDates: {},
    completion: {},
    meals: [],
    weights: [],
    measurements: [],
    photos: [],
    creatine: {},
    syncDeleted: {
      meals: [],
      weights: [],
      measurements: [],
      photos: [],
      exercises: [],
      completion: [],
      creatine: []
    }
  }
}
let state = loadData();
let page = 'inicio';
let selectedDay = (new Date().getDay() + 6) % 7;
let toastTimer;
let pendingMealPhoto = '';
let pendingDelete = null;
function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return freshData();
    const base = freshData();
    const oldDays = [
      'Superior A',
      'Inferior A',
      'Superior B',
      'Inferior B',
      'Livre',
      'Livre',
      'Livre'
    ];
    const isOldDefault = saved.days?.length === 7 && saved.days.every((day, index) => day.name === oldDays[index]);
    return {
      ...base,
      ...saved,
      days: saved.days?.length === 7 && !isOldDefault ? saved.days : base.days,
      meals: Array.isArray(saved.meals) ? saved.meals : [],
      weights: Array.isArray(saved.weights) ? saved.weights : [],
      measurements: Array.isArray(saved.measurements) ? saved.measurements : [],
      photos: Array.isArray(saved.photos) ? saved.photos : [],
      dayDates: saved.dayDates || {},
      completion: saved.completion || {},
      creatine: saved.creatine || {},
      syncDeleted: {
        ...base.syncDeleted,
        ...saved.syncDeleted
      }
    }
  } catch {
    return freshData()
  }
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    showToast('Armazenamento cheio. Apague fotos ou exporte um backup.')
  }
  scheduleCloudSync()
}
function scheduleCloudSync() {
  if (!cloudSession || !cloudClient) return;
  clearTimeout(cloudTimer);
  cloudStatus = 'Salvando na nuvem…';
  if (page === 'evolucao') render();
  cloudTimer = setTimeout(async () => {
    const userId = cloudSession?.user.id;
    if (!userId) return;
    try {
      const { data, error: readError } = await cloudClient.from('alexfit_data').select('data').eq('user_id', userId).maybeSingle();
      if (readError) throw readError;
      if (data?.data) {
        state = mergeCloudData(state, data.data);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
        } catch {
          showToast('Armazenamento cheio. Exporte um backup.')
        }
      }
      const { error } = await cloudClient.from('alexfit_data').upsert({
        user_id: userId,
        data: state,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
      if (error) throw error;
      cloudStatus = 'Sincronizado'
    } catch {
      cloudStatus = 'Falha ao sincronizar. As alterações continuam neste aparelho.'
    }
    if (page === 'evolucao') render()
  }, 800)
}
async function syncFromCloud() {
  if (!cloudClient || !cloudSession) return;
  cloudStatus = 'Buscando seus dados…';
  if (page === 'evolucao' || page === 'login') render();
  try {
    const { data, error } = await cloudClient.from('alexfit_data').select('data').eq('user_id', cloudSession.user.id).maybeSingle();
    if (error) throw error;
    if (data?.data) {
      state = mergeCloudData(state, data.data);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      } catch {
        showToast('Armazenamento cheio. Exporte um backup.')
      }
      const localText = JSON.stringify(state), cloudText = JSON.stringify(mergeCloudData(data.data, data.data));
      cloudStatus = localText === cloudText ? 'Sincronizado' : 'Mesclando seus registros…';
      if (localText !== cloudText) scheduleCloudSync()
    } else {
      cloudStatus = 'Enviando seus dados deste aparelho…';
      scheduleCloudSync()
    }
  } catch {
    cloudStatus = 'Falha ao buscar dados. Suas informações locais foram mantidas.'
  }
  if (page === 'evolucao' || page === 'login') render()
}
function initCloud() {
  if (!cloudClient) {
    cloudStatus = 'A sincronização precisa de internet.';
    return
  }
  cloudClient.auth.getSession().then(({ data }) => {
    cloudSession = data.session;
    if (cloudSession) syncFromCloud();
    if (page === 'evolucao' || page === 'login') render()
  });
  cloudClient.auth.onAuthStateChange((event, session) => {
    cloudSession = session;
    if (event === 'PASSWORD_RECOVERY') {
      passwordRecoveryMode = true;
      page = 'login';
      cloudStatus = 'Escolha uma nova senha.';
      render()
    }
    if (event === 'SIGNED_IN' && session) {
      pendingAuthEmail = '';
      if (!location.hash.includes('type=recovery')) passwordRecoveryMode = false;
      sessionStorage.removeItem('alexfit-pending-auth-email');
      if (page === 'login' || page === 'evolucao') render();
      syncFromCloud()
    }
    if (event === 'SIGNED_OUT') {
      cloudStatus = 'Sessão encerrada.';
      if (page === 'evolucao' || page === 'login') render()
    }
  })
}
function cloudMarkup() {
  if (!cloudClient) return '<div class="card subtle">A sincronização precisa de internet.</div>';
  if (cloudSession) return `<div class="card cloud-card"><div class="cloud-status">${escapeHtml(cloudStatus)}</div><div class="cloud-email">${escapeHtml(cloudSession.user.email || 'Conta conectada')}</div><button class="secondary-button full" data-action="cloud-signout">Sair da conta</button></div>`;
  return `<div class="card cloud-card"><div class="cloud-status">Entre para sincronizar seus registros entre aparelhos. Você também pode usar o app sem entrar.</div><button class="primary-button full" data-action="open-login">Entrar na conta</button></div>`
}function renderLogin() {
  let content;
  if (!cloudClient) content = '<div class="card subtle">A sincronização precisa de internet.</div>';
  else if (cloudSession) content = `<div class="card cloud-card"><div class="cloud-status">${escapeHtml(cloudStatus)}</div><div class="cloud-email">${escapeHtml(cloudSession.user.email || 'Conta conectada')}</div><button class="secondary-button full" data-action="cloud-signout">Sair da conta</button></div>`;
  else if (passwordRecoveryMode) content = `<form class="card cloud-card login-form" id="password-recovery-form"><label class="form-label" for="new-password">Nova senha</label><input class="input" id="new-password" type="password" autocomplete="new-password" minlength="8" placeholder="Pelo menos 8 caracteres" required><button class="primary-button full" type="submit">Salvar nova senha</button><div class="cloud-status" role="status">${escapeHtml(cloudStatus)}</div></form>`;
  else if (loginMethod === 'code' && pendingAuthEmail) content = `<form class="card cloud-card login-form" id="otp-form"><label class="form-label" for="login-code">Código de 8 dígitos — enviado para ${escapeHtml(pendingAuthEmail)}</label><input class="input otp-input" id="login-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" placeholder="00000000" maxlength="8" required><button class="primary-button full" type="submit">Confirmar código</button><button class="text-link" type="button" data-action="resend-login-code">Enviar código novamente</button><button class="text-link" type="button" data-action="change-login-email">Usar outro e-mail</button><div class="cloud-status" role="status">${escapeHtml(cloudStatus)}</div></form>`;
  else if (loginMethod === 'code') content = `<form class="card cloud-card login-form" id="cloud-form"><label class="form-label" for="cloud-email">Seu e-mail</label><input class="input" id="cloud-email" type="email" placeholder="voce@email.com" autocomplete="email" required><button class="primary-button full" type="submit">Enviar código</button><div class="cloud-status" role="status">${escapeHtml(cloudStatus)}</div><p class="subtle">Digite no app o código enviado por e-mail.</p><button class="text-link" type="button" data-action="use-password-login">Entrar com senha</button></form>`;
  else content = `<form class="card cloud-card login-form" id="password-login-form"><label class="form-label" for="login-email">Seu e-mail</label><input class="input" id="login-email" type="email" placeholder="voce@email.com" autocomplete="email" required><label class="form-label" for="login-password">Senha</label><input class="input" id="login-password" type="password" autocomplete="current-password" required><button class="primary-button full" type="submit">Entrar</button><button class="text-link" type="button" data-action="forgot-password">Esqueci minha senha</button><button class="text-link" type="button" data-action="use-code-login">Entrar com código por e-mail</button><div class="cloud-status" role="status">${escapeHtml(cloudStatus)}</div></form>`;
  return `<section class="login-screen"><button class="login-back" data-action="login-back">‹ Voltar</button><div class="eyebrow">SUA CONTA ALEXFIT</div><h1 class="page-title">Entre para sincronizar</h1><p class="subtitle">Use o mesmo e-mail nos seus aparelhos para acessar seus registros.</p>${content}</section>`
}async function requestLoginCode(email) {
  if (!email || !cloudClient) return;
  pendingAuthEmail = email;
  sessionStorage.setItem('alexfit-pending-auth-email', email);
  cloudStatus = 'Enviando código…';
  render();
  const { error } = await cloudClient.auth.signInWithOtp({ email });
  if (error) {
    cloudStatus = error.code === 'over_email_send_rate_limit' ? 'Limite de e-mails grátis atingido. Aguarde antes de tentar novamente.' : `Falha ao enviar: ${error.message || 'tente novamente mais tarde.'}`;
    pendingAuthEmail = '';
    sessionStorage.removeItem('alexfit-pending-auth-email');
  } else cloudStatus = `Código enviado para ${email}. Confira também a pasta de spam.`;
  if (page === 'evolucao' || page === 'login') render()
}
function mergeCloudData(local, remote) {
  const base = freshData(), localData = {
    ...base,
    ...(local || {})
  }, remoteData = {
    ...base,
    ...(remote || {})
  }, syncDeleted = { ...base.syncDeleted };
  for (const key of Object.keys(syncDeleted)) syncDeleted[key] = [...new Set([
    ...(Array.isArray(remoteData.syncDeleted?.[key]) ? remoteData.syncDeleted[key] : []),
    ...(Array.isArray(localData.syncDeleted?.[key]) ? localData.syncDeleted[key] : [])
  ])];
  const mergeList = (name, deleted = []) => {
    const items = new Map();
    for (const item of Array.isArray(remoteData[name]) ? remoteData[name] : []) items.set(item.id || JSON.stringify(item), item);
    for (const item of Array.isArray(localData[name]) ? localData[name] : []) items.set(item.id || JSON.stringify(item), item);
    return [...items.values()].filter(item => !deleted.includes(item.id))
  };
  const completion = {
    ...(remoteData.completion || {}),
    ...(localData.completion || {})
  }, creatine = {
    ...(remoteData.creatine || {}),
    ...(localData.creatine || {})
  };
  for (const key of syncDeleted.completion) delete completion[key];
  for (const key of syncDeleted.creatine) delete creatine[key];
  const days = base.days.map((defaultDay, index) => {
    const cloudDay = remoteData.days?.[index] || defaultDay, deviceDay = localData.days?.[index] || defaultDay, deleted = syncDeleted.exercises.filter(key => key.startsWith(`${index}:`)).map(key => key.slice(key.indexOf(':') + 1)), defaults = new Map(defaultDay.exercises.map(exercise => [
      exercise.id,
      exercise
    ])), items = new Map();
    for (const exercise of cloudDay.exercises || []) items.set(exercise.id, exercise);
    for (const exercise of deviceDay.exercises || []) {
      const defaultExercise = defaults.get(exercise.id), isUnchanged = defaultExercise && JSON.stringify(exercise) === JSON.stringify(defaultExercise);
      if (!isUnchanged || !items.has(exercise.id)) items.set(exercise.id, exercise)
    }
    return {
      ...cloudDay,
      ...deviceDay,
      name: deviceDay.name === defaultDay.name ? cloudDay.name : deviceDay.name,
      exercises: [...items.values()].filter(exercise => !deleted.includes(exercise.id))
    }
  });
  return {
    ...remoteData,
    ...localData,
    days,
    meals: mergeList('meals', syncDeleted.meals),
    weights: mergeList('weights', syncDeleted.weights),
    measurements: mergeList('measurements', syncDeleted.measurements),
    photos: mergeList('photos', syncDeleted.photos),
    completion,
    creatine,
    dayDates: {
      ...(remoteData.dayDates || {}),
      ...(localData.dayDates || {})
    },
    syncDeleted
  }
}
function markDeleted(type, id) {
  const list = state.syncDeleted[type] || (state.syncDeleted[type] = []);
  if (!list.includes(id)) list.push(id)
}
function clearDeleted(type, id) {
  state.syncDeleted[type] = (state.syncDeleted[type] || []).filter(item => item !== id)
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]))
}
function localDate(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, '0'), d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`
}
function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d)
}
function fmtDate(date, options = {
  day: 'numeric',
  month: 'long'
}) {
  return new Intl.DateTimeFormat('pt-BR', options).format(date)
}
function currentDateLabel() {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(new Date())
}
function finishedToday() {
  return Boolean(state.completion[localDate()])
}
function allDone(day) {
  return day.exercises.length > 0 && day.exercises.every(e => e.done)
}
function monthName(year, month) {
  return new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(new Date(year, month, 1)).replace('.', '')
}
function renderCalendar() {
  const year = new Date().getFullYear();
  const first = new Date(year, 0, 1);
  const last = new Date(year, 11, 31);
  const offset = (first.getDay() + 6) % 7;
  const total = Math.ceil((offset + ((last - first) / 86400000 + 1)) / 7) * 7;
  let cells = '';
  for (let i = 0;i < total;i++) {
    const d = new Date(year, 0, 1 - offset + i);
    if (d.getFullYear() !== year) {
      cells += '<div class="day-cell blank"></div>';
      continue
    }
    const key = localDate(d);
    const cls = [
      'day-cell',
      state.completion[key] ? 'trained' : '',
      key === localDate() ? 'today' : ''
    ].filter(Boolean).join(' ');
    cells += `<div class="${cls}" title="${fmtDate(d, {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })}${state.completion[key] ? ' · treino concluído' : ''}"></div>`
  }
  const months = Array.from({ length: 12 }, (_, i) => `<span>${monthName(year, i)}</span>`).join('');
  const count = Object.keys(state.completion).filter(k => k.startsWith(`${year}-`)).length;
  return `<div class="card calendar-card"><div class="calendar-top"><div class="year">${year}</div><div class="year-count"><strong>${count}</strong> ${count === 1 ? 'treino' : 'treinos'} no ano</div></div><div class="calendar-scroll"><div class="month-labels">${months}</div><div class="heatmap">${cells}</div></div><div class="calendar-legend"><span>Sem treino</span><i class="legend-swatch"></i><i class="legend-swatch on"></i><span>Treinou</span></div></div>`
}
function renderHome() {
  const day = state.days[selectedDay];
  const todayDone = finishedToday();
  const trained = Object.keys(state.completion).length;
  const lastWeight = state.weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const tookCreatine = Boolean(state.creatine[localDate()]);
  return `<div class="hero"><div class="hero-date">${escapeHtml(currentDateLabel())}</div><h1>Sua consistência.<br><span>Seu ritmo.</span></h1></div><section class="section"><div class="section-head"><h2 class="section-title">Seu ano em movimento</h2></div>${renderCalendar()}</section><section class="section"><div class="section-head"><h2 class="section-title">Resumo</h2></div><div class="stats-row"><div class="stat-card"><div class="stat-label">Treinos registrados</div><div class="stat-value">${trained}<span class="stat-unit"> dias</span></div></div><div class="stat-card"><div class="stat-label">Último peso</div><div class="stat-value">${lastWeight ? `${escapeHtml(lastWeight.value)}<span class="stat-unit"> kg</span>` : '—'}</div></div></div></section><section class="section"><div class="section-head"><h2 class="section-title">${todayDone ? 'Treino de hoje' : 'Próximo treino'}</h2><button class="text-link" data-action="navigate" data-page="treinos">Ver treinos</button></div><div class="card today-card"><div class="today-copy"><h3>${todayDone ? 'Treino concluído ✓' : escapeHtml(dayNames[selectedDay] + ' · ' + day.name)}</h3><p>${todayDone ? 'Um passo de cada vez. Bom trabalho.' : day.exercises.length ? `${day.exercises.length} exercícios na sua lista` : 'Dia livre — aproveite para descansar'}</p></div></div></section><section class="section"><div class="section-head"><h2 class="section-title">Creatina de hoje</h2></div><button class="card creatine-card ${tookCreatine ? 'checked' : ''}" data-action="toggle-creatine"><span>Creatina</span><span class="creatine-status">${tookCreatine ? '✓ Tomada' : 'Marcar como tomada'}</span></button></section>`
}
function renderWorkouts() {
  const days = state.days;
  const day = days[selectedDay];
  if (state.dayDates[selectedDay] !== localDate()) {
    day.exercises.forEach(exercise => exercise.done = false);
    state.dayDates[selectedDay] = localDate();
    save()
  }
  const completed = day.exercises.filter(e => e.done).length;
  const dayCompleted = Boolean(state.completion[localDate()]);
  const exercises = day.exercises.length ? day.exercises.map((exercise, i) => `<article class="exercise-card ${exercise.done ? 'done' : ''}"><div class="exercise-top"><input class="exercise-check" type="checkbox" aria-label="Concluir ${escapeHtml(exercise.name)}" data-action="exercise-done" data-index="${i}" ${exercise.done ? 'checked' : ''}><div class="exercise-name">${escapeHtml(exercise.name)}</div><button class="delete-button" data-action="remove-exercise" data-index="${i}" aria-label="Remover exercício">⋯</button></div><div class="exercise-fields"><div class="field"><label>Carga · kg</label><input inputmode="decimal" placeholder="—" value="${escapeHtml(exercise.load)}" data-field="load" data-index="${i}"></div><div class="field"><label>Séries</label><input inputmode="numeric" value="${escapeHtml(exercise.sets)}" data-field="sets" data-index="${i}"></div><div class="field"><label>Repetições</label><input value="${escapeHtml(exercise.reps)}" data-field="reps" data-index="${i}"></div></div><div class="exercise-note"><input placeholder="Observações (opcional)" value="${escapeHtml(exercise.notes)}" data-field="notes" data-index="${i}"></div></article>`).join('') : '<div class="card empty">Dia livre. Você pode adicionar exercícios quando quiser.</div>';
  return `<div class="eyebrow">ALEXFIT · TREINOS</div><h1 class="page-title">Seu treino</h1><p class="subtitle">Anote suas cargas e marque cada exercício.</p><div class="tabs">${days.map((d, i) => `<button class="tab ${i === selectedDay ? 'active' : ''}" data-action="select-day" data-day="${i}">${dayNames[i].slice(0, 3)} · ${escapeHtml(d.name)}</button>`).join('')}</div><div class="day-summary"><span>${escapeHtml(dayNames[selectedDay])} · ${escapeHtml(day.name)}</span><span>${completed}/${day.exercises.length} concluídos</span></div><div class="exercise-list">${exercises}</div><div class="day-actions"><button class="secondary-button" data-action="add-exercise">＋ Exercício</button><button class="${allDone(day) || dayCompleted ? 'secondary-button' : 'primary-button'}" data-action="finish-day" ${dayCompleted ? 'disabled' : ''}>${dayCompleted || allDone(day) ? 'Treino concluído ✓' : 'Concluir treino'}</button></div>`
}
function renderFood() {
  const meals = state.meals.slice().sort((a, b) => b.created.localeCompare(a.created));
  return `<div class="eyebrow">ALEXFIT · ALIMENTAÇÃO</div><h1 class="page-title">O que você comeu?</h1><p class="subtitle">Um registro simples, sem contar calorias.</p><form class="card form-card" id="meal-form"><div class="form-group"><label class="form-label" for="meal-text">Refeição ou alimento</label><textarea class="textarea" id="meal-text" placeholder="Ex.: almoço na escola — arroz, feijão e frango" required></textarea></div><div class="form-group"><label class="form-label" for="meal-type">Momento</label><select class="input" id="meal-type"><option>Café da manhã</option><option>Lanche</option><option>Almoço</option><option>Lanche da tarde</option><option>Jantar</option><option>Outro</option></select></div><label class="photo-pick">＋ Adicionar foto<input type="file" id="meal-photo" accept="image/*" hidden></label><div id="meal-photo-preview">${pendingMealPhoto ? `<img src="${pendingMealPhoto}" alt="Prévia da foto da refeição">` : ''}</div><button class="primary-button full" type="submit">Salvar refeição</button></form><section class="section"><div class="section-head"><h2 class="section-title">Seus registros</h2><span class="year-count">${meals.length}</span></div>${meals.length ? `<div class="meal-list">${meals.map(m => `<article class="meal-card"><div class="meal-top"><span class="meal-type">${escapeHtml(m.type)}</span><div><span class="meal-time">${escapeHtml(fmtDate(dateFromKey(m.date), {
    day: 'numeric',
    month: 'short'
  }))} · ${escapeHtml(m.time)}</span></div></div><div class="meal-text">${escapeHtml(m.text)}</div>${m.photo ? `<img class="meal-photo" src="${m.photo}" alt="Foto da refeição"><div class="meal-photo-actions"><button class="photo-delete-button" data-action="delete-meal-photo" data-id="${m.id}">Apagar foto</button></div>` : ''}<div class="meal-delete-actions"><button class="meal-delete-button" data-action="delete-meal" data-id="${m.id}">Apagar refeição</button></div></article>`).join('')}</div>` : '<div class="card empty">Suas refeições registradas aparecem aqui.</div>'}</section>`
}
function renderProgress() {
  const weights = state.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const latest = weights[weights.length - 1];
  const profile = state.profile;
  const profileMarkup = profile ? `<section class="card" style="margin:12px 0"><div class="entry-main">Seu objetivo</div><div class="entry-sub">${escapeHtml(profile.goal || '—')} · ${escapeHtml(profile.age || '—')} anos · ${escapeHtml(profile.height || '—')} cm · ${escapeHtml(profile.trainingDays || '—')} dias/semana · ${escapeHtml(profile.sessionMinutes || '—')} min por treino</div>${profile.reference ? `<div class="entry-sub">Referência estética: ${escapeHtml(profile.reference)}</div>` : ''}</section>` : '
  const photoMarkup = state.photos.slice().sort((a, b) => b.date.localeCompare(a.date)).map(p => `<article class="entry-card"><img class="entry-photo" src="${p.data}" alt="Foto de evolução"><div style="flex:1"><div class="entry-main">Foto de evolução</div><div class="entry-sub">${fmtDate(dateFromKey(p.date), {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })}${p.note ? ' · ' + escapeHtml(p.note) : ''}</div></div><button class="delete-button" data-action="delete-photo" data-id="${p.id}" aria-label="Apagar foto">×</button></article>`).join('');
  const measures = state.measurements.slice().sort((a, b) => b.date.localeCompare(a.date)).map(m => `<article class="entry-card"><div><div class="entry-main">${escapeHtml(m.label)} · ${escapeHtml(m.value)} cm</div><div class="entry-sub">${fmtDate(dateFromKey(m.date), {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })}</div></div><button class="delete-button" data-action="delete-measurement" data-id="${m.id}" aria-label="Apagar medida">×</button></article>`).join('');
  return `<div class="eyebrow">ALEXFIT · EVOLUÇÃO</div><h1 class="page-title">Seu progresso</h1><p class="subtitle">Pequenos registros mostram o caminho.</p>${profileMarkup}<button class="secondary-button backup-entry" data-action="open-backup">Backup e restauração</button>${cloudMarkup()}<form class="card form-card" id="weight-form"><div class="form-group"><label class="form-label" for="weight-value">Registrar peso · kg</label><div class="form-row"><input class="input" id="weight-value" type="number" inputmode="decimal" min="20" max="300" step="0.1" placeholder="Ex.: 72,5" required><input class="input" id="weight-date" type="date" value="${localDate()}" max="${localDate()}" required></div></div><button class="primary-button full" type="submit">Salvar peso</button></form><section class="section"><div class="section-head"><h2 class="section-title">Peso corporal</h2></div>${latest ? `<div class="card"><div class="weight-highlight"><div><div class="stat-label">Registro mais recente</div><div class="weight-big">${escapeHtml(latest.value)} <small>kg</small></div></div><div class="weight-date">${fmtDate(dateFromKey(latest.date), {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })}</div></div>${weights.length > 1 ? `<div class="progress-bars">${weights.slice(-12).map(w => {
    const values = weights.slice(-12).map(x => Number(x.value)), min = Math.min(...values), max = Math.max(...values), height = max === min ? 60 : 18 + (Number(w.value) - min) / (max - min) * 70;
    return `<div class="progress-bar-group"><div class="progress-bar" style="height:${height}%" title="${escapeHtml(w.value)} kg"></div><span class="progress-month">${fmtDate(dateFromKey(w.date), { month: 'short' }).replace('.', '')}</span></div>`
  }).join('')}</div>` : ''}</div>` : '<div class="card empty">Registre um peso para começar seu histórico.</div>'}${weights.length ? `<div class="entry-list" style="margin-top:9px">${weights.slice().reverse().map(w => `<article class="entry-card"><div><div class="entry-main">${escapeHtml(w.value)} kg</div><div class="entry-sub">${fmtDate(dateFromKey(w.date), {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })}</div></div><button class="delete-button" data-action="delete-weight" data-id="${w.id}" aria-label="Apagar peso">×</button></article>`).join('')}</div>` : ''}</section><section class="section"><div class="section-head"><h2 class="section-title">Medidas corporais</h2></div><form class="card form-card" id="measure-form"><div class="form-row"><select class="input" id="measure-label"><option>Braço</option><option>Antebraço</option><option>Coxa</option><option>Panturrilha</option><option>Cintura</option><option>Peitoral</option><option>Altura</option></select><input class="input" id="measure-value" type="number" inputmode="decimal" min="10" max="250" step="0.1" placeholder="cm" required></div><button class="secondary-button full" type="submit" style="margin-top:10px">Adicionar medida</button></form>${measures.length ? `<div class="entry-list">${measures}</div>` : '<p class="subtle">Opcional — acompanhe as medidas que fizer sentido para você.</p>'}</section><section class="section"><div class="section-head"><h2 class="section-title">Fotos de evolução</h2></div><label class="secondary-button" style="display:block;text-align:center;cursor:pointer">＋ Adicionar foto<input type="file" id="photo-file" accept="image/*" hidden></label><p class="subtle">${cloudSession ? 'Fotos comprimidas e sincronizadas com sua conta.' : 'Fotos comprimidas ficam neste aparelho; entre na conta para sincronizar.'}</p>${photoMarkup ? `<div class="entry-list">${photoMarkup}</div>` : ''}</section>`
}
function render() {
  document.body.classList.toggle('login-page', page === 'login');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  const target = document.getElementById('view');
  target.innerHTML = page === 'login' ? renderLogin() : page === 'inicio' ? renderHome() : page === 'treinos' ? renderWorkouts() : page === 'alimentacao' ? renderFood() : renderProgress();
  target.scrollTop = 0
}
function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200)
}
function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', .78))
      };
      image.src = reader.result
    };
    reader.readAsDataURL(file)
  })
}
function openModal(title, content) {
  const old = document.querySelector('.modal-backdrop');
  if (old) old.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<section class="modal" role="dialog" aria-modal="true"><div class="modal-header"><h2>${title}</h2><button class="close-modal" data-action="close-modal" aria-label="Fechar">×</button></div>${content}</section>`;
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) backdrop.remove()
  });
  document.body.append(backdrop)
}
function requestDelete(action, id) {
  pendingDelete = {
    action,
    id
  };
  const message = action === 'delete-meal-photo' ? 'A foto será removida. O registro da refeição continuará salvo.' : 'Esse registro será removido do aparelho e atualizado na nuvem quando sincronizar. Deseja continuar?';
  openModal('Apagar registro?', `<p class="modal-copy">${message}</p><div class="confirm-actions"><button class="secondary-button" data-action="cancel-delete">Cancelar</button><button class="danger-button" data-action="confirm-delete">Apagar</button></div>`)
}
function openBackup() {
  openModal('Backup dos seus dados', `<p class="modal-copy">Seus registros ficam guardados neste aparelho. Exporte uma cópia para transferir ou guardar com segurança.</p><div class="backup-options"><button class="primary-button full" data-action="export-backup">Exportar backup</button><button class="secondary-button full" data-action="import-backup">Importar backup</button><p class="subtle">Importar um backup substitui os dados atuais deste aparelho.</p></div>`)
}
function exportBackup() {
  const blob = new Blob([JSON.stringify({
    app: 'ALEXFIT',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state
  }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alexfit-backup-${localDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  document.querySelector('.modal-backdrop')?.remove();
  showToast('Backup exportado')
}
function recordCompletedDay() {
  const day = state.days[selectedDay], key = localDate();
  clearDeleted('completion', key);
  state.completion[key] = {
    day: selectedDay,
    name: day.name
  };
  save();
  render();
  showToast('Treino registrado no calendário')
}
function completeDay() {
  const day = state.days[selectedDay];
  if (!day.exercises.length) {
    showToast('Adicione um exercício antes de concluir');
    return
  }
  if (state.completion[localDate()]) {
    showToast('Treino já registrado hoje');
    return
  }
  if (!allDone(day)) {
    const done = day.exercises.filter(exercise => exercise.done).length;
    openModal('Concluir treino?', `<p class="modal-copy">Você marcou ${done} de ${day.exercises.length} exercícios. Quer registrar o treino assim mesmo?</p><div class="confirm-actions"><button class="secondary-button" data-action="cancel-delete">Voltar</button><button class="primary-button" data-action="confirm-partial-workout">Concluir assim mesmo</button></div>`);
    return
  }
  recordCompletedDay()
}
document.querySelector('.bottom-nav').addEventListener('click', e => {
  const b = e.target.closest('[data-page]');
  if (b) {
    page = b.dataset.page;
    render();
    window.scrollTo(0, 0)
  }
});
document.getElementById('view').addEventListener('input', e => {
  const field = e.target.dataset.field;
  if (field) {
    const ex = state.days[selectedDay].exercises[Number(e.target.dataset.index)];
    ex[field] = e.target.value;
    save()
  }
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-action="exercise-done"]')) {
    const index = Number(e.target.dataset.index);
    state.days[selectedDay].exercises[index].done = e.target.checked;
    if (!e.target.checked) {
      delete state.completion[localDate()];
      markDeleted('completion', localDate())
    } else if (allDone(state.days[selectedDay])) {
      clearDeleted('completion', localDate());
      state.completion[localDate()] = {
        day: selectedDay,
        name: state.days[selectedDay].name
      }
    }
    save();
    render()
  }
  if (e.target.id === 'measure-label') document.getElementById('measure-value').min = e.target.value === 'Altura' ? '50' : '10';
  if (e.target.id === 'meal-photo' && e.target.files[0]) {
    compressPhoto(e.target.files[0]).then(image => {
      pendingMealPhoto = image;
      document.getElementById('meal-photo-preview').innerHTML = `<img src="${image}" alt="Prévia da foto da refeição">`
    }).catch(() => showToast('Não foi possível carregar a foto'))
  }
  if (e.target.id === 'photo-file' && e.target.files[0]) compressPhoto(e.target.files[0]).then(image => {
    state.photos.push({
      id: newId(),
      date: localDate(),
      data: image,
      note: ''
    });
    save();
    render();
    showToast('Foto comprimida e salva')
  }).catch(() => showToast('Não foi possível carregar a foto'));
  if (e.target.id === 'restore-file' && e.target.files[0]) {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const incoming = parsed.data || parsed;
        if (!incoming.days || !incoming.completion || !incoming.meals) throw new Error();
        state = {
          ...freshData(),
          ...incoming
        };
        save();
        page = 'inicio';
        render();
        showToast('Backup restaurado')
      } catch {
        showToast('Não foi possível ler esse backup')
      }
      e.target.value = ''
    };
    reader.readAsText(file)
  }
});
document.getElementById('view').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'password-login-form') {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    cloudStatus = 'Entrando…';
    render();
    cloudClient.auth.signInWithPassword({ email, password }).then(({ error }) => {
      cloudStatus = error ? 'E-mail ou senha incorretos.' : 'Acesso confirmado.';
      if (page === 'evolucao' || page === 'login') render()
    });
    return
  }
  if (e.target.id === 'password-recovery-form') {
    const password = document.getElementById('new-password').value;
    cloudStatus = 'Salvando senha…';
    render();
    cloudClient.auth.updateUser({ password }).then(({ error }) => {
      if (error) cloudStatus = `Não foi possível salvar a senha: ${error.message || 'tente novamente.'}`;
      else {
        passwordRecoveryMode = false;
        cloudStatus = 'Senha atualizada. Você já pode entrar com e-mail e senha.'
      }
      if (page === 'evolucao' || page === 'login') render()
    });
    return
  }
  if (e.target.id === 'cloud-form') {
    requestLoginCode(document.getElementById('cloud-email').value.trim());
    return
  }
  if (e.target.id === 'otp-form') {
    const token = document.getElementById('login-code').value.trim();
    cloudStatus = 'Confirmando código…';
    render();
    cloudClient.auth.verifyOtp({ email: pendingAuthEmail, token, type: 'email' }).then(({ error }) => {
      cloudStatus = error ? 'Código inválido ou expirado. Confira o e-mail ou peça outro código.' : 'Acesso confirmado.';
      if (page === 'evolucao' || page === 'login') render()
    });
    return
  }
  if (e.target.id === 'cloud-form') {
    const email = document.getElementById('cloud-email').value.trim();
    cloudStatus = 'Enviando o link…';
    render();
    cloudClient.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.href.split('#')[0] }
    }).then(({ error }) => {
      cloudStatus = error?.code === 'over_email_send_rate_limit' ? 'Limite de e-mails grátis atingido. Aguarde cerca de uma hora antes de tentar novamente.' : error ? `Falha ao enviar: ${error.message || 'tente novamente mais tarde.'}` : 'Link enviado. Abra seu e-mail neste aparelho para entrar.';
      if (page === 'evolucao' || page === 'login') render()
    })
  }
  if (e.target.id === 'meal-form') {
    const text = document.getElementById('meal-text').value.trim();
    if (!text) return;
    state.meals.push({
      id: newId(),
      date: localDate(),
      time: new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date()),
      type: document.getElementById('meal-type').value,
      text,
      photo: pendingMealPhoto,
      created: new Date().toISOString()
    });
    pendingMealPhoto = '';
    save();
    render();
    showToast('Refeição salva')
  }
  if (e.target.id === 'weight-form') {
    const raw = document.getElementById('weight-value').value.replace(',', '.');
    const value = Number(raw);
    const date = document.getElementById('weight-date').value;
    if (!Number.isFinite(value) || value < 20 || value > 300) {
      showToast('Use um peso entre 20 e 300 kg');
      return
    }
    if (!date || date > localDate()) {
      showToast('A data do peso não pode ser futura');
      return
    }
    state.weights.push({
      id: newId(),
      value: String(value),
      date
    });
    save();
    render();
    showToast('Peso registrado')
  }
  if (e.target.id === 'measure-form') {
    const label = document.getElementById('measure-label').value.trim();
    const value = Number(document.getElementById('measure-value').value.replace(',', '.'));
    const min = label === 'Altura' ? 50 : 10;
    if (!Number.isFinite(value) || value < min || value > 250) {
      showToast(label === 'Altura' ? 'Use uma altura entre 50 e 250 cm' : 'Use uma medida entre 10 e 250 cm');
      return
    }
    state.measurements.push({
      id: newId(),
      label,
      value: String(value),
      date: localDate()
    });
    save();
    render();
    showToast('Medida registrada')
  }
});
document.addEventListener('click', e => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'navigate') {
    page = target.dataset.page;
    render();
    window.scrollTo(0, 0)
  }
  if (action === 'open-login') {
    page = 'login';
    render();
    window.scrollTo(0, 0)
  }
  if (action === 'login-back') {
    page = 'evolucao';
    render();
    window.scrollTo(0, 0)
  }
  if (action === 'resend-login-code') {
    const email = pendingAuthEmail;
    if (email) {
      cloudStatus = 'Enviando código…';
      render();
      cloudClient.auth.signInWithOtp({ email }).then(({ error }) => {
        cloudStatus = error ? 'Não foi possível reenviar o código. Aguarde e tente novamente.' : `Código reenviado para ${email}.`;
        if (page === 'evolucao' || page === 'login') render()
      })
    }
  }
  if (action === 'change-login-email') {
    pendingAuthEmail = '';
    sessionStorage.removeItem('alexfit-pending-auth-email');
    cloudStatus = 'Entre com seu e-mail para ativar a sincronização.';
    render()
  }
  if (action === 'use-code-login') {
    loginMethod = 'code';
    cloudStatus = 'Entre com seu e-mail para receber o código.';
    render()
  }
  if (action === 'use-password-login') {
    loginMethod = 'password';
    cloudStatus = 'Entre com seu e-mail e senha.';
    render()
  }
  if (action === 'forgot-password') {
    const email = document.getElementById('login-email')?.value.trim();
    if (!email) {
      cloudStatus = 'Digite seu e-mail primeiro.';
      render();
      return
    }
    cloudStatus = 'Enviando instruções para redefinir a senha…';
    render();
    cloudClient.auth.resetPasswordForEmail(email, {
      redirectTo: location.href.split('#')[0]
    }).then(({ error }) => {
      cloudStatus = error ? `Falha ao enviar: ${error.message || 'tente novamente.'}` : 'Se esse e-mail tiver uma conta, enviaremos as instruções de recuperação.';
      if (page === 'evolucao' || page === 'login') render()
    })
  }
  if (action === 'select-day') {
    selectedDay = Number(target.dataset.day);
    render()
  }
  if (action === 'finish-day') completeDay();
  if (action === 'confirm-partial-workout') {
    document.querySelector('.modal-backdrop')?.remove();
    recordCompletedDay()
  }
  if (action === 'add-exercise') {
    const name = prompt('Nome do exercício');
    if (name?.trim()) {
      state.days[selectedDay].exercises.push({
        id: newId(),
        name: name.trim(),
        sets: '3',
        reps: '8–12',
        load: '',
        notes: '',
        done: false
      });
      save();
      render()
    }
  }
  if (action === 'remove-exercise') {
    requestDelete(action, target.dataset.index)
  }
  if (action === 'delete-meal' || action === 'delete-weight' || action === 'delete-measurement' || action === 'delete-photo' || action === 'delete-meal-photo') {
    requestDelete(action, target.dataset.id)
  }
  if (action === 'cancel-delete' || action === 'close-modal') {
    pendingDelete = null;
    document.querySelector('.modal-backdrop')?.remove()
  }
  if (action === 'confirm-delete' && pendingDelete) {
    const { action: deleting, id } = pendingDelete;
    if (deleting === 'remove-exercise') {
      const i = Number(id), exercise = state.days[selectedDay].exercises[i];
      if (exercise) markDeleted('exercises', `${selectedDay}:${exercise.id}`);
      state.days[selectedDay].exercises.splice(i, 1);
      if (state.days[selectedDay].exercises.length === 0) {
        delete state.completion[localDate()];
        markDeleted('completion', localDate())
      }
    } else if (deleting === 'delete-meal-photo') {
      const meal = state.meals.find(item => item.id === id);
      if (meal) meal.photo = ''
    } else {
      const key = {
        'delete-meal': 'meals',
        'delete-weight': 'weights',
        'delete-measurement': 'measurements',
        'delete-photo': 'photos'
      }[deleting];
      if (key) {
        markDeleted(key, id);
        state[key] = state[key].filter(item => item.id !== id)
      }
    }
    pendingDelete = null;
    document.querySelector('.modal-backdrop')?.remove();
    save();
    render();
    showToast('Registro apagado')
  }
  if (action === 'cloud-signout') {
    cloudClient.auth.signOut()
  }
  if (action === 'toggle-creatine') {
    const key = localDate();
    if (state.creatine[key]) {
      delete state.creatine[key];
      markDeleted('creatine', key)
    } else {
      clearDeleted('creatine', key);
      state.creatine[key] = true
    }
    save();
    render()
  }
  if (action === 'open-backup') openBackup();
  if (action === 'export-backup') exportBackup();
  if (action === 'import-backup') {
    document.querySelector('.modal-backdrop')?.remove();
    document.getElementById('restore-file').click()
  }
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (window.alexfitWorkerReloading) return;
    window.alexfitWorkerReloading = true;
    location.reload()
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => registration.update()).catch(() => {
  })
}
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => {
  if (e.touches.length > 1) e.preventDefault()
}, { passive: false });
render();
initCloud();
window.addEventListener('online', () => {
  if (cloudSession) syncFromCloud()
});
