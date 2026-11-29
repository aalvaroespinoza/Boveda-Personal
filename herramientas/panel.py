"""API local para la bóveda. Iniciar con: python herramientas/panel.py"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import csv
import base64
import binascii
import json
import re
import uuid
from datetime import date, datetime
from decimal import Decimal
import sys
import subprocess
from urllib.parse import parse_qs
from threading import Lock, Thread

from google.auth.exceptions import GoogleAuthError
from oauthlib.oauth2 import OAuth2Error
from requests.exceptions import RequestException

if __name__ == '__main__' and not __package__:
    import calendar_sync
    import second_brain
else:
    from herramientas import calendar_sync
    from herramientas import second_brain

ROOT = Path(__file__).resolve().parents[1]
TASK_WRITE = Lock()
METRICS_RUN = Lock()
TASKS_SYNC_RUN = Lock()
NO_CONSOLE = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
LOOPBACK_HOSTS = {'127.0.0.1:4320', 'localhost:4320'}
ALLOWED_HOSTS = {'127.0.0.1:4320', 'localhost:4320', 'alvaro.tail6efed3.ts.net'}
ALLOWED_ORIGINS = {'http://127.0.0.1:4320', 'http://localhost:4320',
                   'https://alvaro.tail6efed3.ts.net'}


def notes(folder):
    result = []
    for path in (ROOT / folder).rglob('*.md'):
        body = path.read_text(encoding='utf-8')
        title = re.search(r'^#\s+(.+)$', body, re.M)
        result.append({'path': path.relative_to(ROOT).as_posix(),
                       'title': title.group(1) if title else path.stem,
                       'updated': path.stat().st_mtime})
    return sorted(result, key=lambda x: x['updated'], reverse=True)


def rows(path):
    with (ROOT / path).open(newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def amount_cents(value, allow_zero=False):
    raw = str(value).strip()
    if not re.fullmatch(r'\d+(?:[.,]\d{1,2})?', raw):
        raise ValueError('Importe inválido: usá pesos y hasta dos decimales')
    cents = int(Decimal(raw.replace(',', '.')) * 100)
    if cents < 0 or (cents == 0 and not allow_zero):
        raise ValueError('El importe debe ser positivo')
    return cents


def field(body, name):
    match = re.search(rf'^{re.escape(name)}:[ \t]*(.*)$', body, re.M)
    raw = match.group(1).strip() if match else ''
    if raw.startswith('"'):
        try:
            return json.loads(raw)
        except ValueError:
            pass
    return raw


def clean_text_preview(body, max_len=220):
    if not body:
        return ''
    t = re.sub(r'^---\s*\n[\s\S]*?\n---\s*', '', body)
    t = re.sub(r'^#+\s+.*$', '', t, flags=re.M)
    t = re.sub(r'\[![^\]]+\]\s*', '', t)
    t = re.sub(r'!\[.*?\](?:\(.*?\)|\[.*?\])', '', t)
    t = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', r'\1', t)
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', t)
    t = re.sub(r'<[^>]+>', '', t)
    t = re.sub(r'[*_`#>]', '', t)
    lines = []
    for line in t.split('\n'):
        s = line.strip()
        if not s:
            continue
        if s.startswith(('Inicio', 'Mis días', 'http://', 'https://')) and len(s) < 80:
            continue
        lines.append(s)
    clean = ' '.join(lines)
    clean = re.sub(r'\s+', ' ', clean).strip()
    return clean[:max_len]


def clean_link(val):
    if not val:
        return ''
    m = re.search(r'\[\[(?:[^|\]]*\|)?([^\]]+)\]\]', str(val))
    return m.group(1).split('/')[-1] if m else str(val).split('/')[-1].replace('.md', '')


def extract_aliases(body):
    match = re.search(r'^aliases:\s*(\[.*?\]|.+)$', body, re.M)
    if not match:
        return []
    raw = match.group(1).strip()
    if raw.startswith('[') and raw.endswith(']'):
        raw = raw[1:-1]
    items = [a.strip().strip('"\'') for a in raw.split(',') if a.strip()]
    return items[:3]


def section(body, heading, full=False):
    match = re.search(rf'^##[ \t]+{re.escape(heading)}[ \t]*\n(.*?)(?=^##[ \t]+|\Z)', body, re.M | re.S)
    if not match:
        return ''
    return match.group(1).strip() if full else clean_text_preview(match.group(1), max_len=400)


def project_notes():
    result = []
    for path in (ROOT / '02 Proyectos').rglob('*.md'):
        if path.name in ('Proyectos.md', 'AGENTS.md'):
            continue
        body = path.read_text(encoding='utf-8')
        title = re.search(r'^#\s+(.+)$', body, re.M)
        result.append({'path': path.relative_to(ROOT).as_posix(),
                       'title': title.group(1) if title else path.stem,
                       'status': field(body, 'estado') or 'activo',
                       'area': clean_link(field(body, 'area')),
                       'current': section(body, 'Estado actual'),
                       'next_step': section(body, 'Próximo paso'),
                       'result': section(body, 'Resultado buscado'),
                       'detail': {heading: section(body, heading, full=True) for heading in (
                           'Resultado buscado', 'Estado actual', 'Próximo paso', 'Decisiones',
                           'Fuentes y archivos', 'Historial breve', 'Hitos')},
                       'updated': path.stat().st_mtime})
    return sorted(result, key=lambda x: (x['status'] != 'activo', -x['updated']))


def task_notes():
    result = []
    try:
        baseline = calendar_sync.read_json(calendar_sync.PRIVATE / 'state.json')
    except (OSError, ValueError):
        baseline = {}
    for path in (ROOT / '06 Tareas').glob('*.md'):
        body = path.read_text(encoding='utf-8')
        heading = re.search(r'^#\s+(.+)$', body, re.M)
        title = heading.group(1) if heading else path.stem
        status = field(body, 'estado')
        due = field(body, 'fecha')
        google_id = field(body, 'google_id')
        current = {'title': title, 'due': due, 'status':
                   'completed' if status in ('completada', 'pendiente_sincronizacion') else 'needsAction'}
        result.append({'id': path.stem, 'title': title, 'status': status, 'due': due,
                       'google_synced': bool(google_id and isinstance(baseline, dict)
                                             and baseline.get(google_id) == current),
                       'priority': field(body, 'prioridad'), 'time': field(body, 'hora'),
                       'duration': field(body, 'duracion'), 'area': field(body, 'area'),
                       'project': field(body, 'proyecto'),
                       'context': body.split('Contexto:', 1)[-1].strip()[:500] if 'Contexto:' in body else '',
                       'path': path.relative_to(ROOT).as_posix()})
    return sorted(result, key=lambda x: (x['status'] == 'completada', x['due'] or '9999', x['title'].casefold()))


def balances(openings, moves, through=None):
    result = {r['cuenta']: int(r['saldo_centavos']) for r in openings}
    for row in moves:
        if through and row['fecha'] > through:
            continue
        source, amount = row['cuenta_origen'], int(row['importe_centavos'])
        if source not in result:
            continue
        result[source] += amount if row['tipo'] == 'ingreso' else -amount
        if row['tipo'] == 'transferencia' and row['cuenta_destino'] in result:
            result[row['cuenta_destino']] += amount
    return result


def study_notes():
    result = []
    for folder in ('Hacking/Temas', 'Hacking/Cursos', '04 Conocimiento'):
        target = ROOT / folder
        if not target.exists():
            continue
        for file_path in target.rglob('*.md'):
            if file_path.name in ('AGENTS.md',) or 'Fuentes' in file_path.parts:
                continue
            try:
                body = file_path.read_text(encoding='utf-8')
                title_match = re.search(r'^#\s+(.+)$', body, re.M)
                title = title_match.group(1) if title_match else file_path.stem
                topic = file_path.parent.name
                aliases = extract_aliases(body)
                preview = clean_text_preview(body)
                result.append({
                    'path': file_path.relative_to(ROOT).as_posix(),
                    'title': title,
                    'topic': topic,
                    'aliases': aliases,
                    'updated': file_path.stat().st_mtime,
                    'preview': preview
                })
            except Exception:
                pass
    return sorted(result, key=lambda x: -x['updated'])[:30]


def recent_notes():
    result = []
    skip_dirs = {'.obsidian', 'herramientas', 'Plantillas', 'tests', 'supabase', 'web'}
    for p in ROOT.rglob('*.md'):
        if any(part in skip_dirs or part.startswith('.') for part in p.parts):
            continue
        if p.name in ('AGENTS.md',):
            continue
        try:
            result.append({
                'path': p.relative_to(ROOT).as_posix(),
                'title': p.stem,
                'updated': p.stat().st_mtime,
                'folder': p.parent.relative_to(ROOT).as_posix()
            })
        except Exception:
            pass
    return sorted(result, key=lambda x: -x['updated'])[:20]


def task_fields(data):
    title = str(data.get('title', '')).strip()
    if not title or len(title) > 200 or '\n' in title or '\r' in title:
        raise ValueError('Título de una línea requerido (máximo 200 caracteres)')
    due = str(data.get('due', '')).strip()
    if due and (not re.fullmatch(r'\d{4}-\d{2}-\d{2}', due) or not date.fromisoformat(due)):
        raise ValueError('Fecha inválida')
    hour = str(data.get('time', ''))
    if hour and (not due or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', hour)):
        raise ValueError('Asigná una fecha y una hora válida')
    project = str(data.get('project', ''))
    if project and project not in {p['path'] for p in project_notes()}:
        raise ValueError('Proyecto no encontrado')
    priority = data.get('priority', 'normal')
    if priority not in ('alta', 'normal', 'baja'):
        raise ValueError('Prioridad inválida')
    return title, {'fecha': due, 'hora': hour, 'prioridad': priority,
                   'proyecto': json.dumps(project, ensure_ascii=False),
                   'duracion': json.dumps(str(data.get('duration', ''))[:20], ensure_ascii=False),
                   'area': json.dumps(str(data.get('area', ''))[:80], ensure_ascii=False)}


def dashboard():
    projects = project_notes()
    tasks = task_notes() if (ROOT / '06 Tareas').exists() else []
    inbox = [n for n in notes('01 Entrada') if not n['path'].endswith('/Entrada.md')]
    openings = rows('datos/saldos_iniciales.csv')
    moves = rows('datos/movimientos.csv')
    balance = balances(openings, moves)
    reconciliations = rows('datos/conciliaciones.csv') if (ROOT / 'datos' / 'conciliaciones.csv').exists() else []
    last_reconciliation = {}
    for row in reconciliations:
        last_reconciliation[row['cuenta']] = {'fecha': row['fecha'], 'estado': row['estado'],
                                              'diferencia': f"{Decimal(row['diferencia_centavos']) / 100:.2f}"}
    captures = sorted((ROOT / '08 Automatizacion' / 'Entradas').glob('*.json'), reverse=True) if (ROOT / '08 Automatizacion' / 'Entradas').exists() else []
    latest = json.loads(captures[0].read_text(encoding='utf-8')) if captures else None
    findings_note = ROOT / '08 Automatizacion' / 'Hallazgos.md'
    findings = [line.removeprefix('- ') for line in findings_note.read_text(encoding='utf-8').splitlines()
                if line.startswith('- ')] if findings_note.is_file() else []
    activity = ROOT / '08 Automatizacion' / 'Actividad'
    recent_runs = []
    for log in sorted(activity.glob('[0-9][0-9][0-9][0-9]-[0-9][0-9].md'), reverse=True)[:2]:
        recent_runs.extend(reversed([line[2:] for line in log.read_text(encoding='utf-8').splitlines()
                                     if line.startswith('- ')]))
    return {'projects': projects, 'tasks': tasks, 'inbox': inbox,
            'study_notes': study_notes(),
            'recent_notes': recent_notes(),
            'vault_name': 'Boveda Personal',
            'study_stage': {
                'course': 'Introducción al Hacking',
                'stage': '03 / Reconocimiento',
                'current_topic': 'Nmap',
                'note_path': 'Hacking/Cursos/Hack4u/Introducción al Hacking · Mi apunte.md',
                'machete_path': 'Hacking/Temas/Reconocimiento/Nmap - Comandos.md',
                'home_path': 'Hacking/00_Ciberseguridad.md'
            },
            'finance': {k: f'{Decimal(v) / 100:.2f}' for k, v in balance.items()},
            'reconciliation': last_reconciliation,
            'movements': len(moves),
            'reviewed_movements': [r for r in reversed(moves) if r.get('estado') == 'revisado'],
            'findings': findings,
            'automation_activity': recent_runs[:12],
            'second_brain': second_brain.overview(ROOT),
            'calendar': calendar_sync.overview(),
            'external': latest.get('data', {}) if latest else {},
            'external_capture': {'captured': latest.get('captured'),
                                 'counts': {k: len(v) for k, v in latest.get('data', {}).items()},
                                 'errors': latest.get('errors', {})} if latest else None}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # pythonw.exe no tiene stderr; el registro predeterminado cortaría la respuesta.
        pass

    def send(self, status, data, content_type='application/json; charset=utf-8'):
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.end_headers()
        self.wfile.write(body)

    def allowed_request(self):
        host = self.headers.get('Host', '').lower()
        if host not in ALLOWED_HOSTS:
            return False
        if self.headers.get('Sec-Fetch-Site', '').lower() == 'cross-site':
            return False
        origin = self.headers.get('Origin', '')
        return not origin or origin in ALLOWED_ORIGINS

    def redirect(self, location):
        self.send_response(303)
        self.send_header('Location', location)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        query = parse_qs(parsed.query)
        if parsed.path == '/' and 'state' in query and ('code' in query or 'error' in query):
            if self.headers.get('Host', '').lower() not in LOOPBACK_HOSTS:
                return self.send(403, {'error': 'Abrí Bóveda Personal desde esta PC para conectar Calendar.'})
            try:
                ok = calendar_sync.finish_authorization(query.get('state', [''])[0],
                                                        query.get('code', [''])[0])
            except (ValueError, OSError, OAuth2Error, GoogleAuthError, RequestException):
                ok = False
            return self.redirect('/?calendar=' + ('connected' if ok else 'authorization-failed') + '#tareas')
        if not self.allowed_request():
            return self.send(403, {'error': 'Origen no permitido'})
        path = parsed.path
        if path == '/panel.html':
            self.send_response(302)
            self.send_header('Location', '/')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        if path == '/api/health':
            return self.send(200, {'ok': True})
        if path == '/api/dashboard':
            return self.send(200, dashboard())
        if path == '/api/second-brain/status':
            return self.send(200, second_brain.overview(ROOT))
        if path == '/api/calendar/status':
            return self.send(200, calendar_sync.overview())
        if path == '/api/note':
            query = parse_qs(urlparse(self.path).query)
            note_path = query.get('path', [''])[0].strip()
            if not note_path or '..' in note_path:
                return self.send(400, {'error': 'Ruta de nota inválida'})
            target = (ROOT / note_path).resolve()
            if not str(target).startswith(str(ROOT)) or not target.exists() or not target.is_file():
                return self.send(404, {'error': 'Nota no encontrada'})
            try:
                content = target.read_text(encoding='utf-8')
                return self.send(200, {
                    'path': note_path,
                    'title': target.stem,
                    'content': content,
                    'updated': target.stat().st_mtime
                })
            except Exception as e:
                return self.send(500, {'error': f'Error al leer nota: {e}'})
        static_files = {
            '/': ('boveda-workspace.html', 'text/html; charset=utf-8'),
            '/boveda-workspace.js': ('boveda-workspace.js', 'application/javascript; charset=utf-8'),
            '/boveda-data.js': ('boveda-data.js', 'application/javascript; charset=utf-8'),
            '/boveda-sections.js': ('boveda-sections.js', 'application/javascript; charset=utf-8'),
            '/boveda-calendar.js': ('boveda-calendar.js', 'application/javascript; charset=utf-8'),
            '/boveda-adapter.css': ('boveda-adapter.css', 'text/css; charset=utf-8'),
            '/boveda-lucide.js': ('boveda-lucide.js', 'application/javascript; charset=utf-8'),
            '/boveda-tailwind.js': ('boveda-tailwind.js', 'application/javascript; charset=utf-8'),
            '/boveda-motion.js': ('boveda-motion.js', 'application/javascript; charset=utf-8'),
            '/boveda-pwa.js': ('boveda-pwa.js', 'application/javascript; charset=utf-8'),
            '/anime.umd.min.js': ('anime.umd.min.js', 'application/javascript; charset=utf-8'),
            '/sw.js': ('sw.js', 'application/javascript; charset=utf-8'),
            '/manifest.webmanifest': ('manifest.webmanifest', 'application/manifest+json; charset=utf-8'),
            '/favicon.svg': ('favicon.svg', 'image/svg+xml'),
            '/icon-192.png': ('icon-192.png', 'image/png'),
            '/icon-512.png': ('icon-512.png', 'image/png'),
            '/icon-maskable-512.png': ('icon-maskable-512.png', 'image/png'),
            '/apple-touch-icon.png': ('apple-touch-icon.png', 'image/png'),
            '/boveda-inter.woff2': ('boveda-inter.woff2', 'font/woff2'),
            '/boveda-mono.woff2': ('boveda-mono.woff2', 'font/woff2'),
        }
        if path in static_files:
            filename, ctype = static_files[path]
            target = ROOT / 'herramientas' / filename
            if target.exists():
                return self.send(200, target.read_bytes(), ctype)
        return self.send(404, {'error': 'No encontrado'})

    def do_POST(self):
        if not self.allowed_request():
            return self.send(403, {'error': 'Origen no permitido'})
        path = urlparse(self.path).path
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.send(400, {'error': 'Longitud inválida'})
        limit = 12 * 1024 * 1024 if path in ('/api/attachment', '/api/note') else 65536
        if length < 0 or length > limit:
            return self.send(413, {'error': 'Contenido demasiado grande'})
        try:
            data = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            return self.send(400, {'error': 'JSON inválido'})
        if not isinstance(data, dict):
            return self.send(400, {'error': 'Objeto JSON requerido'})
        if path == '/api/second-brain/run':
            return self.send(200, second_brain.run(ROOT, project_notes(), task_notes()))
        if path == '/api/second-brain/proposal':
            try:
                result = second_brain.update(ROOT, str(data.get('id', '')), str(data.get('state', '')),
                                             str(data.get('postpone_until', '')))
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            return self.send(200, result)
        if path == '/api/second-brain/research-request':
            try:
                result = second_brain.request_research(ROOT, data.get('title', ''), data.get('question', ''),
                                                       str(data.get('proposal_id', '')))
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            return self.send(200, result)
        if path == '/api/second-brain/chat':
            try:
                result = second_brain.chat(ROOT, str(data.get('id', '')), data.get('message', ''),
                                           bool(data.get('general', False)))
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            return self.send(200, result)
        if path == '/api/automation/metrics':
            if not METRICS_RUN.acquire(blocking=False):
                return self.send(409, {'error': 'El recolector ya está ejecutándose.'})
            try:
                result = subprocess.run(
                    [sys.executable, '-B', str(ROOT / 'herramientas' / 'recolector_diario.py')],
                    cwd=ROOT, capture_output=True, timeout=25, check=False)
                if result.returncode:
                    return self.send(500, {'error': 'El recolector de métricas terminó con un error.'})
                return self.send(200, {'message': 'Métricas actualizadas. La ejecución quedó registrada en Actividad.'})
            except (OSError, subprocess.TimeoutExpired):
                return self.send(503, {'error': 'No se pudo completar la ejecución del recolector.'})
            finally:
                METRICS_RUN.release()
        if path == '/api/tasks/sync':
            if not TASKS_SYNC_RUN.acquire(blocking=False):
                return self.send(409, {'error': 'La sincronización de Google Tasks ya está en curso.'})
            try:
                result = subprocess.run(
                    [sys.executable, '-B', str(ROOT / 'herramientas' / 'tareas_sync.py')],
                    cwd=ROOT, capture_output=True, timeout=90, check=False,
                    creationflags=NO_CONSOLE)
                if result.returncode:
                    return self.send(500, {'error': 'La sincronización no se completó. Revisá los conflictos o la autorización de Google Tasks.'})
                return self.send(200, {'message': 'Google Tasks se sincronizó. Los conflictos, si los hubiera, quedaron registrados para revisión.'})
            except (OSError, subprocess.TimeoutExpired):
                return self.send(503, {'error': 'No se pudo completar la sincronización de Google Tasks.'})
            finally:
                TASKS_SYNC_RUN.release()
        if path == '/api/calendar/events/delete':
            try:
                removed = calendar_sync.remove(data)
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            except OSError:
                return self.send(503, {'error': 'No se pudo quitar el evento de la cola local.'})
            return self.send(202, removed)
        if path == '/api/calendar/events':
            try:
                saved = calendar_sync.enqueue(data)
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            except OSError:
                return self.send(503, {'error': 'No se pudo guardar el evento en la cola local.'})
            return self.send(202, calendar_sync.expose(saved))
        if path == '/api/calendar/oauth':
            if self.headers.get('Host', '').lower() not in LOOPBACK_HOSTS:
                return self.send(403, {'error': 'Conectá Google Calendar desde la PC que ejecuta el panel.'})
            try:
                url = calendar_sync.begin_authorization('http://127.0.0.1:4320/')
            except (ValueError, OSError):
                return self.send(409, {'error': 'Revisá el cliente OAuth de escritorio o la conexión de Google Calendar.'})
            return self.send(200, {'url': url})
        if path == '/api/note':
            note_path = str(data.get('path', '')).strip()
            content = str(data.get('content', ''))
            if not note_path or '..' in note_path:
                return self.send(400, {'error': 'Ruta inválida'})
            target = (ROOT / note_path).resolve()
            if not target.is_relative_to(ROOT):
                return self.send(403, {'error': 'Acceso no permitido fuera de la bóveda'})
            if 'expected_updated' in data:
                if not target.is_file() or target.suffix != '.md' or (
                    target.relative_to(ROOT).parts[0] not in ('02 Proyectos', '04 Conocimiento')
                ):
                    return self.send(403, {'error': 'Esta nota no admite edición desde el espacio de trabajo'})
                with TASK_WRITE:
                    if target.stat().st_mtime != data['expected_updated']:
                        return self.send(409, {'error': 'La nota cambió en disco. Volvé a abrirla antes de guardar.'})
                    pending = target.with_suffix('.md.tmp')
                    pending.write_text(content, encoding='utf-8')
                    pending.replace(target)
                return self.send(200, {'ok': True, 'path': note_path})
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding='utf-8')
            return self.send(200, {'ok': True, 'path': note_path})
        if path == '/api/scratchpad':
            content = str(data.get('content', '')).strip()
            if not content:
                return self.send(400, {'error': 'El apunte no puede estar vacío'})
            ts = datetime.now()
            first_line = content.split('\n', 1)[0].replace('#', '').strip()[:50]
            clean_title = re.sub(r'[\\/*?:"<>|]', '', first_line) or 'Apunte rápido'
            filename = f"{clean_title} · {ts.strftime('%Y-%m-%d %H%M')}.md"
            target = ROOT / '01 Entrada' / filename
            target.parent.mkdir(parents=True, exist_ok=True)
            note_body = f"---\ntipo: apunte_rapido\ncreado: {ts.astimezone().isoformat()}\norigen: scratchpad\n---\n# {clean_title}\n\n{content}\n"
            target.write_text(note_body, encoding='utf-8')
            return self.send(201, {'ok': True, 'path': target.relative_to(ROOT).as_posix(), 'title': clean_title})
        if path == '/api/study-note':
            title = str(data.get('title', '')).strip()
            topic = str(data.get('topic', 'Estudio')).strip()
            source_url = str(data.get('url', '')).strip()
            channel = str(data.get('channel', '')).strip()
            notes_body = str(data.get('notes', '')).strip()
            if not title:
                return self.send(400, {'error': 'Título de apunte requerido'})
            clean_title = re.sub(r'[\\/*?:"<>|]', '', title)[:70]
            target = ROOT / '04 Conocimiento' / f"{clean_title}.md"
            target.parent.mkdir(parents=True, exist_ok=True)
            now_iso = datetime.now().astimezone().isoformat()
            note_content = (
                f"---\n"
                f"tipo: apunte_estudio\n"
                f"tema: {json.dumps(topic, ensure_ascii=False)}\n"
                f"fuente: {json.dumps(source_url, ensure_ascii=False)}\n"
                f"canal: {json.dumps(channel, ensure_ascii=False)}\n"
                f"creado: {now_iso}\n"
                f"---\n"
                f"# {clean_title}\n\n"
                f"> **Fuente de estudio:** [{channel or 'Video/Artículo'}]({source_url})\n\n"
                f"## Apuntes y conceptos clave\n\n"
                f"{notes_body or '- '}\n\n"
                f"## Comandos y práctica\n\n"
                f"```bash\n# Comandos o notas prácticas\n```\n\n"
                f"## Conexiones\n\n"
                f"- [[Hacking/00_Ciberseguridad|Mi espacio de estudio]]\n"
            )
            target.write_text(note_content, encoding='utf-8')
            return self.send(201, {'ok': True, 'path': target.relative_to(ROOT).as_posix(), 'title': clean_title})
        if path == '/api/attachment':
            return self.attachment(data)
        if re.fullmatch(r'/api/task/[A-Za-z0-9_-]{1,128}/edit', path):
            return self.edit_task(path.split('/')[3], data)
        if path.startswith('/api/task/') and path.endswith('/complete'):
            task_id = path.split('/')[3]
            if not re.fullmatch(r'[A-Za-z0-9_-]{1,128}', task_id):
                return self.send(400, {'error': 'Identificador inválido'})
            target = ROOT / '06 Tareas' / (task_id + '.md')
            if not target.exists():
                return self.send(404, {'error': 'Tarea no encontrada'})
            body = target.read_text(encoding='utf-8')
            target.write_text(re.sub(r'^estado:.*$', 'estado: pendiente_sincronizacion', body, count=1, flags=re.M), encoding='utf-8')
            return self.send(200, {'path': target.relative_to(ROOT).as_posix(), 'estado': 'pendiente_sincronizacion'})
        if path == '/api/movement':
            return self.movement(data)
        if path == '/api/opening':
            return self.opening(data)
        if path == '/api/reconciliation':
            return self.reconciliation(data)
        title = str(data.get('title', '')).strip()
        if not title or len(title) > 200 or '\n' in title or '\r' in title:
            return self.send(400, {'error': 'Título de una línea requerido (máximo 200 caracteres)'})
        name = str(uuid.uuid4()) + '.md'
        if path == '/api/inbox':
            folder = ROOT / '01 Entrada'
            source = str(data.get('source', 'Otra')).strip()
            if source not in ('WhatsApp', 'Instagram', 'YouTube', 'Gmail', 'Otra'):
                return self.send(400, {'error': 'Origen inválido'})
            content = f'---\ntipo: entrada\norigen: {source}\nestado: pendiente\n---\n# {title}\n\n{str(data.get("body", ""))[:8000]}\n'
        elif path == '/api/task':
            folder = ROOT / '06 Tareas'
            try:
                title, fields = task_fields(data)
            except ValueError as exc:
                return self.send(400, {'error': str(exc)})
            metadata = '\n'.join(f'{key}: {value}' for key, value in fields.items())
            status = 'pendiente_sincronizacion' if data.get('completed') is True else 'pendiente'
            project = data.get('project', '')
            project_link = f'[[{project[:-3]}]]' if project else ''
            content = f'---\ntipo: tarea\ntask_id: {name[:-3]}\ngoogle_id:\nestado: {status}\n{metadata}\n---\n# {title}\n\nProyecto: {project_link}\n\nContexto: {str(data.get("context", ""))[:8000]}\n'
        elif path == '/api/project':
            folder = ROOT / '02 Proyectos'
            area = str(data.get('area', '')).strip()
            if len(area) > 80 or '\n' in area or '\r' in area:
                return self.send(400, {'error': 'Área inválida'})
            result = str(data.get('result', '')).strip()[:2000]
            current = str(data.get('current', '')).strip()[:2000]
            next_step = str(data.get('next_step', '')).strip()[:1000]
            content = f'---\ntipo: proyecto\nestado: activo\narea: {json.dumps(area, ensure_ascii=False)}\nfecha_revision:\n---\n# {title}\n\n## Resultado buscado\n\n{result}\n\n## Estado actual\n\n{current}\n\n## Próximo paso\n\n{next_step}\n\n## Decisiones\n\n## Fuentes y archivos\n\n## Historial breve\n'
        else:
            return self.send(404, {'error': 'No encontrado'})
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / name
        target.write_text(content, encoding='utf-8')
        return self.send(201, {'path': target.relative_to(ROOT).as_posix()})

    def edit_task(self, task_id, data):
        target = ROOT / '06 Tareas' / (task_id + '.md')
        try:
            title, fields = task_fields(data)
        except ValueError as exc:
            return self.send(400, {'error': str(exc)})
        with TASK_WRITE:
            if not target.is_file():
                return self.send(404, {'error': 'Tarea no encontrada'})
            body = target.read_text(encoding='utf-8')
            meta = re.match(r'\A---\n(.*?)\n---\n', body, re.S)
            if not meta:
                return self.send(409, {'error': 'La tarea no tiene metadatos válidos'})
            header, content = meta.group(1), body[meta.end():]
            if data.get('completed') is True and field(header, 'estado') != 'completada':
                fields['estado'] = 'pendiente_sincronizacion'
            if data.get('completed') is False and field(header, 'estado') in ('completada', 'pendiente_sincronizacion'):
                fields['estado'] = 'pendiente'
            for key, value in fields.items():
                line = f'{key}: {value}'
                header, count = re.subn(rf'^{key}:.*$', lambda _: line, header, count=1, flags=re.M)
                if not count:
                    header += '\n' + line
            content, count = re.subn(r'^# .*$', lambda _: '# ' + title, content, count=1, flags=re.M)
            if not count:
                content = '# ' + title + '\n\n' + content
            if 'context' in data:
                context = str(data['context'])[:8000].strip()
                head, marker, _ = content.partition('\nContexto:')
                content = (head if marker else content).rstrip() + '\n\nContexto: ' + context + '\n'
            project = data.get('project', '')
            project_line = f'Proyecto: [[{project[:-3]}]]' if project else 'Proyecto:'
            content = re.sub(r'^Proyecto:.*$', lambda _: project_line, content, count=1, flags=re.M)
            pending = target.with_suffix('.md.tmp')
            pending.write_text(f'---\n{header}\n---\n{content}', encoding='utf-8')
            pending.replace(target)
        return self.send(200, {'ok': True})

    def attachment(self, data):
        title = str(data.get('title', '')).strip()
        if not title or len(title) > 200 or '\n' in title or '\r' in title:
            return self.send(400, {'error': 'Título de una línea requerido'})
        project = str(data.get('project', '')).strip()
        if project and project not in {p['path'] for p in project_notes()}:
            return self.send(400, {'error': 'Proyecto no encontrado'})
        try:
            content = base64.b64decode(str(data.get('content_base64', '')), validate=True)
        except (ValueError, binascii.Error):
            return self.send(400, {'error': 'Archivo inválido'})
        if not content or len(content) > 8 * 1024 * 1024:
            return self.send(413, {'error': 'Archivo vacío o mayor que 8 MB'})
        if content.startswith(b'\xff\xd8\xff'):
            ext = 'jpg'
        elif content.startswith(b'\x89PNG\r\n\x1a\n'):
            ext = 'png'
        elif content.startswith(b'%PDF-'):
            ext = 'pdf'
        elif len(content) > 12 and content[4:12] in (b'ftypheic', b'ftypheix', b'ftypmif1'):
            ext = 'heic'
        else:
            return self.send(400, {'error': 'Usá JPG, PNG, HEIC o PDF'})
        status = str(data.get('status', 'pendiente')).strip()
        if status not in ('pendiente', 'revisado'):
            return self.send(400, {'error': 'Estado de nota inválido'})
        transcription = str(data.get('transcription_status', 'pendiente')).strip()
        if transcription not in ('pendiente', 'revisada'):
            return self.send(400, {'error': 'Estado de transcripción inválido'})
        origin = str(data.get('origin', '')).strip()[:200]
        reviewed = str(data.get('reviewed', '')).strip()
        if reviewed:
            try:
                date.fromisoformat(reviewed)
            except ValueError:
                return self.send(400, {'error': 'Fecha de revisión inválida'})
        description = str(data.get('description', '')).strip()[:4000]
        source_lines = [line.strip() for line in str(data.get('sources', '')).splitlines() if line.strip()]
        if len(source_lines) > 20 or any(len(line) > 500 for line in source_lines):
            return self.send(400, {'error': 'Fuentes inválidas'})
        folder = ROOT / '07 Adjuntos' / 'Entrada'
        folder.mkdir(parents=True, exist_ok=True)
        file_path = folder / f'{uuid.uuid4()}.{ext}'
        note_folder = ROOT / '01 Entrada'
        note_folder.mkdir(parents=True, exist_ok=True)
        note_path = note_folder / f'{uuid.uuid4()}.md'
        project_link = f'[[{project[:-3]}]]' if project else ''
        note_id = str(uuid.uuid4())
        created = datetime.now().astimezone().isoformat()
        note = (
            f'---\ntipo: apunte_manuscrito\nid: {note_id}\nestado: {status}\ncreado: {created}\n'
            f'origen: {json.dumps(origin, ensure_ascii=False)}\nrevisado: {reviewed}\n'
            f'fuentes: {json.dumps(source_lines, ensure_ascii=False)}\nrevision_transcripcion: {transcription}\n---\n'
            f'# {title}\n\nOriginal: ![[{file_path.relative_to(ROOT).as_posix()}]]\n\n'
            f'Proyecto: {project_link}\n\n## Descripción y contexto\n\n{description}\n\n'
            '## Texto revisado\n\n## Dudas de transcripción\n\n## Relaciones\n\n'
        )
        pending_file = file_path.with_suffix(file_path.suffix + '.tmp')
        pending_note = note_path.with_suffix('.md.tmp')
        try:
            pending_file.write_bytes(content)
            pending_note.write_text(note, encoding='utf-8')
            pending_file.replace(file_path)
            pending_note.replace(note_path)
        except OSError:
            pending_file.unlink(missing_ok=True)
            pending_note.unlink(missing_ok=True)
            file_path.unlink(missing_ok=True)
            note_path.unlink(missing_ok=True)
            raise
        return self.send(201, {'note': note_path.relative_to(ROOT).as_posix(),
                               'attachment': file_path.relative_to(ROOT).as_posix()})

    def opening(self, data):
        account = str(data.get('cuenta', '')).strip()
        if not account or len(account) > 80 or any(ord(ch) < 32 for ch in account):
            return self.send(400, {'error': 'Nombre de cuenta inválido'})
        if data.get('confirmado') is not True:
            return self.send(400, {'error': 'Confirmá el saldo real de apertura'})
        try:
            cents = amount_cents(data.get('saldo', ''), allow_zero=True)
        except ValueError as exc:
            return self.send(400, {'error': str(exc)})
        filename = ROOT / 'datos' / 'saldos_iniciales.csv'
        with filename.open(newline='', encoding='utf-8') as file:
            columns = next(csv.reader(file))
        if account.casefold() in {r['cuenta'].casefold() for r in rows('datos/saldos_iniciales.csv')}:
            return self.send(409, {'error': 'La cuenta ya tiene saldo de apertura'})
        row = {'cuenta': account, 'fecha': '2026-12-01', 'moneda': 'ARS',
               'saldo_centavos': cents, 'verificado': 'si'}
        with filename.open('a', newline='', encoding='utf-8') as file:
            csv.DictWriter(file, fieldnames=columns).writerow(row)
        return self.send(201, {'cuenta': account})

    def movement(self, data):
        kind = data.get('tipo')
        source = str(data.get('cuenta_origen', '')).strip()
        destination = str(data.get('cuenta_destino', '')).strip()
        accounts = {r['cuenta'] for r in rows('datos/saldos_iniciales.csv')}
        if kind not in ('ingreso', 'gasto', 'transferencia') or source not in accounts:
            return self.send(400, {'error': 'Tipo o cuenta inválida'})
        if (kind == 'transferencia' and (destination not in accounts or destination == source)) or (kind != 'transferencia' and destination):
            return self.send(400, {'error': 'Destino inválido'})
        if data.get('confirmado') is not True:
            return self.send(400, {'error': 'Confirmá importe, cuenta y fecha contra el original'})
        try:
            cents = amount_cents(data.get('importe', ''))
        except ValueError as exc:
            return self.send(400, {'error': str(exc)})
        filename = ROOT / 'datos' / 'movimientos.csv'
        with filename.open(newline='', encoding='utf-8') as file:
            columns = next(csv.reader(file))
        row = {'id': str(uuid.uuid4()), 'fecha': str(data.get('fecha', '')),
               'tipo': kind, 'cuenta_origen': source, 'cuenta_destino': destination,
               'importe_centavos': cents, 'categoria': str(data.get('categoria', 'Sin categoría'))[:100],
               'descripcion': str(data.get('descripcion', ''))[:500],
               'comprobante': str(data.get('comprobante', ''))[:500], 'estado': 'revisado'}
        try:
            date.fromisoformat(row['fecha'])
        except ValueError:
            return self.send(400, {'error': 'Fecha inválida'})
        with filename.open('a', newline='', encoding='utf-8') as file:
            csv.DictWriter(file, fieldnames=columns).writerow(row)
        return self.send(201, {'id': row['id']})

    def reconciliation(self, data):
        account = str(data.get('cuenta', '')).strip()
        day = str(data.get('fecha', ''))
        try:
            date.fromisoformat(day)
        except ValueError:
            return self.send(400, {'error': 'Fecha inválida'})
        if data.get('confirmado') is not True:
            return self.send(400, {'error': 'Confirmá el saldo real consultado'})
        try:
            actual = amount_cents(data.get('saldo_real', ''), allow_zero=True)
        except ValueError as exc:
            return self.send(400, {'error': str(exc)})
        expected = balances(rows('datos/saldos_iniciales.csv'), rows('datos/movimientos.csv'), day)
        if account not in expected:
            return self.send(400, {'error': 'Cuenta sin saldo inicial'})
        difference = actual - expected[account]
        filename = ROOT / 'datos' / 'conciliaciones.csv'
        with filename.open(newline='', encoding='utf-8') as file:
            columns = next(csv.reader(file))
        row = {'id': str(uuid.uuid4()), 'fecha': day, 'cuenta': account,
               'saldo_calculado_centavos': expected[account], 'saldo_real_centavos': actual,
               'diferencia_centavos': difference,
               'estado': 'cuadrado' if difference == 0 else 'diferencia'}
        with filename.open('a', newline='', encoding='utf-8') as file:
            csv.DictWriter(file, fieldnames=columns).writerow(row)
        return self.send(201, {'cuenta': account, 'diferencia_centavos': difference, 'estado': row['estado']})


if __name__ == '__main__':
    if sys.stdout:
        print('Panel local: http://127.0.0.1:4320')
    with ThreadingHTTPServer(('127.0.0.1', 4320), Handler) as server:
        Thread(target=calendar_sync.run_worker, daemon=True, name='calendar-outbox').start()
        server.serve_forever()
