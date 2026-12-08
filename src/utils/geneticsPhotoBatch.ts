/**
 * Carga por lote de fotos del catálogo (panel de administrador).
 *
 * Funciones puras, sin React ni red, para poder probarlas solas:
 * - emparejar el nombre de cada archivo con una genética del catálogo;
 * - leer el archivo de datos opcional (cultiveta-fotos.json) con la fuente y los derechos de cada foto;
 * - decidir los datos con que se sube cada foto;
 * - subir en fila, de a varias, con reintentos y frenando si la sesión o el almacenamiento fallan.
 *
 * El nombre esperado es el de la clave de la app: `banco__genetica.jpg` (por ejemplo `sensi-seeds__skunk-1.jpg`).
 * También sirve escrito a mano ("Sensi Seeds__Skunk #1.jpg") porque se normaliza igual que getGeneticsPhotoKey.
 */
import { normalizeGeneticsSlug } from './geneticsKeyUtils';

export type PhotoRightsStatus = 'unknown' | 'official-source' | 'permission-granted' | 'licensed' | 'owned';

export const PHOTO_RIGHTS_STATUSES: PhotoRightsStatus[] = [
  'unknown',
  'official-source',
  'permission-granted',
  'licensed',
  'owned',
];

/** Nombre del archivo de datos que arma el centro de control junto con las fotos de un lote. */
export const PHOTO_MANIFEST_FILE_NAME = 'cultiveta-fotos.json';

/** Lo mismo que acepta el servidor (multer y validateGeneticsImageFile). */
export const BATCH_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const BATCH_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const BATCH_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
/** Fotos que el celular o la cámara pueden dar pero que la app no guarda como foto del catálogo. */
const UNSUPPORTED_IMAGE_EXTENSIONS = ['heic', 'heif', 'avif', 'gif', 'bmp', 'tif', 'tiff'];

export interface CatalogEntry {
  key: string;
  seedBank: string;
  name: string;
}

/* ---------------------------------------------------------------------------------------------
 * Nombres de archivo
 * ------------------------------------------------------------------------------------------- */

/** Separa nombre y extensión (la extensión en minúsculas). Ignora carpetas en el nombre. */
export function splitFileName(fileName: string): { base: string; ext: string } {
  const name = String(fileName || '').split(/[\\/]/).pop() || '';
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { base: name, ext: '' };
  return { base: name.slice(0, dot), ext: name.slice(dot + 1).toLowerCase() };
}

/** Saca lo que agregan el navegador o Windows al repetir un archivo: "foto (1)", "foto - copia", "foto - Copy (2)". */
export function cleanBaseName(base: string): string {
  return String(base || '')
    .replace(/\s*-\s*(copia|copy)(\s*\(\d+\))?\s*$/i, '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .trim();
}

/** "Sensi Seeds__Skunk #1" → "sensi-seeds__skunk-1". Devuelve null si no tiene la forma banco__genetica. */
export function keyFromBaseName(base: string): string | null {
  const text = String(base || '');
  const i = text.indexOf('__');
  if (i <= 0) return null;
  const bank = normalizeGeneticsSlug(text.slice(0, i));
  const name = normalizeGeneticsSlug(text.slice(i + 2));
  return bank && name ? `${bank}__${name}` : null;
}

export type BatchFileKind = 'image' | 'manifest' | 'ignored';

/** Qué es cada archivo elegido: una foto, un archivo de datos (.json) o algo que no corresponde. */
export function classifyBatchFile(file: { name: string; type?: string }): BatchFileKind {
  const { ext } = splitFileName(file.name);
  if (ext === 'json') return 'manifest';
  const type = (file.type || '').toLowerCase();
  if (BATCH_IMAGE_EXTENSIONS.includes(ext) || UNSUPPORTED_IMAGE_EXTENSIONS.includes(ext) || type.startsWith('image/')) {
    return 'image';
  }
  return 'ignored';
}

/**
 * Lo que se puede saber sin abrir la foto: formato, tamaño y que no esté vacía.
 * Las medidas se revisan al subir (validateGeneticsImageFile), para no abrir mil fotos de una.
 */
export function quickImageProblem(file: { name: string; type?: string; size: number }): string | null {
  const { ext } = splitFileName(file.name);
  const type = (file.type || '').toLowerCase();
  if (ext === 'heic' || ext === 'heif' || type === 'image/heic' || type === 'image/heif') {
    return 'Es HEIC (del iPhone): pasala a JPG.';
  }
  const known = BATCH_IMAGE_EXTENSIONS.includes(ext) || BATCH_IMAGE_TYPES.includes(type);
  if (!known) return 'Formato no admitido: solo JPG, PNG o WEBP.';
  if (file.size === 0) return 'El archivo está vacío.';
  if (file.size > BATCH_MAX_FILE_BYTES) {
    return `Pesa ${(file.size / (1024 * 1024)).toFixed(1)} MB y el máximo es 10 MB.`;
  }
  return null;
}

/* ---------------------------------------------------------------------------------------------
 * Elegir una carpeta
 * ------------------------------------------------------------------------------------------- */

export type FolderPicker = 'fs-access' | 'input';

/**
 * Cómo se elige una carpeta en este navegador:
 * - 'fs-access': el selector del sistema (showDirectoryPicker), en Chrome y Edge de computadora, y solo fuera de un
 *   marco: dentro de un iframe de otro sitio (como la vista previa de AI Studio) Chrome no lo deja abrir.
 * - 'input': `<input type="file" webkitdirectory>`, que también anda dentro de un marco.
 * - null: en el celular no se puede elegir una carpeta (quedan «Elegir fotos» y soltar).
 */
export function chooseFolderPicker(env: {
  mobile: boolean;
  topLevel: boolean;
  fsAccess: boolean;
  webkitDirectory: boolean;
}): FolderPicker | null {
  if (env.mobile) return null;
  if (env.topLevel && env.fsAccess) return 'fs-access';
  if (env.webkitDirectory) return 'input';
  return null;
}

/**
 * De lo que trae `<input webkitdirectory>` (la carpeta con todas sus subcarpetas), solo los archivos de la carpeta
 * elegida: lo mismo que se toma con el selector del sistema.
 */
export function filesInFolderRoot<T extends { name: string; webkitRelativePath?: string }>(files: T[]): T[] {
  return files.filter((f) => (f.webkitRelativePath || f.name).split('/').filter(Boolean).length <= 2);
}

/* ---------------------------------------------------------------------------------------------
 * Emparejar con el catálogo
 * ------------------------------------------------------------------------------------------- */

interface Grams {
  map: Map<string, number>;
  size: number;
}

function toGrams(text: string): Grams {
  const map = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const g = text.slice(i, i + 2);
    map.set(g, (map.get(g) || 0) + 1);
  }
  return { map, size: Math.max(0, text.length - 1) };
}

/** Coeficiente de Dice por pares de letras: 1 = iguales, 0 = nada en común. */
function similarity(a: Grams, b: Grams): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, big] = a.map.size <= b.map.size ? [a, b] : [b, a];
  let common = 0;
  for (const [g, n] of small.map) {
    const m = big.map.get(g);
    if (m) common += Math.min(n, m);
  }
  return (2 * common) / (a.size + b.size);
}

export interface CatalogIndex {
  entries: CatalogEntry[];
  byKey: Map<string, CatalogEntry>;
  byBankName: Map<string, CatalogEntry>;
  byName: Map<string, CatalogEntry[]>;
  /** Se arma la primera vez que hace falta comparar por parecido. */
  grams: Array<{ entry: CatalogEntry; name: Grams; bankName: Grams; key: Grams }> | null;
}

export function buildCatalogIndex(entries: CatalogEntry[]): CatalogIndex {
  const index: CatalogIndex = {
    entries: [],
    byKey: new Map(),
    byBankName: new Map(),
    byName: new Map(),
    grams: null,
  };
  for (const entry of entries) {
    // Si el catálogo repite una genética, comparten la foto: alcanza con la primera.
    if (index.byKey.has(entry.key)) continue;
    index.entries.push(entry);
    index.byKey.set(entry.key, entry);
    const nameSlug = normalizeGeneticsSlug(entry.name);
    index.byBankName.set(`${normalizeGeneticsSlug(entry.seedBank)}-${nameSlug}`, entry);
    const same = index.byName.get(nameSlug);
    if (same) same.push(entry);
    else index.byName.set(nameSlug, [entry]);
  }
  return index;
}

export type PhotoMatchKind =
  /** El nombre es banco__genetica y existe. */
  | 'exact'
  /** Banco y genética en el nombre, sin el "__". */
  | 'bank-name'
  /** Solo el nombre de la genética, y hay una sola con ese nombre. */
  | 'name'
  /** Se parece mucho a una: hay que confirmarla. */
  | 'similar'
  /** Hay varias posibles (mismo nombre en varios bancos o parecidas): hay que elegir. */
  | 'choose'
  /** No hay ninguna parecida. */
  | 'none';

export interface PhotoMatchCandidate extends CatalogEntry {
  /** 0 a 100. */
  score: number;
}

export interface PhotoMatch {
  kind: PhotoMatchKind;
  key: string | null;
  /** true si alcanza con el nombre del archivo (no hace falta que el dueño lo mire). */
  sure: boolean;
  candidates: PhotoMatchCandidate[];
}

const SIMILAR_MIN = 0.86;
const SIMILAR_MARGIN = 0.08;
const CANDIDATE_MIN = 0.5;

/** Busca a qué genética del catálogo corresponde un archivo por su nombre. */
export function matchPhotoFileName(fileName: string, index: CatalogIndex): PhotoMatch {
  const { base } = splitFileName(fileName);
  const cleaned = cleanBaseName(base);
  const asCandidate = (entry: CatalogEntry, score: number): PhotoMatchCandidate => ({
    key: entry.key,
    seedBank: entry.seedBank,
    name: entry.name,
    score: Math.round(score * 100),
  });

  const key = keyFromBaseName(cleaned);
  if (key && index.byKey.has(key)) return { kind: 'exact', key, sure: true, candidates: [] };

  const slug = normalizeGeneticsSlug(cleaned);
  if (!slug) return { kind: 'none', key: null, sure: false, candidates: [] };

  const bankName = index.byBankName.get(slug);
  if (bankName) return { kind: 'bank-name', key: bankName.key, sure: true, candidates: [] };

  const sameName = index.byName.get(slug) || [];
  if (sameName.length === 1) return { kind: 'name', key: sameName[0].key, sure: true, candidates: [] };
  if (sameName.length > 1) {
    return { kind: 'choose', key: null, sure: false, candidates: sameName.map((e) => asCandidate(e, 1)) };
  }

  if (!index.grams) {
    index.grams = index.entries.map((entry) => ({
      entry,
      name: toGrams(normalizeGeneticsSlug(entry.name)),
      bankName: toGrams(`${normalizeGeneticsSlug(entry.seedBank)}-${normalizeGeneticsSlug(entry.name)}`),
      key: toGrams(entry.key.replace('__', '-')),
    }));
  }
  const target = toGrams(slug);
  const scored: Array<{ entry: CatalogEntry; score: number }> = [];
  for (const g of index.grams) {
    const score = Math.max(similarity(target, g.name), similarity(target, g.bankName), similarity(target, g.key));
    if (score >= CANDIDATE_MIN) scored.push({ entry: g.entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
  const top = scored.slice(0, 6);
  const candidates = top.map((x) => asCandidate(x.entry, x.score));
  if (top.length && top[0].score >= SIMILAR_MIN && (top.length === 1 || top[0].score - top[1].score >= SIMILAR_MARGIN)) {
    return { kind: 'similar', key: top[0].entry.key, sure: false, candidates };
  }
  return { kind: top.length ? 'choose' : 'none', key: null, sure: false, candidates };
}

/* ---------------------------------------------------------------------------------------------
 * Archivo de datos (cultiveta-fotos.json)
 * ------------------------------------------------------------------------------------------- */

export interface PhotoMetadataInput {
  photoSourceName?: string;
  photoSourceUrl?: string;
  photoAttribution?: string;
  photoLicense?: string;
  photoRightsStatus?: PhotoRightsStatus;
}

export interface PhotoManifest {
  /** Por clave de genética. */
  entries: Map<string, PhotoMetadataInput>;
  warnings: string[];
}

const TEXT_FIELDS = ['photoSourceName', 'photoAttribution', 'photoLicense'] as const;
const MAX_TEXT = 500;

/** Clave de una entrada del archivo de datos: acepta la clave o el nombre del archivo de la foto. */
function manifestKey(raw: unknown): string | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const { base, ext } = splitFileName(text);
  const withoutExt = BATCH_IMAGE_EXTENSIONS.includes(ext) || UNSUPPORTED_IMAGE_EXTENSIONS.includes(ext) ? base : text;
  return keyFromBaseName(cleanBaseName(withoutExt));
}

/**
 * Lee el archivo de datos de un lote. Formato (el que escribe el centro de control):
 * { "fotos": { "<clave o archivo>": { "photoSourceName", "photoSourceUrl", "photoAttribution", "photoLicense", "photoRightsStatus" } } }
 * También acepta "fotos" como lista con "clave" o "archivo" en cada elemento. Lo que no sirve se avisa y se ignora.
 */
export function parsePhotoManifest(text: string, fileName = PHOTO_MANIFEST_FILE_NAME): PhotoManifest {
  let data: any;
  try {
    data = JSON.parse(String(text || '').replace(/^﻿/, ''));
  } catch {
    throw new Error(`«${fileName}» no es un archivo de datos válido (JSON).`);
  }
  const raw = data && typeof data === 'object' ? data.fotos ?? data.photos ?? data : null;
  const pairs: Array<[unknown, any]> = Array.isArray(raw)
    ? raw.map((item) => [item?.key ?? item?.clave ?? item?.archivo ?? item?.file, item])
    : raw && typeof raw === 'object'
    ? Object.entries(raw)
    : [];

  const entries = new Map<string, PhotoMetadataInput>();
  const warnings: string[] = [];
  for (const [rawKey, value] of pairs) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const key = manifestKey(rawKey);
    if (!key) {
      warnings.push(`«${String(rawKey ?? '')}» no tiene la forma banco__genetica: se ignora.`);
      continue;
    }
    const meta: PhotoMetadataInput = {};
    for (const field of TEXT_FIELDS) {
      const v = value[field];
      if (typeof v === 'string' && v.trim()) meta[field] = v.trim().slice(0, MAX_TEXT);
    }
    const url = value.photoSourceUrl;
    if (typeof url === 'string' && url.trim()) {
      const u = url.trim();
      if (/^https?:\/\//i.test(u) && u.length <= 2048) meta.photoSourceUrl = u;
      else warnings.push(`${key}: la página de la foto no es una dirección web válida; se sube sin ella.`);
    }
    const rights = value.photoRightsStatus;
    if (typeof rights === 'string' && rights.trim()) {
      if ((PHOTO_RIGHTS_STATUSES as string[]).includes(rights.trim())) {
        meta.photoRightsStatus = rights.trim() as PhotoRightsStatus;
      } else {
        warnings.push(`${key}: los derechos «${rights}» no existen; se usan los elegidos para todas.`);
      }
    }
    entries.set(key, meta);
  }
  if (!entries.size) throw new Error(`«${fileName}» no tiene datos de fotos.`);
  return { entries, warnings };
}

/** Junta varios archivos de datos: si dos hablan de la misma foto, gana el último. */
export function mergePhotoManifests(manifests: PhotoManifest[]): PhotoManifest {
  const entries = new Map<string, PhotoMetadataInput>();
  const warnings: string[] = [];
  for (const m of manifests) {
    for (const [k, v] of m.entries) entries.set(k, { ...(entries.get(k) || {}), ...v });
    warnings.push(...m.warnings);
  }
  return { entries, warnings };
}

/* ---------------------------------------------------------------------------------------------
 * Datos con que se sube cada foto
 * ------------------------------------------------------------------------------------------- */

export interface BatchMetadataDefaults {
  photoRightsStatus: PhotoRightsStatus;
  /** Vacío = el banco de cada genética. */
  photoSourceName: string;
  photoAttribution: string;
  photoLicense: string;
  /** Las fotos que reemplazan a otra conservan la fuente y los derechos que tenía la anterior. */
  keepExistingOnReplace: boolean;
}

export const DEFAULT_BATCH_METADATA: BatchMetadataDefaults = {
  photoRightsStatus: 'unknown',
  photoSourceName: '',
  photoAttribution: '',
  photoLicense: '',
  keepExistingOnReplace: true,
};

/** "Fotografía oficial cortesía de {banco}" → con el banco de la genética. */
export function fillBankToken(text: string, seedBank: string): string {
  return String(text || '').replace(/\{banco\}/gi, seedBank).trim();
}

export interface ResolvedPhotoMetadata {
  photoSourceName: string;
  photoSourceUrl: string;
  photoAttribution: string;
  photoLicense: string;
  photoRightsStatus: PhotoRightsStatus;
}

/**
 * Orden: lo que dice el archivo de datos para esa foto → (si reemplaza y se pidió conservar) lo que tenía la foto
 * anterior → lo elegido para todo el lote → el banco de la genética como fuente.
 */
export function resolvePhotoMetadata(
  entry: Pick<CatalogEntry, 'seedBank'>,
  defaults: BatchMetadataDefaults,
  options: { manifest?: PhotoMetadataInput | null; existing?: PhotoMetadataInput | null } = {}
): ResolvedPhotoMetadata {
  const m = options.manifest || {};
  const keep = defaults.keepExistingOnReplace && options.existing ? options.existing : {};
  const first = (...values: Array<string | undefined>) => values.find((v) => typeof v === 'string' && v.trim())?.trim() || '';
  return {
    photoSourceName:
      first(m.photoSourceName, keep.photoSourceName, fillBankToken(defaults.photoSourceName, entry.seedBank)) || entry.seedBank,
    photoSourceUrl: first(m.photoSourceUrl, keep.photoSourceUrl),
    photoAttribution: first(m.photoAttribution, keep.photoAttribution, fillBankToken(defaults.photoAttribution, entry.seedBank)),
    photoLicense: first(m.photoLicense, keep.photoLicense, fillBankToken(defaults.photoLicense, entry.seedBank)),
    photoRightsStatus: m.photoRightsStatus || keep.photoRightsStatus || defaults.photoRightsStatus,
  };
}

/* ---------------------------------------------------------------------------------------------
 * Subir en fila
 * ------------------------------------------------------------------------------------------- */

export type UploadErrorKind =
  /** La sesión venció, no hay permiso o el almacenamiento no anda: no tiene sentido seguir con las demás. */
  | 'fatal'
  /** Se cortó la conexión o el servidor falló: se reintenta. */
  | 'retry'
  /** El problema es de esa foto (formato, tamaño): se sigue con las demás. */
  | 'skip';

export function classifyUploadError(err: unknown): UploadErrorKind {
  const e = (err || {}) as { status?: unknown; code?: unknown };
  const status = typeof e.status === 'number' ? e.status : undefined;
  const code = typeof e.code === 'string' ? e.code : '';
  if (code === 'storage/unavailable' || code === 'auth/no-session' || status === 401 || status === 403 || status === 503) {
    return 'fatal';
  }
  if (code === 'invalid/file') return 'skip';
  if (status === undefined) return 'retry';
  if (status === 408 || status === 429 || status >= 500) return 'retry';
  return 'skip';
}

export interface UploadQueueOptions<T> {
  /** Cuántas fotos se suben a la vez. */
  concurrency?: number;
  /** Esperas antes de cada reintento; la cantidad es la cantidad de reintentos. */
  retryDelaysMs?: number[];
  /** Si devuelve true no se empiezan fotos nuevas (las que están subiendo terminan). */
  shouldStop?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  onStart?: (task: T, attempt: number) => void;
  onRetry?: (task: T, error: unknown, attempt: number, delayMs: number) => void;
  onSuccess?: (task: T) => void;
  onError?: (task: T, error: unknown, kind: UploadErrorKind) => void;
}

export interface UploadQueueResult<T> {
  uploaded: number;
  failed: number;
  /** Las que no llegaron a empezar (se detuvo o falló algo que frena todo). */
  notStarted: T[];
  /** El error que frenó la fila, si hubo. */
  fatalError: unknown | null;
}

export async function runUploadQueue<T>(
  tasks: T[],
  upload: (task: T) => Promise<unknown>,
  options: UploadQueueOptions<T> = {}
): Promise<UploadQueueResult<T>> {
  const concurrency = Math.max(1, Math.floor(options.concurrency ?? 3));
  const delays = options.retryDelaysMs ?? [1500, 4000];
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let next = 0;
  let uploaded = 0;
  let failed = 0;
  let fatalError: unknown | null = null;
  const halted = () => fatalError !== null || Boolean(options.shouldStop?.());

  async function worker(): Promise<void> {
    while (!halted() && next < tasks.length) {
      const task = tasks[next++];
      for (let attempt = 1; ; attempt++) {
        options.onStart?.(task, attempt);
        try {
          await upload(task);
          uploaded++;
          options.onSuccess?.(task);
          break;
        } catch (err) {
          const kind = classifyUploadError(err);
          if (kind === 'retry' && attempt <= delays.length && !halted()) {
            const delay = delays[attempt - 1];
            options.onRetry?.(task, err, attempt, delay);
            await sleep(delay);
            if (!halted()) continue;
          }
          failed++;
          if (kind === 'fatal' && fatalError === null) fatalError = err;
          options.onError?.(task, err, kind);
          break;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
  return { uploaded, failed, notStarted: tasks.slice(next), fatalError };
}
