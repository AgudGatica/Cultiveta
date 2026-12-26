/**
 * tests/light_off.test.ts
 *
 * SUITE: LUZ EN 0 HORAS (cosecha, secado, curado): siempre apagada, en el enchufe y en las pantallas.
 *
 * Servidor (con las nubes de prueba):
 * 1. 0 horas es un horario válido; un dato vacío o que falta no es 0.
 * 2. Smart Life, de 18/6 a 0 horas: saca el horario diario, apaga y no vuelve a prender; la otra luz de la
 *    zapatilla sigue con su horario y las programaciones de la persona quedan pausadas.
 * 3. Smart Life, de 13/13 a 0 horas: saca las órdenes con fecha; al volver a 18/6 se carga y prende.
 * 4. eWeLink a 0 horas: sin el bucle en el equipo.
 * 5. Shelly a 0 horas: se saca el encendido que había quedado programado, aunque al guardar no respondiera.
 * 6. Lo que sigue a la luz queda apagado y lo que va al revés, prendido, sin nada programado.
 * 7. Riego atado a la luz (o por humedad) con 0 horas: no riega y dice por qué; a hora fija sí riega.
 * 8. A mano con 0 horas: una hora y se apaga sola.
 * Pantallas:
 * 9. Lo que se manda al servidor con 0 horas, aunque no haya hora de encendido.
 * 10. Tarjeta de luz: siempre apagada, sin pedir la hora ni mostrar próximos cambios; si no se pudo sacar el
 *     horario de antes, dice cuál quedó.
 * 11. Tarjeta del ambiente: LUZ APAGADA. Pasar plantas a un ambiente en 0 horas no le cambia la luz.
 * 12. Cambiar de etapa: con otras plantas creciendo en el ambiente, la luz no se toca salvo que se marque.
 * 13. Definir etapas: lo mismo; y si no se cambia la etapa actual ni sus horas, guardar no toca la luz.
 */

import './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeviceService, MemoryDeviceStore, validateSchedule } from '../src/server/devices/deviceService';
import { SCHEDULE_CATEGORY } from '../src/server/devices/lightSchedule';
import { zonedToMs } from '../src/server/devices/tz';
import { scheduleSnapshot, sameSchedule } from '../src/services/devicesService';
import { indoorService } from '../src/services/indoorService';
import { cultivationService } from '../src/services/cultivationService';
import { localStore } from '../src/services/localStore';
import { LightCycleCard } from '../src/components/cultivations/LightCycleCard';
import { AmbientCard } from '../src/components/indoors/AmbientCard';
import { TransferCropModal } from '../src/components/indoors/TransferCropModal';
import { StageTransitionModal } from '../src/components/cultivations/timeline/StageTransitionModal';
import { StageConfigModal } from '../src/components/cultivations/timeline/StageConfigModal';
import type { Cultivation, CultivationGrowthStage, Indoor } from '../src/types';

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
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TZ = 'America/Argentina/Buenos_Aires';
const ar = (date: string, clock: string) => zonedToMs(date, clock, TZ);
const MIN = 60_000;
const light18 = { lightHours: 18, darkHours: 6, anchorMs: ar('20261024', '18:00'), timeZone: TZ };
const light13 = { lightHours: 13, darkHours: 13, anchorMs: ar('20261026', '08:00'), timeZone: TZ };
const off = { lightHours: 0, darkHours: 24, anchorMs: ar('20261024', '00:00'), timeZone: TZ };

function setup(start: number) {
  const now = { t: start };
  const records: any[] = [];
  const svc = new DeviceService({ store: new MemoryDeviceStore(), now: () => now.t, recordWatering: async (userId, w) => void records.push({ userId, ...w }) });
  return { now, svc, records, mock: () => svc.mockOf('u1') };
}
/** Programaciones activas de un toma, como "18:00+ 12:00-". */
const active = (mock: any, category: string) =>
  ((mock.timers.mockstrip01 || []).find((c: any) => c.category.category === category)?.groups || [])
    .flatMap((g: any) => g.timers.filter((t: any) => t.status === 1).map((t: any) => `${t.time}${t.functions[0].value ? '+' : '-'}`))
    .sort()
    .join(' ');

async function mount(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
}
const text = (root: ParentNode, sel: string) => (root.querySelector(sel)?.textContent || '').trim();
const click = async (el: Element | null | undefined) => {
  assert(el, 'no está el botón');
  await act(async () => (el as HTMLElement).click());
};
const choose = async (el: Element | null | undefined, value: string) => {
  assert(el, 'no está la lista');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
};

const crop = (id: string, extra: Partial<Cultivation> = {}): Cultivation =>
  ({
    id,
    userId: 'u1',
    name: id,
    startDate: '2026-08-01',
    type: 'Indoor',
    plantCount: 1,
    currentStage: 'Floración',
    stageStartDate: '2026-09-01',
    substrate: { type: 'Turba', potVolumeLiters: 11, potType: 'Geotextil' },
    lighting: { type: 'LED', photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '08:00' },
    status: 'ESTABLE',
    indoorId: 'in1',
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    ...extra,
  }) as Cultivation;
const carpa: Indoor = {
  id: 'in1',
  userId: 'u1',
  name: 'Carpa 120',
  environment: 'indoor',
  kind: 'carpa',
  lighting: { type: 'LED', usedWatts: 480, photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '08:00' },
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
};
const secadero: Indoor = { ...carpa, id: 'in2', name: 'Secadero', lighting: { type: 'LED', photoperiodHoursLight: 0, photoperiodHoursDark: 24 } };
const stages = [
  ['Vegetativo', 18],
  ['Floración', 12],
  ['Cosecha', 0],
  ['Secado', 0],
  ['Curado', 0],
].map(([name, hours], i) => ({ id: `s${i}`, name, expectedDurationDays: 14, photoperiodHoursLight: hours, startDate: '2026-08-01', endDate: '2026-08-15' })) as unknown as CultivationGrowthStage[];

async function run() {
  console.log('\n================================================================');
  console.log('   LUZ EN 0 HORAS');
  console.log('================================================================\n');

  await check('1. 0 horas vale; vacío, nulo o faltante no es 0', () => {
    const s = validateSchedule(off);
    assert(s?.lightHours === 0 && s.darkHours === 24, JSON.stringify(s));
    const bad = (extra: any) => {
      try {
        validateSchedule({ ...light18, ...extra });
        return false;
      } catch {
        return true;
      }
    };
    for (const v of [null, '', '  ', undefined, false, [], 'abc', -1, 49]) assert(bad({ lightHours: v }), `horas de luz ${JSON.stringify(v)} tendría que rechazarse`);
    for (const v of [null, '', undefined]) assert(bad({ darkHours: v }) && bad({ anchorMs: v }), `oscuridad o encendido ${JSON.stringify(v)}`);
    assert(bad({ lightHours: 0, darkHours: 0 }), 'un ciclo de 0 horas no existe');
    assert(validateSchedule({ ...light18, lightHours: '18' })?.lightHours === 18, 'un número escrito como texto vale');
    assert(validateSchedule(null) === null, 'sin horario');
  });

  await check('2. Smart Life, de 18/6 a 0 horas: saca lo cargado, apaga y no vuelve a prender', async () => {
    const { now, svc, mock } = setup(ar('20261031', '10:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_3', role: 'light', cultivationId: 'c2', schedule: { ...light18, lightHours: 12, darkHours: 12, anchorMs: ar('20261024', '08:00') } });
    const st = () => mock().devices.mockstrip01.status;
    assert(st().switch_1 === true && active(mock(), 'category_switch_1') === '12:00- 18:00+', 'arranca prendida con su horario');
    assert((await svc.setSchedule('u1', 'c1', off)).changed, 'el horario cambió');
    assert(st().switch_1 === false, 'se apagó');
    // ni lo de Cultiveta ni lo de la persona (07:00 y 20:00) puede prenderla
    assert(active(mock(), 'category_switch_1') === '', `sin programaciones activas: ${active(mock(), 'category_switch_1')}`);
    assert(active(mock(), 'category_switch_3') === '08:00+ 20:00-' && st().switch_3 === true, `la otra luz sigue igual: ${active(mock(), 'category_switch_3')}`);
    const calls = mock().state.calls.length;
    for (let i = 0; i < 24 * 4; i++) {
      now.t += 15 * MIN;
      mock().runCloud(now.t);
      await svc.tick('u1');
      assert(st().switch_1 === false, `prendida a las ${new Date(now.t).toISOString()}`);
    }
    assert(!mock().state.calls.slice(calls).some((c: any) => /timers/.test(c.path) && c.method !== 'GET'), 'no reescribe programaciones en cada revisión');
    const b = (await svc.overview('u1')).bindings.find((x: any) => x.cultivationId === 'c1');
    assert(b.on === false && b.loaded === null && b.schedule.lightHours === 0, JSON.stringify(b));
    assert((await svc.setSchedule('u1', 'c1', off)).changed === false, 'mandarlo de nuevo no cambia nada');
  });

  await check('3. Smart Life, de 13/13 a 0 horas: saca las órdenes con fecha; de vuelta en 18/6, carga y prende', async () => {
    const { now, svc, mock } = setup(ar('20261031', '18:30'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light13 });
    const st = () => mock().devices.mockstrip01.status;
    assert(st().switch_1 === true && active(mock(), SCHEDULE_CATEGORY), 'prendida, con la semana cargada');
    await svc.setSchedule('u1', 'c1', off);
    assert(st().switch_1 === false && active(mock(), SCHEDULE_CATEGORY) === '', `sin órdenes: ${active(mock(), SCHEDULE_CATEGORY)}`);
    now.t = ar('20261107', '12:00');
    mock().runCloud(now.t);
    assert(st().switch_1 === false, 'una semana después la nube no la prendió');
    await svc.setSchedule('u1', 'c1', light18);
    assert(active(mock(), 'category_switch_1') === '12:00- 18:00+', `18/6 cargado: ${active(mock(), 'category_switch_1')}`);
    now.t = ar('20261107', '18:05');
    await svc.tick('u1');
    assert(st().switch_1 === true, 'y prende');
  });

  await check('4. eWeLink a 0 horas: sin el bucle en el equipo, y apagada', async () => {
    const { now, svc } = setup(ar('20261031', '10:00'));
    await svc.connectEwelink('u1', { mock: true });
    const mock = svc.ewelinkMockOf('u1');
    const id = '1000a7b8c9';
    await svc.bind('u1', { deviceId: `ewelink-${id}`, code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    const loops = () => mock.devices[id].params.timers.filter((x: any) => x.type === 'duration');
    assert(loops().length === 1 && mock.out(id) === 'on', 'arranca prendida, con su bucle');
    await svc.setSchedule('u1', 'c1', off);
    assert(loops().length === 0 && mock.out(id) === 'off', 'sin bucle y apagada');
    now.t = ar('20261101', '19:00');
    await svc.tick('u1');
    assert(mock.out(id) === 'off' && loops().length === 0, 'al otro día sigue apagada');
  });

  await check('5. Shelly a 0 horas: se saca el encendido programado, aunque al guardar no respondiera', async () => {
    const { now, svc } = setup(ar('20261031', '13:00'));
    await svc.connectShelly('u1', { mock: true });
    const mock = svc.shellyMockOf('u1');
    const id = 'a8032ab1c2d3';
    await svc.bind('u1', { deviceId: `shelly-${id}`, code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    assert(mock.out(id).output === false && mock.out(id).timer?.to === true, 'apagada y programada para prender a las 18');
    mock.devices[id].online = false;
    await svc.setSchedule('u1', 'c1', off);
    assert(mock.out(id).timer?.to === true, 'sin conexión, el encendido sigue programado en el equipo');
    mock.devices[id].online = true;
    now.t += 15 * MIN;
    await svc.tick('u1');
    assert(mock.out(id).output === false && mock.out(id).timer === null, `la revisión lo saca: ${JSON.stringify(mock.out(id))}`);
    const sent = () => mock.state.calls.filter((c) => /set\/switch/.test(c.path)).length;
    const before = sent();
    for (let i = 0; i < 6; i++) {
      now.t += 15 * MIN;
      await svc.tick('u1');
    }
    assert(sent() === before, 'y después no manda más órdenes');
    now.t = ar('20261031', '18:30');
    await svc.tick('u1');
    assert(mock.out(id).output === false, 'a las 18:30 sigue apagada');
  });

  await check('6. Lo que sigue a la luz, apagado; lo que va al revés, prendido; sin nada programado', async () => {
    const { now, svc, mock } = setup(ar('20261031', '10:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_3', role: 'climate', climateRole: 'fan', cultivationId: 'c1' });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_4', role: 'climate', climateRole: 'dehumidifier', cultivationId: 'c1', rule: { mode: 'follow_inverted' } });
    const st = () => mock().devices.mockstrip01.status;
    assert(st().switch_3 === true && st().switch_4 === false, 'de día: ventilador sí, deshumidificador no');
    await svc.setSchedule('u1', 'c1', off);
    now.t += 10 * MIN;
    await svc.tick('u1');
    assert(st().switch_1 === false && st().switch_3 === false && st().switch_4 === true, JSON.stringify(st()));
    assert(['switch_1', 'switch_3', 'switch_4'].every((c) => active(mock(), `category_${c}`) === ''), 'sin programaciones activas');
    now.t = ar('20261101', '19:00');
    await svc.tick('u1');
    assert(st().switch_3 === false && st().switch_4 === true, 'al otro día, igual');
  });

  await check('7. Riego atado a la luz o por humedad con 0 horas: no riega y dice por qué; a hora fija, sí', async () => {
    const { now, svc, records, mock } = setup(ar('20261031', '10:00'));
    await svc.connectTuya('u1', { mock: true });
    const pump = await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_2', role: 'pump', cultivationId: 'c1', pump: { flowLph: 8, maxSeconds: 120, maxLiters: 5 }, schedule: off });
    await svc.bind('u1', { deviceId: 'mocksoil01', code: 'sensor', role: 'sensor_soil', cultivationId: 'c1' });
    const auto = (extra: any) => ({ mode: 'scheduled', timeZone: TZ, scheduled: { when: 'light', trigger: 'after_on', offsetMin: 30, fixedTime: '09:00', shotS: 60, pulses: 1, pauseMin: 30, ...extra } });
    const until = async (t: number) => {
      while (now.t + 5 * MIN <= t) {
        now.t += 5 * MIN;
        mock().runCountdowns();
        await svc.tick('u1');
      }
    };
    const note = async () => (await svc.overview('u1')).bindings.find((x: any) => x.role === 'pump').irrigation?.note;
    for (const trigger of ['after_on', 'before_off']) {
      await svc.setAuto('u1', pump.id, auto({ trigger }));
      await until(now.t + 26 * 3_600_000);
      assert(records.length === 0, `${trigger}: regó ${records.length} veces con la luz siempre apagada`);
      assert((await note()) === 'la luz está en 0 horas: no riega', `${trigger}: ${await note()}`);
    }
    await svc.setAuto('u1', pump.id, { mode: 'wetdry', timeZone: TZ, wetdry: { dry: 40, wet: 65, shotS: 30, pauseMin: 15, maxShots: 3 } });
    mock().setReading('mocksoil01', { humidity: 30 });
    await until(now.t + 60 * MIN);
    assert(records.length === 0 && (await note()) === 'la luz está en 0 horas: no riega', `por humedad: ${records.length} · ${await note()}`);
    // la luz vuelve a 18/6 (de 18 a 12): riega y el motivo se va
    mock().setReading('mocksoil01', { humidity: 80 });
    await svc.setAuto('u1', pump.id, auto({}));
    await until(now.t + 10 * MIN);
    assert((await note()) === 'la luz está en 0 horas: no riega', String(await note()));
    await svc.setSchedule('u1', 'c1', light18);
    await until(now.t + 10 * MIN);
    assert((await note()) === null, `sin motivo cuando hay horario: ${await note()}`);
    await until(now.t + 24 * 3_600_000);
    assert((records.length as number) === 1, `con luz riega una vez por día: ${records.length}`);
    // a hora fija no depende de la luz
    await svc.setSchedule('u1', 'c1', off);
    await svc.setAuto('u1', pump.id, auto({ when: 'fixed' }));
    await until(now.t + 24 * 3_600_000);
    assert((records.length as number) === 2, `a hora fija riega igual: ${records.length}`);
  });

  await check('8. A mano con 0 horas: queda prendida una hora y se apaga sola', async () => {
    const { now, svc, mock } = setup(ar('20261031', '10:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: off });
    const st = () => mock().devices.mockstrip01.status.switch_1;
    assert(st() === false, 'asignar el enchufe con la luz en 0 horas lo deja apagado');
    const r = await svc.command('u1', 'mockstrip01', 'switch_1', true);
    assert(st() === true && r.manual?.until === now.t + 60 * MIN, JSON.stringify(r));
    now.t += 30 * MIN;
    await svc.tick('u1');
    assert(st() === true, 'a la media hora sigue prendida');
    now.t += 35 * MIN;
    await svc.tick('u1');
    assert(st() === false, 'pasada la hora, apagada');
  });

  const at = (d: number, h = 0) => new Date(2026, 9, d, h).getTime();
  const dark = (extra: any = {}) => ({ lighting: { type: 'LED', photoperiodHoursLight: 0, photoperiodHoursDark: 24, ...extra } }) as Pick<Cultivation, 'lighting'>;

  await check('9. Al servidor le llegan las 0 horas, aunque no haya hora de encendido', () => {
    const s = scheduleSnapshot(dark(), at(31, 10));
    assert(s && s.lightHours === 0 && s.darkHours === 24 && s.anchorMs < at(31, 10) && validateSchedule(s), JSON.stringify(s));
    // una oscuridad vieja (de un 13/13) no cuenta: 0 horas es todo el día
    assert(scheduleSnapshot(dark({ photoperiodHoursDark: 13, lightsOnTime: '08:00', lightsOnDate: '2026-10-26' }), at(31, 10))?.darkHours === 24, '0/13 → 0/24');
    assert(sameSchedule(s, scheduleSnapshot(dark({ lightsOnTime: '20:00' }), at(30, 3))), 'otra hora guardada: sigue siendo siempre apagada');
    assert(!sameSchedule(s, light18 as any) && !sameSchedule(light13 as any, s) && !sameSchedule(s, null), 'no es igual a un horario con luz, ni a no tener horario');
    assert(scheduleSnapshot({ lighting: { type: 'LED' } } as any, at(31, 10)) === null, 'sin horas ni hora: todavía no hay horario');
  });

  await check('10. Tarjeta de luz: siempre apagada, sin pedir la hora ni próximos cambios', async () => {
    const plug = { id: 'b1', deviceId: 'd1', deviceName: 'Zapatilla', code: 'switch_1', label: 'Toma 1', cultivationId: 'in2', cultivationName: 'Secadero', role: 'light', vendor: 'tuya', online: true, on: false, sensors: null, readAt: at(31, 10), loaded: null } as any;
    const card = (props: any) => mount(React.createElement(LightCycleCard, { cultivation: dark(), onSaveSchedule: () => {}, onConnectPlug: () => {}, now: at(31, 10), ...props }));
    const a = await card({});
    assert(!a.container.querySelector('#light-schedule-form'), 'no pide la hora de encendido');
    assert(/^Apagada\s*siempre$/.test(text(a.container, '#light-ring')) && text(a.container, '#light-state-pill') === 'APAGADA', text(a.container, '#light-ring'));
    assert(!a.container.querySelector('#light-countdown') && !a.container.querySelector('#light-next') && !a.container.querySelector('#light-week'), 'sin cuenta regresiva, próximo cambio ni 7 días');
    assert(/0\/24/.test(a.container.textContent || '') && /no se prende/.test(a.container.textContent || ''), a.container.textContent || '');
    await a.unmount();
    const b = await card({ device: plug });
    assert(/siempre apagado/.test(text(b.container, '#light-device-note')), text(b.container, '#light-device-note'));
    await b.unmount();
    // no se pudo sacar el horario de antes: dice qué sigue haciendo el enchufe
    const c = await card({ device: { ...plug, on: true, loaded: { mode: 'daily', until: null, daily: { on: '00:00', off: '12:00' }, error: 'El equipo no está conectado.' } } });
    const note = text(c.container, '#light-device-note');
    assert(/No se pudo sacar el horario de antes en Smart Life/.test(note) && /prende a las 00:00 y apaga a las 12:00/.test(note), note);
    assert(/tendría que estar apagado/.test(note) && text(c.container, '#light-state-pill') === 'PRENDIDA', 'y que está prendido cuando no debería');
    await c.unmount();
    // para que vuelva a prender se elige un ciclo
    const saved: any[] = [];
    const d = await card({ allowCycleChange: true, onSaveSchedule: (s: any) => void saved.push(s) });
    await click(d.container.querySelector('#edit-light-schedule'));
    assert(/siempre apagada/.test(text(d.container, '#light-cycle-picker')) && !/no está entre las opciones/.test(d.container.textContent || ''), text(d.container, '#light-cycle-picker'));
    await click(d.container.querySelector('#light-cycle-18-6'));
    await click(d.container.querySelector('#save-light-schedule'));
    assert(saved.length === 1 && saved[0].lightHours === 18 && saved[0].darkHours === 6, JSON.stringify(saved));
    await d.unmount();
  });

  const orig = { ui: indoorService.updateIndoor, uc: cultivationService.updateCultivation, gi: indoorService.getIndoors };
  const calls: any[] = [];
  let indoors: Indoor[] = [carpa, secadero];
  const spy = () => {
    calls.length = 0;
    indoorService.updateIndoor = async (id, updates) => void calls.push({ to: 'indoor', id, updates });
    cultivationService.updateCultivation = async (id, updates) => void calls.push({ to: 'crop', id, updates });
    indoorService.getIndoors = () => indoors;
  };
  const unspy = () => {
    indoorService.updateIndoor = orig.ui;
    cultivationService.updateCultivation = orig.uc;
    indoorService.getIndoors = orig.gi;
    localStore.clearUserData('u1');
  };
  const lightSaved = () => calls.find((c) => c.to === 'indoor')?.updates.lighting;

  await check('11. Ambiente en 0 horas: LUZ APAGADA, y pasar plantas ahí no le cambia la luz', async () => {
    const a = await mount(React.createElement(AmbientCard, { ambient: secadero, crops: [], onOpen: () => {}, now: at(31, 10) }));
    assert(text(a.container, '.ambient-light-pill') === 'LUZ APAGADA', text(a.container, '.ambient-light-pill'));
    await a.unmount();
    const none = await mount(React.createElement(AmbientCard, { ambient: { ...carpa, lighting: undefined }, crops: [], onOpen: () => {}, now: at(31, 10) }));
    assert(!none.container.querySelector('.ambient-light-pill'), 'sin luz cargada no dice nada');
    await none.unmount();
    spy();
    try {
      const moved = await indoorService.moveCrop(crop('Critical', { currentStage: 'Secado' }), secadero, 'u1');
      assert(!lightSaved() && moved.indoorId === 'in2', `la luz del ambiente no se toca: ${JSON.stringify(calls)}`);
      calls.length = 0;
      const added = await indoorService.addCrop(secadero, crop('Amnesia', { indoorId: null }), 'u1');
      assert(!lightSaved() && added.lighting?.photoperiodHoursLight === 0, JSON.stringify(calls));
      // la ventana de transferir: avisa que ahí está a oscuras y no pregunta si pasa a floración
      const done: any[] = [];
      const m = await mount(
        React.createElement(TransferCropModal, { crop: crop('Critical', { currentStage: 'Vegetativo' }), ambients: [carpa, secadero], userId: 'u1', plantName: 'Critical', onClose: () => {}, onDone: (...x: any[]) => void done.push(x) })
      );
      assert(/12\/12 → 0\/24/.test(text(m.container, '#transfer-summary')) && /siempre apagada/.test(text(m.container, '#transfer-dark')), text(m.container, '#transfer-summary'));
      await click(m.container.querySelector('#transfer-confirm'));
      assert(done.length === 1 && done[0][2] === false && !m.container.querySelector('#transfer-stage-question'), 'pasa sin preguntar por la floración');
      await m.unmount();
      const dry = await mount(React.createElement(TransferCropModal, { crop: crop('Critical', { currentStage: 'Secado' }), ambients: [carpa, secadero], userId: 'u1', plantName: 'Critical', onClose: () => {}, onDone: () => {} }));
      assert(dry.container.querySelector('#transfer-summary') && !dry.container.querySelector('#transfer-dark'), 'una planta en secado va a oscuras: no hace falta avisar');
      await dry.unmount();
    } finally {
      unspy();
    }
  });

  await check('12. Cambiar de etapa: con otras plantas creciendo, la luz del ambiente no se toca salvo que se marque', async () => {
    const open = (c: Cultivation, to: string) =>
      mount(React.createElement(StageTransitionModal, { isOpen: true, onClose: () => {}, cultivation: c, initialSelectedStage: stages.find((s) => s.name === to)!, stages, userId: 'u1', onStageChanged: () => {} }));
    const box = (m: { container: HTMLElement }) => m.container.querySelector('#sync-photoperiod-checkbox') as HTMLInputElement;
    const critical = crop('Critical');
    spy();
    try {
      // sola en el ambiente: se apaga
      localStore.saveAll('cultivations', 'u1', [critical, crop('Vieja', { isFinished: true }), crop('Secándose', { currentStage: 'Secado' }), crop('Otra carpa', { indoorId: 'in9' })]);
      const a = await open(critical, 'Secado');
      assert(box(a).checked && /la luz de Carpa 120 queda siempre apagada\.$/.test(text(a.container, '#stage-light-off-note')), text(a.container, '#stage-light-off-note'));
      await click(a.container.querySelector('#confirm-stage-transition-btn'));
      assert(lightSaved()?.photoperiodHoursLight === 0 && lightSaved().photoperiodHoursDark === 24 && calls.some((c) => c.to === 'crop' && c.updates.currentStage === 'Secado'), JSON.stringify(calls));
      await a.unmount();

      // con otra creciendo ahí: sin marcar, y no toca la luz
      calls.length = 0;
      localStore.saveAll('cultivations', 'u1', [critical, crop('Amnesia')]);
      const b = await open(critical, 'Secado');
      assert(!box(b).checked && /siguen creciendo otras plantas \(Amnesia\): la luz queda como está/.test(text(b.container, '#stage-light-off-note')), text(b.container, '#stage-light-off-note'));
      await click(b.container.querySelector('#confirm-stage-transition-btn'));
      assert(!lightSaved() && calls.length === 1 && calls[0].updates.currentStage === 'Secado', JSON.stringify(calls));
      await b.unmount();

      // si se marca, avisa que también las deja a oscuras; vale para esa etapa y no para otra
      calls.length = 0;
      const c = await open(critical, 'Cosecha');
      await click(box(c));
      assert(box(c).checked && /también para las otras plantas \(Amnesia\)/.test(text(c.container, '#stage-light-off-note')), text(c.container, '#stage-light-off-note'));
      const pick = (name: string) => click([...c.container.querySelectorAll('button')].find((x) => (x.textContent || '').includes(name) && /est\./.test(x.textContent || '')));
      await pick('Curado');
      assert(!box(c).checked, 'en otra etapa de 0 horas vuelve a no tocar la luz');
      await pick('Vegetativo');
      assert(box(c).checked && /vale para todas sus plantas/.test(text(c.container, '#stage-indoor-light-note')), 'una etapa con luz, como siempre');
      await click(box(c));
      await pick('Floración');
      assert(!box(c).checked, 'desmarcado a mano, queda desmarcado');
      await pick('Cosecha');
      await click(box(c));
      await click(c.container.querySelector('#confirm-stage-transition-btn'));
      assert(lightSaved()?.photoperiodHoursLight === 0, `marcado: se apaga (${JSON.stringify(calls)})`);
      await c.unmount();
    } finally {
      unspy();
    }
  });

  await check('13. Definir etapas: pasar a una etapa de 0 horas no deja a oscuras a las otras plantas', async () => {
    const critical = crop('Critical');
    const open = async (c = critical) => {
      const m = await mount(React.createElement(StageConfigModal, { isOpen: true, onClose: () => {}, cultivation: c, userId: 'u1', initialStages: stages, onStagesUpdated: () => {} }));
      assert(!m.container.querySelector('#stage-light-off-note'), 'sin cambiar nada, no avisa nada de la luz');
      if (c.currentStage !== 'Secado') await choose(m.container.querySelector('#active-stage-select'), 'Secado');
      return m;
    };
    spy();
    try {
      localStore.saveAll('cultivations', 'u1', [critical, crop('Amnesia'), crop('Gelato', { currentStage: 'Vegetativo' })]);
      const a = await open();
      assert(/siguen creciendo otras plantas \(Amnesia y Gelato\): la luz queda como está/.test(text(a.container, '#stage-light-off-note')), text(a.container, '#stage-light-off-note'));
      await click(a.container.querySelector('#save-stages-btn'));
      assert(!lightSaved() && calls.some((c) => c.to === 'crop' && c.updates.currentStage === 'Secado'), JSON.stringify(calls.map((c) => c.to)));
      await a.unmount();
      calls.length = 0;
      localStore.saveAll('cultivations', 'u1', [critical]);
      const b = await open();
      assert(/queda siempre apagada/.test(text(b.container, '#stage-light-off-note')), text(b.container, '#stage-light-off-note'));
      await click(b.container.querySelector('#save-stages-btn'));
      assert(lightSaved()?.photoperiodHoursLight === 0 && lightSaved().photoperiodHoursDark === 24, JSON.stringify(lightSaved()));
      await b.unmount();
      // la etapa ya era secado: guardar sin cambiarla no toca la luz
      calls.length = 0;
      const c = await open(crop('Critical', { currentStage: 'Secado' }));
      await click(c.container.querySelector('#save-stages-btn'));
      assert(!lightSaved() && calls.length === 1, JSON.stringify(calls.map((x) => x.to)));
      await c.unmount();
    } finally {
      unspy();
    }
  });

  console.log('\n================================================================');
  console.log(` RESULTADO LUZ EN 0 HORAS: ${passed} pasadas, ${failed} fallidas de ${passed + failed}`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en light_off:', err);
  process.exit(1);
});
