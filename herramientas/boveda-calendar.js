/* Calendar event editing, connection and outbox status. */
'use strict';

const calendarLabels = {
  pending: 'Pendiente de Google Calendar',
  synced: 'En Google Calendar',
  error: 'Envío pendiente de revisión'
};
const calendarHourFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone, hour: '2-digit', minute: '2-digit'
});
let eventIntent;
let calendarPolling = false;
const deletedEventsKey = 'boveda-deleted-events-v1';

function eventColorCategory(event) {
  return event.color || '';
}

function deletedEventIds() {
  const now = Date.now();
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(deletedEventsKey) || '[]'); } catch { saved = []; }
  const fresh = saved.filter(entry => entry && entry.id && now - entry.at < 7 * 864e5);
  if (fresh.length !== saved.length) localStorage.setItem(deletedEventsKey, JSON.stringify(fresh));
  return new Set(fresh.map(entry => entry.id));
}

function rememberDeletedEvent(id) {
  const now = Date.now();
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(deletedEventsKey) || '[]'); } catch { saved = []; }
  saved = saved.filter(entry => entry && entry.id !== id && now - entry.at < 7 * 864e5);
  saved.push({ id, at: now });
  localStorage.setItem(deletedEventsKey, JSON.stringify(saved));
}

function setCalendarStatus(status) {
  STATE.calendar = status || { configured: false, authorized: false, events: [], deletes: [] };
  const removed = deletedEventIds();
  for (const record of STATE.calendar.deletes || []) removed.add(record.id);
  const entries = new Map();
  for (const record of STATE.calendar.events) {
    if (!removed.has(record.id)) entries.set(record.id, record);
  }
  for (const record of STATE.calendarCapture || []) {
    if (removed.has(record.id)) continue;
    const local = entries.get(record.id);
    entries.set(record.id, local ? { ...record, ...local, local_time: false } : record);
  }
  STATE.events = [...entries.values()].filter(event => /^\d{4}-\d{2}-\d{2}/.test(event.start))
    .map((event, index) => {
      const timed = event.start.includes('T');
      const parsed = new Date(event.start);
      if (timed && !event.local_time && Number.isNaN(parsed.getTime())) return null;
      const converted = timed && !event.local_time;
      const day = converted ? dayFormat.format(parsed) : event.start.slice(0, 10);
      const hour = converted ? calendarHourFormat.format(parsed) : (timed ? event.start.slice(11, 16) : '');
      const duration = timed && event.end ? Math.round((Date.parse(event.end) - Date.parse(event.start)) / 60000) : 0;
      return {
        id: 'event-' + (event.id || index), calendarId: event.id || null,
        title: event.title, url: event.url, colorId: event.color_id,
        color: event.color || '', description: event.description || '',
        fecha: day, hora: hour, area: 'Google Calendar',
        minutes: duration > 0 ? duration : 60,
        duracion: duration > 0 ? duration + ' min' : (timed ? 'Evento' : 'Todo el día'),
        syncStatus: event.status, syncError: event.error
      };
    }).filter(Boolean)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
}

function calendarEventStatus(event) {
  return calendarLabels[event.syncStatus] || 'En Google Calendar';
}

function isCalendarLoopback() {
  return location.hostname === '127.0.0.1' || location.hostname === 'localhost';
}

function renderCalendarConnection() {
  const state = STATE.calendar || {};
  const connected = state.authorized && !state.needs_authorization;
  const connect = byId('workspace-calendar-connect');
  connect.hidden = connected || !state.configured || !isCalendarLoopback();
  const pending = (state.events || []).filter(event => event.status !== 'synced').length;
  let copy = 'Calendario principal';
  if (state.needs_authorization) copy += ' · revisá el permiso';
  else if (!state.configured) copy += ' · falta el cliente OAuth de escritorio';
  else if (!state.authorized) copy += ' · conectalo desde la PC del panel';
  if (pending) copy += ' · ' + pending + (pending === 1 ? ' pendiente' : ' pendientes');
  byId('workspace-calendar-status').textContent = copy;
}

function refreshGoogleStatus(control) {
  action(async () => {
    await refreshVault();
    showToast('Estado de Google actualizado', 'refresh-cw');
  }, control);
}

function connectCalendar(control) {
  action(async () => {
    const result = await localApi('/api/calendar/oauth', {});
    location.assign(result.url);
  }, control);
}

function showCalendarAuthorizationResult() {
  const url = new URL(location.href);
  const result = url.searchParams.get('calendar');
  if (!result) return;
  url.searchParams.delete('calendar');
  history.replaceState(null, '', url);
  if (result === 'connected') showToast('Google Calendar autorizado', 'check');
  else showToast('No se completó el permiso de Google Calendar.', 'circle-alert');
}

function openEventEditor(day = TODAY_DATE, hour = '', eventId = '') {
  const dialog = byId('workspace-event-editor');
  const form = byId('workspace-event-form');
  const editing = eventId
    ? STATE.events.find(item => item.id === eventId || item.calendarId === eventId)
    : null;
  const connected = STATE.calendar?.authorized && !STATE.calendar.needs_authorization;
  form.reset();
  eventIntent = editing ? editing.calendarId : crypto.randomUUID().replaceAll('-', '');
  byId('workspace-event-editor-title').textContent = editing ? 'Editar evento' : 'Nuevo evento';
  byId('workspace-event-submit').textContent = editing ? 'Guardar cambios' : 'Guardar evento';
  byId('workspace-event-editor-delete').hidden = !editing;
  if (editing) {
    form.elements.title.value = editing.title;
    form.elements.date.value = editing.fecha;
    form.elements.time.value = editing.hora || '';
    form.elements.description.value = editing.description || '';
    const minutes = String(editing.minutes || 60);
    if ([...form.elements.minutes.options].some(option => option.value === minutes)) {
      form.elements.minutes.value = minutes;
    }
    const color = eventColorCategory(editing);
    const radio = [...form.querySelectorAll('input[name="color"]')].find(input => input.value === color);
    if (radio) radio.checked = true;
  } else {
    form.elements.date.value = day;
    form.elements.time.value = hour;
  }
  toggleEventDuration();
  byId('workspace-event-error').textContent = '';
  byId('workspace-event-destination').textContent = connected
    ? 'Google Calendar · calendario principal'
    : 'Queda pendiente hasta que conectes Google Calendar desde Tareas y eventos.';
  dialog.showModal();
}

function toggleEventDuration() {
  const fields = byId('workspace-event-form').elements;
  fields.minutes.disabled = !fields.time.value;
  fields.minutes.required = !!fields.time.value;
}

async function saveCalendarEvent(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = event.submitter;
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  const values = new FormData(form);
  const payload = {
    id: eventIntent, title: values.get('title'), date: values.get('date'), time: values.get('time'),
    minutes: Number(values.get('minutes') || 60), color: values.get('color'), description: values.get('description')
  };
  try {
    const saved = await localApi('/api/calendar/events', payload);
    const events = STATE.calendar.events.filter(entry => entry.id !== saved.id);
    setCalendarStatus({ ...STATE.calendar, events: [...events, saved] });
    byId('workspace-event-editor').close();
    if (STATE.activeView === 'agenda') setAgendaDate(payload.date);
    else openTaskBoard();
    refreshActiveViews();
    showToast('Evento guardado. Se sincroniza con Google Calendar.', 'calendar');
  } catch (error) {
    byId('workspace-event-error').textContent = error.message;
  } finally {
    if (submit) submit.disabled = false;
  }
}

async function deleteCalendarEvent(eventId, control) {
  const event = STATE.events.find(item => item.id === eventId || item.calendarId === eventId);
  if (!event) return;
  if (!window.confirm(`¿Eliminar "${event.title}" de la agenda y de Google Calendar?`)) return;
  await action(async () => {
    await localApi('/api/calendar/events/delete', { id: event.calendarId });
    STATE.events = STATE.events.filter(item => item.id !== event.id);
    STATE.calendar.events = (STATE.calendar.events || []).filter(item => item.id !== event.calendarId);
    STATE.calendarCapture = (STATE.calendarCapture || []).filter(item => item.id !== event.calendarId);
    STATE.calendar.deletes = [...(STATE.calendar.deletes || []), { id: event.calendarId, status: 'pending' }];
    byId('workspace-event-dialog').close();
    byId('workspace-event-editor').close();
    refreshActiveViews();
    showToast(STATE.calendar.authorized
      ? 'Evento eliminado.'
      : 'Evento quitado de la agenda. Se borrará de Google al conectar Calendar.', 'trash-2');
  }, control);
}

async function pollCalendarQueue() {
  if (calendarPolling || document.hidden || !STATE.calendar?.authorized ||
      !STATE.calendar.events.some(event => event.status !== 'synced')) return;
  calendarPolling = true;
  try {
    const status = await localApi('/api/calendar/status');
    if (JSON.stringify(status) !== JSON.stringify(STATE.calendar)) {
      setCalendarStatus(status);
      refreshActiveViews();
    }
  } catch {
    // Keep the last confirmed status when the PC is temporarily unreachable.
  } finally {
    calendarPolling = false;
  }
}

setInterval(pollCalendarQueue, 6000);
