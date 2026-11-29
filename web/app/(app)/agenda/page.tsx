import Link from 'next/link';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import { formatDate } from '@/lib/labels';
import { createClientOrNull } from '@/lib/supabase/server';
import type { ProjectRow, TaskRow } from '@/lib/types';

const COLORS = ['#60a5fa', '#a78bfa', '#34d399', '#fbbf24', '#fb7185'];
function colorFor(value: string) { let total = 0; for (const char of value) total += char.charCodeAt(0); return COLORS[total % COLORS.length]; }

export const dynamic = 'force-dynamic';
export default async function AgendaPage() {
  const supabase = await createClientOrNull();
  if (!supabase) return null;
  const [{ data: tasksData }, { data: projectsData }] = await Promise.all([
    supabase.from('tasks').select('*').is('deleted_at', null).neq('status', 'completed').not('due_date', 'is', null).order('due_date', { ascending: true }),
    supabase.from('projects').select('*').is('deleted_at', null),
  ]);
  const tasks = (tasksData ?? []) as TaskRow[];
  const projects = (projectsData ?? []) as ProjectRow[];
  const names = Object.fromEntries(projects.map((project) => [project.id, project.title]));
  const groups = Object.entries(tasks.reduce<Record<string, TaskRow[]>>((acc, task) => { const date = task.due_date ?? ''; (acc[date] ??= []).push(task); return acc; }, {}));
  const categories = [...new Set(tasks.map((task) => task.project_id ? names[task.project_id] ?? 'Sin proyecto' : 'Sin proyecto'))];
  return <>
    <div className="page-head"><div className="eyebrow">Tiempo</div><h1>Agenda</h1><p>Un solo calendario. El color identifica el contexto; no crea calendarios separados.</p></div>
    <Panel title="Colores de contexto" description="Preparado para mapear estos colores a Google Calendar cuando se conecte la integración."><div className="color-legend">{categories.length ? categories.map((category) => <span key={category} className="color-chip" style={{ '--event-color': colorFor(category) } as React.CSSProperties}><i className="color-dot" />{category}</span>) : <span className="form-note">Todavía no hay tareas fechadas.</span>}</div></Panel>
    <div className="section-gap stack">{groups.length ? groups.map(([date, items]) => <Panel key={date} title={formatDate(date)} description={`${items.length} ${items.length === 1 ? 'acción' : 'acciones'}`}>{items.map((task) => { const category = task.project_id ? names[task.project_id] ?? 'Sin proyecto' : 'Sin proyecto'; return <Link key={task.id} href={`/tareas?task=${task.id}`} className="row agenda-item" style={{ '--event-color': colorFor(category) } as React.CSSProperties}><div className="row-main"><div className="row-title">{task.title}</div><div className="row-meta"><span className="meta-pill">{category}</span><span className="meta-pill">{task.priority === 'high' ? 'Alta' : 'Normal'}</span></div>{task.context ? <p className="row-body">{task.context}</p> : null}</div></Link>; })}</Panel>) : <Panel title="Agenda vacía"><EmptyState title="No hay acciones con fecha" detail="Al asignar fecha a una tarea aparecerá aquí, con el color de su contexto." /></Panel>}</div>
  </>;
}
