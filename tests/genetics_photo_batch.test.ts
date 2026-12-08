/**
 * tests/genetics_photo_batch.test.ts
 *
 * SUITE: CARGA POR LOTE DE FOTOS DEL CATÁLOGO (panel de administrador).
 *
 * 1. Nombres de archivo: extensión, "(1)" y "- copia" del navegador o Windows, y qué es cada archivo.
 * 2. Revisión rápida sin abrir la foto: HEIC, vacía, más de 10 MB, formato no admitido.
 * 3. Emparejar con el catálogo real: clave exacta, nombre escrito a mano, banco y genética sin "__", solo el nombre
 *    (única o en varios bancos), parecida y ninguna.
 * 4. Archivo de datos (cultiveta-fotos.json): claves o nombres de archivo, derechos y páginas inválidos avisados.
 * 5. Datos de cada foto: archivo de datos → foto anterior (si se pide conservar) → lo elegido para todas → banco.
 * 6. Errores: cuáles frenan todo, cuáles se reintentan y cuáles saltean esa foto; el servicio les pone el estado.
 * 7. Fila de subida: nunca más de 3 a la vez, reintentos con espera, frena con la sesión vencida, se puede detener.
 * 8. Pantalla: elegir fotos y el archivo de datos, ver cómo quedó cada una, subir y ver el resultado.
 * 9. Elegir una carpeta: dentro de un marco (vista previa de AI Studio) no se usa el selector del sistema, que Chrome
 *    bloquea ahí, sino el de <input webkitdirectory>; de lo que trae, solo los archivos de esa carpeta.
 */

import './helpers/setupDom';
import { dom } from './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GENETICS_DATABASE } from '../src/data/predefinedGenetics';
import { getGeneticsPhotoKey, normalizeGeneticsSlug } from '../src/utils/geneticsKeyUtils';
import {
  buildCatalogIndex,
  chooseFolderPicker,
  classifyBatchFile,
  classifyUploadError,
  cleanBaseName,
  filesInFolderRoot,
  DEFAULT_BATCH_METADATA,
  fillBankToken,
  keyFromBaseName,
  matchPhotoFileName,
  mergePhotoManifests,
  parsePhotoManifest,
  quickImageProblem,
  resolvePhotoMetadata,
  runUploadQueue,
  splitFileName,
} from '../src/utils/geneticsPhotoBatch';
import { geneticsCatalogPhotoService, geneticsPhotoUploadError } from '../src/services/geneticsCatalogPhotoService';
import { authService } from '../src/services/authService';
import { GeneticsPhotoAdminModal } from '../src/components/genetics/GeneticsPhotoAdminModal';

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
function eq(actual: unknown, expected: unknown, msg: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg}: esperaba ${JSON.stringify(expected)}, llegó ${JSON.stringify(actual)}`);
  }
}

const entries = GENETICS_DATABASE.map((g) => ({ key: getGeneticsPhotoKey(g.seedBank, g.name), seedBank: g.seedBank, name: g.name }));
const index = buildCatalogIndex(entries);
const g0 = entries[0];
const g1 = entries[1];

async function run() {
  console.log('\n================================================================');
  console.log('   PRUEBAS: CARGA POR LOTE DE FOTOS DEL CATÁLOGO');
  console.log('================================================================\n');

  /* 1. Nombres de archivo */

  await check('1a. Separa nombre y extensión (en minúsculas) e ignora carpetas', () => {
    eq(splitFileName('C:\\fotos\\Sensi Seeds__Skunk #1.JPG'), { base: 'Sensi Seeds__Skunk #1', ext: 'jpg' }, 'nombre con carpeta');
    eq(splitFileName('sin-extension'), { base: 'sin-extension', ext: '' }, 'sin extensión');
    eq(splitFileName('.oculto'), { base: '.oculto', ext: '' }, 'archivo oculto');
  });

  await check('1b. Saca "(1)", "- copia" y "- Copy (2)" que agregan el navegador o Windows', () => {
    eq(cleanBaseName('sensi-seeds__skunk-1 (1)'), 'sensi-seeds__skunk-1', '(1)');
    eq(cleanBaseName('sensi-seeds__skunk-1 - copia'), 'sensi-seeds__skunk-1', '- copia');
    eq(cleanBaseName('sensi-seeds__skunk-1 - Copy (2)'), 'sensi-seeds__skunk-1', '- Copy (2)');
    eq(cleanBaseName('og-18'), 'og-18', 'nombre normal');
  });

  await check('1c. La clave sale igual que en la app aunque el nombre esté escrito a mano', () => {
    eq(keyFromBaseName("Barney's Farm__Mokum's Tulip"), 'barney-s-farm__mokum-s-tulip', 'escrito a mano');
    eq(keyFromBaseName('sin-banco'), null, 'sin "__"');
    eq(keyFromBaseName('__solo-nombre'), null, 'sin banco');
  });

  await check('1d. Distingue fotos, archivo de datos y archivos que no corresponden', () => {
    eq(classifyBatchFile({ name: 'a.jpg' }), 'image', 'jpg');
    eq(classifyBatchFile({ name: 'a.HEIC' }), 'image', 'heic (se avisa después)');
    eq(classifyBatchFile({ name: 'cultiveta-fotos.json' }), 'manifest', 'json');
    eq(classifyBatchFile({ name: 'desktop.ini' }), 'ignored', 'desktop.ini');
    eq(classifyBatchFile({ name: 'Thumbs.db' }), 'ignored', 'Thumbs.db');
    eq(classifyBatchFile({ name: 'sin-extension', type: 'image/png' }), 'image', 'por el tipo');
  });

  /* 2. Revisión rápida */

  await check('2. Revisión sin abrir la foto: HEIC, vacía, más de 10 MB y formato no admitido', () => {
    assert(quickImageProblem({ name: 'a.heic', size: 100 })?.includes('HEIC'), 'HEIC sin aviso');
    assert(quickImageProblem({ name: 'a.jpg', type: 'image/jpeg', size: 0 })?.includes('vacío'), 'vacía sin aviso');
    assert(quickImageProblem({ name: 'a.jpg', type: 'image/jpeg', size: 11 * 1024 * 1024 })?.includes('10 MB'), 'grande sin aviso');
    assert(quickImageProblem({ name: 'a.gif', type: 'image/gif', size: 100 })?.includes('Formato'), 'gif sin aviso');
    eq(quickImageProblem({ name: 'a.webp', type: 'image/webp', size: 1000 }), null, 'webp válida');
  });

  /* 3. Emparejar */

  await check('3a. Con la clave exacta de la app es segura', () => {
    const m = matchPhotoFileName(`${g0.key}.jpg`, index);
    eq([m.kind, m.key, m.sure], ['exact', g0.key, true], 'clave exacta');
  });

  await check('3b. Escrita a mano ("Banco__Genética.PNG") o repetida ("(2)", "- copia") también', () => {
    const m1 = matchPhotoFileName(`${g0.seedBank}__${g0.name}.PNG`, index);
    const m2 = matchPhotoFileName(`${g0.key} (2).jpg`, index);
    const m3 = matchPhotoFileName(`${g0.key} - copia.webp`, index);
    eq([m1.kind, m1.key], ['exact', g0.key], 'escrita a mano');
    eq([m2.kind, m2.key], ['exact', g0.key], '(2)');
    eq([m3.kind, m3.key], ['exact', g0.key], '- copia');
  });

  await check('3c. Banco y genética sin "__" en el nombre', () => {
    const m = matchPhotoFileName(`${g1.seedBank} ${g1.name}.jpg`, index);
    eq([m.kind, m.key, m.sure], ['bank-name', g1.key, true], 'banco y genética');
  });

  await check('3d. Solo el nombre: si hay una sola con ese nombre es segura; si está en varios bancos, se elige', () => {
    const unique = index.entries.find((e) => (index.byName.get(normalizeGeneticsSlug(e.name)) || []).length === 1)!;
    const m1 = matchPhotoFileName(`${unique.name}.jpg`, index);
    eq([m1.kind, m1.key, m1.sure], ['name', unique.key, true], 'nombre único');

    const [sharedSlug, shared] = Array.from(index.byName).find(([, list]) => list.length > 1)!;
    const m2 = matchPhotoFileName(`${sharedSlug}.jpg`, index);
    eq([m2.kind, m2.key, m2.sure], ['choose', null, false], 'nombre en varios bancos');
    eq(m2.candidates.map((c) => c.key).sort(), shared.map((e) => e.key).sort(), 'candidatos');
  });

  await check('3e. Con una letra de menos propone la genética pero pide confirmarla', () => {
    let similar = 0;
    let topIsRight = 0;
    let tried = 0;
    for (const e of index.entries) {
      if (normalizeGeneticsSlug(e.name).length < 10) continue;
      tried++;
      const typo = e.key.slice(0, e.key.length - 3) + e.key.slice(e.key.length - 2);
      const m = matchPhotoFileName(`${typo}.jpg`, index);
      assert(!m.sure, `${typo} quedó como segura`);
      if (m.candidates[0]?.key === e.key) topIsRight++;
      if (m.kind === 'similar') {
        similar++;
        assert(m.key === e.key, `${typo} propuso ${m.key}`);
      }
      if (tried >= 60) break;
    }
    assert(similar > tried / 2, `solo ${similar} de ${tried} quedaron como "se parece"`);
    assert(topIsRight >= tried * 0.9, `la primera candidata acertó ${topIsRight} de ${tried}`);
  });

  await check('3f. Un nombre que no se parece a nada no propone ninguna', () => {
    const m = matchPhotoFileName('zzzz-qqqq-xxxx.jpg', index);
    eq([m.kind, m.key, m.candidates.length], ['none', null, 0], 'ninguna');
  });

  /* 4. Archivo de datos */

  await check('4a. Lee el formato del centro, con claves o nombres de archivo', () => {
    const m = parsePhotoManifest(
      JSON.stringify({
        tipo: 'cultiveta-fotos-geneticas',
        fotos: {
          [g0.key]: { photoSourceName: 'Deep Neville', photoSourceUrl: 'https://deepneville.com/x', photoRightsStatus: 'official-source' },
          'Sensi Seeds__Skunk #1.jpg': { photoLicense: '  Uso de catálogo  ' },
        },
      })
    );
    eq(m.entries.get(g0.key), { photoSourceName: 'Deep Neville', photoSourceUrl: 'https://deepneville.com/x', photoRightsStatus: 'official-source' }, 'clave');
    eq(m.entries.get('sensi-seeds__skunk-1'), { photoLicense: 'Uso de catálogo' }, 'nombre de archivo');
    eq(m.warnings, [], 'sin avisos');
  });

  await check('4b. Derechos o página inválidos se avisan y no se usan; una lista también sirve', () => {
    const m = parsePhotoManifest(
      JSON.stringify({ fotos: [{ clave: g1.key, photoRightsStatus: 'gratis', photoSourceUrl: 'javascript:alert(1)' }, { archivo: 'sin-banco.jpg' }] })
    );
    eq(m.entries.get(g1.key), {}, 'sin datos inválidos');
    assert(m.warnings.some((w) => w.includes('gratis')), 'no avisó los derechos');
    assert(m.warnings.some((w) => w.includes('página')), 'no avisó la página');
    assert(m.warnings.some((w) => w.includes('sin-banco')), 'no avisó la clave');
  });

  await check('4c. Un JSON roto o sin fotos dice qué pasa', () => {
    let e1 = '';
    let e2 = '';
    try {
      parsePhotoManifest('{roto', 'datos.json');
    } catch (err: any) {
      e1 = err.message;
    }
    try {
      parsePhotoManifest('{"fotos":{}}', 'vacio.json');
    } catch (err: any) {
      e2 = err.message;
    }
    assert(e1.includes('datos.json') && e1.includes('JSON'), `JSON roto: ${e1}`);
    assert(e2.includes('no tiene datos'), `sin fotos: ${e2}`);
  });

  await check('4d. Dos archivos de datos se juntan y el último gana', () => {
    const a = parsePhotoManifest(JSON.stringify({ fotos: { [g0.key]: { photoSourceName: 'A', photoLicense: 'L' } } }));
    const b = parsePhotoManifest(JSON.stringify({ fotos: { [g0.key]: { photoSourceName: 'B' } } }));
    eq(mergePhotoManifests([a, b]).entries.get(g0.key), { photoSourceName: 'B', photoLicense: 'L' }, 'juntos');
  });

  /* 5. Datos de cada foto */

  await check('5a. Sin nada más: fuente = banco y derechos sin especificar', () => {
    eq(
      resolvePhotoMetadata({ seedBank: 'Sensi Seeds' }, DEFAULT_BATCH_METADATA),
      { photoSourceName: 'Sensi Seeds', photoSourceUrl: '', photoAttribution: '', photoLicense: '', photoRightsStatus: 'unknown' },
      'por defecto'
    );
  });

  await check('5b. {banco} se cambia por el banco de cada genética', () => {
    eq(fillBankToken('Fotografía oficial cortesía de {banco}', 'Dutch Passion'), 'Fotografía oficial cortesía de Dutch Passion', 'reemplazo');
    const r = resolvePhotoMetadata(
      { seedBank: 'Dutch Passion' },
      { ...DEFAULT_BATCH_METADATA, photoAttribution: 'Cortesía de {BANCO}', photoRightsStatus: 'official-source' }
    );
    eq([r.photoAttribution, r.photoRightsStatus], ['Cortesía de Dutch Passion', 'official-source'], 'lote');
  });

  await check('5c. Orden: archivo de datos → foto anterior (si se conserva) → lo elegido para todas', () => {
    const defaults = { ...DEFAULT_BATCH_METADATA, photoRightsStatus: 'licensed' as const, photoLicense: 'Licencia del lote' };
    const existing = { photoSourceName: 'Vieja', photoSourceUrl: 'https://vieja', photoRightsStatus: 'unknown' as const };
    const manifest = { photoSourceUrl: 'https://nueva' };
    const kept = resolvePhotoMetadata({ seedBank: 'B' }, defaults, { manifest, existing });
    eq(
      kept,
      { photoSourceName: 'Vieja', photoSourceUrl: 'https://nueva', photoAttribution: '', photoLicense: 'Licencia del lote', photoRightsStatus: 'unknown' },
      'conservando la anterior'
    );
    const replaced = resolvePhotoMetadata({ seedBank: 'B' }, { ...defaults, keepExistingOnReplace: false }, { manifest, existing });
    eq([replaced.photoSourceName, replaced.photoRightsStatus], ['B', 'licensed'], 'sin conservar');
  });

  /* 6. Errores */

  await check('6a. Sesión vencida, sin permiso o almacenamiento caído frenan todo; formato saltea; red caída reintenta', () => {
    eq(classifyUploadError({ status: 401 }), 'fatal', '401');
    eq(classifyUploadError({ status: 403 }), 'fatal', '403');
    eq(classifyUploadError({ status: 503 }), 'fatal', '503');
    eq(classifyUploadError({ code: 'storage/unavailable', status: 500 }), 'fatal', 'storage');
    eq(classifyUploadError({ code: 'auth/no-session' }), 'fatal', 'sin sesión');
    eq(classifyUploadError({ status: 400 }), 'skip', '400');
    eq(classifyUploadError({ code: 'invalid/file' }), 'skip', 'archivo');
    eq(classifyUploadError(new TypeError('Failed to fetch')), 'retry', 'red');
    eq(classifyUploadError({ status: 500 }), 'retry', '500');
    eq(classifyUploadError({ status: 429 }), 'retry', '429');
  });

  await check('6b. El servicio pone el estado HTTP y el código en los errores de subida', async () => {
    const origFetch = globalThis.fetch;
    const origToken = authService.getIdToken;
    try {
      authService.getIdToken = async () => null;
      const file = new File([new Uint8Array([1, 2, 3])], 'a.jpg', { type: 'image/jpeg' });
      let noSession: any = null;
      await geneticsCatalogPhotoService.uploadPhoto({ seedBank: g0.seedBank, name: g0.name, file }).catch((e) => (noSession = e));
      eq([noSession?.status, noSession?.code], [401, 'auth/no-session'], 'sin sesión');

      authService.getIdToken = async () => 'tok';
      globalThis.fetch = (async () => ({ ok: false, status: 403, json: async () => ({ error: 'no' }) })) as any;
      let forbidden: any = null;
      await geneticsCatalogPhotoService.uploadPhoto({ seedBank: g0.seedBank, name: g0.name, file }).catch((e) => (forbidden = e));
      eq(forbidden?.status, 403, '403');
      assert(forbidden?.message.includes('Acceso denegado'), 'cambió el mensaje de 403');

      globalThis.fetch = (async () => ({ ok: false, status: 503, json: async () => ({ error: 'Sin almacenamiento.', code: 'storage/unavailable' }) })) as any;
      let storage: any = null;
      await geneticsCatalogPhotoService.uploadPhoto({ seedBank: g0.seedBank, name: g0.name, file }).catch((e) => (storage = e));
      eq([storage?.code, storage?.message], ['storage/unavailable', 'Sin almacenamiento.'], '503');

      const tagged: any = geneticsPhotoUploadError('x', 500, 'firestore/write-failed');
      eq([tagged.status, tagged.code], [500, 'firestore/write-failed'], 'ayuda');
    } finally {
      globalThis.fetch = origFetch;
      authService.getIdToken = origToken;
    }
  });

  /* 7. Fila de subida */

  await check('7a. Nunca sube más de 3 a la vez y sube todas', async () => {
    let inFlight = 0;
    let max = 0;
    const done: number[] = [];
    const tasks = Array.from({ length: 10 }, (_, i) => i);
    const r = await runUploadQueue(tasks, async (t) => {
      inFlight++;
      max = Math.max(max, inFlight);
      await new Promise((res) => setTimeout(res, 2 + (t % 3)));
      inFlight--;
      done.push(t);
    });
    eq([r.uploaded, r.failed, r.notStarted.length, max], [10, 0, 0, 3], 'resultado');
    eq(done.slice().sort((a, b) => a - b), tasks, 'todas');
  });

  await check('7b. Si se corta la red reintenta con espera (1,5 s y 4 s) y después sigue', async () => {
    const waits: number[] = [];
    let calls = 0;
    const starts: number[] = [];
    const r = await runUploadQueue(
      ['a'],
      async () => {
        calls++;
        if (calls < 3) throw Object.assign(new Error('caído'), { status: 500 });
      },
      { sleep: async (ms) => void waits.push(ms), onStart: (_t, attempt) => starts.push(attempt) }
    );
    eq([r.uploaded, r.failed, waits, starts], [1, 0, [1500, 4000], [1, 2, 3]], 'reintentos');
  });

  await check('7c. Con la sesión vencida frena: no empieza las que faltan', async () => {
    const uploaded: string[] = [];
    const r = await runUploadQueue(
      ['a', 'b', 'c', 'd'],
      async (t) => {
        if (t === 'b') throw Object.assign(new Error('Sesión vencida'), { status: 401 });
        uploaded.push(t);
      },
      { concurrency: 1 }
    );
    eq([uploaded, r.failed, r.notStarted, (r.fatalError as Error)?.message], [['a'], 1, ['c', 'd'], 'Sesión vencida'], 'frenó');
  });

  await check('7d. Una foto inválida no frena a las demás', async () => {
    const errors: string[] = [];
    const r = await runUploadQueue(
      ['a', 'b', 'c'],
      async (t) => {
        if (t === 'b') throw Object.assign(new Error('Formato'), { status: 400 });
      },
      { concurrency: 1, onError: (t, _e, kind) => errors.push(`${t}:${kind}`) }
    );
    eq([r.uploaded, r.failed, errors, r.fatalError], [2, 1, ['b:skip'], null], 'siguió');
  });

  await check('7e. Detener: terminan las que están subiendo y no empiezan más', async () => {
    let stop = false;
    const uploaded: string[] = [];
    const r = await runUploadQueue(
      ['a', 'b', 'c', 'd', 'e'],
      async (t) => {
        uploaded.push(t);
        if (t === 'b') stop = true;
      },
      { concurrency: 1, shouldStop: () => stop }
    );
    eq([uploaded, r.notStarted], [['a', 'b'], ['c', 'd', 'e']], 'detenida');
  });

  /* 9. Elegir una carpeta */

  await check('9a. Fuera de un marco usa el selector del sistema; dentro de un marco, el de <input>; en el celular, ninguno', () => {
    const pc = { mobile: false, topLevel: true, fsAccess: true, webkitDirectory: true };
    eq(chooseFolderPicker(pc), 'fs-access', 'Chrome de compu');
    eq(chooseFolderPicker({ ...pc, topLevel: false }), 'input', 'vista previa de AI Studio (marco)');
    eq(chooseFolderPicker({ ...pc, fsAccess: false }), 'input', 'Firefox o Safari de compu');
    eq(chooseFolderPicker({ ...pc, fsAccess: false, webkitDirectory: false }), null, 'sin ninguno');
    eq(chooseFolderPicker({ ...pc, mobile: true }), null, 'celular');
  });

  await check('9b. De la carpeta elegida con <input> se toman sus archivos, no los de sus subcarpetas', () => {
    const files = [
      { name: 'a.jpg', webkitRelativePath: 'lote-1/a.jpg' },
      { name: 'cultiveta-fotos.json', webkitRelativePath: 'lote-1/cultiveta-fotos.json' },
      { name: 'b.jpg', webkitRelativePath: 'lote-1/viejas/b.jpg' },
      { name: 'suelta.jpg', webkitRelativePath: '' },
    ];
    eq(filesInFolderRoot(files).map((f) => f.name), ['a.jpg', 'cultiveta-fotos.json', 'suelta.jpg'], 'archivos');
  });

  /* 10. Comprobación del almacenamiento en el servidor */

  await check('10. El almacenamiento se comprueba listando un archivo (no con el permiso del depósito) y el error queda en el registro', async () => {
    const { checkStorageAccess } = await import('../src/server/storageCheck');
    const pedidos: any[] = [];
    const bien = { name: 'b', getFiles: async (q: any) => void pedidos.push(q), exists: async () => { throw new Error('no debería usarse'); } };
    eq(await checkStorageAccess(bien, 'prueba'), true, 'con permiso de archivos');
    eq(pedidos[0], { maxResults: 1, autoPaginate: false, prefix: 'genetics/' }, 'consulta');

    const avisos: any[] = [];
    const origWarn = console.warn;
    console.warn = (...a: any[]) => void avisos.push(a.join(' '));
    try {
      const sinPermiso = { name: 'b', getFiles: async () => { throw Object.assign(new Error('caller does not have storage.objects.list access'), { code: 403 }); } };
      eq(await checkStorageAccess(sinPermiso, 'upload-photo'), false, 'sin permiso');
    } finally {
      console.warn = origWarn;
    }
    assert(avisos.some((t) => t.includes('upload-photo') && t.includes('403') && t.includes('storage.objects.list')), `registro: ${avisos.join(' | ')}`);
  });

  /* 8. Pantalla */

  await check('8. Pantalla: elige fotos y datos, muestra cada una, sube la que corresponde y muestra el resultado', async () => {
    const win = dom.window as any;
    const origFetch = globalThis.fetch;
    const origToken = authService.getIdToken;
    const origCreate = (URL as any).createObjectURL;
    const origRevoke = (URL as any).revokeObjectURL;
    const uploads: Array<Record<string, string>> = [];
    const existingUrl = 'https://firebasestorage.googleapis.com/v0/b/b/o/vieja.jpg?alt=media&token=t';

    (URL as any).createObjectURL = () => 'blob:prueba';
    (URL as any).revokeObjectURL = () => {};
    authService.getIdToken = async () => 'tok-lote';
    globalThis.fetch = (async (url: string, opts?: any) => {
      if (url.includes('/api/admin/genetics/storage-status')) return { ok: true, status: 200, json: async () => ({ available: true }) };
      if (url.includes('/api/genetics/catalog-photos')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            photos: {
              [g1.key]: { key: g1.key, seedBank: g1.seedBank, name: g1.name, photoUrl: existingUrl, storagePath: 'x', updatedAt: '2026-11-01T00:00:00Z' },
            },
          }),
        };
      }
      if (url.includes('/api/admin/genetics/upload-photo')) {
        const body = opts.body as FormData;
        const fields: Record<string, string> = {};
        for (const k of ['seedBank', 'name', 'photoSourceName', 'photoSourceUrl', 'photoRightsStatus', 'photoAttribution', 'photoLicense']) {
          const v = body.get(k);
          if (typeof v === 'string') fields[k] = v;
        }
        uploads.push(fields);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            photo: {
              key: getGeneticsPhotoKey(fields.seedBank, fields.name),
              seedBank: fields.seedBank,
              name: fields.name,
              photoUrl: 'https://firebasestorage.googleapis.com/v0/b/b/o/nueva.jpg?alt=media&token=n',
              storagePath: 'genetics/reference/nueva.jpg',
              photoRightsStatus: fields.photoRightsStatus,
              updatedAt: new Date().toISOString(),
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as any;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const flush = async (times = 8) => {
      for (let i = 0; i < times; i++) {
        await act(async () => {
          await new Promise((res) => setTimeout(res, 0));
        });
      }
    };
    const text = () => container.textContent || '';
    const buttonByText = (label: string) =>
      Array.from(container.querySelectorAll('button')).find((b) => (b.textContent || '').trim().startsWith(label)) as HTMLButtonElement | undefined;

    try {
      await act(async () => {
        root.render(React.createElement(GeneticsPhotoAdminModal, { isOpen: true, onClose: () => {} }));
      });
      await flush();

      const open = container.querySelector('#open-batch-photo-upload-btn') as HTMLButtonElement;
      assert(open, 'no está el botón "Cargar varias fotos"');
      await act(async () => {
        open.click();
      });
      assert(text().includes('Cargar varias fotos'), 'no se abrió el panel de carga por lote');

      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
      const files = [
        new File([jpeg], `${g0.key}.jpg`, { type: 'image/jpeg' }),
        new File([jpeg], `${g1.key}.jpg`, { type: 'image/jpeg' }),
        new File([jpeg], 'zzzz-qqqq-xxxx.jpg', { type: 'image/jpeg' }),
        new File(['hola'], 'notas.txt', { type: 'text/plain' }),
        new File(
          [JSON.stringify({ fotos: { [g0.key]: { photoSourceName: 'Fuente del lote', photoSourceUrl: 'https://ejemplo.com/foto', photoRightsStatus: 'official-source' } } })],
          'cultiveta-fotos.json',
          { type: 'application/json' }
        ),
      ];
      const input = container.querySelector('#genetics-batch-file-input') as HTMLInputElement;
      assert(input, 'no está el campo de archivos');
      Object.defineProperty(input, 'files', { value: files, configurable: true });
      await act(async () => {
        input.dispatchEvent(new win.Event('change', { bubbles: true }));
      });
      await flush();

      const t = text();
      assert(t.includes('3 fotos'), 'no cuenta las 3 fotos');
      assert(t.includes('Nombre exacto'), 'no marca el nombre exacto');
      assert(t.includes('Ya tiene foto'), 'no avisa que ya tiene foto');
      assert(t.includes('No encontré la genética'), 'no avisa la que no encontró');
      assert(t.includes('Se ignoró 1 archivo que no es una foto: notas.txt'), 'no avisa el archivo ignorado');
      assert(t.includes('cultiveta-fotos.json') && t.includes('datos de 1 foto'), 'no muestra el archivo de datos');
      assert(t.includes('Con sus datos · Fuente oficial del breeder'), 'la foto no muestra sus datos');

      const upload = container.querySelector('#batch-upload-btn') as HTMLButtonElement;
      assert(upload && upload.textContent?.includes('Subir 1 foto'), `el botón dice «${upload?.textContent}»`);
      assert(!upload.disabled, 'el botón de subir está desactivado');

      await act(async () => {
        upload.click();
      });
      await flush(20);

      eq(uploads.length, 1, 'cantidad de fotos subidas');
      eq(
        uploads[0],
        {
          seedBank: g0.seedBank,
          name: g0.name,
          photoSourceName: 'Fuente del lote',
          photoSourceUrl: 'https://ejemplo.com/foto',
          photoRightsStatus: 'official-source',
        },
        'datos de la foto subida'
      );
      assert(text().includes('Listo: se subió 1 foto.'), 'no muestra el resultado');
      assert(text().includes('Subida'), 'la foto no quedó como subida');

      // Reemplazar la que ya tenía foto: conserva los datos de la anterior (no hay en el archivo de datos).
      const replaceAll = Array.from(container.querySelectorAll('label')).find((l) =>
        (l.textContent || '').includes('Reemplazar también las que ya tienen foto')
      );
      assert(replaceAll, 'no está la opción de reemplazar');
      await act(async () => {
        (replaceAll!.querySelector('input') as HTMLInputElement).click();
      });
      const upload2 = container.querySelector('#batch-upload-btn') as HTMLButtonElement;
      assert(upload2.textContent?.includes('Subir 1 foto'), `después de marcar reemplazar dice «${upload2.textContent}»`);
      await act(async () => {
        upload2.click();
      });
      await flush(20);
      eq(uploads.length, 2, 'cantidad después de reemplazar');
      eq([uploads[1].name, uploads[1].photoRightsStatus, uploads[1].photoSourceName], [g1.name, 'unknown', g1.seedBank], 'reemplazo');

      const back = buttonByText('Volver al listado');
      assert(back, 'no está "Volver al listado"');
    } finally {
      await act(async () => root.unmount());
      container.remove();
      globalThis.fetch = origFetch;
      authService.getIdToken = origToken;
      (URL as any).createObjectURL = origCreate;
      (URL as any).revokeObjectURL = origRevoke;
    }
  });

  console.log('\n----------------------------------------------------------------');
  console.log(`TOTAL: ${passed + failed} | PASARON: ${passed} | FALLARON: ${failed}`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run();
