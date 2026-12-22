import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Flower2,
  Scissors,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { Cultivation, CultivationTask, EnvironmentRecord, Harvest, Indoor, Watering } from '../../types';
import { taskService } from '../../services/taskService';
import { selectTodayTasks } from '../../utils/cropCardInfo';
import { formatFriendlyDate } from '../../utils/growthStageUtils';
import { groupTodayTasks, type TodayTaskGroup } from '../../utils/todayGroups';

interface TodayTasksCardProps {
  cultivations: Cultivation[];
  waterings: Watering[];
  envRecords: EnvironmentRecord[];
  userId?: string;
  onSelectCultivation?: (cultivation: Cultivation) => void;
  onOpenWateringModal?: (cultivation?: Cultivation) => void;
  onTaskCompletedFeedback?: (message: string) => void;
  /** Para decir "Carpa 120 · 2 genéticas" y abrir el ambiente desde una tarea agrupada. */
  indoors?: Indoor[];
  /** Cosechas registradas: los cultivos cosechados no tienen tareas. */
  harvests?: Harvest[];
  onOpenIndoor?: (indoor: Indoor) => void;
}

const VISIBLE_TASKS = 4;

const TASK_ICONS: Record<CultivationTask['type'], { icon: LucideIcon; tone: string }> = {
  watering: { icon: Droplets, tone: 'bg-icon-bg text-brand' },
  flush: { icon: Droplets, tone: 'bg-icon-bg text-brand' },
  defoliation: { icon: Scissors, tone: 'bg-ok-bg text-ok-ink' },
  stage_change: { icon: Flower2, tone: 'bg-ok-bg text-ok-ink' },
  harvest: { icon: Sparkles, tone: 'bg-warn-bg text-warn-ink' },
  env_alert: { icon: AlertTriangle, tone: 'bg-warn-bg text-warn-ink' },
  custom: { icon: Clock, tone: 'bg-track text-ink-muted' },
};

/**
 * "Para hoy": tareas pendientes de hoy y atrasadas (mismas reglas que taskService.getTasksForDashboard),
 * con botón para marcarlas hechas. Al marcar un riego se abre el formulario para anotar sus datos.
 * La misma tarea en varias plantas del mismo ambiente va en una sola fila, y se marca de una vez.
 */
export const TodayTasksCard: React.FC<TodayTasksCardProps> = ({
  cultivations,
  waterings,
  envRecords,
  userId = 'default_user',
  onSelectCultivation,
  onOpenWateringModal,
  onTaskCompletedFeedback,
  indoors = [],
  harvests = [],
  onOpenIndoor,
}) => {
  const [tasksVersion, setTasksVersion] = useState(0);
  const [serverTasks, setServerTasks] = useState<CultivationTask[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Tareas del servidor (por ejemplo, alertas del clima exterior)
  useEffect(() => {
    let isMounted = true;
    taskService.fetchServerTasks(userId).then((fetched) => {
      if (isMounted && Array.isArray(fetched)) setServerTasks(fetched);
    });
    return () => {
      isMounted = false;
    };
  }, [userId, tasksVersion]);

  useEffect(() => {
    const handleTaskUpdated = () => setTasksVersion((v) => v + 1);
    window.addEventListener('cultiveta_task_updated', handleTaskUpdated);
    return () => window.removeEventListener('cultiveta_task_updated', handleTaskUpdated);
  }, []);

  const todayTasks = useMemo(
    () => selectTodayTasks(taskService.getTasksForDashboard(cultivations, waterings, envRecords, userId, serverTasks, [], harvests)),
    // tasksVersion vuelve a leer las tareas marcadas en este dispositivo
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cultivations, waterings, envRecords, userId, serverTasks, harvests, tasksVersion]
  );

  const groups = useMemo(() => groupTodayTasks(todayTasks, cultivations), [todayTasks, cultivations]);
  // lo que la persona sumó desde "Tu semana" no se esconde detrás de «Ver más»
  const firstOnes = groups.filter((g, i) => i < VISIBLE_TASKS || g.tasks[0].type === 'custom');
  const visible = showAll ? groups : firstOnes;
  const hiddenCount = groups.length - firstOnes.length;

  const handleComplete = async (group: TodayTaskGroup) => {
    const task = group.tasks[0];
    setProcessingId(group.id);
    try {
      await Promise.all(group.tasks.map((t) => taskService.completeTask(t, userId)));
      setTasksVersion((v) => v + 1);
      const crop = cultivations.find((c) => c.id === task.cultivationId);
      // El riego se guarda solo con los datos que carga la persona: se abre el formulario vacío.
      if (task.type === 'watering' && onOpenWateringModal) {
        onOpenWateringModal(crop);
        onTaskCompletedFeedback?.(`Tarea marcada. Anotá los datos ${task.categoryLabel.includes('Tanque') ? 'del tanque' : 'del riego'} de "${task.cultivationName}".`);
      } else {
        onTaskCompletedFeedback?.(`Listo: "${task.title}".`);
      }
    } finally {
      setProcessingId(null);
    }
  };

  if (todayTasks.length === 0) {
    return (
      <section id="home-today-card" data-state="empty" className="cultiveta-card p-5 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-2xl bg-ok-bg text-ok-ink border border-ok-line flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-extrabold text-ink">Todo al día</h2>
          <p className="text-xs text-ink-muted">No hay tareas pendientes para hoy.</p>
        </div>
      </section>
    );
  }

  return (
    <section id="home-today-card" aria-labelledby="home-today-title" className="cultiveta-card p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-today-title" className="text-base font-extrabold text-ink flex items-center gap-2">
          <Bell className="w-4 h-4 text-brand" aria-hidden="true" />
          Para hoy
        </h2>
        <span className="text-xs font-bold text-ink-muted">
          {groups.length === 1 ? '1 tarea' : `${groups.length} tareas`}
        </span>
      </div>

      <ul className="space-y-2">
        {visible.map((group) => {
          const task = group.tasks[0];
          const { icon: Icon, tone } = TASK_ICONS[task.type] || TASK_ICONS.custom;
          const isLate = group.isLate;
          const many = group.tasks.length > 1;
          const crop = cultivations.find((c) => c.id === task.cultivationId);
          const ambient = indoors.find((i) => i.id === group.indoorId);
          const when = isLate
            ? `atrasada${task.dueDate ? ` desde el ${formatFriendlyDate(task.dueDate, { includeYear: false })}` : ''}`
            : 'hoy';
          const where = many ? `${ambient?.name || 'Tu ambiente'} · ${group.tasks.length} genéticas` : task.cultivationName;
          return (
            <li
              key={group.id}
              data-task-id={group.id}
              data-task-count={group.tasks.length}
              className={`flex items-center gap-3 p-2.5 rounded-2xl border ${
                isLate ? 'bg-warn-bg border-warn-line' : 'bg-surface border-line'
              }`}
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <button
                type="button"
                onClick={() => {
                  if (many && ambient && onOpenIndoor) onOpenIndoor(ambient);
                  else if (crop) onSelectCultivation?.(crop);
                }}
                className="min-w-0 flex-1 text-left cursor-pointer min-h-11 py-0.5"
              >
                <span className="block text-sm font-bold text-ink leading-snug line-clamp-2">{task.title}</span>
                <span className={`block text-xs leading-snug ${isLate ? 'text-warn-ink font-semibold' : 'text-ink-muted'}`}>
                  {where} · {when}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleComplete(group)}
                disabled={processingId === group.id}
                aria-label={`Marcar hecha: ${task.title} (${where})`}
                className="w-11 h-11 rounded-full border-2 border-ok text-ok-ink hover:bg-ok hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-50"
              >
                <Check className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      {hiddenCount > 0 && (
        <button
          type="button"
          id="home-today-toggle-btn"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="min-h-11 text-sm font-bold text-brand hover:underline cursor-pointer"
        >
          {showAll ? 'Ver menos' : `Ver ${hiddenCount} más`}
        </button>
      )}
    </section>
  );
};
