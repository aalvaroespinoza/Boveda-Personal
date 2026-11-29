/* Connect the published Bóveda Personal screen to the vault. Browser storage holds drafts only. */
'use strict';

const byId = id => document.getElementById(id);
const zone = 'America/Argentina/Buenos_Aires';
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
});
const TODAY_DATE = dayFormat.format(new Date());
const TOMORROW_DATE = dayFormat.format(new Date(Date.parse(TODAY_DATE + 'T15:00:00Z') + 86400000));
const draftKey = 'boveda-workspace-drafts-v1';
const drafts = readDrafts();
const STATE = {
  activeView: 'inicio', agendaSelectedDate: TODAY_DATE, quickFinanceType: 'gasto',
  financeFilter: 'all', selectedNoteId: '', selectedExplorerId: '', selectedProjectId: '',
  estudioMode: 'write', cyberTab: 'cursos', scratchpad: drafts.scratchpad || '',
  tasks: [], events: [], movements: [], accounts: [], inboxItems: [], notes: [],
  projects: [], findings: [], scripts: [], scriptLogs: [], secondBrain: { proposals: [], model: { available: false }, scope: {} }
};
let taskFilter = 'all';

function readDrafts() {
  try { return JSON.parse(localStorage.getItem(draftKey)) || {}; }
  catch { return {}; }
}

function saveState() {
  const movements = STATE.movements.filter(move => move.draft);
  localStorage.setItem(draftKey, JSON.stringify({ scratchpad: STATE.scratchpad, movements }));
}

async function localApi(path, payload) {
  const response = await fetch(path, payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'El panel local no pudo guardar el cambio.');
  return data;
}

function setAppLoading(active, message = 'Preparando tu espacio de trabajo…') {
  const overlay = byId('app-loading');
  if (!overlay) return;
  overlay.hidden = !active;
  const detail = overlay.querySelector('span:last-child');
  if (detail) detail.textContent = message;
}

async function action(work, control) {
  if (control?.disabled) return;
  if (control) {
    control.disabled = true;
    control.classList.add('is-loading');
    control.setAttribute('aria-busy', 'true');
  }
  try { await work(); }
  catch (error) { showToast(error.message, 'circle-alert'); }
  finally {
    if (control) {
      control.disabled = false;
      control.classList.remove('is-loading');
      control.removeAttribute('aria-busy');
    }
  }
}

function noteUrl(path) { return '/api/note?path=' + encodeURIComponent(path); }
function taskPath(task) { return '/api/task/' + encodeURIComponent(task.id) + '/edit'; }
const priorities = { alta: 'Alta', baja: 'Baja', normal: 'Normal' };
const syncFixtures = new Set([
  'prueba de sincronizacion google a obsidian',
  'prueba de sincronizacion obsidian a google'
]);
function isSyncFixture(note) {
  return syncFixtures.has(note.title.normalize('NFD').replace(/\p{Mark}/gu, '').trim().toLowerCase());
}

async function refreshVault() {
  const data = await localApi('/api/dashboard');
  STATE.tasks = data.tasks.filter(task => /^[\w-]{1,128}$/.test(task.id) && !isSyncFixture(task)).map(task => ({
    id: task.id, title: task.title, fecha: task.due, hora: task.time, duracion: task.duration,
    prioridad: priorities[task.priority] || 'Normal', project: task.project, status: task.status,
    area: task.area || (task.project ? 'Proyectos' : 'Personal'), notes: task.context,
    googleSynced: task.google_synced,
    completed: ['completada', 'pendiente_sincronizacion'].includes(task.status)
  }));
  STATE.projects = data.projects.map((project, index) => ({
    ...project, id: 'project-' + index
  }));
  STATE.accounts = Object.keys(data.finance);
  STATE.accountBalances = data.finance;
  STATE.reconciliation = data.reconciliation;
  STATE.external = data.external;
  const pending = STATE.movements.filter(move => move.draft);
  STATE.movements = [...pending, ...(data.reviewed_movements || [])
    .filter(move => move.tipo === 'gasto' || move.tipo === 'ingreso')
    .map((move, index) => ({
      id: 'reviewed-' + index, tipo: move.tipo, fecha: move.fecha, monto: Number(move.importe_centavos) / 100,
      concepto: move.descripcion || move.categoria, categoria: move.categoria,
      cuenta: move.cuenta_origen, detalle: move.comprobante
    }))];
  STATE.calendarCapture = data.external?.calendar || [];
  setCalendarStatus(data.calendar);
  STATE.capture = data.external_capture;
  STATE.inboxItems = data.inbox.map((note, index) => ({
    id: 'inbox-' + index, path: note.path, text: note.title, tag: 'Entrada',
    time: dayFormat.format(new Date(note.updated * 1000))
  }));
  const notes = new Map([...data.recent_notes, ...data.study_notes, ...data.projects]
    .map(note => [note.path, note]));
  STATE.notes = [...notes.values()].filter(note => !isSyncFixture(note)).map((note, index) => ({
    id: 'note-' + index, path: note.path, title: note.title,
    folder: note.path.split('/')[0], content: '', loaded: false
  }));
  STATE.findings = (data.findings || []).map((title, index) => ({ id: 'finding-' + index, title }));
  STATE.automationActivity = data.automation_activity || [];
  STATE.secondBrain = data.second_brain || STATE.secondBrain;
  if (STATE.activeView === 'inicio') renderHomeLinks();
  refreshActiveViews();
}

function monthlyMovements() {
  return STATE.movements.filter(move => !move.draft && move.fecha.startsWith(TODAY_DATE.slice(0, 7)));
}

function eventsFor(day) { return STATE.events.filter(event => event.fecha === day); }

const categoryColors = {
  'Escuela ProA': '#38bdf8', 'Facultad UTN': '#f59e0b', Hacking: '#34d399',
  Proyectos: '#a78bfa', Personal: '#fb7185', Sistema: '#94a3b8', 'Google Calendar': '#60a5fa'
};
const googleColors = ['','#7986cb','#33b679','#8e24aa','#e67c73','#f6bf26','#f4511e',
  '#039be5','#616161','#3f51b5','#0b8043','#d50000'];

function itemColor(item) {
  return googleColors[Number(item.colorId)] || categoryColors[item.area] || categoryColors.Sistema;
}

const hiddenColors = new Set();

function filterAgendaItems(items) {
  const legend = byId('workspace-colors');
  const categories = new Map(items.map(item => [item.area + itemColor(item), item]));
  legend.replaceChildren(textNode('div', 'Colores · un calendario', 'text-xs text-[#A1A1AA] mb-2'));
  const controls = textNode('div', '', 'workspace-controls');
  for (const [key, item] of categories) {
    const control = button(item.area, () => {
      if (hiddenColors.has(key)) hiddenColors.delete(key);
      else hiddenColors.add(key);
      renderAgendaView();
    }, 'workspace-button workspace-event');
    control.style.setProperty('--context-color', itemColor(item));
    control.setAttribute('aria-pressed', String(!hiddenColors.has(key)));
    controls.append(control);
  }
  if (!categories.size) controls.append(textNode('span', 'Sin bloques para este día.', 'text-xs text-[#A1A1AA]'));
  legend.append(controls);
  return items.filter(item => !hiddenColors.has(item.area + itemColor(item)));
}

function textNode(tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function button(label, onClick, cls = 'workspace-button') {
  const node = textNode('button', label, cls);
  node.type = 'button';
  node.onclick = onClick;
  return node;
}

function row(item) {
  const control = button('', () => openTaskDetailDrawer(item.id), 'workspace-row workspace-event');
  control.style.setProperty('--context-color', itemColor(item));
  const status = item.id.startsWith('event-') ? calendarEventStatus(item)
    : (item.googleSynced ? 'En Google Tasks' : 'Pendiente de Google Tasks');
  const detail = [item.hora || (item.fecha ? 'Sin hora' : 'Sin fecha'), item.area, status].filter(Boolean).join(' · ');
  const content = textNode('span', '', 'workspace-row-content');
  content.append(textNode('strong', item.title), textNode('span', detail, 'workspace-row-meta'));
  control.append(content);
  return control;
}

function listBlock(title, items, container, blank) {
  const block = textNode('section', '', 'workspace-block');
  block.append(textNode('h2', title, 'workspace-section-title'));
  block.append(...(items.length ? items.map(row) : [textNode('p', blank, 'workspace-empty')]));
  container.append(block);
}

function renderTaskBoard() {
  renderCalendarConnection();
  const board = byId('workspace-task-board');
  board.replaceChildren();
  const pending = STATE.tasks.filter(task => !task.completed);
  if (taskFilter === 'today') {
    listBlock('Tareas de hoy', pending.filter(task => task.fecha === TODAY_DATE), board, 'Sin tareas pendientes para hoy.');
  } else if (taskFilter === 'untimed') {
    listBlock('Sin hora hoy', pending.filter(task => task.fecha === TODAY_DATE && !task.hora), board, 'Todo lo de hoy ya tiene horario.');
  } else {
    listBlock('Tareas pendientes', pending, board, 'Estás al día.');
    listBlock('Eventos del calendario principal', STATE.events, board, 'Sin eventos en la última captura.');
    listBlock('Completadas', STATE.tasks.filter(task => task.completed), board, 'Sin tareas completadas.');
  }
  byId('workspace-task-all').hidden = taskFilter === 'all';
}

function openTaskBoard(filter = 'all') {
  taskFilter = filter;
  navigateTo('tareas');
}

function priorityTasks() {
  return STATE.tasks.filter(task => !task.completed &&
    ((task.fecha && task.fecha <= TODAY_DATE) || (task.prioridad === 'Alta' && !task.fecha)));
}

function renderHomeLinks() {
  byId('workspace-priority-count').textContent = priorityTasks().length;
}

function togglePriorityPopup(open) {
  const modal = byId('priorityPopupModal');
  modal.classList.toggle('hidden', !open);
  modal.classList.toggle('flex', open);
  if (!open) return;
  const items = priorityTasks();
  byId('priorityPopupBody').replaceChildren(...(items.length ? items.map(item => {
    const control = row(item);
    control.onclick = () => { togglePriorityPopup(false); openTaskDetailDrawer(item.id); };
    return control;
  }) : [textNode('p', 'Sin prioridades pendientes para hoy.', 'workspace-empty')]));
  modal.querySelector('button').focus();
  refreshIcons();
}

function openCalendarEvent(id) {
  openEventEditor('', '', id);
}

function wireAgendaRows() {
  const entries = [...STATE.tasks, ...STATE.events];
  const containers = ['inicioAgendaCompactList', 'agendaTimelineGrid', 'agendaUnscheduledList'];
  for (const id of containers) {
    byId(id).querySelectorAll('[onclick^="openTaskDetailDrawer"]').forEach(node => {
      const key = node.getAttribute('onclick').match(/^openTaskDetailDrawer\('([\w-]+)'\)$/)?.[1];
      const item = entries.find(entry => entry.id === key);
      if (item) {
        node.classList.add('workspace-event');
        node.style.setProperty('--context-color', itemColor(item));
        if (key.startsWith('event-')) node.querySelectorAll('button').forEach(control => control.remove());
      }
      node.tabIndex = 0;
      node.setAttribute('role', 'button');
      node.onkeydown = event => {
        if (event.target === node && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          node.click();
        }
      };
    });
  }
}

function fillTaskProject(selected) {
  const select = byId('workspace-task-project');
  select.replaceChildren(new Option('Sin proyecto', ''), ...STATE.projects.map(project => new Option(project.title, project.path)));
  select.value = selected;
}

function taskPayload(task) {
  return {
    title: task.title, due: task.fecha || '', time: task.hora || '', duration: task.duracion || '',
    area: task.area || 'Personal', project: task.project || '',
    priority: task.prioridad?.toLowerCase() || 'normal', completed: !!task.completed
  };
}

async function commitTask(task, context) {
  const payload = taskPayload(task);
  if (context !== undefined) payload.context = context;
  await localApi(task.id ? taskPath(task) : '/api/task', payload);
  await refreshVault();
  showToast('Tarea guardada. Usá “Sincronizar Tasks” cuando quieras actualizar Google.', 'check');
}

async function syncGoogleTasks(control) {
  action(async () => {
    const result = await localApi('/api/tasks/sync', {});
    await refreshVault();
    if (STATE.activeView === 'tareas') renderTaskBoard();
    showToast(result.message, 'check');
  }, control);
}

function toggleTaskCompleted(id, event) {
  event?.stopPropagation();
  const task = STATE.tasks.find(item => item.id === id);
  if (task) action(() => commitTask({ ...task, completed: !task.completed }), event?.currentTarget);
}

function quickTask(event, inputId, day) {
  event.preventDefault();
  const input = byId(inputId);
  if (!input.value.trim()) return;
  action(async () => {
    await commitTask({ title: input.value.trim(), fecha: day });
    input.value = '';
  }, input);
}

function handleInicioQuickTask(event) { quickTask(event, 'inicioQuickTaskInput', TODAY_DATE); }
function handleAddUnscheduledDayTask(event) {
  quickTask(event, 'agendaUnscheduledInput', STATE.agendaSelectedDate);
}

function saveTaskFromDrawer(event) {
  event.preventDefault();
  const get = id => byId(id).value;
  const task = {
    id: get('td-id'), title: get('td-title').trim(), fecha: get('td-date'), hora: get('td-time'),
    area: get('td-area'), project: get('workspace-task-project'), ...TASK_DRAWER_STATE
  };
  const prior = STATE.tasks.find(item => item.id === task.id);
  const notes = get('td-notes');
  action(async () => {
    await commitTask(task, prior && prior.notes === notes ? undefined : notes);
    closeTaskDetailDrawer();
  }, event.submitter);
}

function saveFinanceDraft(tipo, amount, concept) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Ingresá un importe válido.');
  const draft = {
    id: 'draft-' + Date.now(), draft: true, sinDetalle: true, tipo, monto: amount,
    concepto: concept || (tipo === 'gasto' ? 'Gasto rápido' : 'Ingreso rápido'),
    cuenta: '', categoria: '', detalle: '', fecha: TODAY_DATE
  };
  STATE.movements.unshift(draft);
  try { saveState(); }
  catch (error) { STATE.movements.shift(); throw error; }
  updateSidebarCounters();
  if (STATE.activeView === 'finanzas') renderFinanzasView();
  showToast('Borrador guardado para revisar', 'wallet');
}

function handleInstantFinanceSubmit(event) {
  event.preventDefault();
  const amount = byId('finQuickAmountInput');
  const concept = byId('finQuickConceptInput');
  action(() => {
    saveFinanceDraft(STATE.quickFinanceType, Number(amount.value), concept.value.trim());
    amount.value = concept.value = '';
  }, event.submitter);
}

function configureFinanceDrawer(move) {
  const account = byId('fd-account');
  const reviewed = !move.draft;
  const options = reviewed ? [move.cuenta] : STATE.accounts;
  account.replaceChildren(new Option('Elegí la cuenta verificada', ''), ...options.map(name => new Option(name, name)));
  account.value = move.cuenta;
  const category = byId('fd-category');
  if (move.categoria && !Array.from(category.options).some(option => option.value === move.categoria)) {
    category.add(new Option(move.categoria, move.categoria));
  }
  category.value = move.categoria || 'General';
  for (const id of ['fd-type-gasto', 'fd-type-ingreso', 'fd-amount', 'fd-concept', 'fd-detail', 'fd-category', 'fd-account', 'fd-date']) {
    byId(id).disabled = reviewed;
  }
  byId('workspace-fin-confirm').hidden = reviewed;
  byId('workspace-fin-verified').checked = false;
  byId('financeDetailDrawer').querySelector('button[type=submit]').hidden = reviewed;
}

function saveFinanceFromDrawer(event) {
  event.preventDefault();
  const get = id => byId(id).value;
  const move = STATE.movements.find(item => item.id === get('fd-id'));
  if (!move?.draft) return;
  action(async () => {
    const values = {
      tipo: FINANCE_DRAWER_TYPE, importe: get('fd-amount'), fecha: get('fd-date'),
      cuenta_origen: get('fd-account'), categoria: get('fd-category'),
      descripcion: get('fd-concept'), comprobante: get('fd-detail')
    };
    if (!byId('workspace-fin-verified').checked) {
      Object.assign(move, { tipo: values.tipo, monto: Number(values.importe), fecha: values.fecha,
        cuenta: values.cuenta_origen, categoria: values.categoria, concepto: values.descripcion,
        detalle: values.comprobante });
      saveState();
      showToast('Detalle del borrador guardado', 'check');
    } else {
      await localApi('/api/movement', { ...values, confirmado: true });
      STATE.movements = STATE.movements.filter(item => item.id !== move.id);
      saveState();
      await refreshVault();
      showToast('Movimiento registrado como revisado', 'check');
    }
    renderFinanzasView();
    closeFinanceDetailDrawer();
  }, event.submitter);
}

async function saveInbox(text) {
  await localApi('/api/inbox', { title: text.split('\n')[0].slice(0, 200), body: text, source: 'Otra' });
  await refreshVault();
  updateSidebarCounters();
  renderEntradaView();
  showToast('Guardado en Entrada', 'inbox');
}

function handleInboxSubmit(event) {
  event.preventDefault();
  const input = byId('inboxInput');
  if (!input.value.trim()) return;
  action(async () => { await saveInbox(input.value.trim()); input.value = ''; }, input);
}

function routeInbox(id, destination) {
  const item = STATE.inboxItems.find(note => note.id === id);
  if (!item) return;
  if (destination === 'nota') return openVaultNote(item.path, item.text);
  action(() => commitTask({ title: item.text, fecha: destination === 'hoy' ? TODAY_DATE : TOMORROW_DATE },
    '[[' + item.path.replace(/\.md$/, '') + ']]'));
}

function promoteScratchpadToInbox() {
  const first = STATE.scratchpad.split('\n').map(line => line.trim()).find(Boolean);
  if (first) action(async () => { await saveInbox(first); toggleScratchpadDrawer(false); });
}

function openVaultNote(path, title) {
  let note = STATE.notes.find(item => item.path === path);
  if (!note) {
    note = { id: 'opened-' + STATE.notes.length, path, title, folder: path.split('/')[0], content: '' };
    STATE.notes.push(note);
  }
  STATE.selectedNoteId = note.id;
  navigateTo('estudio');
}

async function loadStudyNote(note) {
  if (!note || note.loaded) return;
  const data = await localApi(noteUrl(note.path));
  note.content = data.content;
  note.version = data.updated;
  note.loaded = true;
}

function canEdit(note) { return /^(04 Conocimiento|02 Proyectos)\//.test(note.path); }

function createNewEstudioNote() {
  const dialog = byId('workspace-note-dialog');
  byId('workspace-new-note-title').value = '';
  dialog.showModal();
}

function saveNewStudyNote(event) {
  event.preventDefault();
  const title = byId('workspace-new-note-title').value.trim();
  if (!title) return;
  action(async () => {
    const name = title + ' · ' + Date.now();
    const result = await localApi('/api/study-note', { title: name, topic: 'Estudio' });
    byId('workspace-note-dialog').close();
    openVaultNote(result.path, result.title);
  }, event.submitter);
}

function saveEstudioNote() {
  const note = STATE.notes.find(item => item.id === STATE.selectedNoteId);
  if (!note || !canEdit(note) || !note.loaded) return;
  action(async () => {
    await localApi('/api/note', { path: note.path, content: byId('estudioBodyTextarea').value, expected_updated: note.version });
    note.loaded = false;
    await loadStudyNote(note);
    renderEstudioView();
    showToast('Nota guardada en Markdown', 'save');
  });
}

function renderCiberseguridadView() {
  const panel = byId('cyber-panel-apuntes');
  for (const tab of ['cursos','apuntes','comandos']) {
    byId('cyber-panel-' + tab).classList.toggle('hidden', tab !== 'apuntes');
    byId('cyber-btn-' + tab).hidden = tab !== 'apuntes';
  }
  panel.replaceChildren(button('Abrir índice de ciberseguridad', () => openVaultNote('Hacking/00_Ciberseguridad.md', 'Ciberseguridad')));
  for (const note of STATE.notes.filter(item => item.folder === 'Hacking')) {
    panel.append(button(note.title, () => openVaultNote(note.path, note.title), 'workspace-row'));
  }
}

function renderMaquinaView() {
  const brain = STATE.secondBrain || { proposals: [], model: {} };
  byId('maquinaModelStatus').textContent = brain.model?.available ? 'Modelo local disponible' : 'Modelo local pendiente';
  byId('maquinaScopeStatus').textContent = brain.scope?.message || 'Fuentes locales configurables.';
  const list = byId('maquinaProposalsList');
  list.replaceChildren(...brain.proposals.map(proposal => {
    const row = textNode('article', '', 'p-4 sm:p-5 space-y-3');
    const top = textNode('div', '', 'flex flex-wrap items-start justify-between gap-3');
    const copy = textNode('div', '', 'min-w-0 flex-1');
    copy.append(textNode('h2', proposal.title, 'text-sm font-medium text-[#F4F4F6]'),
      textNode('p', proposal.reason, 'mt-1 text-xs leading-relaxed text-[#A1A1AA]'));
    const stateLabel = proposal.state === 'investigacion_pendiente' ? 'investigación aprobada · espera fuente' : `${proposal.priority || 'normal'} · confianza ${proposal.confidence || 'media'}`;
    top.append(copy, textNode('span', stateLabel, 'font-mono text-[10px] uppercase text-[#63636E]'));
    const evidence = textNode('div', '', 'flex flex-wrap gap-2');
    (proposal.evidence || []).forEach(source => evidence.append(button(`Fuente: ${source.label}`, () => openVaultNote(source.path, source.label), 'text-[11px] text-[#A1A1AA] hover:text-[#F4F4F6] underline underline-offset-4')));
    const actions = textNode('div', '', 'flex flex-wrap gap-2');
    actions.append(button('Analizar', () => openSecondBrainChat(proposal), 'workspace-button'));
    if (proposal.state !== 'investigacion_pendiente') {
      actions.append(button('Preparar tarea', () => prepareProposalTask(proposal), 'workspace-button'),
        button('Pedir investigación', () => openResearchRequest(proposal), 'workspace-button'));
    }
    actions.append(button('Posponer', () => updateSecondBrainProposal(proposal.id, 'pospuesta'), 'workspace-button'),
      button('Descartar', () => updateSecondBrainProposal(proposal.id, 'descartada'), 'workspace-button'));
    row.append(top, evidence, actions); return row;
  }));
  if (!brain.proposals.length) list.append(textNode('p', 'Todavía no hay propuestas activas. Ejecutá una revisión para evaluar fuentes locales.', 'p-5 text-xs text-[#A1A1AA]'));
}

function brainProposalState(proposal) {
  return proposal.state === 'investigacion_pendiente'
    ? 'Aprobada · espera fuente'
    : `${proposal.priority || 'normal'} · evidencia ${proposal.confidence || 'media'}`;
}

function renderSecondBrainView() {
  const brain = STATE.secondBrain || { proposals: [], model: {}, scope: {} };
  const proposals = brain.proposals || [];
  const research = proposals.filter(item => item.kind === 'investigacion');
  byId('secondBrainModel').textContent = brain.model?.available
    ? `Modelo local · ${brain.model.models?.[0] || 'listo'}` : 'Modelo local · pendiente';
  byId('secondBrainScope').textContent = brain.scope?.message || 'Fuentes locales autorizadas.';
  byId('secondBrainRadarCount').textContent = String(proposals.length);
  byId('secondBrainProjectsCount').textContent = String(STATE.projects.filter(item => item.status === 'activo').length);
  byId('secondBrainResearchCount').textContent = String(research.length);

  const radar = byId('secondBrainRadar');
  radar.replaceChildren();
  proposals.slice(0, 4).forEach(proposal => {
    const card = textNode('article', '', 'group rounded-xl border border-[#2C3F3A] bg-[#101817] p-4 transition-colors hover:border-[#5B8E82]');
    const heading = textNode('div', '', 'flex items-start justify-between gap-3');
    const copy = textNode('div', '', 'min-w-0');
    copy.append(textNode('h2', proposal.title, 'text-sm font-semibold leading-5 text-[#F4F4F6]'),
      textNode('p', proposal.reason, 'mt-1.5 text-xs leading-5 text-[#A1A1AA]'));
    heading.append(copy, textNode('span', brainProposalState(proposal), 'shrink-0 rounded-full border border-[#36514C] bg-[#112321] px-2 py-1 font-mono text-[9px] uppercase tracking-wide text-[#9DDCCD]'));
    const controls = textNode('div', '', 'mt-3 flex flex-wrap gap-2');
    controls.append(button('Analizar', () => openSecondBrainChat(proposal), 'min-h-11 rounded-md border border-[#36514C] px-3 text-xs font-medium text-[#D9E8E5] transition-colors hover:border-[#74D6C2] hover:bg-[#17312D]'));
    if (proposal.state !== 'investigacion_pendiente') {
      controls.append(button('Acciones', () => prepareProposalTask(proposal), 'min-h-11 rounded-md px-3 text-xs font-medium text-[#0B211B] bg-[#8FE5D2] transition-colors hover:bg-[#B7F3E5]'));
    }
    card.append(heading, controls); radar.append(card);
  });
  if (!proposals.length) radar.append(textNode('p', 'Todavía no hay señales para revisar. Iniciá una revisión local cuando quieras.', 'rounded-xl border border-dashed border-[#36514C] p-5 text-sm leading-6 text-[#A1A1AA]'));

  const researchList = byId('secondBrainResearchList');
  researchList.replaceChildren();
  research.forEach(item => {
    const row = textNode('article', '', 'rounded-lg border border-[#263A38] bg-[#0D1312] p-3');
    row.append(textNode('p', item.title, 'text-sm font-medium text-[#E4EFED]'),
      textNode('p', item.execution_note || item.reason, 'mt-1 text-xs leading-5 text-[#82A9A1]'));
    researchList.append(row);
  });
  if (!research.length) researchList.append(textNode('p', 'No hay investigaciones esperando tu aprobación.', 'text-sm leading-6 text-[#82A9A1]'));

  const projects = byId('secondBrainProjectContext');
  projects.replaceChildren();
  STATE.projects.filter(item => item.status === 'activo').slice(0, 3).forEach(project => {
    projects.append(button('', () => openProject(project.id), 'w-full rounded-lg border border-[#263A38] bg-[#0D1312] p-3 text-left transition-colors hover:border-[#5B8E82]'));
    const card = projects.lastElementChild;
    card.append(textNode('p', project.title, 'text-sm font-medium text-[#E4EFED]'),
      textNode('p', project.next_step || 'Sin próximo paso explícito', 'mt-1 text-xs leading-5 text-[#82A9A1]'));
  });
  if (!projects.childElementCount) projects.append(textNode('p', 'No hay proyectos activos dentro del alcance actual.', 'text-sm leading-6 text-[#82A9A1]'));
}

function runSecondBrain(control) {
  action(async () => { const result = await localApi('/api/second-brain/run', {}); await refreshVault(); renderMaquinaView(); renderSecondBrainView(); showToast(`${result.generated} propuestas revisadas localmente.`, 'sparkles'); }, control);
}
function updateSecondBrainProposal(id, state) {
  if (state === 'descartada' && !window.confirm('¿Descartar esta propuesta? Sólo volverá a aparecer si hay evidencia nueva.')) return;
  action(async () => { await localApi('/api/second-brain/proposal', { id, state }); await refreshVault(); renderMaquinaView(); renderSecondBrainView(); showToast(`Propuesta ${state}.`, 'check'); });
}
function openResearchRequest(proposal = null) {
  const dialog = byId('research-request-dialog');
  byId('researchRequestProposalId').value = proposal?.id || '';
  byId('researchRequestTitle').value = proposal ? `Investigar: ${proposal.title}` : '';
  byId('researchRequestQuestion').value = proposal ? proposal.reason : '';
  dialog.showModal(); byId('researchRequestTitle').focus();
}
function submitResearchRequest(event) {
  event.preventDefault(); const form = event.currentTarget;
  const title = byId('researchRequestTitle').value.trim(); const question = byId('researchRequestQuestion').value.trim();
  if (!title || !question) return;
  action(async () => {
    await localApi('/api/second-brain/research-request', { title, question, proposal_id: byId('researchRequestProposalId').value });
    byId('research-request-dialog').close(); await refreshVault(); renderMaquinaView(); renderSecondBrainView();
    showToast('Solicitud de investigación aprobada. Espera la fuente web elegida.', 'check');
  }, form.querySelector('[type="submit"]'));
}
function prepareProposalTask(proposal) {
  openTaskDetailDrawer(null); byId('td-title').value = proposal.title.slice(0, 200);
  byId('td-notes').value = `${proposal.reason}\n\nEvidencia:\n${(proposal.evidence || []).map(item => `[[${item.path.replace(/\.md$/, '')}]]`).join('\n')}`;
}
function openSecondBrainChat(proposal) {
  const dialog = byId('second-brain-chat'); byId('secondBrainChatTitle').textContent = proposal.title;
  byId('secondBrainChatEvidence').textContent = proposal.reason; byId('secondBrainChatId').value = proposal.id;
  byId('secondBrainChatHistory').textContent = 'La conversación usa sólo la propuesta y su evidencia local.';
  byId('secondBrainChatMessage').value = ''; dialog.showModal(); byId('secondBrainChatMessage').focus();
}
function sendSecondBrainChat(event) {
  event.preventDefault(); const form = event.currentTarget; const message = byId('secondBrainChatMessage').value.trim(); if (!message) return;
  action(async () => { const result = await localApi('/api/second-brain/chat', { id: byId('secondBrainChatId').value, message }); byId('secondBrainChatHistory').textContent += `\n\nVos: ${message}\n\nIA local (${result.model}): ${result.reply}`; byId('secondBrainChatMessage').value = ''; }, form.querySelector('[type="submit"]'));
}
function sendSecondBrainWorkspaceChat(event) {
  event.preventDefault(); const form = event.currentTarget; const input = byId('secondBrainWorkspaceMessage'); const message = input.value.trim(); if (!message) return;
  const history = byId('secondBrainWorkspaceHistory');
  action(async () => {
    const result = await localApi('/api/second-brain/chat', { message });
    history.textContent += `${history.textContent ? '\n\n' : ''}Vos\n${message}\n\nIA local · ${result.model}\n${result.reply}`;
    history.scrollTop = history.scrollHeight; input.value = '';
  }, form.querySelector('[type="submit"]'));
}
function sendSecondBrainDashboardChat(event) {
  event.preventDefault(); const form = event.currentTarget; const input = byId('secondBrainDashboardMessage'); const message = input.value.trim(); if (!message) return;
  const history = byId('secondBrainDashboardHistory');
  action(async () => {
    const result = await localApi('/api/second-brain/chat', { message });
    history.textContent += `${history.textContent ? '\n\n' : ''}Vos\n${message}\n\nIA local · ${result.model}\n${result.reply}`;
    history.scrollTop = history.scrollHeight; input.value = '';
  }, form.querySelector('[type="submit"]'));
}
function renderLocalAiView() {
  const model = STATE.secondBrain?.model;
  byId('localAiStatus').textContent = model?.available ? `Local · ${model.models?.[0] || 'modelo listo'}` : 'Local · modelo pendiente';
}
function appendLocalAiMessage(role, message, authorClass, bubbleClass) {
  const history = byId('localAiHistory');
  const row = textNode('div', '', `flex ${role === 'Vos' ? 'justify-end' : 'justify-start'}`);
  const bubble = textNode('article', '', `max-w-[88%] rounded-xl px-4 py-3 text-sm leading-6 sm:max-w-[76%] ${bubbleClass}`);
  bubble.append(textNode('p', role, `mb-1 font-mono text-[10px] uppercase tracking-wide ${authorClass}`), textNode('p', message, 'whitespace-pre-wrap'));
  row.append(bubble); history.append(row); history.scrollTop = history.scrollHeight;
}
function clearLocalAiThread() {
  const history = byId('localAiHistory'); history.replaceChildren(textNode('div', 'Nueva conversación. La IA local no consulta tu bóveda desde este espacio.', 'max-w-xl rounded-lg border border-[#263A38] bg-[#101817] px-4 py-3 text-sm leading-6 text-[#C7D9D5]'));
  byId('localAiMessage').focus();
}
function setLocalAiPrompt(text) { const input = byId('localAiMessage'); input.value = text; input.focus(); }
function handleLocalAiKeydown(event) { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit(); } }
function sendLocalAiChat(event) {
  event.preventDefault(); const form = event.currentTarget; const input = byId('localAiMessage'); const message = input.value.trim(); if (!message) return;
  action(async () => {
    appendLocalAiMessage('Vos', message, 'text-[#A9F2E1]', 'border border-[#457A6E] bg-[#17332E] text-[#F4F4F6]'); input.value = '';
    const result = await localApi('/api/second-brain/chat', { message, general: true });
    appendLocalAiMessage(`IA local · ${result.model}`, result.reply, 'text-[#8FE5D2]', 'border border-[#263A38] bg-[#101817] text-[#D9E8E5]');
  }, form.querySelector('[type="submit"]'));
}

function openProject(id) {
  STATE.selectedProjectId = id;
  renderProyectosView();
  window.scrollTo(0, 0);
}

function openProjectEditor() {
  const dialog = byId('workspace-project-editor');
  const form = byId('workspace-project-form');
  form.reset();
  dialog.showModal();
  form.elements.title.focus();
}

function saveProjectEditor(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type="submit"]');
  const values = Object.fromEntries(new FormData(form).entries());
  action(async () => {
    const created = await localApi('/api/project', values);
    await refreshVault();
    const project = STATE.projects.find(item => item.path === created.path);
    STATE.selectedProjectId = project?.id || '';
    byId('workspace-project-editor').close();
    renderProyectosView();
    showToast('Proyecto creado', 'folder-plus');
  }, submit);
}

function projectSection(content, heading) {
  const lines = content.split('\n');
  const start = lines.findIndex(line => line.trim() === '## ' + heading);
  const next = start < 0 ? -1 : lines.findIndex((line, index) => index > start && /^## /.test(line));
  return { lines, start, end: next < 0 ? lines.length : next };
}

async function saveProjectSection(project, heading, transform) {
  const latest = await localApi(noteUrl(project.path));
  const { lines, start, end } = projectSection(latest.content, heading);
  let content;
  if (start < 0) {
    content = latest.content.trimEnd() + '\n\n## ' + heading + '\n\n' + transform([]).join('\n') + '\n';
  } else {
    lines.splice(start + 1, end - start - 1, '', ...transform(lines.slice(start + 1, end)), '');
    content = lines.join('\n');
  }
  await localApi('/api/note', { path: project.path, content, expected_updated: latest.updated });
  await refreshVault();
}

function projectLineForm(project, heading, placeholder, prefix) {
  const form = textNode('form', '', 'workspace-controls workspace-body');
  const input = document.createElement('input');
  input.required = true;
  input.maxLength = 240;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', placeholder);
  input.className = 'workspace-field min-w-0 flex-1';
  const submit = textNode('button', 'Agregar', 'workspace-button');
  form.append(input, submit);
  form.onsubmit = event => {
    event.preventDefault();
    const line = input.value.trim();
    if (line) action(() => saveProjectSection(project, heading, prior =>
      [...prior.filter((value, index) => value.trim() || (index > 0 && index < prior.length - 1)), prefix + line]), submit);
  };
  return form;
}

function projectMilestones(project, value, section) {
  const matches = [...value.matchAll(/^- \[([ xX])\] (.+)$/gm)];
  const done = matches.filter(match => match[1].toLowerCase() === 'x').length;
  const list = textNode('div', '', 'workspace-body space-y-2');
  if (matches.length) list.append(textNode('p', done + ' / ' + matches.length + ' completados', 'text-xs text-[#A1A1AA]'));
  matches.forEach((match, index) => {
    const label = textNode('label', '', 'flex items-center gap-2');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = match[1].toLowerCase() === 'x';
    check.onchange = () => action(async () => {
      try {
        await saveProjectSection(project, 'Hitos', previous => {
          const positions = previous.map((line, position) => /^- \[[ xX]\] /.test(line) ? position : -1).filter(position => position >= 0);
          const position = positions[index];
          if (previous[position] !== match[0]) throw new Error('El hito cambió. Volvé a abrir el proyecto.');
          previous[position] = '- [' + (check.checked ? 'x' : ' ') + '] ' + match[2];
          return previous;
        });
      } catch (error) {
        check.checked = !check.checked;
        throw error;
      }
    }, check);
    label.append(check, textNode('span', match[2]));
    list.append(label);
  });
  if (!matches.length) list.append(textNode('p', value || 'Sin hitos registrados.'));
  section.append(list, projectLineForm(project, 'Hitos', 'Nuevo entregable o hito', '- [ ] '));
}

function renderProyectosView() {
  const grid = byId('projectsCardsGrid');
  const detail = byId('projectDetailScreen');
  const project = STATE.projects.find(item => item.id === STATE.selectedProjectId);
  grid.classList.toggle('hidden', !!project);
  detail.classList.toggle('hidden', !project);
  grid.replaceChildren();
  detail.replaceChildren();
  if (!project) {
    STATE.projects.forEach(item => {
      const card = button('', () => openProject(item.id), 'workspace-block workspace-project-card text-left p-5 space-y-3');
      card.append(textNode('p', item.status, 'workspace-card-kicker'), textNode('h2', item.title, 'font-semibold'));
      if (item.next_step) card.append(textNode('p', item.next_step, 'workspace-card-summary'));
      card.append(textNode('span', 'Abrir pantalla', 'workspace-card-action'));
      grid.append(card);
    });
    if (!grid.childNodes.length) grid.append(textNode('p', 'Sin proyectos registrados.', 'workspace-empty'));
    return;
  }
  const controls = textNode('div', '', 'workspace-controls');
  controls.append(button('Todos los proyectos', () => openProject('')));
  controls.append(button('Leer y editar la nota', () => openVaultNote(project.path, project.title)));
  controls.append(button('Nueva tarea del proyecto', () => openTaskDetailDrawer(null, { project: project.path, area: 'Proyectos' })));
  const headline = textNode('header', '', 'workspace-block p-5');
  headline.append(textNode('p', project.path, 'font-mono text-xs text-[#A1A1AA]'),
    textNode('h2', project.title, 'text-xl font-semibold mt-2'), textNode('p', project.status + ' · ' + project.area, 'text-sm mt-2'));
  detail.append(controls, headline);
  const sections = textNode('div', '', 'workspace-grid');
  for (const [title, value] of Object.entries(project.detail || {})) {
    const section = textNode('section', '', 'workspace-block');
    section.append(textNode('h3', title, 'workspace-section-title'));
    if (title === 'Hitos') {
      projectMilestones(project, value, section);
      sections.append(section);
      continue;
    }
    const body = textNode('div', '', 'workspace-body');
    body.innerHTML = value ? renderMdSimple(value) : 'Sin registro en la nota.';
    section.append(body);
    if (title === 'Historial breve') {
      section.append(projectLineForm(project, title, 'Registrar un avance', '- ' + TODAY_DATE + ': '));
    }
    sections.append(section);
  }
  detail.append(sections);
  listBlock('Tareas vinculadas', STATE.tasks.filter(task => task.project === project.path), detail, 'Sin tareas vinculadas.');
}

function renderPaletteResults() {
  const query = byId('paletteInput').value.trim();
  const match = query.match(/^([+-])\s*(\d+(?:[.,]\d{1,2})?)\s*(.*)$/);
  const items = [];
  if (match) {
    const type = match[1] === '-' ? 'gasto' : 'ingreso';
    items.push({ label: 'Cargar ' + type + ' rápido', icon: 'wallet',
      action: () => action(() => saveFinanceDraft(type, Number(match[2].replace(',', '.')), match[3])) });
  } else if (query) {
    items.push({ label: 'Crear tarea: ' + query, icon: 'plus',
      action: () => action(() => commitTask({ title: query, fecha: TODAY_DATE })) });
  }
  const matches = label => label.toLowerCase().includes(query.toLowerCase());
  if (matches('Nuevo evento')) {
    items.push({ label: 'Nuevo evento', icon: 'calendar-plus', action: () => openEventEditor() });
  }
  for (const [id, view] of Object.entries(NAV_CONFIG)) {
    if (matches(view.label)) items.push({ label: view.label, icon: view.icon, action: () => navigateTo(id) });
  }
  if (query) {
    for (const note of STATE.notes.filter(note => matches(note.title) || matches(note.path))) {
      items.push({ label: note.title, icon: 'file-text', action: () => openVaultNote(note.path, note.title) });
    }
    for (const task of STATE.tasks.filter(task => matches(task.title))) {
      items.push({ label: task.title, icon: 'list-todo', action: () => openTaskDetailDrawer(task.id) });
    }
  }
  PALETTE_ITEMS = items.slice(0, 12);
  PALETTE_INDEX = Math.max(0, Math.min(PALETTE_INDEX, PALETTE_ITEMS.length - 1));
  byId('paletteResults').replaceChildren(...PALETTE_ITEMS.map((item, index) => {
    const control = button(item.label, () => runPaletteItem(index), 'workspace-row');
    if (index === PALETTE_INDEX) control.classList.add('bg-[#18181C]');
    const icon = document.createElement('i');
    icon.setAttribute('data-lucide', item.icon);
    icon.className = 'h-4 w-4';
    control.prepend(icon);
    return control;
  }));
  refreshIcons();
}

window.addEventListener('DOMContentLoaded', async () => {
  byId('workspace-date').textContent = formatDateLongEs(TODAY_DATE);
  const weekStart = new Date(TODAY_DATE + 'T12:00:00Z');
  weekStart.setUTCDate(weekStart.getUTCDate() + 4 - (weekStart.getUTCDay() || 7));
  const week = Math.ceil(((weekStart - Date.UTC(weekStart.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  byId('workspace-week').textContent = 'SEMANA ' + week + ' · BOVEDA-PERSONAL';
  document.querySelectorAll('[data-workspace-month]').forEach(node => {
    node.textContent = new Intl.DateTimeFormat('es-AR', { timeZone: zone, month: 'long', year: 'numeric' }).format(new Date());
  });
  STATE.movements = (Array.isArray(drafts.movements) ? drafts.movements : []).filter(move =>
    move.draft && /^draft-\d+$/.test(move.id));
  setAppLoading(true);
  try { await refreshVault(); }
  catch (error) { showToast(error.message, 'circle-alert'); }
  finally { setAppLoading(false); }
  navigateTo(location.hash.slice(1) || 'inicio');
  if (new URLSearchParams(location.search).get('startup') === '1' && !sessionStorage.getItem('boveda-startup-choice')) {
    byId('second-brain-welcome')?.showModal();
  }
  showCalendarAuthorizationResult();
  window.addEventListener('hashchange', () => navigateTo(location.hash.slice(1)));
  window.setInterval(() => {
    if (STATE.activeView === 'agenda' && STATE.agendaSelectedDate === TODAY_DATE) renderAgendaView();
  }, 60000);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') togglePriorityPopup(false);
  });
});
