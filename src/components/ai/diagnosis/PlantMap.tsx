import React, { useId } from 'react';
import type { PlantZone } from '../../../data/plantProblems';
import { leafShape } from './leafGeometry';

/** Las partes que se pueden marcar («toda» marca todas las hojas). */
export type MapZone = Exclude<PlantZone, 'toda'>;
export const ZONE_LABEL: Record<PlantZone, string> = {
  arriba: 'Arriba, lo nuevo',
  medio: 'En el medio',
  abajo: 'Abajo, lo viejo',
  toda: 'Toda la planta',
  cogollo: 'En los cogollos',
  tallo: 'En el tallo',
  raiz: 'En la tierra',
};

/** Cada hoja: de qué nudo sale, para qué lado y qué tan grande es. */
interface Leaf { x: number; y: number; angle: number; size: number; zone: MapZone }
const pair = (y: number, reach: number, angle: number, size: number, zone: MapZone, wobble = 0): Leaf[] => [
  { x: 180 - reach, y, angle: -angle - wobble, size, zone },
  { x: 180 + reach, y: y - 7, angle: angle - wobble, size, zone },
];
const LEAVES: Leaf[] = [
  ...pair(292, 34, 96, 0.36, 'abajo', 4),
  ...pair(258, 58, 70, 0.4, 'abajo', -3),
  ...pair(214, 34, 92, 0.33, 'medio', -5),
  ...pair(188, 50, 58, 0.36, 'medio', 4),
  ...pair(140, 26, 80, 0.27, 'arriba', 5),
  ...pair(118, 34, 46, 0.28, 'arriba', -4),
  { x: 180, y: 92, angle: 0, size: 0.27, zone: 'arriba' },
];
/** Las ramas que llevan a cada par: nudo del tallo, y dónde sale la hoja. */
const BRANCHES = [
  [296, 292, 34],
  [282, 258, 58],
  [224, 214, 34],
  [210, 188, 50],
  [150, 140, 26],
  [138, 118, 34],
];
const BUDS: Array<[number, number, number]> = [
  [180, 74, 1.15],
  [138, 112, 0.7],
  [222, 104, 0.7],
  [122, 178, 0.74],
  [238, 170, 0.74],
];

/** Un cogollo: cálices encimados y pelitos naranjas. */
const Bud: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M0-46C12-40 17-30 16-21C25-16 27-4 22 4C28 14 22 27 11 28C5 33-5 33-11 28C-22 27-28 14-22 4C-27-4-25-16-16-21C-17-30-12-40 0-46Z" stroke="#111" strokeWidth={4.5} strokeLinejoin="round" />
    <path className="dia-planta-caliz" d="M-15-20Q0-8 15-20M-21 5Q-2 17 21 5M-10-32Q0-24 10-32M-11 27Q0 18 11 27M-8-6Q0 2 8-6" fill="none" strokeWidth={3} strokeLinecap="round" />
    <path d="M-12-30l-9-6M12-28l10-5M-21-8l-10-3M20-9l11-2M-4-15l-6-7M7-12l5-8M-13 12l-7-5M12 13l8-5M0 5l1-8" fill="none" stroke="#FF7A1A" strokeWidth={2.6} strokeLinecap="round" />
  </g>
);

interface PlantMapProps {
  /** Lo marcado. «toda» marca todas las hojas. */
  lit: PlantZone[];
  /** Con cogollos (en flora). */
  flowering?: boolean;
  /** Tocar una parte la marca o la desmarca. Sin esto es un dibujo quieto. */
  onToggle?: (zone: MapZone) => void;
  label?: string;
  className?: string;
}

/** La planta entera, para marcar o mostrar en qué parte pasa algo. Los botones con texto van aparte, al lado. */
export const PlantMap: React.FC<PlantMapProps> = ({ lit, flowering, onToggle, label, className }) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { leaflets, petiole } = leafShape('normal');
  const all = leaflets.map((l) => l.outline).join('');
  const isLit = (z: MapZone) => lit.includes(z) || (lit.includes('toda') && ['arriba', 'medio', 'abajo'].includes(z));
  const zone = (z: MapZone, children: React.ReactNode) => (
    <g key={z} className="dia-planta-zona" data-marcada={isLit(z) || undefined} onClick={onToggle && (() => onToggle(z))}>{children}</g>
  );
  const leavesOf = (z: MapZone) =>
    LEAVES.filter((l) => l.zone === z).map((l, i) => <use key={i} href={`#${id}`} transform={`translate(${l.x} ${l.y}) rotate(${l.angle}) scale(${l.size}) translate(-192 -384)`} />);
  return (
    <svg className={`dia-planta ${className || ''}`} data-tocable={onToggle ? true : undefined} viewBox="-26 2 412 426" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <g id={id}>
          <path d={all + petiole} fill="none" stroke="#111" strokeWidth={26} strokeLinejoin="round" strokeLinecap="round" />
          <path d={petiole} fill="none" className="dia-planta-cabo" strokeWidth={11} strokeLinecap="round" />
          <path d={all} className="dia-planta-hoja" />
          <path d={leaflets.map((l) => l.half).join('')} className="dia-planta-sombra" />
          <path d={leaflets.map((l) => l.rib).join('')} fill="none" className="dia-planta-nervio" strokeWidth={5} />
        </g>
      </defs>
      {zone(
        'raiz',
        <>
          <path d="M104 336H256L240 420Q180 430 120 420Z" className="dia-planta-maceta" stroke="#111" strokeWidth={6} strokeLinejoin="round" />
          <path d="M98 322H262V344H98Z" className="dia-planta-maceta" stroke="#111" strokeWidth={6} strokeLinejoin="round" />
          <ellipse cx={180} cy={322} rx={78} ry={11} className="dia-planta-tierra" stroke="#111" strokeWidth={5} />
          <path d="M128 366l10 34M156 368l5 36M232 366l-10 34M204 368l-5 36" stroke="#111" strokeWidth={3} strokeLinecap="round" opacity={0.35} />
        </>
      )}
      {zone(
        'tallo',
        <>
          {/* un trazo ancho e invisible, para acertarle con el dedo */}
          <path d="M180 322V84" stroke="transparent" strokeWidth={34} />
          <path d={`M180 324C176 250 184 170 180 84${BRANCHES.map(([y, to, reach]) => `M180 ${y}Q${180 - reach * 0.6} ${y - 2} ${180 - reach} ${to}M180 ${y - 6}Q${180 + reach * 0.6} ${y - 8} ${180 + reach} ${to - 7}`).join('')}`} fill="none" stroke="#111" strokeWidth={13} strokeLinecap="round" />
          <path d={`M180 324C176 250 184 170 180 84${BRANCHES.map(([y, to, reach]) => `M180 ${y}Q${180 - reach * 0.6} ${y - 2} ${180 - reach} ${to}M180 ${y - 6}Q${180 + reach * 0.6} ${y - 8} ${180 + reach} ${to - 7}`).join('')}`} fill="none" className="dia-planta-tallo" strokeWidth={6} strokeLinecap="round" />
        </>
      )}
      {(['abajo', 'medio', 'arriba'] as const).map((z) => zone(z, leavesOf(z)))}
      {flowering && zone('cogollo', BUDS.map(([x, y, size]) => <Bud key={x} x={x} y={y} size={size} />))}
    </svg>
  );
};
