"""Cola privada de altas en el calendario principal de Google."""
import json
import logging
import os
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from threading import Lock
from time import monotonic, sleep, time

from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import AuthorizedSession
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from requests.exceptions import RequestException

PRIVATE = Path(os.environ.get('OBSIDIAN_PERSONAL_STATE_DIR') or
               (Path.home() / 'AppData' / 'Local' / 'ObsidianPersonalSync'))
CLIENT = PRIVATE / 'client_secret.json'
TOKEN = PRIVATE / 'calendar_write_token.json'
OUTBOX = PRIVATE / 'calendar_outbox'
SCOPE = ['https://www.googleapis.com/auth/calendar.events.owned']
ENDPOINT = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
ZONE = 'America/Argentina/Buenos_Aires'
COLORS = {'Personal': '4', 'Facultad UTN': '5', 'Escuela ProA': '7',
          'Hacking': '2', 'Proyectos': '3', 'Sistema': '8'}
REVERSE_COLORS = {value: key for key, value in COLORS.items()}
INTERVAL = 10
EVENT_ID = re.compile(r'[0-9a-f]{32}')
LOCK = Lock()
authorization = None


def text(data, field, limit):
    value = data.get(field, '')
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f'Campo inválido: {field}')
    return value.strip()


def calendar_payload(data, event_id):
    title = text(data, 'title', 200)
    day_text = text(data, 'date', 10)
    if not title or any(ch in title for ch in '\r\n') or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day_text):
        raise ValueError('Ingresá un título y una fecha válidos.')
    try:
        day = date.fromisoformat(day_text)
        tomorrow = day + timedelta(days=1)
    except (ValueError, OverflowError):
        raise ValueError('La fecha del evento no es válida.') from None
    hour = text(data, 'time', 5)
    color = text(data, 'color', 30)
    if color not in COLORS and color:
        raise ValueError('Elegí un color de la lista.')
    payload = {'id': event_id, 'summary': title,
               'start': {'date': day_text}, 'end': {'date': tomorrow.isoformat()}}
    description = text(data, 'description', 4000)
    if description:
        payload['description'] = description
    if color:
        payload['colorId'] = COLORS[color]
    if hour:
        minutes = data.get('minutes', 60)
        if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', hour) or type(minutes) is not int or not 1 <= minutes <= 1440:
            raise ValueError('Ingresá una hora y una duración válidas.')
        start = datetime.fromisoformat(day_text + 'T' + hour)
        end = start + timedelta(minutes=minutes)
        payload['start'] = {'dateTime': start.isoformat(timespec='seconds'), 'timeZone': ZONE}
        payload['end'] = {'dateTime': end.isoformat(timespec='seconds'), 'timeZone': ZONE}
    return payload


def enqueue(data):
    event_id = data.get('id')
    if not isinstance(event_id, str) or not EVENT_ID.fullmatch(event_id):
        raise ValueError('El identificador del evento no es válido.')
    payload = calendar_payload(data, event_id)
    path = OUTBOX / (event_id + '.json')
    with LOCK:
        OUTBOX.mkdir(parents=True, exist_ok=True)
        saved = read_json(path) if path.exists() else None
        if saved:
            if saved.get('action') == 'delete':
                raise ValueError('El evento se está eliminando de Google Calendar.')
            action = 'update' if saved.get('status') == 'synced' else saved.get('action', 'create')
            if saved['payload'] == payload and saved['status'] != 'error' and action == saved.get('action', 'create'):
                return saved
        else:
            action = 'create'
        saved = {'payload': payload, 'action': action, 'status': 'pending'}
        write_json(path, saved)
    return saved


def remove(data):
    event_id = data.get('id')
    if not isinstance(event_id, str) or not EVENT_ID.fullmatch(event_id):
        raise ValueError('El identificador del evento no es válido.')
    path = OUTBOX / (event_id + '.json')
    with LOCK:
        OUTBOX.mkdir(parents=True, exist_ok=True)
        saved = read_json(path) if path.exists() else None
        if saved and saved.get('status') != 'synced':
            path.unlink(missing_ok=True)
            return {'id': event_id, 'action': 'delete', 'status': 'done'}
        payload = saved['payload'] if saved else {'id': event_id}
        record = {'payload': payload, 'action': 'delete', 'status': 'pending'}
        write_json(path, record)
    return {'id': event_id, 'action': 'delete', 'status': 'pending'}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def atomic_text(path, content):
    pending = path.with_suffix('.tmp')
    pending.write_text(content, encoding='utf-8')
    pending.replace(path)


def write_json(path, data):
    atomic_text(path, json.dumps(data, ensure_ascii=False))


def expose(saved):
    payload = saved['payload']
    return {'id': payload['id'], 'title': payload['summary'],
            'start': payload['start'].get('dateTime') or payload['start']['date'],
            'end': payload['end'].get('dateTime') or payload['end']['date'],
            'local_time': 'dateTime' in payload['start'],
            'color_id': payload.get('colorId', ''), 'url': saved.get('url', ''),
            'color': REVERSE_COLORS.get(payload.get('colorId', ''), ''),
            'description': payload.get('description', ''),
            'status': saved['status'], 'error': saved.get('error', '')}


def overview():
    events, deletes = [], []
    for path in OUTBOX.glob('*.json'):
        try:
            saved = read_json(path)
            if saved.get('action') == 'delete':
                deletes.append({'id': saved['payload']['id'], 'status': saved['status'],
                                'error': saved.get('error', '')})
                continue
            events.append(expose(saved))
        except (OSError, ValueError, KeyError):
            logging.warning('No se pudo leer un evento de la cola local.')
    return {'configured': CLIENT.is_file(), 'authorized': TOKEN.is_file(),
            'needs_authorization': any(event['error'] == 'Revisá el permiso de Google Calendar.'
                                       for event in events + deletes),
            'events': sorted(events, key=lambda item: (item['start'], item['title'])),
            'deletes': deletes}


def begin_authorization(redirect_uri):
    global authorization
    if not CLIENT.is_file():
        raise ValueError('Falta el cliente de escritorio de Google en la carpeta privada de sincronización.')
    with LOCK:
        flow = InstalledAppFlow.from_client_secrets_file(
            str(CLIENT), SCOPE, redirect_uri=redirect_uri, autogenerate_code_verifier=True)
        url, state = flow.authorization_url(access_type='offline', prompt='consent')
        authorization = (state, flow, monotonic() + 600)
    return url


def finish_authorization(state, code):
    global authorization
    with LOCK:
        pending = authorization
        if not pending or pending[0] != state or pending[2] < monotonic():
            return False
        authorization = None
        if not code:
            return False
        _, flow, _ = pending
        flow.fetch_token(code=code, timeout=15)
        creds = flow.credentials
        if not creds.refresh_token or (creds.granted_scopes and not set(SCOPE).issubset(creds.granted_scopes)):
            return False
        PRIVATE.mkdir(parents=True, exist_ok=True)
        atomic_text(TOKEN, creds.to_json())
        return True


def send_event(session, payload):
    params = {'sendUpdates': 'none'}
    response = session.post(ENDPOINT, params=params, json=payload, timeout=15)
    if response.status_code == 409:
        # A previous request may have reached Google before its response was lost.
        response = session.get(ENDPOINT + '/' + payload['id'], timeout=15)
    response.raise_for_status()
    event = response.json()
    if event.get('id') != payload['id']:
        raise ValueError('Google no devolvió el evento esperado.')
    return event


def update_event(session, payload):
    body = {key: value for key, value in payload.items() if key != 'id'}
    response = session.patch(ENDPOINT + '/' + payload['id'], params={'sendUpdates': 'none'},
                             json=body, timeout=15)
    if response.status_code in (404, 410):
        return send_event(session, payload)
    response.raise_for_status()
    event = response.json()
    if event.get('id') != payload['id']:
        raise ValueError('Google no devolvió el evento esperado.')
    return event


def remove_event(session, event_id):
    response = session.delete(ENDPOINT + '/' + event_id, params={'sendUpdates': 'none'}, timeout=15)
    if response.status_code in (204, 404, 410):
        return
    response.raise_for_status()


def publish_pending():
    if not TOKEN.is_file():
        return
    waiting = []
    for path in OUTBOX.glob('*.json'):
        try:
            saved = read_json(path)
            if saved['status'] != 'synced' and saved.get('retry_at', 0) <= time():
                waiting.append((path, saved))
        except (OSError, ValueError, KeyError):
            logging.warning('No se pudo leer un evento pendiente.')
    if not waiting:
        return
    try:
        creds = Credentials.from_authorized_user_file(str(TOKEN), SCOPE)
    except (ValueError, OSError):
        for path, saved in waiting:
            retry(path, saved, 'La conexión de Calendar requiere revisión.')
        return
    with AuthorizedSession(creds) as session:
        for path, saved in waiting[:20]:
            action = saved.get('action', 'create')
            try:
                if action == 'delete':
                    remove_event(session, saved['payload']['id'])
                    with LOCK:
                        path.unlink(missing_ok=True)
                    continue
                created = (update_event(session, saved['payload']) if action == 'update'
                           else send_event(session, saved['payload']))
            except (GoogleAuthError, RequestException, ValueError) as error:
                response = getattr(error, 'response', None)
                status = getattr(response, 'status_code', None)
                message = ('Revisá el permiso de Google Calendar.'
                           if isinstance(error, GoogleAuthError) or status in (401, 403)
                           else 'Google Calendar no confirmó el envío. Se reintentará.')
                retry(path, saved, message)
                continue
            write_json(path, {'payload': saved['payload'], 'action': action, 'status': 'synced',
                              'url': str(created.get('htmlLink', ''))})


def retry(path, saved, message):
    attempts = saved.get('attempts', 0) + 1
    delay = min(900, 10 * 2 ** min(attempts, 7))
    write_json(path, {**saved, 'status': 'error', 'attempts': attempts,
                      'error': message, 'retry_at': time() + delay})


def run_worker():
    while True:
        try:
            publish_pending()
        except OSError:
            logging.warning('No se pudo actualizar la cola local de Calendar.')
        sleep(INTERVAL)
