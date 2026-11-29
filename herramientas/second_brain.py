"""Núcleo local y auditable para propuestas del segundo cerebro.

No indexa rutas externas ni llama a proveedores remotos. El modelo opcional sólo
se consulta en 127.0.0.1 cuando Ollama está disponible.
"""
from __future__ import annotations

from datetime import date, datetime
from hashlib import sha256
from pathlib import Path
import json
import re
from urllib.error import URLError
from urllib.request import Request, urlopen

EXCLUDED_FOLDERS = {'Hacking', '03 Áreas/Finanzas', 'datos', '.obsidian'}
VALID_STATES = {'propuesta', 'pospuesta', 'descartada', 'archivada', 'investigacion_pendiente'}
PREFERRED_MODEL = 'qwen3:4b'


def _folder(root: Path) -> Path:
    return root / '08 Automatizacion' / 'Segundo cerebro'


def _file(root: Path) -> Path:
    return _folder(root) / 'propuestas.json'


def load(root: Path) -> list[dict]:
    path = _file(root)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _save(root: Path, proposals: list[dict]) -> None:
    target = _file(root)
    target.parent.mkdir(parents=True, exist_ok=True)
    pending = target.with_suffix('.json.tmp')
    pending.write_text(json.dumps(proposals, ensure_ascii=False, indent=2), encoding='utf-8')
    pending.replace(target)


def model_status() -> dict:
    try:
        with urlopen('http://127.0.0.1:11434/api/tags', timeout=0.8) as response:
            models = json.loads(response.read().decode('utf-8')).get('models', [])
        names = [item.get('name', '') for item in models if isinstance(item, dict)]
        if PREFERRED_MODEL in names:
            names.remove(PREFERRED_MODEL)
            names.insert(0, PREFERRED_MODEL)
        return {'available': True, 'models': names}
    except (OSError, ValueError, URLError):
        return {'available': False, 'models': []}


def overview(root: Path) -> dict:
    proposals = load(root)
    active = [item for item in proposals if item.get('state') in ('propuesta', 'pospuesta', 'investigacion_pendiente')]
    return {
        'proposals': active,
        'all_count': len(proposals),
        'model': model_status(),
        'scope': {
            'mode': 'configuracion_inicial',
            'included': ['Bóveda autorizada', 'proyectos', 'tareas', 'actividad local'],
            'excluded': sorted(EXCLUDED_FOLDERS),
            'message': 'No se escanearon rutas externas todavía. La ampliación de alcance requiere seleccionar carpetas.'
        }
    }


def _proposal(kind: str, title: str, reason: str, evidence: list[dict], priority: str) -> dict:
    fingerprint = f'{kind}|{title}|{evidence[0]["path"] if evidence else ""}'
    return {
        'id': sha256(fingerprint.encode('utf-8')).hexdigest()[:16], 'kind': kind,
        'title': title[:200], 'reason': reason[:700], 'evidence': evidence[:4],
        'priority': priority, 'confidence': 'alta', 'state': 'propuesta',
        'created_at': datetime.now().astimezone().isoformat(), 'postpone_until': ''
    }


def run(root: Path, projects: list[dict], tasks: list[dict], today: date | None = None) -> dict:
    today = today or date.today()
    existing = {item.get('id'): item for item in load(root)}
    detected: list[dict] = []
    for task in tasks:
        due = str(task.get('due') or '')
        if task.get('status') in ('completada', 'pendiente_sincronizacion') or not due:
            continue
        try:
            overdue = date.fromisoformat(due) < today
        except ValueError:
            continue
        if overdue:
            detected.append(_proposal('accion', f'Revisar tarea vencida: {task.get("title", "Sin título")}',
                f'La tarea venció el {due} y sigue pendiente. Confirmá si se reprograma, se completa o se descarta.',
                [{'path': task.get('path', ''), 'label': task.get('title', 'Tarea')}], 'alta'))
    for project in projects:
        if project.get('status') != 'activo' or str(project.get('next_step') or '').strip():
            continue
        detected.append(_proposal('decision', f'Definir próximo paso: {project.get("title", "Proyecto")}',
            'El proyecto está activo pero no tiene un próximo paso explícito. Abrí la conversación para decidirlo antes de crear una tarea.',
            [{'path': project.get('path', ''), 'label': project.get('title', 'Proyecto')}], 'normal'))
    merged = []
    for item in detected:
        prior = existing.get(item['id'])
        merged.append(prior if prior and prior.get('state') != 'propuesta' else item)
    for item in existing.values():
        if item.get('state') != 'propuesta' and item['id'] not in {p['id'] for p in merged}:
            merged.append(item)
    _save(root, merged)
    return overview(root) | {'generated': len(detected), 'ran_at': datetime.now().astimezone().isoformat()}


def update(root: Path, proposal_id: str, state: str, postpone_until: str = '') -> dict:
    if state not in VALID_STATES:
        raise ValueError('Estado de propuesta inválido')
    proposals = load(root)
    for item in proposals:
        if item.get('id') == proposal_id:
            item['state'] = state
            item['postpone_until'] = postpone_until if state == 'pospuesta' else ''
            item['updated_at'] = datetime.now().astimezone().isoformat()
            _save(root, proposals)
            return item
    raise ValueError('Propuesta no encontrada')


def request_research(root: Path, title: str, question: str, proposal_id: str = '') -> dict:
    """Registra una investigación aprobada, sin salir todavía de la PC.

    La consulta queda visible como pendiente hasta que el usuario configure y
    apruebe una fuente web. Es deliberadamente distinta de una investigación
    ejecutada: nunca afirma que se haya hecho una llamada externa.
    """
    title = str(title).strip()[:200]
    question = str(question).strip()[:1200]
    if not title or not question:
        raise ValueError('Título y objetivo de investigación requeridos')
    proposals = load(root)
    source = next((item for item in proposals if item.get('id') == proposal_id), None)
    evidence = list(source.get('evidence', []))[:4] if source else []
    fingerprint = f'investigacion|{title}|{question}'
    identifier = sha256(fingerprint.encode('utf-8')).hexdigest()[:16]
    existing = next((item for item in proposals if item.get('id') == identifier), None)
    if existing:
        return existing
    item = {
        'id': identifier, 'kind': 'investigacion', 'title': title,
        'reason': question, 'evidence': evidence, 'priority': 'normal',
        'confidence': 'pendiente', 'state': 'investigacion_pendiente',
        'created_at': datetime.now().astimezone().isoformat(), 'postpone_until': '',
        'execution_note': 'Aprobada localmente; espera que se configure y confirme una fuente web.'
    }
    proposals.append(item)
    _save(root, proposals)
    return item


def chat(root: Path, proposal_id: str, message: str, general: bool = False) -> dict:
    message = str(message).strip()[:4000]
    proposal = next((item for item in load(root) if item.get('id') == proposal_id), None) if proposal_id else None
    if not message or (proposal_id and not proposal):
        raise ValueError('Conversación o propuesta inválida')
    context = ('Contexto: conversación general. Respondé en español, de manera clara y útil. No afirmes haber leído la bóveda, no ejecutes acciones y no inventes hechos.' if general else
               f"Propuesta: {proposal['title']}\nMotivo: {proposal['reason']}\nEvidencia: {proposal['evidence']}"
               if proposal else
               'Contexto: conversación general de Bóveda Personal. Sólo usá evidencia local que se te proporcione; no inventes hechos ni ejecutes acciones.')
    status = model_status()
    if not status['available']:
        return {'reply': 'El modelo local todavía no está disponible. La conversación queda local y no se envió contenido fuera de esta PC. Después de instalar Ollama podremos analizarla con evidencia.', 'model': 'sin modelo local'}
    prompt = (
        '<|im_start|>system\n'
        'Eres asistente local de una bóveda personal. Respondé en español, de forma directa y concisa. '
        'No inventes hechos ni expliques razonamiento interno.<|im_end|>\n'
        '<|im_start|>user\n'
        f'{context}\n\nPregunta: {message} /no_think<|im_end|>\n'
        '<|im_start|>assistant\n<think>\n</think>\n\n'
    )
    payload = json.dumps({
        'model': status['models'][0], 'prompt': prompt, 'raw': True, 'stream': False,
        'keep_alive': '10m',
        'options': {'num_ctx': 2048, 'num_predict': 256, 'temperature': 0.3},
    }).encode()
    try:
        request = Request('http://127.0.0.1:11434/api/generate', data=payload, headers={'Content-Type': 'application/json'})
        with urlopen(request, timeout=45) as response:
            reply = json.loads(response.read().decode('utf-8')).get('response', '').strip()
        if '</think>' in reply:
            reply = reply.rsplit('</think>', 1)[-1].strip()
        reply = re.sub(r'^<think>.*?</think>\s*', '', reply, flags=re.S).strip()
        return {'reply': reply or 'No hubo respuesta del modelo local.', 'model': status['models'][0]}
    except (OSError, ValueError, URLError):
        return {'reply': 'No se pudo consultar el modelo local. No se envió el contenido a ningún servicio externo.', 'model': 'no disponible'}
