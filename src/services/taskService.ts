import { Cultivation, Watering, EnvironmentRecord, CultivationTask, Genetics, Harvest } from '../types';
import { authFetch } from './apiClient';
import { buildDailyTasks } from '../utils/dailyTasks';
import { addDays, getLocalTodayDateOnly } from '../utils/growthStageUtils';

const COMPLETED_TASKS_KEY_PREFIX = 'cultiveta_completed_tasks_';
const REMINDERS_KEY_PREFIX = 'cultiveta_reminders_';
/** Un recordatorio que nadie marcó como hecho se deja de mostrar después de estos días. */
const REMINDER_DAYS = 7;

/** Algo para hacer que la persona sumó a mano. Con fecha, aparece en «Para hoy» recién ese día. */
export type Reminder = Pick<CultivationTask, 'id' | 'cultivationId' | 'cultivationName' | 'title' | 'description'> & { dueDate?: string };

export const taskService = {
  getStorageKey(userId: string): string {
    return `${COMPLETED_TASKS_KEY_PREFIX}${userId || 'default_user'}`;
  },

  getCompletedTaskMap(userId: string): Record<string, { completedAt: string; note?: string }> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(this.getStorageKey(userId));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  saveCompletedTask(taskId: string, userId: string, note?: string): void {
    if (typeof window === 'undefined') return;
    try {
      const map = this.getCompletedTaskMap(userId);
      map[taskId] = {
        completedAt: new Date().toISOString(),
        note,
      };
      localStorage.setItem(this.getStorageKey(userId), JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('cultiveta_task_updated', { detail: { taskId, completed: true } }));
    } catch (err) {
      console.warn('Error saving completed task to localStorage', err);
    }
  },

  removeCompletedTask(taskId: string, userId: string): void {
    if (typeof window === 'undefined') return;
    try {
      const map = this.getCompletedTaskMap(userId);
      delete map[taskId];
      localStorage.setItem(this.getStorageKey(userId), JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('cultiveta_task_updated', { detail: { taskId, completed: false } }));
    } catch (err) {
      console.warn('Error removing completed task from localStorage', err);
    }
  },

  /** Lo que la persona sumó a "Para hoy" (desde "Tu semana"). Queda en este dispositivo, igual que las tareas marcadas. */
  getReminders(userId: string): CultivationTask[] {
    try {
      const list: CultivationTask[] = JSON.parse(localStorage.getItem(REMINDERS_KEY_PREFIX + userId) || '[]');
      const oldest = addDays(getLocalTodayDateOnly(), -REMINDER_DAYS);
      return list.filter((t) => t.dueDate > oldest);
    } catch {
      return [];
    }
  },

  addReminders(userId: string, items: Reminder[], categoryLabel = 'Tu semana'): void {
    const saved = this.getReminders(userId);
    const fresh = items
      .filter((i) => !saved.some((t) => t.id === i.id))
      .map((i): CultivationTask => ({ ...i, type: 'custom', dueDate: i.dueDate || getLocalTodayDateOnly(), urgency: 'today', priority: 'high', isCompleted: false, categoryLabel }));
    try {
      localStorage.setItem(REMINDERS_KEY_PREFIX + userId, JSON.stringify([...saved, ...fresh]));
      window.dispatchEvent(new CustomEvent('cultiveta_task_updated'));
    } catch (err) {
      console.warn('No se pudieron guardar los recordatorios en este dispositivo', err);
    }
  },

  /**
   * Fetch server-generated tasks (e.g. Sincronización Inversa / Alertas Climáticas de Gemini)
   */
  async fetchServerTasks(userId?: string): Promise<CultivationTask[]> {
    try {
      // El servidor toma el usuario del token, no del parámetro.
      if (!userId) return [];
      const response = await authFetch('/api/outdoor/tasks');
      if (!response.ok) return [];
      return await response.json();
    } catch {
      return [];
    }
  },

  /**
   * Las tareas del día para el Inicio (el cálculo vive en utils/dailyTasks.ts, que usa también el servidor).
   */
  getTasksForDashboard(
    cultivations: Cultivation[],
    waterings: Watering[],
    envRecords: EnvironmentRecord[],
    userId: string,
    serverTasks: CultivationTask[] = [],
    geneticsList: Genetics[] = [],
    harvests: ReadonlyArray<Pick<Harvest, 'cultivationId'>> = []
  ): CultivationTask[] {
    return buildDailyTasks(cultivations, waterings, envRecords, this.getCompletedTaskMap(userId), [...serverTasks, ...this.getReminders(userId).filter((t) => t.dueDate <= getLocalTodayDateOnly())], geneticsList, harvests);
  },

  /**
   * Marca una tarea como completada desde el widget.
   * No crea registros de riego: un riego solo se guarda con los datos que informa la persona
   * en el formulario de riego (sin volumen, pH ni EC supuestos).
   */
  async completeTask(task: CultivationTask, userId: string): Promise<{ success: boolean }> {
    this.saveCompletedTask(task.id, userId);
    return { success: true };
  },

  /**
   * Revert/Undo completion of a task
   */
  uncompleteTask(taskId: string, userId: string): void {
    this.removeCompletedTask(taskId, userId);
  },
};
