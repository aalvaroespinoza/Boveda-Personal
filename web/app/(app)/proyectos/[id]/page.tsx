import Link from 'next/link';
import { notFound } from 'next/navigation';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import StatusBadge from '@/components/StatusBadge';
import TaskRow from '@/components/TaskRow';
import { formatDateTime, projectStatusLabel } from '@/lib/labels';
import { createClientOrNull } from '@/lib/supabase/server';
import type { ActivityRow, ProjectRow, TaskRow as Task } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClientOrNull();
  if (!supabase) return null;
  const { id } = await params;
  const [{ data: projectData }, { data: tasksData }, { data: activityData }] = await Promise.all([
    supabase.from('projects').select('*').eq('id', id).is('deleted_at', null).maybeSingle(),
    supabase.from('tasks').select('*').eq('project_id', id).is('deleted_at', null).order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('activity_entries').select('*').is('deleted_at', null).order('occurred_at', { ascending: false }).limit(8),
  ]);
  if (!projectData) notFound();
  const project = projectData as ProjectRow;
  const tasks = (tasksData ?? []) as Task[];
  const activity = (activityData ?? []) as ActivityRow[];
  return <main className="project-detail">
    <Link href="/proyectos" className="detail-back">← Todos los proyectos</Link>
    <section className="detail-hero">
      <div className="eyebrow">Proyecto · detalle operativo</div>
      <h1>{project.title}</h1>
      <div className="detail-meta"><StatusBadge label={projectStatusLabel[project.status]} tone={project.status === 'active' ? 'accent' : 'neutral'} />{project.area ? <span className="meta-pill">{project.area}</span> : null}<span className="meta-pill">Actualizado {formatDateTime(project.updated_at)}</span></div>
    </section>
    <div className="detail-grid">
      <Panel title="Definición y estado" description="Lo que guía la ejecución; no se infiere ni se rellena con ejemplos.">
        <div className="detail-field"><small>Resultado buscado</small><p>{project.result || 'Sin resultado registrado.'}</p></div>
        <div className="detail-field"><small>Estado actual</small><p>{project.current_state || 'Sin estado registrado.'}</p></div>
        <div className="detail-field"><small>Próximo paso</small><p>{project.next_step || 'Sin próximo paso registrado.'}</p></div>
        <div className="detail-field"><small>Fuente y trazabilidad</small><p>{project.source_path || 'Creado desde la web'} · versión {project.version} · origen {project.origin}</p></div>
      </Panel>
      <Panel title="Acciones vinculadas" description={`${tasks.filter((task) => task.status !== 'completed').length} abiertas · ${tasks.length} en total`}>
        {tasks.length ? tasks.map((task) => <TaskRow key={task.id} task={task} projectName={project.title} />) : <EmptyState title="Sin tareas vinculadas" detail="Crealas desde Tareas y asignales este proyecto." />}
      </Panel>
    </div>
    <Panel title="Bitácora reciente" description="Actividad técnica reciente disponible en la bóveda web.">
      {activity.length ? <ul className="mini-timeline">{activity.map((entry) => <li key={entry.id}><strong>{entry.action}</strong><span>{entry.result || 'Sin detalle'} · {formatDateTime(entry.occurred_at)}</span></li>)}</ul> : <EmptyState title="Sin actividad registrada" />}
    </Panel>
  </main>;
}
