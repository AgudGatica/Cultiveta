/**
 * El afiche de "Tu semana" como imagen, para compartir o guardar: el mismo que se ve en la última tarjeta, en
 * vertical (1080 × 1920, el tamaño de las historias).
 */
import type { PhotoRecord } from '../../../types';
import { authFetch } from '../../../services/apiClient';
import { photoOfflineQueue } from '../../../services/photoOfflineQueue';
import type { WeekRecap } from '../../../utils/weeklyRecapCards';

export interface PosterData {
  range: string;
  /** Una o dos fotos, con su etiqueta ("Día 98"). */
  photos: { photo: PhotoRecord; label: string }[];
  /** La portada que va si no hay fotos. */
  cover: string;
  name: string;
  numbers: WeekRecap['numbers'];
}

const W = 1080;
const H = 1920;
const MARKER = '"Permanent Marker"';
const POSTER = '"Archivo Black"';
const TEXT = '"Bricolage Grotesque Variable"';
/** El brote de Cultiveta (el ícono Sprout, de 24 × 24). */
const SPROUT = [
  'M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3',
  'M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4',
  'M5 21h14',
];

/** El archivo de una foto: del celular si todavía no se subió, y si no, del servidor (Storage no deja leerlo desde la página). */
async function photoFile(photo: PhotoRecord): Promise<Blob> {
  const queued = await photoOfflineQueue.getQueuedPhotoById(photo.id).catch(() => null);
  if (queued?.fileBlob) return queued.fileBlob;
  const res = await authFetch('/api/semana/foto', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photoId: photo.id, cultivationId: photo.cultivationId, storagePath: photo.storagePath }),
  });
  if (!res.ok) throw new Error(`No se pudo bajar la foto (${res.status})`);
  return res.blob();
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

async function loadPhoto(photo: PhotoRecord): Promise<HTMLImageElement> {
  if (/^(data|blob):/.test(photo.url || '')) return loadImage(photo.url);
  const url = URL.createObjectURL(await photoFile(photo));
  return loadImage(url).finally(() => URL.revokeObjectURL(url));
}

/** Llena el rectángulo con la imagen, recortando lo que sobra (como object-fit: cover). */
function fill(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const [sw, sh] = [w / scale, h / scale];
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

/** Escribe un texto y, si no entra en el ancho, lo achica. Devuelve cuánto ocupó. */
function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, o: { font: string; size: number; max: number; color?: string; align?: CanvasTextAlign; weight?: number }): number {
  const set = (size: number) => (c.font = `${o.weight || 400} ${size}px ${o.font}, sans-serif`);
  set(o.size);
  const size = Math.min(o.size, (o.size * o.max) / c.measureText(text).width);
  set(size);
  c.fillStyle = o.color || '#111';
  c.textAlign = o.align || 'left';
  c.fillText(text, x, y);
  return c.measureText(text).width;
}

export async function drawPoster(d: PosterData): Promise<Blob> {
  const [images] = await Promise.all([
    d.photos.length ? Promise.all(d.photos.map((p) => loadPhoto(p.photo))) : Promise.all([loadImage(d.cover)]),
    document.fonts.load(`100px ${MARKER}`),
    document.fonts.load(`100px ${POSTER}`),
    document.fonts.load(`700 40px ${TEXT}`),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;

  // La pared violeta
  c.fillStyle = '#6A4DF0';
  c.fillRect(0, 0, W, H);
  for (const [x, y, r, color] of [[130, 340, 700, '170, 140, 255, 0.55'], [970, 1340, 860, '60, 40, 170, 0.7']] as const) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color})`);
    g.addColorStop(1, `rgba(${color.replace(/[\d.]+$/, '0')})`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  // El papel, con su marco y su sombra dura
  const B = 12;
  const [px, py, pw, ph] = [70, 200, 920, 1500];
  c.fillStyle = '#111';
  c.fillRect(px + 26, py + 26, pw, ph);
  c.fillRect(px, py, pw, ph);
  c.fillStyle = '#FFFDF4';
  c.fillRect(px + B, py + B, pw - 2 * B, ph - 2 * B);
  const left = px + 48;
  const right = px + pw - 48;
  write(c, 'MI SEMANA', left, py + 152, { font: MARKER, size: 122, max: right - left });
  write(c, d.range, left, py + 222, { font: TEXT, weight: 700, size: 42, max: right - left });

  // Las fotos
  const top = py + 266;
  const height = 840;
  c.fillStyle = '#111';
  c.fillRect(px, top, pw, height);
  const each = (pw - 2 * B - B * (images.length - 1)) / images.length;
  images.forEach((img, i) => {
    const x = px + B + i * (each + B);
    fill(c, img, x, top + B, each, height - 2 * B);
    const label = d.photos[i]?.label;
    if (!label) return;
    c.font = `400 42px ${POSTER}, sans-serif`;
    const w = c.measureText(label).width + 48;
    c.fillStyle = '#111';
    c.fillRect(x, top + B, w, 82);
    write(c, label, x + 24, top + B + 56, { font: POSTER, size: 42, max: each, color: i ? '#E8FF3A' : '#FFFDF4' });
  });
  if (d.name) {
    c.font = `400 52px ${POSTER}, sans-serif`;
    const w = Math.min(c.measureText(d.name).width + 72, pw - 100);
    const y = top + height - 142;
    c.fillStyle = '#111';
    c.fillRect((W - w) / 2, y, w, 104);
    c.fillStyle = '#E8FF3A';
    c.fillRect((W - w) / 2 + 8, y + 8, w - 16, 88);
    write(c, d.name, W / 2, y + 70, { font: POSTER, size: 52, max: w - 72, align: 'center' });
  }

  // Los números: todos del mismo tamaño y repartidos según lo que ocupa cada uno
  const GAP = 28;
  const measure = (size: number) =>
    d.numbers.map((n) => {
      c.font = `400 ${size}px ${POSTER}, sans-serif`;
      const big = c.measureText(n.value).width;
      c.font = `650 36px ${TEXT}, sans-serif`;
      return Math.max(big, c.measureText(n.label).width);
    });
  const total = (list: number[]) => list.reduce((a, b) => a + b, 0) + GAP * (list.length - 1);
  let size = 108;
  while (size > 48 && total(measure(size)) > right - left) size -= 4;
  const widths = measure(size);
  const gap = d.numbers.length > 2 ? GAP + (right - left - total(widths)) / (d.numbers.length - 1) : 110;
  let x = left;
  d.numbers.forEach((n, i) => {
    write(c, n.value, x, top + height + 140, { font: POSTER, size, max: widths[i] });
    write(c, n.label, x, top + height + 194, { font: TEXT, weight: 650, size: 36, max: widths[i] });
    x += widths[i] + gap;
  });

  // La firma
  const foot = py + ph - 62;
  c.save();
  c.translate(left, foot - 50);
  c.scale(2.5, 2.5);
  c.lineWidth = 2.8;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#111';
  SPROUT.forEach((p) => c.stroke(new Path2D(p)));
  c.restore();
  write(c, 'Cultiveta', left + 76, foot, { font: POSTER, size: 50, max: 340 });
  write(c, 'cultiveta.ai.studio', right, foot, { font: TEXT, weight: 650, size: 38, max: 420, align: 'right' });

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) throw new Error('No se pudo crear la imagen');
  return blob;
}
