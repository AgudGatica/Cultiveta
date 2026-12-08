/**
 * Carga por lote de fotos del catálogo, dentro del panel de administrador de fotos de genéticas.
 *
 * Se eligen (o se sueltan) muchas fotos juntas, o una carpeta. Cada archivo se empareja con su genética por el
 * nombre (`banco__genetica.jpg`); las dudosas se confirman o se eligen a mano. Después se suben de a varias por el
 * mismo camino que la carga de a una (geneticsCatalogPhotoService.uploadPhoto), con reintentos.
 *
 * Si entre los archivos viene `cultiveta-fotos.json` (lo arma el centro de control), cada foto se sube con la fuente,
 * la página y los derechos que dice ahí.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CircleStop,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Info,
  LoaderCircle,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { GENETICS_DATABASE } from '../../data/predefinedGenetics';
import { geneticsCatalogPhotoService, getGeneticsPhotoKey } from '../../services/geneticsCatalogPhotoService';
import type { GeneticsCatalogPhoto } from '../../types';
import { dec } from '../../utils/formatNumber';
import {
  buildCatalogIndex,
  chooseFolderPicker,
  classifyBatchFile,
  DEFAULT_BATCH_METADATA,
  filesInFolderRoot,
  matchPhotoFileName,
  mergePhotoManifests,
  parsePhotoManifest,
  PHOTO_MANIFEST_FILE_NAME,
  quickImageProblem,
  resolvePhotoMetadata,
  runUploadQueue,
  splitFileName,
  type BatchMetadataDefaults,
  type CatalogEntry,
  type FolderPicker,
  type PhotoManifest,
  type PhotoMatch,
  type PhotoRightsStatus,
} from '../../utils/geneticsPhotoBatch';

/** Más que el catálogo entero (1.097), pero con un tope para no llenar la memoria del celular. */
const MAX_FILES = 1500;
/** Fotos que se suben a la vez. */
const CONCURRENCY = 3;
const OPTIONS_ID = 'genetics-batch-options';

export const RIGHTS_OPTIONS: Array<{ value: PhotoRightsStatus; label: string }> = [
  { value: 'official-source', label: 'Fuente oficial del breeder' },
  { value: 'permission-granted', label: 'Permiso otorgado' },
  { value: 'licensed', label: 'Con licencia' },
  { value: 'owned', label: 'Propia de Cultiveta' },
  { value: 'unknown', label: 'Sin especificar / Desconocida' },
];

const rightsLabel = (value?: string) => RIGHTS_OPTIONS.find((o) => o.value === value)?.label || 'Sin especificar';

type ItemStatus = 'idle' | 'queued' | 'uploading' | 'done' | 'error';

export interface BatchItem {
  id: string;
  file: File;
  /** Vista previa (object URL); vacío si el navegador no la da. */
  url: string;
  /** Por qué no se puede subir (formato, tamaño, vacía). */
  problem: string | null;
  match: PhotoMatch;
  /** Genética asignada (la del nombre o la que eligió el dueño). */
  key: string | null;
  /** true si la genética es segura o el dueño la confirmó. */
  confirmed: boolean;
  /** Se sube en la próxima tanda. */
  include: boolean;
  status: ItemStatus;
  attempt: number;
  error: string | null;
}

type Filter = 'all' | 'ready' | 'review' | 'existing' | 'problem' | 'error' | 'done';

interface RunSummary {
  uploaded: number;
  failed: number;
  notStarted: number;
  fatal: string | null;
  stopped: boolean;
}

interface GeneticsPhotoBatchPanelProps {
  catalogPhotos: Record<string, GeneticsCatalogPhoto>;
  isStorageBlocked: boolean;
  onBack: () => void;
  /** Avisa si se está subiendo (para no cerrar el panel sin preguntar). */
  onBusyChange?: (busy: boolean) => void;
}

/* ---------------------------------------------------------------------------------------------
 * Ayudas
 * ------------------------------------------------------------------------------------------- */

let idSeq = 0;
const newId = () => `lote-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const fileSignature = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
const count = (n: number) => n.toLocaleString('es-AR');
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;
/** 45 KB, 1,4 MB. */
const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${count(Math.max(1, Math.round(bytes / 1024)))} KB` : `${dec(bytes / (1024 * 1024), 1)} MB`;

function createPreviewUrl(file: File): string {
  try {
    return typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
  } catch {
    return '';
  }
}

function revokePreviewUrl(url: string): void {
  if (url && url.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

function errorText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return 'No se pudo subir la foto.';
}

function readFileText(file: File): Promise<string> {
  if (typeof (file as Blob).text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

interface FolderHandle {
  values(): AsyncIterable<{ kind: 'file' | 'directory'; getFile?: () => Promise<File> }>;
}

/** Cómo elegir una carpeta acá (ver chooseFolderPicker): el selector del sistema, el de `<input>` o ninguno. */
function detectFolderPicker(): FolderPicker | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  const mobile = nav.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod/i.test(nav.userAgent || '');
  let topLevel = true;
  try {
    topLevel = window.self === window.top;
  } catch {
    topLevel = false;
  }
  return chooseFolderPicker({
    mobile,
    topLevel,
    fsAccess: typeof (window as any).showDirectoryPicker === 'function',
    webkitDirectory: 'webkitdirectory' in document.createElement('input'),
  });
}

/** Las fotos de esa carpeta, sin entrar a sus subcarpetas. */
async function filesFromFolderHandle(dir: FolderHandle): Promise<File[]> {
  const files: File[] = [];
  for await (const handle of dir.values()) {
    if (handle.kind === 'file' && handle.getFile) files.push(await handle.getFile());
  }
  return files;
}

function fileFromEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

function filesFromDirectoryEntry(dir: FileSystemDirectoryEntry): Promise<File[]> {
  const reader = dir.createReader();
  const files: File[] = [];
  return new Promise((resolve, reject) => {
    const readBatch = () =>
      reader.readEntries(async (batch) => {
        try {
          if (!batch.length) return resolve(files);
          for (const e of batch) if (e.isFile) files.push(await fileFromEntry(e as FileSystemFileEntry));
          readBatch();
        } catch (err) {
          reject(err);
        }
      }, reject);
    readBatch();
  });
}

/**
 * Lo que se soltó: fotos sueltas o carpetas (de cada carpeta, sus fotos de primer nivel).
 * Las entradas se leen antes del primer await: después del evento el navegador ya no las da.
 */
async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const plainFiles = Array.from(dt.files || []);
  const entries = Array.from(dt.items || [])
    .filter((item) => item.kind === 'file' && typeof item.webkitGetAsEntry === 'function')
    .map((item) => item.webkitGetAsEntry());
  if (!entries.some((e) => e && e.isDirectory)) return plainFiles;
  const files: File[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    if (entry.isDirectory) files.push(...(await filesFromDirectoryEntry(entry as FileSystemDirectoryEntry)));
    else if (entry.isFile) files.push(await fileFromEntry(entry as FileSystemFileEntry));
  }
  return files;
}

function reasonOf(item: BatchItem): { text: string; tone: 'ok' | 'warn' | 'bad' } | null {
  if (item.problem) return null;
  if (item.key && item.key !== item.match.key) return { text: 'Elegida a mano', tone: 'ok' };
  switch (item.match.kind) {
    case 'exact':
      return { text: 'Nombre exacto', tone: 'ok' };
    case 'bank-name':
      return { text: 'Banco y genética en el nombre', tone: 'ok' };
    case 'name':
      return { text: 'Por el nombre de la genética', tone: 'ok' };
    case 'similar':
      return item.confirmed
        ? { text: 'Confirmada', tone: 'ok' }
        : { text: `Se parece (${item.match.candidates[0]?.score ?? 0} %): ¿es esta?`, tone: 'warn' };
    case 'choose':
      return {
        text: item.match.candidates.every((c) => c.score === 100)
          ? 'Ese nombre está en varios bancos: elegí cuál'
          : 'No estoy seguro: elegí la genética',
        tone: 'warn',
      };
    default:
      return { text: 'No encontré la genética: buscala', tone: 'bad' };
  }
}

const TONE_CLASSES = {
  ok: 'bg-ok-bg text-ok-ink border-ok-line',
  warn: 'bg-warn-bg text-warn-ink border-warn-line',
  bad: 'bg-error/10 text-error border-error/30',
  plain: 'bg-track text-ink-muted border-line',
} as const;

function Chip({ tone, children }: { tone: keyof typeof TONE_CLASSES; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Una foto de la lista
 * ------------------------------------------------------------------------------------------- */

interface BatchRowProps {
  item: BatchItem;
  entry: CatalogEntry | null;
  existingUrl: string | null;
  sameKeyCount: number;
  /** Otra foto de la lista para la misma genética está marcada para subir. */
  otherIncluded: boolean;
  manifestRights: PhotoRightsStatus | null;
  hasManifestEntry: boolean;
  running: boolean;
  labelToKey: Map<string, string>;
  onAssign: (id: string, key: string) => void;
  onToggle: (id: string, value: boolean) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
}

const BatchRow = memo(function BatchRow({
  item,
  entry,
  existingUrl,
  sameKeyCount,
  otherIncluded,
  manifestRights,
  hasManifestEntry,
  running,
  labelToKey,
  onAssign,
  onToggle,
  onRemove,
  onRetry,
}: BatchRowProps) {
  const [picking, setPicking] = useState(false);
  const { base, ext } = splitFileName(item.file.name);
  const reason = reasonOf(item);
  const busy = item.status === 'queued' || item.status === 'uploading';
  const replacing = Boolean(existingUrl) && item.status !== 'done';
  const canInclude = !running && !busy && !item.problem && Boolean(item.key) && item.confirmed;
  const showPicker = !running && !item.problem && item.status !== 'done' && (!item.key || picking);
  const pendingSimilar = !item.problem && item.match.kind === 'similar' && !item.confirmed && item.key === item.match.key;
  const showCandidates = !running && !item.problem && !item.key && item.match.candidates.length > 0;

  return (
    <li className="bg-white rounded-2xl border border-line p-3 flex flex-wrap sm:flex-nowrap items-start gap-3 [content-visibility:auto] [contain-intrinsic-size:auto_96px]">
      <div className="w-14 h-14 rounded-xl overflow-hidden bg-track border border-line shrink-0 flex items-center justify-center">
        {item.url ? (
          <img src={item.url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
        ) : (
          <ImageIcon className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <p className={`text-sm font-bold truncate ${entry ? 'text-ink' : 'text-ink-muted'}`} title={entry?.name}>
          {entry ? entry.name : 'Sin genética'}
        </p>
        <p className="text-xs text-ink-muted flex items-center gap-1 min-w-0">
          {entry && (
            <>
              <span className="font-semibold text-ok-ink truncate shrink-0 max-w-[45%]" title={entry.seedBank}>
                {entry.seedBank}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="flex min-w-0" title={item.file.name}>
            <span className="truncate">{base}</span>
            {ext ? `.${ext}` : ''}
          </span>
          <span className="shrink-0">· {fileSize(item.file.size)}</span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {reason && <Chip tone={reason.tone}>{reason.text}</Chip>}
          {replacing && (
            <Chip tone="plain">
              {existingUrl && <img src={existingUrl} alt="" loading="lazy" className="w-4 h-4 rounded-sm object-cover" />}
              Ya tiene foto
            </Chip>
          )}
          {sameKeyCount > 1 && item.key && item.status !== 'done' && (
            <Chip tone="warn">
              {`Hay ${count(sameKeyCount)} fotos para esta genética${
                item.include ? ' · se sube esta' : otherIncluded ? ' · se sube otra' : ''
              }`}
            </Chip>
          )}
          {hasManifestEntry && <Chip tone="plain">{`Con sus datos · ${rightsLabel(manifestRights || undefined)}`}</Chip>}
        </div>

        {item.problem && <p className="text-xs font-semibold text-error">{item.problem}</p>}

        {pendingSimilar && !running && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onAssign(item.id, item.key as string)}
              className="px-3 py-1.5 rounded-xl bg-brand-deep text-white text-xs font-bold cursor-pointer"
            >
              Sí, es esta
            </button>
            {!picking && (
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="px-3 py-1.5 rounded-xl bg-track hover:bg-line text-ink text-xs font-semibold cursor-pointer"
              >
                Elegir otra
              </button>
            )}
          </div>
        )}

        {showCandidates && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {item.match.candidates.slice(0, 4).map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => onAssign(item.id, c.key)}
                className="max-w-full px-2.5 py-1 rounded-xl bg-white border border-line hover:border-chip-line text-xs text-ink cursor-pointer truncate"
                title={`${c.name} · ${c.seedBank}`}
              >
                <span className="font-semibold">{c.name}</span> · {c.seedBank}
              </button>
            ))}
          </div>
        )}

        {(showPicker || (pendingSimilar && picking)) && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              list={OPTIONS_ID}
              aria-label={`Genética de ${item.file.name}`}
              placeholder="Buscá la genética por nombre o banco"
              autoComplete="off"
              onChange={(e) => {
                const key = labelToKey.get(e.target.value);
                if (key) {
                  onAssign(item.id, key);
                  setPicking(false);
                }
              }}
              className="w-full min-w-0 px-3 py-2 rounded-xl bg-white border border-line text-xs text-ink placeholder-ink-subtle focus:outline-hidden focus:border-chip-line"
            />
            {picking && (
              <button
                type="button"
                onClick={() => setPicking(false)}
                className="px-2.5 py-2 rounded-xl text-xs font-semibold text-ink-muted hover:bg-track cursor-pointer shrink-0"
              >
                Cancelar
              </button>
            )}
          </div>
        )}

        {item.status === 'error' && item.error && <p className="text-xs font-semibold text-error">{item.error}</p>}
      </div>

      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 w-full sm:w-auto pl-[4.25rem] sm:pl-0">
        {item.status === 'queued' && <span className="text-xs font-semibold text-ink-muted">En cola</span>}
        {item.status === 'uploading' && (
          <span className="text-xs font-semibold text-brand flex items-center gap-1">
            <LoaderCircle className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
            {item.attempt > 1 ? `Reintentando (${item.attempt - 1})…` : 'Subiendo…'}
          </span>
        )}
        {item.status === 'done' && (
          <span className="text-xs font-bold text-ok-ink flex items-center gap-1">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Subida
          </span>
        )}
        {item.status === 'error' && (
          <span className="flex items-center gap-2">
            <span className="text-xs font-bold text-error flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              No se subió
            </span>
            {!running && (
              <button
                type="button"
                onClick={() => onRetry(item.id)}
                className="px-2.5 py-1 rounded-xl bg-track hover:bg-line text-ink text-xs font-semibold cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reintentar
              </button>
            )}
          </span>
        )}

        {(item.status === 'idle' || item.status === 'error') && (
          <label
            className={`flex items-center gap-1.5 text-xs font-semibold ${canInclude ? 'text-ink cursor-pointer' : 'text-ink-subtle'}`}
          >
            <input
              type="checkbox"
              checked={item.include}
              disabled={!canInclude}
              onChange={(e) => onToggle(item.id, e.target.checked)}
              className="w-4 h-4 accent-brand-deep cursor-pointer disabled:cursor-not-allowed"
            />
            {replacing ? 'Reemplazar' : 'Subir'}
          </label>
        )}

        <div className="flex items-center gap-1">
          {item.key && item.confirmed && !running && item.status !== 'done' && !picking && !item.problem && (
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="px-2 py-1 rounded-lg text-xs font-semibold text-ok-ink hover:underline cursor-pointer"
            >
              Cambiar
            </button>
          )}
          {!running && !busy && (
            <button
              type="button"
              aria-label={`Sacar ${item.file.name} de la lista`}
              title="Sacar de la lista"
              onClick={() => onRemove(item.id)}
              className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-track cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </li>
  );
});

/* ---------------------------------------------------------------------------------------------
 * Panel
 * ------------------------------------------------------------------------------------------- */

export const GeneticsPhotoBatchPanel: React.FC<GeneticsPhotoBatchPanelProps> = ({
  catalogPhotos,
  isStorageBlocked,
  onBack,
  onBusyChange,
}) => {
  const index = useMemo(
    () =>
      buildCatalogIndex(
        GENETICS_DATABASE.map((g) => ({ key: getGeneticsPhotoKey(g.seedBank, g.name), seedBank: g.seedBank, name: g.name }))
      ),
    []
  );
  const options = useMemo(() => {
    const labelToKey = new Map<string, string>();
    for (const e of index.entries) labelToKey.set(`${e.name} — ${e.seedBank}`, e.key);
    const labels = Array.from(labelToKey.keys()).sort((a, b) => a.localeCompare(b, 'es'));
    return { labels, labelToKey };
  }, [index]);

  const [items, setItems] = useState<BatchItem[]>([]);
  const [manifest, setManifest] = useState<PhotoManifest | null>(null);
  const [manifestNames, setManifestNames] = useState<string[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [defaults, setDefaults] = useState<BatchMetadataDefaults>(DEFAULT_BATCH_METADATA);
  const [filter, setFilter] = useState<Filter>('all');
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [progress, setProgress] = useState({ total: 0, done: 0, failed: 0 });
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const catalogRef = useRef(catalogPhotos);
  catalogRef.current = catalogPhotos;
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const manifestRef = useRef(manifest);
  manifestRef.current = manifest;
  const replaceRef = useRef(replaceExisting);
  replaceRef.current = replaceExisting;
  const runningRef = useRef(false);
  const stopRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const folderPicker = useMemo(detectFolderPicker, []);

  const hasPhoto = (key: string | null) => Boolean(key && catalogRef.current[key]?.photoUrl);

  // Al salir: frenar lo que falte y soltar las vistas previas.
  useEffect(
    () => () => {
      stopRef.current = true;
      for (const it of itemsRef.current) revokePreviewUrl(it.url);
    },
    []
  );

  useEffect(() => {
    onBusyChange?.(running);
  }, [running, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);

  // Soltar una foto fuera de la zona abriría la imagen y se perdería la página.
  useEffect(() => {
    const guard = (e: DragEvent) => {
      if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    return () => {
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
    };
  }, []);

  // Mientras sube: avisar antes de irse y no dejar que se apague la pantalla.
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    let lock: { released?: boolean; release: () => Promise<void> } | null = null;
    let cancelled = false;
    const requestLock = async () => {
      try {
        const wakeLock = (navigator as any).wakeLock;
        if (!wakeLock || document.visibilityState !== 'visible') return;
        lock = await wakeLock.request('screen');
        if (cancelled) lock?.release().catch(() => {});
      } catch {
        // Sin bloqueo de pantalla (ahorro de batería o navegador que no lo tiene): sigue igual.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!lock || lock.released)) requestLock();
    };
    requestLock();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => {});
    };
  }, [running]);

  /* ----- Agregar archivos ----- */

  const addFiles = useCallback(
    async (incoming: File[]) => {
      if (!incoming.length || runningRef.current) return;
      setReading(true);
      try {
        const images: File[] = [];
        const manifestFiles: File[] = [];
        const ignored: string[] = [];
        for (const f of incoming) {
          const kind = classifyBatchFile(f);
          if (kind === 'image') images.push(f);
          else if (kind === 'manifest') manifestFiles.push(f);
          else ignored.push(f.name);
        }

        const newNotices: string[] = [];
        const parsed: PhotoManifest[] = [];
        const parsedNames: string[] = [];
        for (const mf of manifestFiles) {
          try {
            parsed.push(parsePhotoManifest(await readFileText(mf), mf.name));
            parsedNames.push(mf.name);
          } catch (err) {
            newNotices.push(errorText(err));
          }
        }
        if (parsed.length) {
          setManifest((prev) => mergePhotoManifests(prev ? [prev, ...parsed] : parsed));
          setManifestNames((prev) => Array.from(new Set([...prev, ...parsedNames])));
        }
        if (ignored.length) {
          newNotices.push(
            `${ignored.length === 1 ? 'Se ignoró' : 'Se ignoraron'} ${plural(
              ignored.length,
              'archivo que no es una foto',
              'archivos que no son fotos'
            )}: ${ignored.slice(0, 4).join(', ')}${ignored.length > 4 ? '…' : ''}.`
          );
        }

        const current = itemsRef.current;
        const known = new Set(current.map((it) => fileSignature(it.file)));
        const taken = new Set(current.filter((it) => it.include && it.key).map((it) => it.key as string));
        const room = Math.max(0, MAX_FILES - current.length);
        let repeated = 0;
        let overflow = 0;
        const added: BatchItem[] = [];
        for (let i = 0; i < images.length; i++) {
          // Comparar por parecido lleva un poco: cada tanto se le devuelve el control al navegador.
          if (i > 0 && i % 100 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
          const file = images[i];
          const sig = fileSignature(file);
          if (known.has(sig)) {
            repeated++;
            continue;
          }
          if (added.length >= room) {
            overflow++;
            continue;
          }
          known.add(sig);
          const problem = quickImageProblem(file);
          const match = matchPhotoFileName(file.name, index);
          const key = match.key;
          const include =
            !problem && Boolean(key) && match.sure && !taken.has(key as string) && (!hasPhoto(key) || replaceRef.current);
          if (include && key) taken.add(key);
          added.push({
            id: newId(),
            file,
            url: problem ? '' : createPreviewUrl(file),
            problem,
            match,
            key,
            confirmed: match.sure,
            include,
            status: 'idle',
            attempt: 0,
            error: null,
          });
        }
        if (repeated) newNotices.push(`${plural(repeated, 'foto ya estaba', 'fotos ya estaban')} en la lista.`);
        if (overflow) {
          newNotices.push(
            `Por lote se toman hasta ${count(MAX_FILES)} fotos: quedaron afuera ${count(overflow)}. Subí estas y después cargá el resto.`
          );
        }
        if (images.length === 0 && manifestFiles.length === 0 && ignored.length) {
          newNotices.push('No había fotos entre lo que elegiste.');
        }
        if (added.length) {
          setItems((prev) => [...prev, ...added]);
          setSummary(null);
          setFilter('all');
        }
        setNotices(newNotices);
      } finally {
        setReading(false);
      }
    },
    [index]
  );

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    addFiles(files);
  };

  const onFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = filesInFolderRoot(Array.from(e.target.files || []));
    e.target.value = '';
    addFiles(files);
  };

  const pickFolder = async () => {
    // Dentro de un marco (como la vista previa de AI Studio) se usa el selector de <input>, que sí abre ahí.
    if (folderPicker === 'input') {
      folderInputRef.current?.click();
      return;
    }
    try {
      const dir = await (window as any).showDirectoryPicker({ id: 'cultiveta-fotos-lote', mode: 'read' });
      addFiles(await filesFromFolderHandle(dir));
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setNotices(['No pude abrir la carpeta. Tocá «Elegir fotos» y, dentro de la carpeta, elegí todos los archivos (Ctrl + A).']);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = running ? 'none' : 'copy';
    if (!running && !dragging) setDragging(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragging(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (running) return;
    filesFromDrop(e.dataTransfer)
      .then(addFiles)
      .catch(() => setNotices(['No pude leer lo que soltaste. Probá con «Elegir fotos».']));
  };

  /* ----- Cambios en la lista ----- */

  const assign = useCallback((id: string, key: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (!target) return prev;
      const include = !target.problem && (!catalogRef.current[key]?.photoUrl || replaceRef.current);
      return prev.map((it) => {
        if (it.id === id) return { ...it, key, confirmed: true, include, status: 'idle', error: null };
        // Una sola foto por genética en cada tanda.
        if (include && it.key === key && it.include) return { ...it, include: false };
        return it;
      });
    });
  }, []);

  const toggleInclude = useCallback((id: string, value: boolean) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (!target) return prev;
      return prev.map((it) => {
        if (it.id === id) return { ...it, include: value };
        if (value && target.key && it.key === target.key && it.include) return { ...it, include: false };
        return it;
      });
    });
  }, []);

  const remove = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) revokePreviewUrl(target.url);
      return prev.filter((it) => it.id !== id);
    });
  }, []);

  const clearAll = () => {
    for (const it of itemsRef.current) revokePreviewUrl(it.url);
    setItems([]);
    setManifest(null);
    setManifestNames([]);
    setNotices([]);
    setSummary(null);
    setFilter('all');
    setAnnouncement('');
  };

  const setReplaceAll = (value: boolean) => {
    setReplaceExisting(value);
    replaceRef.current = value;
    setItems((prev) => {
      const taken = new Set(prev.filter((it) => it.include && it.key && !hasPhoto(it.key)).map((it) => it.key as string));
      return prev.map((it) => {
        if (!it.key || !hasPhoto(it.key) || it.status === 'done') return it;
        if (!value) return it.include ? { ...it, include: false } : it;
        if (it.problem || !it.confirmed || taken.has(it.key)) return it;
        taken.add(it.key);
        return it.include ? it : { ...it, include: true };
      });
    });
  };

  /* ----- Subir ----- */

  const patch = useCallback((id: string, changes: Partial<BatchItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...changes } : it)));
  }, []);

  const startUpload = useCallback(
    async (onlyIds?: string[]) => {
      if (runningRef.current || isStorageBlocked) return;
      const only = onlyIds ? new Set(onlyIds) : null;
      const tasks = itemsRef.current.filter(
        (it) =>
          (only ? only.has(it.id) : it.include) && it.key && it.confirmed && !it.problem && it.status !== 'done'
      );
      if (!tasks.length) return;

      runningRef.current = true;
      stopRef.current = false;
      const taskIds = new Set(tasks.map((t) => t.id));
      setItems((prev) =>
        prev.map((it) => (taskIds.has(it.id) ? { ...it, include: true, status: 'queued', error: null, attempt: 0 } : it))
      );
      setProgress({ total: tasks.length, done: 0, failed: 0 });
      setSummary(null);
      setAnnouncement('');
      setStopping(false);
      setRunning(true);

      const result = await runUploadQueue(
        tasks,
        async (task) => {
          const key = task.key as string;
          const entry = index.byKey.get(key);
          if (!entry) throw Object.assign(new Error('Esa genética ya no está en el catálogo.'), { code: 'invalid/file' });
          const existing = geneticsCatalogPhotoService.getCatalogPhotos()[key];
          const meta = resolvePhotoMetadata(entry, defaultsRef.current, {
            manifest: manifestRef.current?.entries.get(key) || null,
            existing: existing?.photoUrl ? existing : null,
          });
          await geneticsCatalogPhotoService.uploadPhoto({ seedBank: entry.seedBank, name: entry.name, file: task.file, ...meta });
        },
        {
          concurrency: CONCURRENCY,
          shouldStop: () => stopRef.current,
          onStart: (task, attempt) => patch(task.id, { status: 'uploading', attempt, error: null }),
          onSuccess: (task) => {
            patch(task.id, { status: 'done', include: false, error: null });
            setProgress((p) => ({ ...p, done: p.done + 1 }));
          },
          onError: (task, err) => {
            patch(task.id, { status: 'error', error: errorText(err) });
            setProgress((p) => ({ ...p, done: p.done + 1, failed: p.failed + 1 }));
          },
        }
      );

      const notStartedIds = new Set(result.notStarted.map((t) => t.id));
      if (notStartedIds.size) {
        setItems((prev) => prev.map((it) => (notStartedIds.has(it.id) ? { ...it, status: 'idle' } : it)));
      }
      const stopped = stopRef.current && !result.fatalError;
      const fatal = result.fatalError ? errorText(result.fatalError) : null;
      runningRef.current = false;
      setRunning(false);
      setStopping(false);
      setSummary({ uploaded: result.uploaded, failed: result.failed, notStarted: result.notStarted.length, fatal, stopped });
      if (result.failed) setFilter('error');

      const parts = [
        result.uploaded
          ? `Se ${result.uploaded === 1 ? 'subió 1 foto' : `subieron ${count(result.uploaded)} fotos`}.`
          : 'No se subió ninguna foto.',
      ];
      if (result.failed) parts.push(`${plural(result.failed, 'no se pudo subir', 'no se pudieron subir')}.`);
      if (fatal) parts.push(`Se frenó la carga: ${fatal}`);
      if (stopped && result.notStarted.length) parts.push(`Quedan ${count(result.notStarted.length)} sin subir.`);
      setAnnouncement(parts.join(' '));
    },
    [index, isStorageBlocked, patch]
  );

  const retryOne = useCallback((id: string) => startUpload([id]), [startUpload]);

  const stop = () => {
    stopRef.current = true;
    setStopping(true);
  };

  /* ----- Cuentas y filtro ----- */

  const stats = useMemo(() => {
    let ready = 0;
    let review = 0;
    let existing = 0;
    let problem = 0;
    let error = 0;
    let done = 0;
    let withManifest = 0;
    const keyCount = new Map<string, number>();
    const includedCount = new Map<string, number>();
    for (const it of items) {
      if (it.key) keyCount.set(it.key, (keyCount.get(it.key) || 0) + 1);
      if (it.include && it.key && it.status !== 'done') includedCount.set(it.key, (includedCount.get(it.key) || 0) + 1);
      if (it.problem) problem++;
      else if (!it.key || !it.confirmed) review++;
      if (it.include && it.status !== 'done' && !it.problem && it.key && it.confirmed) ready++;
      if (it.key && catalogPhotos[it.key]?.photoUrl && it.status !== 'done') existing++;
      if (it.status === 'error') error++;
      if (it.status === 'done') done++;
      if (it.key && manifest?.entries.has(it.key)) withManifest++;
    }
    let conflicts = 0;
    for (const n of includedCount.values()) if (n > 1) conflicts++;
    return { ready, review, existing, problem, error, done, withManifest, keyCount, includedCount, conflicts };
  }, [items, catalogPhotos, manifest]);

  const visible = useMemo(
    () =>
      items.filter((it) => {
        switch (filter) {
          case 'ready':
            return it.include && it.status !== 'done' && !it.problem && Boolean(it.key) && it.confirmed;
          case 'review':
            return !it.problem && (!it.key || !it.confirmed);
          case 'existing':
            return Boolean(it.key && catalogPhotos[it.key]?.photoUrl && it.status !== 'done');
          case 'problem':
            return Boolean(it.problem);
          case 'error':
            return it.status === 'error';
          case 'done':
            return it.status === 'done';
          default:
            return true;
        }
      }),
    [items, filter, catalogPhotos]
  );

  const filters: Array<{ id: Filter; label: string; n: number }> = [
    { id: 'all', label: 'Todas', n: items.length },
    { id: 'ready', label: 'Para subir', n: stats.ready },
    { id: 'review', label: 'Para revisar', n: stats.review },
    { id: 'existing', label: 'Ya tienen foto', n: stats.existing },
    { id: 'problem', label: 'No sirven', n: stats.problem },
    { id: 'error', label: 'Con error', n: stats.error },
    { id: 'done', label: 'Subidas', n: stats.done },
  ];

  const errorIds = items.filter((it) => it.status === 'error').map((it) => it.id);
  const hasItems = items.length > 0;

  // Salir vacía la lista: si quedan fotos por subir, se pregunta antes.
  const handleBack = () => {
    if (
      (stats.ready > 0 || stats.error > 0) &&
      !window.confirm('¿Volver al listado? Se vacía la lista de fotos elegidas (las que ya se subieron quedan subidas).')
    ) {
      return;
    }
    onBack();
  };

  return (
    <div
      className="flex-1 min-h-0 flex flex-col"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      id="genetics-photo-batch-panel"
    >
      <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
          <button
            type="button"
            onClick={handleBack}
            disabled={running}
            className="flex items-center gap-1.5 text-xs font-bold text-ink-muted hover:text-ink px-3 py-1.5 rounded-xl hover:bg-track transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al listado</span>
          </button>
          {hasItems && (
            <span className="text-xs font-semibold text-ok-ink bg-ok-bg px-2.5 py-1 rounded-full border border-ok-line">
              {plural(items.length, 'foto', 'fotos')}
            </span>
          )}
        </div>

        <div>
          <h4 className="text-base font-bold text-ink">Cargar varias fotos</h4>
          {!hasItems && (
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              Cada archivo tiene que llamarse como su genética: <code className="font-semibold text-ink">banco__genetica.jpg</code>{' '}
              (por ejemplo <code className="font-semibold text-ink">sensi-seeds__skunk-1.jpg</code>). Si el nombre no alcanza,
              te pido que elijas la genética.
            </p>
          )}
        </div>

        {/* Elegir o soltar */}
        <div
          className={`border-2 border-dashed rounded-3xl transition-colors ${
            dragging ? 'border-ok-line bg-ok-bg' : 'border-line bg-surface'
          } ${hasItems ? 'px-4 py-3 flex flex-wrap items-center justify-between gap-2' : 'p-6 sm:p-10 text-center'}`}
        >
          {!hasItems && (
            <div className="w-14 h-14 rounded-2xl bg-white shadow-xs border border-line flex items-center justify-center mx-auto text-ink-subtle mb-3">
              <ImagePlus className="w-7 h-7" aria-hidden="true" />
            </div>
          )}
          <p className={`font-bold text-ink text-sm ${hasItems && !dragging ? 'hidden sm:block' : ''}`}>
            {dragging ? 'Soltalas acá' : hasItems ? 'Sumá más fotos o soltalas acá' : 'Soltá acá las fotos o la carpeta del lote'}
          </p>
          {!hasItems && (
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
              JPG, PNG o WEBP de hasta 10 MB. Si sumás <code className="font-semibold">{PHOTO_MANIFEST_FILE_NAME}</code>, cada
              foto toma de ahí su fuente, su página y sus derechos.
            </p>
          )}
          <div className={`flex flex-wrap items-center gap-2 ${hasItems ? '' : 'mt-3 justify-center'}`}>
            <button
              type="button"
              id="batch-pick-files-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={running || reading}
              className="px-4 py-2 rounded-xl bg-brand-deep text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {hasItems ? 'Sumar fotos' : 'Elegir fotos'}
            </button>
            {folderPicker && (
              <button
                type="button"
                id="batch-pick-folder-btn"
                onClick={pickFolder}
                disabled={running || reading}
                className="px-4 py-2 rounded-xl bg-white border border-line hover:border-chip-line text-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Elegir una carpeta
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            id="genetics-batch-file-input"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.json,image/jpeg,image/png,image/webp,application/json"
            onChange={onInputChange}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          {folderPicker === 'input' && (
            <input
              ref={folderInputRef}
              type="file"
              id="genetics-batch-folder-input"
              multiple
              // Elegir una carpeta entera (atributo que React no tipa)
              {...({ webkitdirectory: '' } as Record<string, string>)}
              onChange={onFolderInputChange}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
          )}
          {reading && <p className="text-xs font-semibold text-ink-muted mt-3">Leyendo los archivos…</p>}
        </div>

        {isStorageBlocked && hasItems && (
          <p className="text-xs font-semibold text-warn-ink">
            Mientras el almacenamiento no esté habilitado no se pueden subir fotos.
          </p>
        )}

        {notices.length > 0 && (
          <div className="p-3 rounded-2xl bg-surface border border-line text-xs text-ink flex items-start gap-2">
            <Info className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <ul className="flex-1 space-y-1">
              {notices.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <button
              type="button"
              aria-label="Cerrar avisos"
              onClick={() => setNotices([])}
              className="p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-track cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {manifest && (
          <div className="p-3 rounded-2xl bg-surface border border-line text-xs text-ink space-y-1">
            <p className="flex items-start gap-2">
              <FileJson className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <span className="font-bold">{manifestNames.join(', ') || PHOTO_MANIFEST_FILE_NAME}</span>: datos de{' '}
                {plural(manifest.entries.size, 'foto', 'fotos')}
                {hasItems ? ` (${plural(stats.withManifest, 'de las elegidas', 'de las elegidas')})` : ''}. Esas fotos se suben con
                su fuente, su página y sus derechos.
              </span>
            </p>
            {manifest.warnings.length > 0 && (
              <details className="pl-6">
                <summary className="cursor-pointer font-semibold text-warn-ink">
                  {plural(manifest.warnings.length, 'aviso', 'avisos')} del archivo de datos
                </summary>
                <ul className="mt-1 space-y-0.5 text-ink-muted">
                  {manifest.warnings.slice(0, 50).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {summary && (
          <div
            className={`p-4 rounded-2xl border text-xs space-y-2 ${
              summary.failed || summary.fatal ? 'bg-warn-bg border-warn-line text-warn-ink' : 'bg-ok-bg border-ok-line text-ok-ink'
            }`}
          >
            <p className="text-sm font-bold flex items-center gap-2">
              {summary.failed || summary.fatal ? (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              {summary.uploaded
                ? `Listo: se ${summary.uploaded === 1 ? 'subió 1 foto' : `subieron ${count(summary.uploaded)} fotos`}.`
                : 'No se subió ninguna foto.'}
            </p>
            {summary.fatal && <p className="font-semibold">Se frenó la carga: {summary.fatal}</p>}
            {summary.failed > 0 && (
              <p>
                {plural(summary.failed, 'no se pudo subir', 'no se pudieron subir')}: el motivo está en cada una.
              </p>
            )}
            {summary.stopped && summary.notStarted > 0 && <p>Detuviste la carga: quedan {count(summary.notStarted)} sin subir.</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {errorIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => startUpload(errorIds)}
                  disabled={isStorageBlocked}
                  className="px-3.5 py-2 rounded-xl bg-brand-deep text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reintentar las que fallaron ({count(errorIds.length)})
                </button>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="px-3.5 py-2 rounded-xl bg-white border border-line text-ink text-xs font-bold cursor-pointer"
              >
                Cargar otro lote
              </button>
              <button
                type="button"
                onClick={handleBack}
                className="px-3.5 py-2 rounded-xl bg-white border border-line text-ink text-xs font-bold cursor-pointer"
              >
                Volver al listado
              </button>
            </div>
          </div>
        )}

        {hasItems && (
          <>
            <div role="group" aria-label="Mostrar" className="flex flex-wrap items-center gap-2">
              {filters
                .filter((f) => f.id === 'all' || f.n > 0 || f.id === filter)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      filter === f.id ? 'bg-brand-deep text-white shadow-xs' : 'bg-white text-ink-muted hover:bg-track border border-line'
                    }`}
                  >
                    {f.label} ({count(f.n)})
                  </button>
                ))}
            </div>

            {stats.existing > 0 && (
              <label className="flex items-start gap-2 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  disabled={running}
                  onChange={(e) => setReplaceAll(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-brand-deep"
                />
                <span>
                  <span className="font-semibold">Reemplazar también las que ya tienen foto</span> ({count(stats.existing)}). Si no,
                  esas quedan como están.
                </span>
              </label>
            )}

            <details className="bg-surface rounded-2xl border border-line">
              <summary className="px-4 py-3 cursor-pointer text-xs font-bold text-ink">
                Fuente y derechos de las fotos{' '}
                <span className="font-semibold text-ink-muted">
                  · {rightsLabel(defaults.photoRightsStatus)} · fuente: {defaults.photoSourceName.trim() || 'el banco de cada una'}
                </span>
              </summary>
              <div className="px-4 pb-4 space-y-3">
                <p className="text-xs text-ink-muted">
                  Se usan para todas las fotos de esta carga. Escribí <code className="font-semibold">{'{banco}'}</code> y se cambia
                  por el banco de cada genética.
                  {manifest ? ' Las que vienen en el archivo de datos usan los suyos.' : ''}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="batch-rights" className="block text-xs font-semibold text-ink mb-1">
                      Estado de derechos
                    </label>
                    <select
                      id="batch-rights"
                      value={defaults.photoRightsStatus}
                      disabled={running}
                      onChange={(e) => setDefaults((d) => ({ ...d, photoRightsStatus: e.target.value as PhotoRightsStatus }))}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-line text-xs text-ink focus:outline-hidden focus:border-chip-line"
                    >
                      {RIGHTS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="batch-source" className="block text-xs font-semibold text-ink mb-1">
                      Fuente / Breeder
                    </label>
                    <input
                      id="batch-source"
                      type="text"
                      value={defaults.photoSourceName}
                      disabled={running}
                      onChange={(e) => setDefaults((d) => ({ ...d, photoSourceName: e.target.value }))}
                      placeholder="El banco de cada genética"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-line text-xs text-ink focus:outline-hidden focus:border-chip-line"
                    />
                  </div>
                  <div>
                    <label htmlFor="batch-attribution" className="block text-xs font-semibold text-ink mb-1">
                      Atribución / Crédito
                    </label>
                    <input
                      id="batch-attribution"
                      type="text"
                      value={defaults.photoAttribution}
                      disabled={running}
                      onChange={(e) => setDefaults((d) => ({ ...d, photoAttribution: e.target.value }))}
                      placeholder="Ej: Fotografía oficial cortesía de {banco}"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-line text-xs text-ink focus:outline-hidden focus:border-chip-line"
                    />
                  </div>
                  <div>
                    <label htmlFor="batch-license" className="block text-xs font-semibold text-ink mb-1">
                      Licencia / Términos de uso
                    </label>
                    <input
                      id="batch-license"
                      type="text"
                      value={defaults.photoLicense}
                      disabled={running}
                      onChange={(e) => setDefaults((d) => ({ ...d, photoLicense: e.target.value }))}
                      placeholder="Ej: Uso oficial de catálogo / Permiso de prensa"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-line text-xs text-ink focus:outline-hidden focus:border-chip-line"
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={defaults.keepExistingOnReplace}
                    disabled={running}
                    onChange={(e) => setDefaults((d) => ({ ...d, keepExistingOnReplace: e.target.checked }))}
                    className="w-4 h-4 mt-0.5 accent-brand-deep"
                  />
                  <span>Las que reemplazan a otra foto conservan la fuente y los derechos que tenía.</span>
                </label>
                <p className="text-[11px] text-ink-muted leading-tight">
                  Que una foto provenga de una web oficial no implica automáticamente permiso de reutilización. Registrá el
                  estado real de derechos antes de publicarla.
                </p>
              </div>
            </details>

            <ul className="space-y-2" aria-label="Fotos elegidas">
              {visible.map((it) => (
                <BatchRow
                  key={it.id}
                  item={it}
                  entry={it.key ? index.byKey.get(it.key) || null : null}
                  existingUrl={it.key ? catalogPhotos[it.key]?.photoUrl || null : null}
                  sameKeyCount={it.key ? stats.keyCount.get(it.key) || 0 : 0}
                  otherIncluded={
                    Boolean(it.key) &&
                    (stats.includedCount.get(it.key as string) || 0) - (it.include && it.status !== 'done' ? 1 : 0) > 0
                  }
                  hasManifestEntry={Boolean(it.key && manifest?.entries.has(it.key))}
                  manifestRights={(it.key && manifest?.entries.get(it.key)?.photoRightsStatus) || null}
                  running={running}
                  labelToKey={options.labelToKey}
                  onAssign={assign}
                  onToggle={toggleInclude}
                  onRemove={remove}
                  onRetry={retryOne}
                />
              ))}
            </ul>
            {visible.length === 0 && <p className="text-xs text-ink-muted text-center py-6">No hay fotos para mostrar acá.</p>}

            <datalist id={OPTIONS_ID}>
              {options.labels.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </>
        )}
      </div>

      {hasItems && (
        <div className="p-4 border-t border-line bg-surface">
          {running ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="genetics-batch-progress" className="text-xs font-bold text-ink">
                  Subiendo {count(progress.done)} de {count(progress.total)}
                  {progress.failed ? ` · ${plural(progress.failed, 'con error', 'con error')}` : ''}
                </label>
                <button
                  type="button"
                  onClick={stop}
                  disabled={stopping}
                  className="px-3.5 py-2 rounded-xl bg-white border border-line text-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <CircleStop className="w-3.5 h-3.5" aria-hidden="true" />
                  {stopping ? 'Deteniendo…' : 'Detener'}
                </button>
              </div>
              {/* Barra propia: con alto propio Chrome deja de usar la nativa (y su color de acento) */}
              <progress
                id="genetics-batch-progress"
                max={Math.max(1, progress.total)}
                value={progress.done}
                className="block w-full h-2.5 appearance-none border-0 rounded-full overflow-clip bg-track [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-brand-deep [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:transition-[inline-size] [&::-webkit-progress-value]:duration-300 [&::-moz-progress-bar]:bg-brand-deep [&::-moz-progress-bar]:rounded-full"
              />
              <p className="text-[11px] text-ink-muted">
                {stopping
                  ? 'Terminan las que se están subiendo y se frena.'
                  : 'Podés seguir mirando la lista. No cierres esta pantalla hasta que termine.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={clearAll}
                className="px-4 py-2.5 rounded-2xl bg-track hover:bg-line text-ink text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Vaciar la lista
              </button>
              <div className="flex flex-wrap items-center justify-end gap-3 ml-auto">
                {stats.conflicts > 0 && (
                  <span className="text-xs font-semibold text-error">
                    {plural(stats.conflicts, 'genética tiene', 'genéticas tienen')} dos fotos marcadas: dejá una.
                  </span>
                )}
                <button
                  type="button"
                  id="batch-upload-btn"
                  onClick={() => startUpload()}
                  disabled={!stats.ready || stats.conflicts > 0 || isStorageBlocked}
                  className="px-6 py-2.5 rounded-2xl bg-brand-deep text-white text-xs font-bold shadow-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {stats.ready ? `Subir ${plural(stats.ready, 'foto', 'fotos')}` : 'Nada para subir'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
};
