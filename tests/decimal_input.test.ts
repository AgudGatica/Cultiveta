/**
 * tests/decimal_input.test.ts
 *
 * SUITE: ESCRIBIR NÚMEROS CON COMA, Y LA EC COMO LA MUESTRA EL MEDIDOR (1,4 o 1400)
 *
 *  1. Coma, punto, miles y lo que todavía no es un número.
 *  2. La EC: 1400 es 1,4; una coma que faltó (14) se avisa.
 *  3. El campo: lo que se escribe queda igual; lo que cambia de afuera lo reemplaza.
 *  4. Lo que el formulario cambia mientras se escribe (0 → vacío, vacío → 11) no pisa el texto.
 *  5. Anotar riego: 1,4 y 1400 se guardan como 1,4, y dice cómo lo entendió.
 *  6. Anotar riego: 14 no se guarda y dice cómo se escribe.
 *  7. El drenaje, igual: 2100 se guarda como 2,1; si no puede ser, abre la parte que lo tiene.
 *  8. Asociar productos a un riego viejo y la tabla de la marca también la guardan en mS/cm.
 *  9. Los riegos viejos guardados con 1400 se leen como 1,4 (y no marcan una EC alta).
 * 10. Ningún campo con decimales volvió a ser type="number".
 */

import './helpers/setupDom';
import { readdirSync, readFileSync } from 'node:fs';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Cultivation, FertilizationSchedule, Watering } from '../src/types';
import { parseDecimal } from '../src/utils/formatNumber';
import { ecInMs, ecProblem, phProblem, withEcInMs } from '../src/utils/readings';
import { feedTargetFor } from '../src/utils/feedTargets';
import { localStore } from '../src/services/localStore';
import { wateringService } from '../src/services/wateringService';
import { DecimalInput } from '../src/components/common/DecimalInput';
import { WateringModal } from '../src/components/logs/WateringModal';
import { AssociateFertilizationModal } from '../src/components/cultivations/AssociateFertilizationModal';
import { EditScheduleModal } from '../src/components/cultivations/EditScheduleModal';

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

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

async function mount(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
}
/** Tecla por tecla, como en el celular. */
async function type(el: Element | null, text: string) {
  const input = el as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  for (let i = 0; i <= text.length; i++) {
    await act(async () => {
      setter.call(input, text.slice(0, i));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
}
const blur = (el: Element) => act(async () => void el.dispatchEvent(new Event('focusout', { bubbles: true })));
const press = (el: Element | null | undefined) => act(async () => (el as HTMLButtonElement).click());
const button = (root: Element, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
const submit = (root: Element) => act(async () => void root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

const crop = { id: 'c1', userId: 'u1', name: 'Carpa', startDate: '2026-11-01', type: 'Indoor', plantCount: 2, currentStage: 'Vegetativo', stageStartDate: '2026-11-15', substrate: { type: 'Coco', potVolumeLiters: 11, potType: 'Geotextil' }, status: 'ESTABLE', createdAt: '', updatedAt: '' } as unknown as Cultivation;
const oldWatering = { id: 'w1', userId: 'u1', cultivationId: 'c1', date: '2026-12-20', volumeLiters: 3, ecIn: 1400, ecRunoff: 1500, createdAt: '' } as Watering;

/** El formulario de riego abierto; saved junta lo que se manda a guardar. */
async function wateringForm() {
  const saved: any[] = [];
  const original = wateringService.addWatering;
  (wateringService as any).addWatering = async (data: any) => (saved.push(data), { ...data, id: 'w' });
  const m = await mount(React.createElement(WateringModal, { isOpen: true, onClose: () => {}, userId: 'u1', cultivations: [crop], defaultCultivationId: 'c1', onWateringAdded: () => {} }));
  await type(m.container.querySelector('#watering-volume-input'), '2,5');
  return { c: m.container, saved, close: async () => { await m.unmount(); wateringService.addWatering = original; } };
}

async function run() {
  console.log('\n🧪 Números con coma y la EC como la muestra el medidor\n');

  await check('1. Coma, punto, miles y lo que todavía no es un número', () => {
    const cases: Array<[string, number | '']> = [['1,4', 1.4], ['1.4', 1.4], ['1400', 1400], ['0,05', 0.05], [',5', 0.5], ['1,', 1], ['1,,4', 1.4], ['-2,5', -2.5], ['1.400,5', 1400.5], ['1,400.5', 1400.5], ['1.250.000', 1250000], ['1 400', 1400], ['1,4 mS', 1.4], ['', ''], [',', ''], ['-', ''], ['6.2.5', '']];
    for (const [text, value] of cases) assert(parseDecimal(text) === value, `«${text}» dio ${JSON.stringify(parseDecimal(text))}, tenía que dar ${JSON.stringify(value)}`);
  });

  await check('2. La EC: 1400 es 1,4; una coma que faltó se avisa', () => {
    assert(ecInMs(1400) === 1.4 && ecInMs(1430) === 1.43 && ecInMs(1.4) === 1.4 && ecInMs(400) === 0.4 && ecInMs(100) === 0.1 && ecInMs(0) === 0, 'mS/cm');
    assert(ecInMs(14) === 14 && ecInMs(21) === 21, 'a una coma que faltó no se la da por buena');
    assert(ecProblem('') === null && ecProblem(1.4) === null && ecProblem(1400) === null && ecProblem(200) === null && ecProblem(6000) === null, 'lo que puede ser');
    assert(/¿14\?.*1,4 o 1400/.test(ecProblem(14) || '') && !!ecProblem(21) && !!ecProblem(85) && !!ecProblem(14000), 'lo que no puede ser');
    assert(phProblem(6.2) === null && phProblem('') === null && /¿62\?.*6,2/.test(phProblem(62) || '') && !!phProblem(2), 'pH');
  });

  await check('3. El campo: lo escrito queda igual y lo que cambia de afuera lo reemplaza', async () => {
    let set: (v: number | '') => void = () => {};
    let value = '' as number | '';
    const Field = () => { const [v, s] = useState<number | ''>(6.5); set = s; value = v; return React.createElement(DecimalInput, { value: v, onValue: s, min: 0, max: 9 }); };
    const m = await mount(React.createElement(Field));
    const input = m.container.querySelector('input')!;
    assert(input.type === 'text' && input.inputMode === 'decimal', 'de texto, con teclado de números');
    assert(input.value === '6,5', `lo guardado se muestra con coma: ${input.value}`);
    await type(input, '1,');
    assert(input.value === '1,' && value === 1, 'a medio escribir no se borra la coma');
    await type(input, '1,40');
    assert(input.value === '1,40' && value === 1.4, 'ni los ceros');
    await type(input, '1.4');
    assert(input.value === '1.4' && value === 1.4, 'el punto también vale');
    await type(input, '12x');
    assert(input.value === '12' && !input.validity.valid && /entre 0 y 9/.test(input.validationMessage) && input.getAttribute('aria-invalid') === 'true', 'fuera de rango avisa, y las letras no entran');
    await act(async () => set(''));
    assert(input.value === '' && input.validity.valid, '«Sin medir» lo vacía');
    await act(async () => set(1.85));
    assert(input.value === '1,85', 'una receta lo completa');
    await type(input, '2,');
    await blur(input);
    assert(input.value === '2', 'al salir, lo que quedó a medias se completa');
    await m.unmount();
  });

  await check('4. Lo que el formulario cambia mientras se escribe no pisa el texto', async () => {
    let dose = -1;
    const Dose = () => { const [v, s] = useState(5); dose = v; return React.createElement(DecimalInput, { value: v || '', onValue: (n) => s(n || 0) }); };
    const m = await mount(React.createElement(Dose));
    const input = m.container.querySelector('input')!;
    await type(input, '0,5');
    assert(input.value === '0,5' && dose === 0.5, `dosis: «${input.value}» → ${dose}`);
    await m.unmount();
    let liters = -1;
    const Pot = () => { const [v, s] = useState(11); liters = v; return React.createElement(DecimalInput, { value: v, onValue: (n) => s(n || 11) }); };
    const p = await mount(React.createElement(Pot));
    const pot = p.container.querySelector('input')!;
    await type(pot, '');
    assert(pot.value === '' && liters === 11, 'se puede borrar para escribir otro');
    await blur(pot);
    assert(pot.value === '11', 'si queda vacío, vuelve a mostrar el que vale');
    await type(pot, '3,8');
    assert(pot.value === '3,8' && liters === 3.8, 'maceta de 3,8 litros');
    await p.unmount();
  });

  for (const [text, said] of [['1,4', ''], ['1.4', ''], ['1400', '1400 es 1,4. ']]) {
    await check(`5. Anotar riego: «${text}» se guarda como 1,4`, async () => {
      const f = await wateringForm();
      const ec = f.c.querySelector('#watering-ec-in-input') as HTMLInputElement;
      await type(ec, text);
      assert(ec.value === text, `en el campo quedó «${ec.value}»`);
      const alone = f.c.querySelector('#watering-ec-check');
      assert((alone?.textContent || '').trim() === said.trim(), `con agua sola dice «${alone?.textContent}»`);
      await press(button(f.c, 'Con nutrientes'));
      const hint = f.c.querySelector('#watering-ec-check')!;
      assert(hint.getAttribute('data-check') === 'bien' && hint.textContent === `${said}Bien, está en el rango.`, `con nutrientes dice «${hint.textContent}»`);
      await submit(f.c);
      assert(f.saved.length === 1 && f.saved[0].ecIn === 1.4 && f.saved[0].volumeLiters === 2.5, JSON.stringify(f.saved[0]));
      await f.close();
    });
  }

  await check('6. Anotar riego: 14 no se guarda y dice cómo se escribe', async () => {
    const f = await wateringForm();
    const ec = f.c.querySelector('#watering-ec-in-input') as HTMLInputElement;
    await type(ec, '14');
    assert(/¿14\? La EC se anota 1,4 o 1400\./.test(f.c.querySelector('#watering-ec-check')?.textContent || ''), 'avisa abajo del campo');
    await submit(f.c);
    assert(f.saved.length === 0 && /1,4 o 1400/.test(f.c.querySelector('[role="alert"]')?.textContent || ''), 'no se guarda y lo dice arriba');
    await type(ec, '1400');
    await submit(f.c);
    assert(f.saved.length === 1 && f.saved[0].ecIn === 1.4 && !f.c.querySelector('[role="alert"]'), 'corregido, se guarda');
    await f.close();
  });

  await check('7. El drenaje, igual: 2100 se guarda como 2,1', async () => {
    const f = await wateringForm();
    const more = [...f.c.querySelectorAll('button')].find((b) => /Más datos técnicos/.test(b.textContent || ''));
    await press(more);
    await type(f.c.querySelector('#watering-ec-runoff-input'), '14');
    await press(more);
    assert(!f.c.querySelector('#watering-ec-runoff-input'), 'cerrado');
    await submit(f.c);
    const runoff = f.c.querySelector('#watering-ec-runoff-input') as HTMLInputElement;
    assert(f.saved.length === 0 && runoff?.value === '14', 'no se guarda y abre la parte que tiene el problema');
    await new Promise((r) => setTimeout(r, 5));
    assert(document.activeElement === runoff, 'y deja el cursor ahí');
    await type(runoff, '2100');
    assert(f.c.querySelector('#watering-ec-runoff-input-check')?.textContent?.trim() === '2100 es 2,1.', 'dice cómo lo entendió');
    await type(f.c.querySelector('#watering-ph-runoff-input'), '6,4');
    await submit(f.c);
    assert(f.saved[0]?.ecRunoff === 2.1 && f.saved[0]?.phRunoff === 6.4, JSON.stringify(f.saved[0]));
    await f.close();
  });

  await check('8. Asociar productos y la tabla de la marca también la guardan en mS/cm', async () => {
    const original = wateringService.updateWatering;
    let saved: any = null;
    (wateringService as any).updateWatering = async (_id: string, data: any) => ((saved = data), null);
    const m = await mount(React.createElement(AssociateFertilizationModal, { isOpen: true, onClose: () => {}, watering: { ...oldWatering, ecIn: undefined }, schedule: null, userId: 'u1', onWateringUpdated: () => {} }));
    await type(m.container.querySelector('input[placeholder="1,4 o 1400"]'), '1600');
    await submit(m.container);
    assert(saved?.ecIn === 1.6, JSON.stringify(saved));
    await m.unmount();
    wateringService.updateWatering = original;

    let table: FertilizationSchedule | null = null;
    const schedule = { id: 's', userId: 'u1', cultivationId: 'c1', name: 'Tabla', weeks: [{ weekNumber: 1, stage: 'Floración', products: [] }], createdAt: '', updatedAt: '' } as unknown as FertilizationSchedule;
    const t = await mount(React.createElement(EditScheduleModal, { isOpen: true, onClose: () => {}, schedule, onSaveSchedule: (s: FertilizationSchedule) => (table = s) }));
    await type(t.container.querySelector('input[placeholder="1,4 o 1400"]'), '1800');
    await submit(t.container);
    assert((table as FertilizationSchedule | null)?.weeks[0].targetEc === 1.8, JSON.stringify(table));
    await t.unmount();
  });

  await check('9. Los riegos viejos con 1400 se leen como 1,4', async () => {
    const same = { ...oldWatering, ecIn: 1.4, ecRunoff: undefined };
    assert(withEcInMs(same) === same, 'los que están bien no se tocan');
    const lost = { ...oldWatering, ecIn: 21, ecRunoff: undefined };
    assert(withEcInMs(lost) === lost, 'a uno que perdió la coma se lo sigue viendo mal, para corregirlo');
    const read = withEcInMs(oldWatering);
    assert(read.ecIn === 1.4 && read.ecRunoff === 1.5 && oldWatering.ecIn === 1400, 'los otros se convierten al leer');
    localStore.saveItem('waterings', oldWatering);
    let list: Watering[] = [];
    wateringService.subscribeWaterings('u1', (l) => (list = l))();
    assert(list.length === 1 && list[0].ecIn === 1.4, `la app recibe ${JSON.stringify(list)}`);
    assert(feedTargetFor(crop, [{ ...oldWatering, ecIn: 1.4 }])?.note, 'mezclados (1,4 y 1500) avisaba un drenaje salado');
    assert(!feedTargetFor(crop, list)?.note, 'leídos igual, no');
  });

  await check('10. Ningún campo con decimales volvió a ser type="number"', () => {
    const files = (readdirSync('src/components', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
    const bad = files.flatMap((f) => (readFileSync(`src/components/${f}`, 'utf8').match(/<input\b[^]*?\/>/g) || []).filter((tag) => /type="number"/.test(tag) && /step="0?\.\d+"/.test(tag) && !/crop-threshold-temp/.test(tag)).map(() => f));
    assert(!bad.length, bad.join(', '));
  });

  console.log(`\n${passed} pasaron, ${failed} fallaron\n`);
  process.exit(failed ? 1 : 0);
}

run();
