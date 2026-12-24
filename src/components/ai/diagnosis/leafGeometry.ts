/** La forma de una hoja de cannabis: cada dedo con su nervadura y sus dientes, y lo que hace falta para pintarle encima. */
import type { LeafLook } from '../../../data/plantProblems';

export type Point = [number, number];
type Shape = NonNullable<LeafLook['shape']>;

/** Números al azar pero siempre los mismos: la hoja no cambia cada vez que se dibuja. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Leaflet {
  /** Qué dedo es (0 es el del medio). */
  index: number;
  length: number;
  width: number;
  outline: string;
  /** Media hoja, para el lado en sombra o el de otro color. */
  half: string;
  rib: string;
  veins: string[];
  /** Un punto del dedo: t va de la base (0) a la punta (1), side del borde izquierdo (-1) al derecho (1). */
  at: (t: number, side: number) => Point;
  /** La punta, desde t. */
  tip: (from: number) => string;
}

export interface LeafShape {
  origin: Point;
  petiole: string;
  leaflets: Leaflet[];
}

/** [ángulo desde arriba, largo] de cada dedo de la derecha; los de la izquierda van en espejo. */
const FINGERS: Array<[number, number]> = [
  [0, 236],
  [29, 218],
  [60, 170],
  [101, 104],
];
const TEETH = 10;

const f = (n: number) => n.toFixed(1);
export const path = (points: Point[], close = false) => `M${points.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}${close ? 'Z' : ''}`;

/** Qué tan ancho es el dedo a esa altura (0 a 1): fino en la base, más ancho antes del medio y en punta. */
const profile = (t: number) => Math.min(1, 1.72 * Math.pow(t, 0.62) * Math.pow(1 - t, 0.78));

function leaflet(index: number, angle: number, length: number, origin: Point, shape: Shape): Leaflet {
  const rand = seeded(index * 97 + 11);
  const side = angle === 0 ? 1 : Math.sign(angle);
  const width = length * (shape === 'angosta' ? 0.075 : shape === 'taco' ? 0.09 : shape === 'retorcida' ? 0.105 : 0.135) + 5;
  // el eje del dedo, paso a paso: así se puede doblar
  const steps = 48;
  const axis: Array<{ p: Point; a: number }> = [];
  let [x, y] = origin;
  const waves = 2 + rand();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let a = angle;
    if (shape === 'garra') a += side * 128 * Math.pow(Math.max(0, t - 0.5) / 0.5, 1.7);
    else if (shape === 'taco') a -= angle * 0.14 * t;
    else if (shape === 'caida') a += (180 - angle) * 0.12 * t;
    else if (shape === 'retorcida') a += 46 * Math.sin(t * Math.PI * waves + index * 2.1) * t;
    else a += side * 5 * Math.sin(t * Math.PI);
    axis.push({ p: [x, y], a });
    const r = (a * Math.PI) / 180;
    x += (Math.sin(r) * length) / steps;
    y -= (Math.cos(r) * length) / steps;
  }
  const at = (t: number, s: number): Point => {
    const k = Math.min(steps, Math.max(0, t * steps));
    const i = Math.min(steps - 1, Math.floor(k));
    const u = k - i;
    const [p, q] = [axis[i], axis[i + 1]];
    const r = ((p.a + (q.a - p.a) * u) * Math.PI) / 180;
    const w = s * width * profile(t);
    return [p.p[0] + (q.p[0] - p.p[0]) * u + Math.cos(r) * w, p.p[1] + (q.p[1] - p.p[1]) * u + Math.sin(r) * w];
  };
  /** Un borde con dientes que miran a la punta, de `from` hasta la punta. */
  const edge = (s: number, from = 0): Point[] => {
    const points: Point[] = [];
    for (let i = 0; i < TEETH; i++) {
      const t0 = 0.1 + (i / TEETH) * 0.88;
      const t1 = 0.1 + ((i + 1) / TEETH) * 0.88;
      if (t1 <= from) continue;
      points.push(at(Math.max(from, t0 + 0.012), s * 0.86), at(t0 + (t1 - t0) * 0.86, s * 1.1));
    }
    return points;
  };
  const tip = at(1, 0);
  const left = edge(-1);
  const right = edge(1);
  const rib = path(Array.from({ length: 13 }, (_, i) => at(i / 12.4, 0)));
  const veins: string[] = [];
  for (let i = 0; i < TEETH - 1; i++) {
    const t = 0.08 + (i / TEETH) * 0.86;
    for (const s of [-1, 1]) veins.push(path([at(t, 0), at(t + 0.05, s * 0.45), at(Math.min(0.99, t + 0.105), s * 0.98)]));
  }
  return {
    index,
    length,
    width,
    at,
    rib,
    veins,
    outline: path([origin, ...left, tip, ...right.reverse()], true),
    half: path([...Array.from({ length: 13 }, (_, i) => at(i / 12, 0)), ...edge(1).reverse()], true),
    tip: (from) => path([at(from, 0), ...edge(-1, from), tip, ...edge(1, from).reverse()], true),
  };
}

const cache = new Map<Shape, LeafShape>();

/** La hoja entera, en un lienzo de 400 × 400. */
export function leafShape(shape: Shape = 'normal'): LeafShape {
  const known = cache.get(shape);
  if (known) return known;
  const drooping = shape === 'caida';
  const origin: Point = drooping ? [204, 112] : [200, 262];
  const fan = FINGERS.flatMap(([angle, length], i) => {
    // caída: los dedos cuelgan juntos, para abajo
    const a = drooping ? 180 - angle * 0.5 : shape === 'taco' ? angle * 0.9 : angle;
    const l = shape === 'retorcida' ? length * (0.68 + ((i * 7) % 5) * 0.05) : length;
    return i === 0 ? [{ i: 0, a, l }] : [{ i: i * 2 - 1, a: drooping ? 180 + angle * 0.5 : -a, l }, { i: i * 2, a, l }];
  });
  // de los costados al centro, para que el del medio quede arriba
  const leaflets = fan.reverse().map(({ i, a, l }) => leaflet(i, a, l, origin, shape));
  const petiole = drooping ? 'M92 392C96 268 124 128 204 112' : `M200 262C201 300 196 344 ${shape === 'garra' ? '204 384' : '190 388'}`;
  const out = { origin, petiole, leaflets };
  cache.set(shape, out);
  return out;
}

/** Una mancha irregular alrededor de un punto. */
export function blob([x, y]: Point, radius: number, rand: () => number, corners = 9): string {
  const points = Array.from({ length: corners }, (_, i): Point => {
    const a = (i / corners) * Math.PI * 2;
    const r = radius * (0.72 + rand() * 0.5);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  return path(points, true);
}
