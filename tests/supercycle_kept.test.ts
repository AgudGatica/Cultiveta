/**
 * tests/supercycle_kept.test.ts
 *
 * SUITE: EL 13/13 Y EL 14/14 NO SE PIERDEN al cambiar de etapa, definir las etapas o editar el cultivo o el ambiente.
 * (Antes quedaban en 13/11 o en 12/12, y sin el día de un encendido el enchufe se quedaba sin horario.)
 *
 * Cuentas:
 * 1. Cambiar las horas conserva lo demás de la luz; un superciclo sin día cuenta desde el último encendido.
 * 2. De 13/13 a 14/14 sigue desde el último encendido del 13/13; a 12/12 o a 0 horas ya no lleva día.
 * 3. El aviso: desde qué encendido cuenta o, si no se sabe la hora, dónde se carga.
 * Enchufe (con la nube de prueba):
 * 4. De 12/12 a 13/13 y a 14/14, con la luz prendida y apagada: no la toca al cambiar y después prende y apaga
 *    cuando corresponde durante 5 días.
 * 5. Sin el día de un encendido, a una luz no se le borra el horario; a una bomba sola, sí.
 * Pantallas:
 * 6. Cambiar de etapa: 13/13 y 14/14 quedan enteros, con su día, en la luz y en la etapa.
 * 7. Cambiar de etapa con la luz ya en un ciclo de floración: la deja como está; las horas de la etapa se respetan.
 * 8. Definir etapas: guardar sin tocar nada no cambia la luz; la etapa actual muestra la de verdad.
 * 9. Definir etapas: elegir otras horas, otra etapa actual o una plantilla.
 * 10. Editar el cultivo: la luz queda entera, y al pasar a floración no se cambia un ciclo de floración.
 * 11. Editar el ambiente: 13/13 queda con su día; uno que no lo tenía se arregla al guardar.
 * 12. La línea de tiempo y la ventana de mover plantas dicen 13/13.
 */

import './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeviceService, MemoryDeviceStore } from '../src/server/devices/deviceService';
import { devicesService, scheduleSnapshot, scheduleToPush } from '../src/services/devicesService';
import { indoorService } from '../src/services/indoorService';
import { cultivationService } from '../src/services/cultivationService';
import { localStore } from '../src/services/localStore';
import { lastLightOn, supercycleNote, withLightHours } from '../src/utils/lightCycle';
import { StageTransitionModal } from '../src/components/cultivations/timeline/StageTransitionModal';
import { StageConfigModal } from '../src/components/cultivations/timeline/StageConfigModal';
import { CultivationTimelineView } from '../src/components/cultivations/timeline/CultivationTimelineView';
import { CultivationFormModal } from '../src/components/cultivations/CultivationFormModal';
import { AmbientFormModal } from '../src/components/indoors/AmbientFormModal';
import { TransferCropModal } from '../src/components/indoors/TransferCropModal';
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

const HOUR = 3_600_000;
/** Un día de octubre de 2026 a esa hora (la del dispositivo). */
const at = (day: number, h = 0, m = 0) => new Date(2026, 9, day, h, m).getTime();

type Light = NonNullable<Cultivation['lighting']>;
const L12: Light = { type: 'LED', brand: 'Marca', usedWatts: 480, photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '08:00' };
const L13: Light = { ...L12, photoperiodHoursLight: 13, photoperiodHoursDark: 13, lightsOnDate: '2026-10-26' };
/** "13/13 08:00 2026-10-31" */
const show = (l?: Partial<Light> | null) => (l ? [`${l.photoperiodHoursLight}/${l.photoperiodHoursDark}`, l.lightsOnTime, l.lightsOnDate].filter(Boolean).join(' ') : 'sin tocar');

// ---------------------------------------------------------------- pantallas
async function flush() {
  for (let i = 0; i < 4; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
}
async function mount(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
}
const text = (root: ParentNode, sel: string) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null | undefined, what = 'el botón') => {
  assert(el, `no está ${what}`);
  assert(!(el as HTMLButtonElement).disabled, `${what} está bloqueado`);
  await act(async () => (el as HTMLElement).click());
};
const choose = async (el: Element | null | undefined, value: string) => {
  assert(el, 'no está la lista');
  const option = [...(el as HTMLSelectElement).options].find((o) => o.value === value);
  assert(option && !option.disabled, `«${value}» no se puede elegir`);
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
    stageStartDate: '2026-09-20',
    floweringStartDate: '2026-09-20',
    substrate: { type: 'Coco', potVolumeLiters: 11, potType: 'Geotextil' },
    lighting: L13,
    status: 'ESTABLE',
    indoorId: 'in1',
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    ...extra,
  }) as Cultivation;
const ambient = (lighting: Partial<Light>, extra: Partial<Indoor> = {}): Indoor =>
  ({ id: 'in1', userId: 'u1', name: 'Carpa 120', environment: 'indoor', kind: 'carpa', lighting, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z', ...extra }) as Indoor;
/** Las etapas de la plantilla: la floración en 12 horas. */
const stagesWith = (flower: Partial<CultivationGrowthStage> = {}) =>
  [
    ['Vegetativo', 18],
    ['Floración', 12],
    ['Cosecha', 0],
    ['Secado', 0],
  ].map(([name, hours], i) => ({
    id: `s${i}`,
    name,
    expectedDurationDays: 30,
    photoperiodHoursLight: hours,
    startDate: '2026-08-01',
    endDate: '2026-08-31',
    ...(name === 'Floración' ? flower : {}),
  })) as unknown as CultivationGrowthStage[];

/** Lo que se guardó: la luz del ambiente o del cultivo, y el cultivo. */
const calls: Array<{ to: 'indoor' | 'crop'; updates: any }> = [];
const lightSaved = (): Light | undefined => calls.find((c) => c.updates.lighting)?.updates.lighting;
const stageSaved = (name = 'Floración') => {
  const s = calls.find((c) => c.updates.stagesTimeline)?.updates.stagesTimeline.find((x: any) => x.name === name);
  return s ? `${s.photoperiodHoursLight}/${s.photoperiodHoursDark}` : 'sin guardar';
};
/** Corre algo con la hora fija, los guardados anotados y, si se pide, un enchufe en la luz de la carpa. Nada sale de acá. */
async function onScreen({ now, light, plug = true, inAmbient = true }: { now: number; light: Partial<Light>; plug?: boolean; inAmbient?: boolean }, fn: () => Promise<void>) {
  const orig = { ui: indoorService.updateIndoor, uc: cultivationService.updateCultivation, gi: indoorService.getIndoors, now: Date.now, fetch: globalThis.fetch };
  const list = inAmbient ? [ambient(light)] : [];
  const binding = { id: 'b1', deviceId: 'd1', deviceName: 'Zapatilla', code: 'switch_1', label: 'Toma 1', role: 'light', cultivationId: 'in1', cultivationName: 'Carpa 120', targetKind: 'indoor', vendor: 'tuya', online: true, on: true, sensors: null, readAt: now, loaded: null };
  calls.length = 0;
  indoorService.updateIndoor = async (_id, updates) => void calls.push({ to: 'indoor', updates });
  cultivationService.updateCultivation = async (_id, updates) => void calls.push({ to: 'crop', updates });
  indoorService.getIndoors = () => list;
  (globalThis as any).fetch = async () => ({ ok: true, status: 200, json: async () => ({ connected: plug, mock: true, bindings: plug ? [binding] : [] }) });
  try {
    await devicesService.refreshOverview();
    Date.now = () => now;
    await fn();
  } finally {
    Date.now = orig.now;
    indoorService.updateIndoor = orig.ui;
    cultivationService.updateCultivation = orig.uc;
    indoorService.getIndoors = orig.gi;
    (globalThis as any).fetch = orig.fetch;
    devicesService.reset();
    localStore.clearUserData('u1');
  }
}

async function run() {
  console.log('\n================================================================');
  console.log('   EL 13/13 Y EL 14/14 NO SE PIERDEN');
  console.log('================================================================\n');

  await check('1. Cambiar las horas conserva lo demás; un superciclo sin día cuenta desde el último encendido', () => {
    const evening = withLightHours(L12, 13, 13, at(31, 18, 30));
    assert(show(evening) === '13/13 08:00 2026-10-31', show(evening));
    assert(evening.type === 'LED' && evening.brand === 'Marca' && evening.usedWatts === 480, JSON.stringify(evening));
    assert(show(withLightHours(L12, 14, 14, at(31, 6, 30))) === '14/14 08:00 2026-10-30', 'a la madrugada, el último encendido fue ayer');
    assert(show(withLightHours(L12, 13, 13, at(31, 8))) === '13/13 08:00 2026-10-31', 'justo a la hora de prender');
    // sin hora de encendido no se inventa ninguna
    assert(show(withLightHours({ type: 'LED', photoperiodHoursLight: 12, photoperiodHoursDark: 12 }, 13, 13, at(31, 18))) === '13/13', 'sin hora, sin día');
    // el mismo ciclo no se mueve; a uno que quedó sin día se lo completa
    assert(show(withLightHours(L13, 13, 13, at(31, 18))) === '13/13 08:00 2026-10-26', show(withLightHours(L13, 13, 13, at(31, 18))));
    assert(show(withLightHours({ ...L13, lightsOnDate: '' }, 13, 13, at(31, 18))) === '13/13 08:00 2026-10-31', 'sin día: se completa');
    // los ciclos de 24 h completan la oscuridad solos y no llevan día
    assert(show(withLightHours(L12, 13, null, at(31, 18))) === '13/11 08:00' && show(withLightHours(L12, 18, undefined, at(31, 18))) === '18/6 08:00', 'ciclos de 24 h');
  });

  await check('2. De un superciclo a otro sigue desde donde está; a 12/12 o a 0 horas ya no lleva día', () => {
    // 13/13 desde el 26 a las 08:00: prende cada 26 h → el 30 a las 16:00, el 31 a las 18:00
    assert(lastLightOn(L13, at(31, 17)) === at(30, 16) && lastLightOn(L13, at(31, 18)) === at(31, 18), new Date(lastLightOn(L13, at(31, 17))!).toString());
    assert(show(withLightHours(L13, 14, 14, at(31, 17))) === '14/14 16:00 2026-10-30', show(withLightHours(L13, 14, 14, at(31, 17))));
    assert(show(withLightHours(L13, 12, 12, at(31, 17))) === '12/12 08:00' && withLightHours(L13, 12, 12, at(31, 17)).lightsOnDate === '', 'a 12/12 se borra el día, no queda el viejo');
    assert(show(withLightHours(L13, 0, null, at(31, 17))) === '0/24 08:00', show(withLightHours(L13, 0, null, at(31, 17))));
    // un superciclo que todavía no arrancó
    assert(show(withLightHours({ ...L13, lightsOnDate: '2026-11-02' }, 14, 14, at(31, 17))) === '14/14 08:00 2026-11-02', 'cuenta desde el que viene');
    assert(lastLightOn({ type: 'LED' }, at(31, 17)) === null, 'sin hora no se sabe');
  });

  await check('3. El aviso dice desde qué encendido cuenta o, sin hora, dónde se carga', () => {
    const note = (l: Partial<Light> | null, light: number, dark: number | null, now = at(31, 18, 30)) => supercycleNote(l, light, dark, now);
    assert(note(L12, 13, 13) === 'El 13/13 cuenta desde el último encendido (hoy a las 08:00). Si querés otro, cambialo en la tarjeta de la luz.', note(L12, 13, 13));
    assert(/desde el último encendido \(ayer a las 08:00\)/.test(note(L12, 14, 14, at(31, 6))), note(L12, 14, 14, at(31, 6)));
    assert(/desde el próximo encendido \(el 2 de noviembre a las 08:00\)/.test(note({ ...L13, lightsOnDate: '2026-11-02' }, 14, 14)), note({ ...L13, lightsOnDate: '2026-11-02' }, 14, 14));
    assert(/^Después, en la tarjeta de la luz, elegí el día y la hora/.test(note({ type: 'LED' }, 13, 13)) && /^Después/.test(note(null, 13, 13)), note(null, 13, 13));
    assert(note(L13, 13, 13) === '' && note(L12, 12, 12) === '' && note(L13, 12, 12) === '' && note(L12, 0, 24) === '', 'nada que avisar en el mismo ciclo ni en los de 24 h');
  });

  await check('4. Enchufe: pasar a 13/13 y a 14/14 no toca la luz en el momento y después prende y apaga cuando corresponde', async () => {
    for (const hours of [13, 14]) {
      // prendida desde las 08:00; apagada desde las 20:00; de madrugada
      for (const [start, lit] of [[at(20, 10), true], [at(20, 22, 30), false], [at(21, 5), false]] as const) {
        const label = `${hours}/${hours} desde el ${new Date(start).getDate()} a las ${new Date(start).getHours()}`;
        const now = { t: start };
        const svc = new DeviceService({ store: new MemoryDeviceStore(), now: () => now.t });
        await svc.connectTuya('u1', { mock: true });
        const b: any = await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'in1', cultivationName: 'Carpa', targetKind: 'indoor', schedule: scheduleSnapshot({ lighting: L12 }, now.t) });
        const mock = svc.mockOf('u1')!;
        const on = () => mock.devices.mockstrip01.status.switch_1 as boolean;
        assert(on() === lit, `${label}: con 12/12 tenía que estar ${lit ? 'prendida' : 'apagada'}`);
        const next = withLightHours(L12, hours, hours, now.t);
        const snap = scheduleToPush({ lighting: next }, b, [{ cultivationId: 'in1', role: 'light' }], now.t);
        assert(snap, `${label}: hay horario para mandar`);
        assert((await svc.setSchedule('u1', 'in1', snap)).changed && on() === lit, `${label}: al cambiar la tocó`);
        // el encendido de las 08:00 del 20 es el primero; después, cada 26 o 28 horas
        let changes = 0;
        let before = on();
        for (let i = 0; i < 5 * 48; i++) {
          now.t += HOUR / 2;
          mock.runCloud(now.t);
          await svc.tick('u1');
          const expected = ((now.t - at(20, 8)) / HOUR) % (hours * 2) < hours;
          assert(on() === expected, `${label}: ${new Date(now.t).toString().slice(0, 21)} tenía que estar ${expected ? 'prendida' : 'apagada'}`);
          if (on() !== before) changes++;
          before = on();
        }
        assert(changes >= 8, `${label}: solo cambió ${changes} veces en 5 días`);
      }
    }
  });

  await check('5. Sin el día de un encendido, a una luz no se le borra el horario; a una bomba sola, sí', async () => {
    const now = at(20, 18, 30);
    const loaded = scheduleSnapshot({ lighting: L12 }, now)!;
    const undated = { lighting: { ...L13, lightsOnDate: '' } };
    assert(scheduleSnapshot(undated, now) === null, 'sin día no hay horario');
    const light = { cultivationId: 'in1', role: 'light' as const, schedule: loaded };
    const pump = { cultivationId: 'c1', role: 'pump' as const, schedule: loaded };
    assert(scheduleToPush(undated, light, [light, pump], now) === undefined, 'a la luz no se le manda nada');
    assert(scheduleToPush(undated, pump, [light, pump], now) === null, 'a la bomba se le saca');
    assert(scheduleToPush(undated, pump, [{ ...light, cultivationId: 'c1' }, pump], now) === undefined, 'si comparten lugar, sacárselo a la bomba se lo sacaría a la luz');
    assert(scheduleToPush({ lighting: L12 }, light, [light], now) === undefined, 'ya tiene ese: nada que mandar');
    assert(scheduleToPush({ lighting: L13 }, light, [light], now)?.darkHours === 13, 'uno distinto se manda');
    assert(scheduleToPush({ lighting: { ...L13, photoperiodHoursLight: 0 } }, light, [light], now)?.lightHours === 0, 'y las 0 horas también');
  });

  const openStage = (c: Cultivation, to: string, stages = stagesWith()) =>
    mount(React.createElement(StageTransitionModal, { isOpen: true, onClose: () => {}, cultivation: c, initialSelectedStage: stages.find((s) => s.name === to)!, stages, userId: 'u1', onStageChanged: () => {} }));
  const confirm = (m: { container: HTMLElement }) => click(m.container.querySelector('#confirm-stage-transition-btn'), 'confirmar el cambio de etapa');

  await check('6. Cambiar de etapa: 13/13 y 14/14 quedan enteros, con su día, en la luz y en la etapa', async () => {
    const L18 = { ...L12, photoperiodHoursLight: 18, photoperiodHoursDark: 6 };
    const veg = crop('Critical', { currentStage: 'Vegetativo', lighting: L18 });
    await onScreen({ now: at(31, 18, 30), light: L18 }, async () => {
      for (const hours of [13, 14]) {
        calls.length = 0;
        const m = await openStage(veg, 'Floración');
        assert(/Floración \(12\/12 sugerido\)/.test(m.container.textContent || '') && !m.container.querySelector('#stage-supercycle-note'), 'de 18/6 propone 12/12');
        await click(m.container.querySelector(`#preset-${hours}-${hours}`), `${hours}/${hours}`);
        assert(text(m.container, '#stage-supercycle-note').startsWith(`El ${hours}/${hours} cuenta desde el último encendido (hoy a las 08:00).`), text(m.container, '#stage-supercycle-note'));
        assert(new RegExp(`${hours}h luz / ${hours}h osc`).test(m.container.textContent || ''), 'el resumen dice la oscuridad de verdad');
        assert(m.container.querySelector('#stage-indoor-light-note'), 'avisa que vale para todo el ambiente');
        await confirm(m);
        assert(show(lightSaved()) === `${hours}/${hours} 08:00 2026-10-31` && lightSaved()!.usedWatts === 480, show(lightSaved()));
        assert(calls.some((c) => c.to === 'indoor') && stageSaved() === `${hours}/${hours}`, `en la etapa: ${stageSaved()}`);
        await m.unmount();
      }
      // sin actualizar el temporizador, la luz y las horas de la etapa quedan como estaban
      calls.length = 0;
      const m = await openStage(veg, 'Floración');
      await click(m.container.querySelector('#sync-photoperiod-checkbox'));
      await confirm(m);
      assert(!lightSaved() && stageSaved() === '12/undefined', `${show(lightSaved())} · ${stageSaved()}`);
      await m.unmount();
    });
  });

  await check('7. Cambiar de etapa con la luz ya en floración: la deja como está; si la etapa tiene sus horas, las propone', async () => {
    await onScreen({ now: at(31, 18, 30), light: L13 }, async () => {
      const m = await openStage(crop('Amnesia', { currentStage: 'Vegetativo' }), 'Floración');
      assert(/Floración \(13\/13 ahora\)/.test(m.container.textContent || '') && /se deja así/.test(m.container.textContent || ''), m.container.textContent!.slice(0, 900));
      assert(!m.container.querySelector('#stage-supercycle-note') && !m.container.querySelector('#stage-indoor-light-note'), 'no cambia nada: no hay de qué avisar');
      assert(m.container.querySelector('#preset-13-13')?.getAttribute('aria-pressed') === 'true' && m.container.querySelector('#preset-13-11')?.getAttribute('aria-pressed') === 'false', 'marcado el 13/13 y no el 13/11');
      await confirm(m);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-26' && stageSaved() === '13/13', `${show(lightSaved())} · ${stageSaved()}`);
      await m.unmount();
      // volver a vegetativo sí cambia la luz
      calls.length = 0;
      const back = await openStage(crop('Amnesia'), 'Vegetativo');
      await confirm(back);
      assert(show(lightSaved()) === '18/6 08:00' && lightSaved()!.lightsOnDate === '', show(lightSaved()));
      await back.unmount();
    });
    // las horas que se dejaron en «Definir etapas» mandan sobre el 12/12
    const L18 = { ...L12, photoperiodHoursLight: 18, photoperiodHoursDark: 6 };
    await onScreen({ now: at(31, 18, 30), light: L18 }, async () => {
      const veg = crop('Critical', { currentStage: 'Vegetativo', lighting: L18 });
      const m = await openStage(veg, 'Floración', stagesWith({ photoperiodHoursLight: 13, photoperiodHoursDark: 13 }));
      assert(/Floración \(13\/13 sugerido\)/.test(m.container.textContent || '') && /como lo dejaste en «Definir etapas»/.test(m.container.textContent || ''), 'propone el 13/13 de la etapa');
      await confirm(m);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-31', show(lightSaved()));
      await m.unmount();
      // una automática (20 horas en la plantilla) sigue con el 12/12 de siempre
      const auto = await openStage(veg, 'Floración', stagesWith({ photoperiodHoursLight: 20 }));
      assert(/Floración \(12\/12 sugerido\)/.test(auto.container.textContent || ''), 'solo se respetan los ciclos de floración');
      await auto.unmount();
    });
  });

  const openStages = (c: Cultivation, stages = stagesWith()) =>
    mount(React.createElement(StageConfigModal, { isOpen: true, onClose: () => {}, cultivation: c, userId: 'u1', initialStages: stages, onStagesUpdated: () => {} }));
  const save = (m: { container: HTMLElement }) => click(m.container.querySelector('#save-stages-btn'), 'guardar las etapas');
  /** La lista de horas de la etapa que está en ese lugar. */
  const hoursList = (m: { container: HTMLElement }, i: number) => m.container.querySelectorAll('select[aria-label="Horas de luz"]')[i] as HTMLSelectElement;

  await check('8. Definir etapas: guardar sin tocar nada no cambia la luz, y la etapa actual muestra la de verdad', async () => {
    for (const plug of [true, false]) {
      for (const light of [L13, { ...L13, photoperiodHoursLight: 14, photoperiodHoursDark: 14 }]) {
        const cycle = `${light.photoperiodHoursLight}/${light.photoperiodHoursDark}`;
        await onScreen({ now: at(31, 18, 30), light, plug }, async () => {
          const m = await openStages(crop('Critical', { lighting: light }));
          assert(hoursList(m, 1).value === cycle, `la floración muestra ${hoursList(m, 1).value}`);
          assert(hoursList(m, 0).value === '18/6', `el vegetativo, lo suyo: ${hoursList(m, 0).value}`);
          assert(![...hoursList(m, 1).options].some((o) => /Actual \(fuera/.test(o.textContent || '')), 'el superciclo es una de las opciones');
          assert(!m.container.querySelector('#stages-light-note'), 'nada cambia: no avisa nada');
          const other = cycle === '13/13' ? '14/14' : '13/13';
          assert([...hoursList(m, 1).options].find((o) => o.value === other)!.disabled === !plug, `${other} ${plug ? 'se puede elegir con enchufe' : 'necesita enchufe'}`);
          await save(m);
          assert(!lightSaved() && stageSaved() === cycle, `${show(lightSaved())} · ${stageSaved()}`);
          await m.unmount();
        });
      }
    }
  });

  await check('9. Definir etapas: otras horas, otra etapa actual o una plantilla', async () => {
    const note = (m: { container: HTMLElement }) => text(m.container, '#stages-light-note');
    await onScreen({ now: at(31, 17), light: L13 }, async () => {
      // otras horas en la etapa actual: avisa y cambia la luz del ambiente
      const a = await openStages(crop('Critical'));
      await choose(hoursList(a, 1), '14/14');
      assert(note(a) === 'Al guardar, la luz de Carpa 120 pasa de 13/13 a 14/14 para todas sus plantas. El 14/14 cuenta desde el último encendido (ayer a las 16:00). Si querés otro, cambialo en la tarjeta de la luz.', note(a));
      await save(a);
      assert(show(lightSaved()) === '14/14 16:00 2026-10-30' && stageSaved() === '14/14', `${show(lightSaved())} · ${stageSaved()}`);
      await a.unmount();
      calls.length = 0;
      const b = await openStages(crop('Critical'));
      await choose(hoursList(b, 1), '12/12');
      assert(note(b) === 'Al guardar, la luz de Carpa 120 pasa de 13/13 a 12/12 para todas sus plantas.', note(b));
      // si se arrepiente, no se toca
      await choose(hoursList(b, 1), '13/13');
      assert(!note(b), note(b));
      await choose(hoursList(b, 1), '12/12');
      await save(b);
      assert(show(lightSaved()) === '12/12 08:00' && lightSaved()!.lightsOnDate === '', show(lightSaved()));
      await b.unmount();
      // las horas de una etapa que no es la actual no tocan la luz, pero quedan guardadas
      calls.length = 0;
      const c = await openStages(crop('Critical'));
      await choose(hoursList(c, 0), '20/4');
      await save(c);
      assert(!lightSaved() && stageSaved('Vegetativo') === '20/4' && stageSaved() === '13/13', `${show(lightSaved())} · ${stageSaved('Vegetativo')}`);
      await c.unmount();
      // pasar a floración una planta que está bajo un 13/13: la luz ya sirve
      calls.length = 0;
      const d = await openStages(crop('Amnesia', { currentStage: 'Vegetativo' }));
      assert(hoursList(d, 0).value === '13/13', `la etapa actual muestra la luz de ahora: ${hoursList(d, 0).value}`);
      await choose(d.container.querySelector('#active-stage-select'), 'Floración');
      assert(hoursList(d, 1).value === '13/13' && hoursList(d, 0).value === '18/6' && !note(d), `${hoursList(d, 1).value} · ${note(d)}`);
      await save(d);
      assert(!lightSaved() && stageSaved() === '13/13', `${show(lightSaved())} · ${stageSaved()}`);
      await d.unmount();
      // una plantilla en plena floración tampoco la cambia
      calls.length = 0;
      const e = await openStages(crop('Critical'));
      await click([...e.container.querySelectorAll('button')].find((x) => /Indoor Fotoperiódica/.test(x.textContent || '')), 'la plantilla');
      assert(!note(e), note(e));
      await save(e);
      assert(!lightSaved() && stageSaved() === '13/13', `${show(lightSaved())} · ${stageSaved()}`);
      await e.unmount();
      // la de automáticas sí: florecen con 20/4, y se avisa
      calls.length = 0;
      const f = await openStages(crop('Critical'));
      await click([...f.container.querySelectorAll('button')].find((x) => /Automática Rápida/.test(x.textContent || '')), 'la plantilla');
      assert(note(f) === 'Al guardar, la luz de Carpa 120 pasa de 13/13 a 20/4 para todas sus plantas.', note(f));
      await save(f);
      assert(show(lightSaved()) === '20/4 08:00' && lightSaved()!.lightsOnDate === '' && stageSaved() === '20/4', `${show(lightSaved())} · ${stageSaved()}`);
      await f.unmount();
    });
    // de vegetativo a floración con 18/6: pasa a 12/12 y lo dice
    const L18 = { ...L12, photoperiodHoursLight: 18, photoperiodHoursDark: 6 };
    await onScreen({ now: at(31, 17), light: L18 }, async () => {
      const m = await openStages(crop('Critical', { currentStage: 'Vegetativo', lighting: L18 }));
      await choose(m.container.querySelector('#active-stage-select'), 'Floración');
      assert(note(m) === 'Al guardar, la luz de Carpa 120 pasa de 18/6 a 12/12 para todas sus plantas.', note(m));
      await save(m);
      assert(show(lightSaved()) === '12/12 08:00', show(lightSaved()));
      await m.unmount();
    });
    // en exterior la luz es la del sol
    await onScreen({ now: at(31, 17), light: L18, inAmbient: false }, async () => {
      const m = await openStages(crop('Patio', { type: 'Outdoor', currentStage: 'Vegetativo', indoorId: null, lighting: { type: 'Luz Natural' } }));
      await choose(m.container.querySelector('#active-stage-select'), 'Floración');
      assert(!note(m), note(m));
      await save(m);
      assert(!lightSaved(), show(lightSaved()));
      await m.unmount();
    });
  });

  await check('10. Editar el cultivo: la luz queda entera, y al pasar a floración no se cambia un ciclo de floración', async () => {
    const submit = async (m: { container: HTMLElement }) => {
      await act(async () => void m.container.querySelector('form')!.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
      await flush();
    };
    const open = async (c: Cultivation) => {
      calls.length = 0;
      const m = await mount(React.createElement(CultivationFormModal, { isOpen: true, onClose: () => {}, userId: 'u1', cultivationToEdit: c, geneticsList: [], onSaved: () => {} }));
      await flush();
      return m;
    };
    // sin ambiente: la luz es la del cultivo
    await onScreen({ now: at(31, 18, 30), light: L13, inAmbient: false }, async () => {
      const a = await open(crop('Critical', { indoorId: null }));
      assert(/13h luz \/ 13h osc\./.test(a.container.textContent || ''), 'dice 13 y 13');
      await submit(a);
      assert(JSON.stringify(Object.entries(lightSaved() || {}).sort()) === JSON.stringify(Object.entries(L13).sort()), JSON.stringify(lightSaved()));
      await a.unmount();
      const b = await open(crop('Critical', { indoorId: null, currentStage: 'Vegetativo' }));
      await choose(b.container.querySelector('#crop-stage-select'), 'Floración');
      await submit(b);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-26', `a floración: ${show(lightSaved())}`);
      await b.unmount();
      const c = await open(crop('Critical', { indoorId: null }));
      await choose(c.container.querySelector('#crop-stage-select'), 'Vegetativo');
      await submit(c);
      assert(show(lightSaved()) === '18/6 08:00', `a vegetativo: ${show(lightSaved())}`);
      await c.unmount();
      const d = await open(crop('Critical', { indoorId: null, currentStage: 'Vegetativo', lighting: { ...L12, photoperiodHoursLight: 18, photoperiodHoursDark: 6 } }));
      await choose(d.container.querySelector('#crop-stage-select'), 'Floración');
      await submit(d);
      assert(show(lightSaved()) === '12/12 08:00', `de 18/6 a floración: ${show(lightSaved())}`);
      await d.unmount();
    });
  });

  await check('11. Editar el ambiente: 13/13 queda con su día; uno que no lo tenía se arregla al guardar', async () => {
    const open = (light: Partial<Light>) => mount(React.createElement(AmbientFormModal, { isOpen: true, onClose: () => {}, userId: 'u1', ambientToEdit: ambient(light), onSaved: () => {} }));
    const saveAmbient = async (m: { container: HTMLElement }) => {
      await click([...m.container.querySelectorAll('button')].find((b) => /^Guardar/.test((b.textContent || '').trim())), 'guardar el ambiente');
      await flush();
    };
    const note = (m: { container: HTMLElement }) => text(m.container, '#ambient-supercycle-note');
    await onScreen({ now: at(31, 18, 30), light: L12 }, async () => {
      const a = await open(L12);
      assert(!note(a), 'en 12/12 no avisa nada');
      await click(a.container.querySelector('#ambient-photoperiod-13-13'), '13/13');
      assert(/cuenta desde el último encendido \(hoy a las 08:00\)/.test(note(a)), note(a));
      await saveAmbient(a);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-31' && lightSaved()!.usedWatts === 480, show(lightSaved()));
      await a.unmount();
      // guardado en 13/13 sin el día de un encendido
      calls.length = 0;
      const b = await open({ ...L13, lightsOnDate: undefined });
      await saveAmbient(b);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-31', show(lightSaved()));
      await b.unmount();
      // con su día, no se mueve
      calls.length = 0;
      const c = await open(L13);
      await saveAmbient(c);
      assert(show(lightSaved()) === '13/13 08:00 2026-10-26' && !note(c), show(lightSaved()));
      await c.unmount();
      // nunca se cargó la hora: dice dónde
      calls.length = 0;
      const d = await open({ type: 'LED', photoperiodHoursLight: 12, photoperiodHoursDark: 12 });
      await click(d.container.querySelector('#ambient-photoperiod-14-14'), '14/14');
      assert(/^Después, en la tarjeta de la luz/.test(note(d)), note(d));
      await saveAmbient(d);
      assert(show(lightSaved()) === '14/14', show(lightSaved()));
      await d.unmount();
    });
  });

  await check('12. La línea de tiempo y la ventana de mover plantas dicen 13/13', async () => {
    await onScreen({ now: at(31, 18, 30), light: L13 }, async () => {
      const timeline = async (c: Cultivation) => {
        const m = await mount(React.createElement(CultivationTimelineView, { cultivation: { ...c, stagesTimeline: stagesWith() }, userId: 'u1' }));
        await flush();
        const label = text(m.container, '#timeline-active-light');
        await m.unmount();
        return label;
      };
      assert((await timeline(crop('Critical'))) === '13/13h luz', await timeline(crop('Critical')));
      // la etapa dice 12 y la luz también
      assert((await timeline(crop('Critical', { lighting: L12 }))) === '12/12h luz', 'con 12/12');
      assert((await timeline(crop('Critical', { currentStage: 'Secado' }))) === '0/24h luz', 'secado, a oscuras aunque el ambiente tenga luz');

      const move = async (to: Partial<Light>) => {
        const dest = ambient(to, { id: 'in2', name: 'Flora' });
        const m = await mount(React.createElement(TransferCropModal, { crop: crop('Critical', { currentStage: 'Vegetativo', lighting: L12 }), ambients: [ambient(L12), dest], userId: 'u1', plantName: 'Critical', onClose: () => {}, onDone: () => {} }));
        const summary = text(m.container, '#transfer-summary');
        await click(m.container.querySelector('#transfer-confirm'), 'mover');
        await flush();
        const question = text(m.container, '#transfer-stage-question');
        await m.unmount();
        return { summary, question };
      };
      const a = await move(L13);
      assert(/12\/12 → 13\/13/.test(a.summary) && /floración/.test(a.question), JSON.stringify(a));
      const b = await move({ ...L13, photoperiodHoursLight: 14, photoperiodHoursDark: 14 });
      assert(/12\/12 → 14\/14/.test(b.summary) && /floración/.test(b.question), `el 14/14 también es luz de floración: ${JSON.stringify(b)}`);
      const c = await move({ ...L12, photoperiodHoursLight: 14, photoperiodHoursDark: 10 });
      assert(/12\/12 → 14\/10/.test(c.summary) && !c.question, `14 horas por día, no: ${JSON.stringify(c)}`);
    });
  });

  console.log('\n================================================================');
  console.log(` RESULTADO 13/13 Y 14/14: ${passed} pasadas, ${failed} fallidas de ${passed + failed}`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en supercycle_kept:', err);
  process.exit(1);
});
