/**
 * tests/photo_tags.test.ts
 *
 * SUITE: UNA FOTO, VARIAS GENÉTICAS (src/utils/photoTags.ts y la ventana "Subir foto").
 *
 * 1. Lugares para la foto: los ambientes con cultivos activos y los cultivos sueltos.
 * 2. Genéticas para marcar: una por cada genética de cada cultivo del ambiente.
 * 3. Lo marcado se agrupa por cultivo; si están todas las de un cultivo, la foto es de todo el cultivo.
 * 4. Cada genética ve las fotos de todo su cultivo y las que la marcaron, no las de sus vecinas.
 * 5. Ventana: se elige el ambiente, se marcan genéticas y se guarda una foto por cultivo con sus genéticas.
 */
import './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Cultivation, Indoor } from '../src/types';
import { groupTags, photoScopes, photoShowsGenetic, scopeForCrop, tagKey, tagOptions } from '../src/utils/photoTags';
import { PhotoUploadModal } from '../src/components/logs/PhotoUploadModal';
import { photoService } from '../src/services/photoService';
import { setImageEnv, type ImageEnv } from '../src/services/imagePrep';
import { addDays, getLocalTodayDateOnly } from '../src/utils/growthStageUtils';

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
const eq = (a: unknown, b: unknown, msg: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

const hoy = getLocalTodayDateOnly();
const crop = (id: string, extra: Partial<Cultivation>): Cultivation =>
  ({ id, userId: 'u1', name: id, type: 'Indoor', plantCount: 1, startDate: addDays(hoy, -30), currentStage: 'Vegetativo', stageStartDate: hoy, substrate: { type: 'Tierra', potVolumeLiters: 10, potType: 'Tela' }, status: 'ESTABLE', createdAt: '', updatedAt: '', ...extra }) as Cultivation;
const carpa = { id: 'carpa', userId: 'u1', name: 'Carpa grande', kind: 'carpa', createdAt: '', updatedAt: '' } as Indoor;
const armario = { id: 'armario', userId: 'u1', name: 'Armario', kind: 'armario', createdAt: '', updatedAt: '' } as Indoor;
const mezcla = crop('mezcla', {
  indoorId: 'carpa',
  currentStage: 'Floración',
  geneticsList: [
    { id: 'g1', name: 'Gelato', plantCount: 2 },
    { id: 'g2', name: 'Amnesia', plantCount: 1 },
    { id: 'g3', name: 'Skunk', plantCount: 1 },
  ] as any,
});
const sola = crop('sola', { indoorId: 'carpa', geneticsName: 'Choco OG', startDate: addDays(hoy, -9) });
const suelto = crop('suelto', { geneticsName: 'Northern Lights' });
const madres = crop('madres', { indoorId: 'armario', geneticsName: 'Critical' });
const crops = [mezcla, sola, suelto, madres];

async function run() {
  console.log('\n================================================================');
  console.log('   UNA FOTO, VARIAS GENÉTICAS');
  console.log('================================================================\n');

  await check('1. Lugares: ambientes con cultivos y cultivos sueltos', () => {
    const s = photoScopes(crops, [carpa, armario, { ...carpa, id: 'vacio', name: 'Vacío' }]);
    eq(s.map((x) => [x.id, x.label, x.crops.map((c) => c.id)]), [['carpa', 'Carpa grande', ['mezcla', 'sola']], ['armario', 'Armario', ['madres']], ['crop:suelto', 'suelto', ['suelto']]], 'lugares');
    eq(scopeForCrop(s, 'sola')?.id, 'carpa', 'el lugar de un cultivo');
  });

  await check('2. Una opción por genética de cada cultivo', () => {
    eq(tagOptions([mezcla, sola]).map((o) => [o.key, o.name]), [['mezcla#0', 'Gelato'], ['mezcla#1', 'Amnesia'], ['mezcla#2', 'Skunk'], ['sola#0', 'Choco OG']], 'opciones');
  });

  await check('3. Se agrupa por cultivo; todas las de un cultivo = todo el cultivo', () => {
    const g = groupTags([tagKey('mezcla', 0), tagKey('mezcla', 2), tagKey('sola', 0)], [mezcla, sola]);
    eq(g.map((x) => [x.crop.id, x.geneticIndexes]), [['mezcla', [0, 2]], ['sola', undefined]], 'agrupado');
    eq(groupTags(['mezcla#0', 'mezcla#1', 'mezcla#2'], [mezcla, sola]).map((x) => [x.crop.id, x.geneticIndexes]), [['mezcla', undefined]], 'todas');
    eq(groupTags([], [mezcla]), [], 'nada marcado');
  });

  await check('4. Cada genética ve las fotos que le corresponden', () => {
    const todo = { cultivationId: 'mezcla' };
    const dos = { cultivationId: 'mezcla', geneticIndexes: [0, 2] };
    assert(photoShowsGenetic(todo, 'mezcla', 1), 'la de todo el cultivo, en todas');
    assert(photoShowsGenetic(dos, 'mezcla', 2) && !photoShowsGenetic(dos, 'mezcla', 1), 'la marcada, solo en las marcadas');
    assert(!photoShowsGenetic(dos, 'sola', 0), 'otro cultivo no');
  });

  await check('5. Ventana: ambiente, genéticas marcadas y una foto por cultivo', async () => {
    // JPEG chico de 800 × 600 (sin datos internos) y un navegador de mentira que lo abre
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9]);
    const env: ImageEnv = {
      async decode() {
        return { width: 800, height: 600, source: {} as CanvasImageSource, close() {} };
      },
      async encode() {
        return new Blob([jpg], { type: 'image/jpeg' });
      },
      async heicToJpeg() {
        throw new Error('no');
      },
    };
    setImageEnv(env);
    const realCreate = (URL as any).createObjectURL;
    const realRevoke = (URL as any).revokeObjectURL;
    (URL as any).createObjectURL = () => 'blob:prueba';
    (URL as any).revokeObjectURL = () => {};
    const realSave = photoService.savePhotoWithOfflineFallback;
    const guardadas: any[] = [];
    (photoService as any).savePhotoWithOfflineFallback = async (p: any) => {
      guardadas.push(p);
      return { photo: { id: `f${guardadas.length}`, cultivationId: p.cultivationId, geneticIndexes: p.geneticIndexes }, enqueuedOffline: true };
    };
    const subidas: any[] = [];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const flush = async () => {
      for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
    };
    try {
      await act(async () =>
        root.render(
          React.createElement(PhotoUploadModal, { isOpen: true, onClose: () => {}, userId: 'u1', cultivations: crops, indoors: [carpa, armario], defaultCultivationId: 'sola', onPhotoUploaded: (p: any) => subidas.push(p) })
        )
      );
      const select = container.querySelector('#photo-scope-select') as HTMLSelectElement;
      assert(select && select.value === 'carpa', `ambiente elegido: ${select?.value}`);
      const chips = () => [...container.querySelectorAll('#photo-genetics-tags button[aria-pressed]')] as HTMLButtonElement[];
      eq(chips().map((b) => [b.textContent?.replace(/\s+/g, ' ').trim(), b.getAttribute('aria-pressed')]), [['Gelato· mezcla', 'false'], ['Amnesia· mezcla', 'false'], ['Skunk· mezcla', 'false'], ['Choco OG· sola', 'true']], 'abierta desde un cultivo, marca sus genéticas');
      await act(async () => chips()[0].click());
      await act(async () => chips()[2].click());
      assert(/Cada cultivo la guarda con su etapa actual/.test(container.textContent || '') && !container.querySelector('#photo-stage-select'), 'con dos cultivos no pide etapa');
      assert(/las 3 genéticas marcadas/.test(container.textContent || ''), 'dice dónde queda');

      const input = container.querySelector('#photo-file-input') as HTMLInputElement;
      const k = Object.keys(input).find((x) => x.startsWith('__reactProps'))!;
      await act(async () => (input as any)[k].onChange({ target: { files: [new File([jpg], 'carpa.jpg', { type: 'image/jpeg' })], value: '' } }));
      await flush();
      const form = container.querySelector('form') as HTMLFormElement;
      await act(async () => form.dispatchEvent(new (window as any).Event('submit', { bubbles: true, cancelable: true })));
      await flush();
      eq(guardadas.map((g) => [g.cultivationId, g.geneticIndexes, g.stage, g.dayOfCultivation]), [['mezcla', [0, 2], 'Floración', 31], ['sola', undefined, 'Vegetativo', 10]], 'una foto por cultivo, con sus genéticas, etapa y día');
      eq(subidas.length, 2, 'avisa las dos');

      // Otro ambiente: se marcan todas sus genéticas
      guardadas.length = 0;
      await act(async () => {
        select.value = 'armario';
        select.dispatchEvent(new (window as any).Event('change', { bubbles: true }));
      });
      eq(chips().map((b) => b.getAttribute('aria-pressed')), ['true'], 'al cambiar de ambiente, todas marcadas');
      assert(container.querySelector('#photo-stage-select'), 'con un cultivo se puede elegir la etapa');
      await act(async () => chips()[0].click());
      await act(async () => form.dispatchEvent(new (window as any).Event('submit', { bubbles: true, cancelable: true })));
      await flush();
      assert(/Marcá al menos una genética/.test(container.textContent || '') && guardadas.length === 0, 'sin genéticas no guarda');
    } finally {
      await act(async () => root.unmount());
      container.remove();
      setImageEnv();
      (photoService as any).savePhotoWithOfflineFallback = realSave;
      (URL as any).createObjectURL = realCreate;
      (URL as any).revokeObjectURL = realRevoke;
    }
  });

  console.log('\n================================================================');
  console.log(` RESULTADO UNA FOTO, VARIAS GENÉTICAS: ${passed} pasadas, ${failed} fallidas de ${passed + failed}`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en photo_tags:', err);
  process.exit(1);
});
