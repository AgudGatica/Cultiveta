/**
 * "Tu semana" en el servidor. Los domingos a la madrugada la IA mira las fotos de quien hizo algo esa semana y se
 * guardan sus comentarios; a las 16:20 sale el aviso al celular. Si alguien abre su semana y falta algún comentario, se
 * pide en ese momento. Los números (riegos, clima, fotos) los calcula la app: acá solo van las fotos comparadas.
 *
 * Nadie que no haya anotado algo recibe aviso, y sin dos fotos de una planta para comparar no se usa la IA.
 *
 * Guarda un documento por persona y semana en weeklyRecaps/{uid}_{domingo}, y uno por semana con lo que falta preparar
 * (weeklyRecaps/run_{domingo}, sin userId). Las reglas de Firestore dejan que cada cuenta cree documentos con su propio
 * userId en cualquier colección: uno que no tenga el userId esperado se ignora y se pisa.
 */
import type { Firestore } from 'firebase-admin/firestore';
import type { Cultivation, PhotoRecord } from '../../types';
import {
  RECAP_MINUTE_OF_DAY,
  RECAP_TIME_ZONE,
  closedWeek,
  hadActivity,
  pickPhotoPairs,
  recapClock,
  visibleWeek,
  weekPhotos,
  weekWaterings,
  type PhotoComment,
  type PhotoPair,
  type WeekRange,
  type WeekRecords,
} from '../../utils/weeklyRecap';
import { addDays } from '../../utils/growthStageUtils';
import { zonedToMs } from '../devices/tz';
import type { PushMessage } from '../push/pushService';

export interface RecapDoc {
  userId: string;
  /** El domingo en que empieza la semana. */
  week: string;
  /** Un comentario por par de fotos (PhotoPair.id). */
  comments: Record<string, PhotoComment>;
  updatedAt: string;
}

export interface RecapRun {
  week: string;
  /** Personas con fotos de la semana que todavía no se prepararon. */
  pending: string[];
  /** Cuántas veces falló cada una. */
  tries: Record<string, number>;
  notified?: boolean;
}

export interface RecapStore {
  getRecap(uid: string, week: string): Promise<RecapDoc | null>;
  saveRecap(doc: RecapDoc): Promise<void>;
  /** Lee y cambia la corrida de una semana sin que dos procesos se pisen (change devuelve null: no cambia nada). */
  updateRun(week: string, change: (run: RecapRun | null) => RecapRun | null): Promise<RecapRun | null>;
}

/** Desde qué minuto del domingo se preparan (5:00). */
const PREPARE_FROM = 5 * 60;
/** El aviso sale 16:20; si a esa hora no corrió el control, en las 2 horas siguientes. */
const NOTICE_WINDOW = 120;
/** Pasados 15 minutos de las 16:20 el aviso ya no dice "son las 4:20" (celular sin señal o sin batería). */
const ON_TIME_MINUTES = 15;
/** Cuánto tiempo de cada control (cada 5 minutos) se usa para preparar. */
const BUDGET_MS = 60_000;
const MAX_TRIES = 3;

// ------------------------------------------------------------ el aviso

const TITLES = [
  'Son las 4:20 y ya está armado',
  'Son las 4:20 y la semana pasó volando',
  '4:20: hora de ver qué prendió',
  'Son las 4:20. ¿Pinta resumen?',
  'Son las 4:20 y tus plantas hablaron',
];
const LATE_TITLE = 'Tu resumen de las 4:20 te está esperando';

const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** El aviso de una persona (null si no hizo nada esa semana). El título cambia de una semana a la otra. */
export function recapMessage(records: WeekRecords | undefined, comments: PhotoComment[], week: WeekRange, timeZone: string = RECAP_TIME_ZONE): PushMessage | null {
  if (!records || !hadActivity(records, week)) return null;
  const waterings = weekWaterings(records.waterings, week).length;
  const photos = weekPhotos(records.photos, week).length;
  const plants = [...new Set(comments.map((c) => c.plant))];
  const parts = [
    waterings && count(waterings, 'riego', 'riegos'),
    photos && count(photos, 'foto', 'fotos'),
    plants.length && (plants.length === 1 ? `cómo cambió ${plants[0]}` : 'cómo cambiaron tus plantas'),
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0];
  const alert = comments.find((c) => c.alert);
  const sunday = addDays(week.to, 1).replace(/-/g, '');
  return {
    title: TITLES[Math.floor(Date.parse(week.from) / (7 * 864e5)) % TITLES.length],
    body: `Tu resumen semanal está listo${list ? `: ${list}` : ''}.${alert ? ` Ojo con ${alert.plant}: hay algo para mirar.` : ''}`,
    url: '/ia/semana',
    tag: 'semana',
    late: { after: zonedToMs(sunday, '16:20', timeZone) + ON_TIME_MINUTES * 60_000, title: LATE_TITLE },
  };
}

// ------------------------------------------------------------ la IA

/** Lo que se le pide a la IA junto con las dos fotos (primero la de antes, después la de ahora). */
export function pairPrompt(pair: PhotoPair): string {
  const line = (p: PhotoRecord) => `${p.date}, etapa ${p.stage || 'sin dato'}, ${p.category || 'planta'}`;
  return `
Sos Cultiveta IA. Mirás dos fotos de un mismo cultivo y le contás a quien lo cuida cómo cambió.
- Genética o nombre: "${pair.plant.slice(0, 60)}"
- Foto 1 (antes): ${line(pair.before)}
- Foto 2 (ahora): ${line(pair.after)}
- Pasaron ${pair.days} días.

Reglas:
- Contá solo lo que se ve. No inventes medidas, plagas ni carencias: si algo puede ser un problema, decilo como posibilidad.
- Si las fotos muestran partes o ángulos distintos y no se pueden comparar, contá cómo se ve ahora y aclará que cambió el ángulo.
- Español rioplatense (vos), cercano y simple. Sin emojis.

Respondé solo con este JSON:
{
  "titulo": "lo más llamativo, hasta 28 caracteres. Ejemplos: Engordó un montón / Pegó el estirón / Ojo con estas hojas",
  "detalle": "una o dos oraciones cortas, hasta 130 caracteres en total",
  "ojo": true solo si se ve algo para revisar de cerca (manchas, amarillo, hongos, bichos, quemaduras), si no false,
  "accion": "algo útil para hacer esta semana por lo que se ve, hasta 40 caracteres y empezando con un verbo en infinitivo, o null si no hace falta nada"
}
`;
}

function clean(value: unknown, max: number): string {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : cut.length).replace(/[,;:.\s]+$/, '')}…`;
}

/** La respuesta de la IA, recortada para que entre en la tarjeta. Tira un error si vino incompleta. */
export function parseComment(text: string, plant: string): PhotoComment {
  const parsed = JSON.parse(text);
  const answer = Array.isArray(parsed) ? parsed[0] : parsed;
  const title = clean(answer?.titulo, 40);
  const detail = clean(answer?.detalle, 170);
  if (!title || !detail) throw new Error('La IA no devolvió un comentario completo.');
  return { plant, title, detail, alert: answer.ojo === true, action: answer.accion ? clean(answer.accion, 60) : null };
}

// ------------------------------------------------------------ el servicio

export interface WeeklyRecapOptions {
  store: RecapStore;
  /** Lo que anotó cada persona esa semana, sin los datos de ejemplo. */
  loadWeek: (week: WeekRange) => Promise<Map<string, WeekRecords>>;
  /** Los cultivos y las fotos de una persona, sin los datos de ejemplo. */
  loadPhotos: (uid: string) => Promise<{ cultivations: Cultivation[]; photos: PhotoRecord[] }>;
  /** Le pide a la IA que compare las dos fotos. Justo antes de usarla pregunta canUseAi (si no se puede, tira un error). */
  comment: (uid: string, pair: PhotoPair, canUseAi: () => Promise<boolean>) => Promise<PhotoComment>;
  /** Manda el aviso de esa semana a quien lo tenga prendido (message da null si no hay nada para contarle). */
  notify: (week: string, message: (uid: string) => Promise<PushMessage | null>) => Promise<{ sent: number }>;
  timeZone?: string;
  now?: () => number;
}

export class WeeklyRecapService {
  private now: () => number;
  private timeZone: string;
  /** Lo que se está preparando ahora: dos pedidos de la misma persona esperan el mismo trabajo. */
  private running = new Map<string, Promise<RecapDoc>>();

  constructor(private o: WeeklyRecapOptions) {
    this.now = o.now || Date.now;
    this.timeZone = o.timeZone || RECAP_TIME_ZONE;
  }

  private async load(uid: string, week: WeekRange): Promise<RecapDoc> {
    return (await this.o.store.getRecap(uid, week.from)) || { userId: uid, week: week.from, comments: {}, updatedAt: '' };
  }

  /** Pide los comentarios que faltan y los guarda. Devuelve cuántos no se pudieron hacer. */
  private async prepare(uid: string, week: WeekRange, doc: RecapDoc, canUseAi: () => Promise<boolean>): Promise<number> {
    const { cultivations, photos } = await this.o.loadPhotos(uid);
    const pairs = pickPhotoPairs(cultivations, photos, week).filter((p) => !doc.comments[p.id]);
    // el cupo del día se descuenta una sola vez, y recién con dos fotos listas para mandar
    let allowed: Promise<boolean> | undefined;
    const askOnce = () => (allowed ??= canUseAi());
    const done = await Promise.all(
      pairs.map((pair) =>
        this.o.comment(uid, pair, askOnce).then(
          (comment) => {
            doc.comments[pair.id] = comment;
            return true;
          },
          (e) => {
            console.warn('[Tu semana] No se pudo comparar un par de fotos:', e?.message || e);
            return false;
          }
        )
      )
    );
    if (done.some(Boolean)) {
      doc.updatedAt = new Date(this.now()).toISOString();
      await this.o.store.saveRecap(doc);
    }
    return done.filter((ok) => !ok).length;
  }

  /**
   * Los comentarios de la semana que está mostrando la app. Con los del domingo ya guardados no se usa la IA; si falta
   * alguno de los que la app necesita (wanted), se pide ahora.
   */
  async comments(uid: string, wanted: string[], canUseAi: () => Promise<boolean>): Promise<Pick<RecapDoc, 'week' | 'comments'>> {
    const week = visibleWeek(this.now(), this.timeZone);
    const doc = await this.load(uid, week);
    if (wanted.every((id) => doc.comments[id])) return { week: doc.week, comments: doc.comments };
    const key = `${uid}_${week.from}`;
    let job = this.running.get(key);
    if (!job) {
      job = this.prepare(uid, week, doc, canUseAi)
        .then(() => doc)
        .finally(() => this.running.delete(key));
      this.running.set(key, job);
    }
    const ready = await job;
    return { week: ready.week, comments: ready.comments };
  }

  /** Lo llama el control de cada 5 minutos. Fuera del domingo no hace nada. */
  async tick(): Promise<{ sent?: number; prepared?: number }> {
    const { weekday, minute } = recapClock(this.now(), this.timeZone);
    if (weekday !== 0 || minute < PREPARE_FROM) return {};
    const week = closedWeek(this.now(), this.timeZone);
    const out: { sent?: number; prepared?: number } = {};
    let run = await this.o.store.updateRun(week.from, () => null);
    if (!run) {
      const people = await this.o.loadWeek(week);
      const pending = [...people].filter(([, r]) => r.photos.some((p) => p.date >= week.from)).map(([uid]) => uid);
      run = await this.o.store.updateRun(week.from, (now) => (now ? null : { week: week.from, pending, tries: {} }));
    }
    if (!run?.notified && minute >= RECAP_MINUTE_OF_DAY && minute < RECAP_MINUTE_OF_DAY + NOTICE_WINDOW) {
      const people = await this.o.loadWeek(week);
      out.sent = (
        await this.o.notify(week.from, async (uid) => {
          const records = people.get(uid);
          return records ? recapMessage(records, Object.values((await this.load(uid, week)).comments), week, this.timeZone) : null;
        })
      ).sent;
      await this.o.store.updateRun(week.from, (r) => r && { ...r, notified: true });
    }
    out.prepared = await this.prepareSome(week);
    return out;
  }

  /** Prepara de a una persona hasta que se acaba el tiempo de este control. */
  private async prepareSome(week: WeekRange): Promise<number> {
    const until = this.now() + BUDGET_MS;
    let prepared = 0;
    while (this.now() < until) {
      let uid: string | undefined;
      // se saca de la lista antes de empezar: si otro control corre a la vez, toma a otra persona
      await this.o.store.updateRun(week.from, (r) => {
        uid = r?.pending[0];
        return r && uid ? { ...r, pending: r.pending.slice(1) } : null;
      });
      if (!uid) break;
      const who = uid;
      const missing = await this.prepare(who, week, await this.load(who, week), async () => true).catch((e) => {
        console.warn('[Tu semana] No se pudo preparar un resumen:', e?.message || e);
        return 1;
      });
      if (missing) {
        // vuelve al final de la lista y se corta acá: si la IA no responde, no sirve seguir insistiendo ahora
        await this.o.store.updateRun(week.from, (r) => {
          const tries = (r?.tries[who] || 0) + 1;
          return r && { ...r, tries: { ...r.tries, [who]: tries }, pending: tries < MAX_TRIES ? [...r.pending, who] : r.pending };
        });
        break;
      }
      prepared++;
    }
    return prepared;
  }
}

// ------------------------------------------------------------ dónde se guarda

export class MemoryRecapStore implements RecapStore {
  recaps = new Map<string, RecapDoc>();
  runs = new Map<string, RecapRun>();
  async getRecap(uid: string, week: string) {
    const d = this.recaps.get(`${uid}_${week}`);
    return d?.userId === uid ? structuredClone(d) : null;
  }
  async saveRecap(doc: RecapDoc) {
    this.recaps.set(`${doc.userId}_${doc.week}`, structuredClone(doc));
  }
  async updateRun(week: string, change: (run: RecapRun | null) => RecapRun | null) {
    const run = this.runs.get(week) || null;
    const next = change(run && structuredClone(run));
    if (next) this.runs.set(week, structuredClone(next));
    return next || run;
  }
}

export class FirestoreRecapStore implements RecapStore {
  constructor(private db: Firestore) {}
  private ref(id: string) {
    return this.db.collection('weeklyRecaps').doc(id);
  }
  async getRecap(uid: string, week: string) {
    const d = (await this.ref(`${uid}_${week}`).get()).data() as RecapDoc | undefined;
    return d?.userId === uid ? d : null;
  }
  async saveRecap(doc: RecapDoc) {
    await this.ref(`${doc.userId}_${doc.week}`).set(doc);
  }
  async updateRun(week: string, change: (run: RecapRun | null) => RecapRun | null) {
    const ref = this.ref(`run_${week}`);
    return this.db.runTransaction(async (tx) => {
      const d = (await tx.get(ref)).data();
      const run = d && !d.userId ? (d as RecapRun) : null;
      const next = change(run);
      if (next) tx.set(ref, next);
      return next || run;
    });
  }
}
