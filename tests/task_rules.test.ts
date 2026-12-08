/**
 * tests/task_rules.test.ts
 *
 * SUITE: TAREAS Y AVISOS SOLO PARA LO QUE SE PUEDE HACER
 *
 *  1. Cultivo terminado para tareas (isCropDone): finalizado, cosechado, secando, curando, con harvestId o con
 *     un registro de cosecha. Uno en floración sin cosecha sigue activo.
 *  2. Un cultivo en el día de la cosecha estimada pide "Mirar los tricomas" (control).
 *  3. El mismo cultivo con su cosecha registrada (aunque no se haya marcado como terminado) no tiene ninguna tarea.
 *  4. Secando o curando: ninguna tarea.
 *  5. "Mirar los tricomas" deja de pedirse 14 días después de la cosecha estimada (antes era para siempre).
 *  6. Las tareas que manda el servidor de un cultivo terminado no aparecen; las de uno activo, sí.
 *  7. "Revisar el paso a 12/12": solo en interior. Exterior e invernadero no (la época del año marca la floración);
 *     las automáticas tampoco.
 *  8. Resumen del día por push: un cultivo con la cosecha registrada no entra.
 *  9. Avisos de riego atrasado: no salen para cultivos secando o cosechados.
 */

import type { Cultivation, CultivationTask, Watering } from '../src/types';
import { addDays, buildCultivationStageSchedule, daysBetween, getLocalTodayDateOnly } from '../src/utils/growthStageUtils';
import { isCropDone } from '../src/utils/cropCardInfo';
import { buildDailyTasks, TRICHOME_REMINDER_DAYS_AFTER } from '../src/utils/dailyTasks';
import { getOverdueCultivations } from '../src/utils/wateringAlertUtils';
import { MemoryPushStore, PushService, type PushSender, type StoredSubscription } from '../src/server/push/pushService';
import { zonedToMs } from '../src/server/devices/tz';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ [PASÓ] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ [FALLÓ] ${name}: ${err?.message || err}`);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const TZ = 'America/Argentina/Buenos_Aires';
const today = getLocalTodayDateOnly();
const ago = (d: number) => addDays(today, -d);

function crop(extra: Partial<Cultivation> = {}): Cultivation {
  return {
    id: 'c1', userId: 'u1', name: 'Purple Punch', startDate: ago(40), type: 'Indoor', plantCount: 1, currentStage: 'Vegetativo',
    stageStartDate: ago(30), photoperiodType: 'Fotoperiódica',
    substrate: { type: 'Tierra', potVolumeLiters: 11, potType: 'Geotextil' }, status: 'ESTABLE', createdAt: '', updatedAt: '', ...extra,
  } as Cultivation;
}

/** Cultivo en floración cuya cosecha estimada queda a `offset` días de hoy (negativo: ya pasó). */
function floweringCrop(offset: number, extra: Partial<Cultivation> = {}): Cultivation {
  for (let n = 1; n < 250; n++) {
    const c = crop({ currentStage: 'Floración', startDate: ago(n + 30), stageStartDate: ago(n), floweringStartDate: ago(n), ...extra });
    const s = buildCultivationStageSchedule(c, []);
    if (s.estimatedHarvestDate && daysBetween(today, s.estimatedHarvestDate) === offset) return c;
  }
  throw new Error(`no se pudo armar un cultivo a ${offset} días de la cosecha`);
}

const ids = (tasks: CultivationTask[]) => tasks.map((t) => t.id);
const hasTrichomes = (tasks: CultivationTask[]) => tasks.some((t) => t.type === 'harvest');

class FakeSender implements PushSender {
  sent: any[] = [];
  async send(_sub: StoredSubscription, payload: string) {
    this.sent.push(JSON.parse(payload));
  }
}

async function run() {
  console.log('\n🧪 Tareas y avisos solo para lo que se puede hacer\n');

  await check('1. Cultivo terminado para tareas: finalizado, cosechado, secando, curando o con cosecha', () => {
    assert(isCropDone(crop({ isFinished: true })), 'finalizado');
    assert(isCropDone(crop({ status: 'Cosechado' })), 'estado cosechado');
    assert(isCropDone(crop({ currentStage: 'Secado' })), 'secando');
    assert(isCropDone(crop({ currentStage: 'Curado' })), 'curando');
    assert(isCropDone(crop({ currentStage: 'Cosecha' })), 'en cosecha');
    assert(isCropDone(crop({ harvestId: 'h1' })), 'con harvestId');
    assert(isCropDone(crop({ currentStage: 'Floración' }), [{ cultivationId: 'c1' }]), 'con registro de cosecha');
    assert(!isCropDone(crop({ currentStage: 'Floración' }), [{ cultivationId: 'otro' }]), 'la cosecha de otro cultivo no cuenta');
    assert(!isCropDone(crop({ currentStage: 'Floración' })), 'en floración sigue activo');
  });

  await check('2. El día de la cosecha estimada pide "Mirar los tricomas"', () => {
    const tasks = buildDailyTasks([floweringCrop(0)], [], []);
    assert(hasTrichomes(tasks), `tareas: ${ids(tasks).join(', ')}`);
  });

  await check('3. Con la cosecha registrada (sin marcar como terminado) no hay ninguna tarea', () => {
    const c = floweringCrop(0);
    const tasks = buildDailyTasks([c], [], [], {}, [], [], [{ cultivationId: c.id }]);
    assert(tasks.length === 0, `tareas: ${ids(tasks).join(', ')}`);
  });

  await check('4. Secando o curando: ninguna tarea', () => {
    for (const stage of ['Secado', 'Curado', 'Cosecha', 'Finalizado']) {
      const tasks = buildDailyTasks([crop({ currentStage: stage, floweringStartDate: ago(60) })], [], []);
      assert(tasks.length === 0, `${stage}: ${ids(tasks).join(', ')}`);
    }
  });

  await check(`5. Los tricomas se dejan de pedir ${TRICHOME_REMINDER_DAYS_AFTER} días después de la cosecha estimada`, () => {
    const late = buildDailyTasks([floweringCrop(-10)], [], []);
    const t = late.find((x) => x.type === 'harvest');
    assert(t && /hace 10 día/.test(t.description), `a 10 días: ${t?.description || 'sin tarea'}`);
    const edge = buildDailyTasks([floweringCrop(-TRICHOME_REMINDER_DAYS_AFTER)], [], []);
    assert(hasTrichomes(edge), 'el último día todavía se pide');
    const tooLate = buildDailyTasks([floweringCrop(-(TRICHOME_REMINDER_DAYS_AFTER + 1))], [], []);
    assert(!hasTrichomes(tooLate), `después: ${ids(tooLate).join(', ')}`);
    const early = buildDailyTasks([floweringCrop(3)], [], []);
    assert(!hasTrichomes(early), 'tres días antes todavía no');
  });

  await check('6. Las tareas del servidor de un cultivo terminado no aparecen', () => {
    const server = (cultivationId: string): CultivationTask => ({
      id: `env_${cultivationId}`, cultivationId, cultivationName: cultivationId, type: 'env_alert', title: 'Calor', description: '',
      dueDate: today, urgency: 'today', priority: 'critical', isCompleted: false, categoryLabel: '',
    });
    const done = crop({ id: 'viejo', isFinished: true });
    const active = crop({ id: 'nuevo', currentStage: 'Vegetativo', startDate: ago(5), stageStartDate: ago(5) });
    const tasks = buildDailyTasks([done, active], [], [], {}, [server('viejo'), server('nuevo'), server('borrado')]);
    const env = tasks.filter((t) => t.type === 'env_alert').map((t) => t.cultivationId);
    assert(env.join(',') === 'nuevo', `alertas: ${env.join(',')}`);
  });

  await check('7. "Revisar el paso a 12/12" solo en interior', () => {
    const veg = (extra: Partial<Cultivation>) => crop({ startDate: ago(35), stageStartDate: ago(30), ...extra });
    const switchFor = (c: Cultivation) => buildDailyTasks([c], [], []).some((t) => t.type === 'stage_change');
    assert(switchFor(veg({ type: 'Indoor' })), 'interior: sí');
    assert(!switchFor(veg({ type: 'Outdoor' })), 'exterior: no');
    assert(!switchFor(veg({ type: 'Invernadero' })), 'invernadero: no');
    assert(!switchFor(veg({ type: 'Indoor', photoperiodType: 'Automática' })), 'automática: no');
  });

  await check('8. El resumen por push no incluye un cultivo con la cosecha registrada', async () => {
    const ymd = today.replace(/-/g, '');
    const harvested = floweringCrop(0, { id: 'pp', name: 'Purple Punch' });
    const make = (harvests: { cultivationId: string }[]) => {
      const sender = new FakeSender();
      const svc = new PushService({
        store: new MemoryPushStore(),
        sender,
        publicKey: 'BPublicKey',
        timeZone: TZ,
        now: () => zonedToMs(ymd, '09:05', TZ),
        loadDay: async () => ({ cultivations: [harvested], waterings: [], envRecords: [], harvests }),
      });
      return { svc, sender };
    };
    const SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc1', keys: { p256dh: 'BPk1aaaa_bbb-ccc', auth: 'au1th_x-y' } };

    const control = make([]);
    await control.svc.subscribe('u1', SUB);
    await control.svc.dailySummaries();
    assert(control.sender.sent.length === 1 && /tricomas de Purple Punch/.test(control.sender.sent[0].body), `sin cosecha: ${JSON.stringify(control.sender.sent)}`);

    const withHarvest = make([{ cultivationId: 'pp' }]);
    await withHarvest.svc.subscribe('u1', SUB);
    await withHarvest.svc.dailySummaries();
    assert(withHarvest.sender.sent.length === 0, `con cosecha: ${JSON.stringify(withHarvest.sender.sent)}`);
  });

  await check('9. Sin avisos de riego atrasado para cultivos secando o cosechados', () => {
    const water = (cultivationId: string): Watering =>
      ({ id: `w-${cultivationId}`, userId: 'u1', cultivationId, date: ago(30), volumeLiters: 1, createdAt: '' }) as Watering;
    const drying = crop({ id: 'seca', currentStage: 'Secado' });
    const harvested = crop({ id: 'cosechada', status: 'Cosechado' });
    const growing = crop({ id: 'crece', currentStage: 'Vegetativo' });
    const overdue = getOverdueCultivations([drying, harvested, growing], [water('seca'), water('cosechada'), water('crece')]);
    const names = overdue.map((o) => o.cultivation.id);
    assert(!names.includes('seca') && !names.includes('cosechada'), `atrasados: ${names.join(',')}`);
    assert(names.includes('crece'), `el que crece sí: ${names.join(',')}`);
  });

  console.log(`\n RESULTADO TAREAS Y AVISOS: ${passed} pasadas, ${failed} fallidas de ${passed + failed}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en task_rules:', err);
  process.exit(1);
});
