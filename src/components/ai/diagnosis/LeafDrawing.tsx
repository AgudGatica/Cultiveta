import React, { useId } from 'react';
import type { LeafLook, LeafMark } from '../../../data/plantProblems';
import { blob, leafShape, path, seeded, type Leaflet, type LeafShape, type Point } from './leafGeometry';
import { NodeDrawing } from './NodeDrawing';

const TONE: Record<NonNullable<LeafLook['tone']>, { fill: string; shade: string; vein: string }> = {
  sana: { fill: '#3BAA4C', shade: '#2C8E3E', vein: '#B4E39A' },
  palida: { fill: '#B4D05A', shade: '#9DBA45', vein: '#E4F0AE' },
  oscura: { fill: '#17693D', shade: '#0F5230', vein: '#5CAB78' },
  apagada: { fill: '#8BA06C', shade: '#758A59', vein: '#C3CEA8' },
  limon: { fill: '#D3DD4E', shade: '#BCC83A', vein: '#93B53F' },
};
const YELLOW = '#F7D21E';
const BROWN = '#8C4A1C';
const DARK = '#54290F';

interface Painter {
  shape: LeafShape;
  /** 0 a 1: cuánto avanzó. */
  level: number;
  /** Para los ids de recortes y filtros de esta hoja. */
  id: string;
}

const each = (p: Painter, draw: (l: Leaflet, rand: () => number) => React.ReactNode) =>
  p.shape.leaflets.map((l) => <g key={l.index} clipPath={`url(#${p.id}-d${l.index})`}>{draw(l, seeded(l.index * 31 + 7))}</g>);
const count = (n: number, level: number) => Math.max(1, Math.round(n * level));
/** Reparte n cosas a lo largo de un dedo, sin pisar la nervadura del medio. */
const spread = (l: Leaflet, n: number, rand: () => number) =>
  Array.from({ length: n }, (_, i) => l.at(0.16 + ((i + rand()) / n) * 0.76, (rand() < 0.5 ? -1 : 1) * (0.28 + rand() * 0.55)));

/** Lo que se pinta arriba de la hoja, recortado a cada dedo. */
const PAINT: Partial<Record<LeafMark, (p: Painter) => React.ReactNode>> = {
  amarilla: (p) =>
    each(p, (l) => (
      <g opacity={0.35 + 0.65 * p.level}>
        <path d={l.outline} fill={YELLOW} />
        <path d={l.half} fill="#E3B60F" />
        <path d={[l.rib, ...l.veins].join('')} fill="none" stroke="#FFF0A0" strokeWidth={2.2} />
      </g>
    )),
  'entre-venas': (p) =>
    each(p, (l) => (
      <>
        <path d={l.outline} fill={YELLOW} opacity={0.4 + 0.6 * p.level} />
        <g fill="none" stroke="#2F9A41" strokeLinecap="round" filter={`url(#${p.id}-suave)`}>
          <path d={l.rib} strokeWidth={l.width * (0.62 - 0.2 * p.level)} />
          <path d={l.veins.join('')} strokeWidth={l.width * (0.3 - 0.11 * p.level)} />
        </g>
        <path d={[l.rib, ...l.veins].join('')} fill="none" stroke="#17692C" strokeWidth={1.8} />
      </>
    )),
  red: (p) =>
    each(p, (l) => (
      <>
        <path d={l.outline} fill="#EADF55" opacity={0.4 + 0.6 * p.level} />
        <g fill="none" stroke="#3C8F35" strokeLinecap="round">
          <path d={l.rib} strokeWidth={4.5} />
          <path d={l.veins.join('')} strokeWidth={2.6} />
          {/* las venitas chicas, que son las que hacen la red */}
          <path
            d={Array.from({ length: 16 }, (_, i) => 0.14 + i * 0.048)
              .flatMap((t) => [-1, 1].map((s) => path([l.at(t, s * 0.22), l.at(t + 0.035, s * 0.5), l.at(t + 0.01, s * 0.82)])))
              .join('')}
            strokeWidth={1.1}
          />
        </g>
        {spread(l, count(5, p.level), seeded(l.index + 3)).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.6} fill="#A9713B" />)}
      </>
    )),
  'base-palida': (p) => (
    <g clipPath={`url(#${p.id}-hoja)`}>
      <circle cx={p.shape.origin[0]} cy={p.shape.origin[1]} r={70 + 100 * p.level} fill={`url(#${p.id}-base)`} />
      <path d={p.shape.leaflets.map((l) => l.rib + l.veins.join('')).join('')} fill="none" stroke="#6DAE3B" strokeWidth={2.4} />
      {/* el dedo del medio va arriba de los otros: se le vuelve a marcar el borde */}
      <path d={p.shape.leaflets.map((l) => l.outline).join('')} fill="none" stroke="#111" strokeWidth={2.4} />
    </g>
  ),
  'borde-amarillo': (p) => each(p, (l) => <path d={l.outline} fill="none" stroke={YELLOW} strokeWidth={l.width * (0.5 + 0.55 * p.level)} strokeLinejoin="round" filter={`url(#${p.id}-suave)`} />),
  'borde-seco': (p) =>
    each(p, (l, rand) => {
      const dash = Array.from({ length: 8 }, () => 14 + rand() * 40).map((v) => v.toFixed(0)).join(' ');
      return (
        <g fill="none" strokeLinejoin="round">
          <path d={l.outline} stroke="#C98B45" strokeWidth={l.width * 0.62 * p.level} />
          <path d={l.outline} stroke={BROWN} strokeWidth={l.width * 0.4 * p.level} />
          <path d={l.outline} stroke={DARK} strokeWidth={l.width * 0.26 * p.level} strokeDasharray={dash} />
        </g>
      );
    }),
  'punta-seca': (p) =>
    each(p, (l) => (
      <>
        <path d={l.tip(0.9 - 0.18 * p.level)} fill={YELLOW} filter={`url(#${p.id}-suave)`} />
        <path d={l.tip(0.94 - 0.14 * p.level)} fill={BROWN} />
        <path d={l.tip(0.97 - 0.08 * p.level)} fill={DARK} />
      </>
    )),
  puntos: (p) =>
    each(p, (l, rand) =>
      spread(l, count(l.length / 17, p.level), rand).map(([x, y], i) => {
        const r = 2.4 + rand() * 3;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r + 3.2} fill={YELLOW} opacity={0.9} />
            <path d={blob([x, y], r, rand, 7)} fill={BROWN} />
          </g>
        );
      })
    ),
  manchas: (p) =>
    each(p, (l, rand) =>
      spread(l, count(l.length / 42, p.level), rand).map((at, i) => {
        const r = l.width * (0.34 + rand() * 0.3);
        return (
          <g key={i}>
            <path d={blob(at, r * 1.35, rand)} fill="#75702A" opacity={0.85} />
            <path d={blob(at, r, rand)} fill={BROWN} />
            <path d={blob(at, r * 0.5, rand)} fill={DARK} />
          </g>
        );
      })
    ),
  anillos: (p) =>
    each(p, (l, rand) =>
      spread(l, count(l.length / 62, p.level), rand).map(([x, y], i) => {
        const r = l.width * (0.3 + rand() * 0.16);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r * 1.7} fill={YELLOW} />
            <circle cx={x} cy={y} r={r * 1.18} fill={DARK} />
            <circle cx={x} cy={y} r={r * 0.94} fill="#A4632D" />
            <circle cx={x} cy={y} r={r * 0.62} fill="none" stroke={DARK} strokeWidth={1.6} />
            <circle cx={x} cy={y} r={r * 0.32} fill="#E2C69A" />
          </g>
        );
      })
    ),
  picaduras: (p) =>
    each(p, (l, rand) => (
      <g fill="#F6F3C4">
        {Array.from({ length: count(l.length / 2.1, p.level) }, (_, i) => {
          const [x, y] = l.at(0.08 + rand() * 0.88, (rand() - 0.5) * 1.9);
          return <circle key={i} cx={x} cy={y} r={1 + rand() * 0.9} />;
        })}
      </g>
    )),
  polvo: (p) =>
    each(p, (l, rand) => (
      <g fill="#fff">
        <g filter={`url(#${p.id}-suave)`} opacity={0.95}>
          {spread(l, count(l.length / 26, p.level), rand).map((at, i) => <path key={i} d={blob(at, l.width * (0.36 + rand() * 0.36), rand)} />)}
        </g>
        {Array.from({ length: count(l.length / 3, p.level) }, (_, i) => {
          const [x, y] = l.at(0.1 + rand() * 0.82, (rand() - 0.5) * 1.8);
          return <circle key={i} cx={x} cy={y} r={0.8 + rand() * 1.5} opacity={0.85} />;
        })}
      </g>
    )),
  plateado: (p) =>
    each(p, (l, rand) =>
      spread(l, count(l.length / 22, p.level), rand).map(([x, y], i) => {
        const a = rand() * 360;
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})`}>
            <path d={`M-9 0Q-3 ${(-5 - rand() * 3).toFixed(1)} 9 0Q-2 ${(4 + rand() * 3).toFixed(1)} -9 0Z`} fill="#EEF2E2" />
            <circle cx={3} cy={6} r={1.5} fill="#111" />
            <circle cx={-4} cy={7} r={1.2} fill="#111" />
          </g>
        );
      })
    ),
  caminitos: (p) =>
    each(p, (l, rand) => {
      if (l.index % 2 && l.index > 2) return null;
      const n = 22;
      const to = 0.25 + 0.55 * p.level;
      const s = rand() < 0.5 ? -1 : 1;
      const line = Array.from({ length: n }, (_, i) => l.at(0.14 + (i / n) * to, s * (0.42 + 0.34 * Math.sin(i * 1.25))));
      const end = line[n - 1];
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={path(line)} stroke="#F4F1C9" strokeWidth={6} />
          <path d={path(line.slice(7))} stroke="#F4F1C9" strokeWidth={9} />
          <path d={path(line)} stroke="#8E8A55" strokeWidth={1.2} strokeDasharray="3 4" />
          <ellipse cx={end[0]} cy={end[1]} rx={5.5} ry={3.6} fill="#E7B84A" stroke="#111" strokeWidth={1.2} />
        </g>
      );
    }),
  violeta: (p) =>
    each(p, (l) => (
      <>
        <path d={l.outline} fill="#7B3FA0" opacity={0.3 + 0.35 * p.level} />
        <path d={l.tip(0.45)} fill="#5B2A86" opacity={0.55} filter={`url(#${p.id}-suave)`} />
      </>
    )),
  mitades: (p) => each(p, (l) => (l.index % 3 === 1 ? <path d={l.outline} fill="#FBF3C4" /> : <path d={l.half} fill="#FBF3C4" />)),
  blanqueada: (p) =>
    each(p, (l) => (
      <>
        <path d={l.tip(0.75 - 0.45 * p.level)} fill="#FFF7D0" opacity={0.92} filter={`url(#${p.id}-suave)`} />
        <path d={[l.rib, ...l.veins].join('')} fill="none" stroke="#8DB83F" strokeWidth={2.6} />
      </>
    )),
  bichitos: (p) =>
    each(p, (l, rand) =>
      Array.from({ length: count(l.length / 26, p.level) }, (_, i) => {
        const [x, y] = l.at(0.14 + rand() * 0.6, (rand() - 0.5) * 0.9);
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(rand() * 360).toFixed(0)})`}>
            <path d="M-4 -5L-1 0M1 -6V0M5 -4L2 0M-4 5L-1 0M1 6V0M5 4L2 0" stroke="#111" strokeWidth={0.9} fill="none" />
            <ellipse rx={5} ry={3.4} fill="#F2EFE4" stroke="#111" strokeWidth={1.2} />
            <circle cx={4.4} r={1.6} fill="#111" />
          </g>
        );
      })
    ),
};

/** El papel blanco asoma este poco en cada corte. */
const RIM = 6;

/** Lo que falta de la hoja (agujeros, medialunas del borde, pedazos rotos): el corte, y el mismo más chico para el papel. */
function bites(p: Painter, mark: LeafMark): Array<[string, string]> {
  const holes: Array<[string, string]> = [];
  const hole = (at: Point, radius: number, corners: number, rand: () => number) => {
    const wobble = Array.from({ length: corners }, () => rand());
    const cut = (r: number) => {
      let i = 0;
      return blob(at, r, () => wobble[i++], corners);
    };
    holes.push([cut(radius), cut(Math.max(2, radius - RIM))]);
  };
  for (const l of p.shape.leaflets) {
    const rand = seeded(l.index * 53 + 5);
    if (mark === 'medialunas') {
      const n = count(l.length / 90, p.level);
      for (let i = 0; i < n; i++) hole(l.at(0.34 + (i / n) * 0.6, ((i + l.index) % 2 ? -1 : 1) * 1.15), l.width * (0.72 + rand() * 0.2), 18, () => 0.56);
    } else if (mark === 'mordidas') {
      const n = count(l.length / 80, p.level);
      for (let i = 0; i < n; i++) hole(l.at(0.26 + ((i + rand() * 0.6) / n) * 0.62, (rand() - 0.5) * 1.2), l.width * (0.36 + rand() * 0.26), 9, rand);
    } else if (mark === 'rotura' && [0, 2, 3].includes(l.index)) {
      const from = l.index === 0 ? 0.62 : 0.5;
      const [a, b] = [l.at(from, 0), l.at(1, 0)];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [dx, dy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      // un borde con picos, y de ahí en adelante no queda nada
      const rip = (push: number): string =>
        path(
          [[-1.3, 0], [-0.6, 9], [-0.2, -7], [0.3, 12], [0.7, -3], [1.3, 6], [1.6, long + 40], [-1.6, long + 40]].map(([s, t]): Point => {
            const [side, on] = [s * l.width, t + push];
            return [a[0] + dx * on - dy * side, a[1] + dy * on + dx * side];
          }),
          true
        );
      holes.push([rip(0), rip(RIM)]);
    }
  }
  return holes;
}

interface LeafDrawingProps {
  look: LeafLook;
  /** Cuánto avanzó, de 0 a 1. */
  level?: number;
  /** Qué muestra, para quien no la ve. Sin esto es decorativa. */
  label?: string;
  className?: string;
  /** Lo pintado aparece de a poco cuando la tarjeta queda a la vista. */
  animated?: boolean;
}

/** Cómo se ve un problema: una hoja con sus señas o, si es de las flores, un nudo. Es un dibujo: donde hay foto real, se muestra la foto. */
export const LeafDrawing: React.FC<LeafDrawingProps> = ({ look, ...rest }) => (look.node ? <NodeDrawing node={look.node} label={rest.label} className={rest.className} animated={rest.animated} /> : <Leaf look={look} {...rest} />);

const Leaf: React.FC<LeafDrawingProps> = ({ look, level = 1, label, className, animated }) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const shape = leafShape(look.shape);
  const tone = TONE[look.tone || 'sana'];
  const marks = look.marks || [];
  const painter: Painter = { shape, level, id };
  const cuts = marks.flatMap((m) => bites(painter, m));
  const holes = cuts.map(([cut]) => cut).join('');
  const curled = look.shape === 'taco';
  const outlines = shape.leaflets.map((l) => l.outline).join('');
  return (
    <svg className={`dia-hoja ${className || ''}`} viewBox="0 0 400 400" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        {shape.leaflets.map((l) => <clipPath key={l.index} id={`${id}-d${l.index}`}><path d={l.outline} /></clipPath>)}
        <clipPath id={`${id}-hoja`}><path d={outlines} /></clipPath>
        <filter id={`${id}-suave`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6" /></filter>
        <radialGradient id={`${id}-base`}>
          <stop offset="0.35" stopColor={YELLOW} />
          <stop offset="1" stopColor={YELLOW} stopOpacity="0" />
        </radialGradient>
        {holes && (
          <>
            <mask id={`${id}-agujeros`} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
              <rect width="400" height="400" fill="#fff" />
              {cuts.map(([cut], i) => <path key={i} d={cut} fill="#000" />)}
            </mask>
            {/* el papel blanco sobresale también adentro de cada agujero */}
            <mask id={`${id}-papel`} maskUnits="userSpaceOnUse" x="-20" y="-20" width="440" height="440">
              <rect x="-20" y="-20" width="440" height="440" fill="#fff" />
              {cuts.map(([, inner], i) => <path key={i} d={inner} fill="#000" />)}
            </mask>
          </>
        )}
      </defs>
      {/* calcomanía: papel blanco alrededor y un contorno negro */}
      <g mask={holes ? `url(#${id}-papel)` : undefined} fill="none" stroke="#fff" strokeWidth={24} strokeLinejoin="round" strokeLinecap="round"><path d={outlines} fill="#fff" /><path d={shape.petiole} strokeWidth={28} /></g>
      <g mask={holes ? `url(#${id}-agujeros)` : undefined}>
        <g fill="none" stroke="#111" strokeLinejoin="round" strokeLinecap="round"><path d={outlines} strokeWidth={9} /><path d={shape.petiole} strokeWidth={14} /></g>
        <path d={shape.petiole} fill="none" stroke={marks.includes('violeta') ? '#7B3FA0' : tone.shade} strokeWidth={7} strokeLinecap="round" />
        {shape.leaflets.map((l) => (
          <g key={l.index}>
            <path d={l.outline} fill="none" stroke="#111" strokeWidth={6} strokeLinejoin="round" />
            <path d={l.outline} fill={tone.fill} />
            <path d={l.half} fill={tone.shade} />
            <path d={l.veins.join('')} fill="none" stroke={tone.vein} strokeWidth={1.7} strokeLinecap="round" />
            <path d={l.rib} fill="none" stroke={tone.vein} strokeWidth={3} strokeLinecap="round" />
            {look.tone === 'oscura' && <path d={path([l.at(0.3, -0.62), l.at(0.45, -0.66), l.at(0.6, -0.6)])} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.75} />}
          </g>
        ))}
        {marks.map((m, i) => (
          <g key={m} className={animated ? 'dia-hoja-marca' : undefined} style={{ '--i': i } as React.CSSProperties}>{PAINT[m]?.(painter)}</g>
        ))}
        {/* los bordes levantados muestran el revés, más claro */}
        {curled && shape.leaflets.map((l) => <g key={l.index} clipPath={`url(#${id}-d${l.index})`}><path d={l.outline} fill="none" stroke={tone.vein} strokeWidth={l.width * 0.56} strokeLinejoin="round" /><path d={l.outline} fill="none" stroke="#111" strokeWidth={2.4} /></g>)}
      </g>
      {holes && <g clipPath={`url(#${id}-hoja)`}><path mask={`url(#${id}-agujeros)`} d={holes} fill="none" stroke="#111" strokeWidth={8} strokeLinejoin="round" /></g>}
      {marks.includes('telita') && <Web shape={shape} level={level} animated={animated} />}
    </svg>
  );
};

/** La telita de la arañuela, tendida entre los dedos, con los bichitos caminando. */
const Web: React.FC<{ shape: LeafShape; level: number; animated?: boolean }> = ({ shape, level, animated }) => {
  const fan = [...shape.leaflets].sort((a, b) => a.at(0.7, 0)[0] - b.at(0.7, 0)[0]);
  const rand = seeded(77);
  const lines = fan.slice(1).flatMap((l, i) => Array.from({ length: Math.round(9 * level) }, (_, k) => path([fan[i].at(0.24 + k * 0.075, 0.7), l.at(0.26 + k * 0.07 + rand() * 0.05, -0.7)])));
  const mites = fan.slice(1).map((l, i) => {
    const [a, b] = [fan[i].at(0.5, 0.7), l.at(0.5, -0.7)];
    const u = 0.3 + rand() * 0.4;
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  });
  return (
    <g className={animated ? 'dia-hoja-marca' : undefined} style={{ '--i': 1 } as React.CSSProperties}>
      <path d={lines.join('')} stroke="#111" strokeWidth={2.6} opacity={0.35} fill="none" />
      <path d={lines.join('')} stroke="#fff" strokeWidth={1.4} fill="none" />
      {mites.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={4.4} fill="#FF4B2E" stroke="#111" strokeWidth={1.4} /></g>)}
    </g>
  );
};
