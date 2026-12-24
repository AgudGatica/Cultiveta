import React from 'react';
import type { LeafLook } from '../../../data/plantProblems';

const GREEN = { fill: '#3BAA4C', shade: '#2C8E3E', light: '#B4E39A' };
const STEM = '#5BB052';

/** Bolitas de macho: cuelgan en racimo, cada una de su cabito. [x, y, radio] */
const BALLS: Array<[number, number, number]> = [[246, 262, 25], [292, 268, 23], [216, 306, 25], [268, 314, 27], [314, 314, 21], [240, 356, 23]];
/** Gotitas de hembra, con la punta para arriba: cada una con sus dos pelitos. [x, y, giro] */
const DROPS: Array<[number, number, number]> = [[206, 224, 2], [172, 270, 100]];

/** Con semillas: gotitas más grandes, abiertas. [x, y, giro] */
const SEEDED: Array<[number, number, number]> = [[208, 222, 16], [168, 262, 78], [166, 322, 108]];

/** Una gotita de 84 de alto, parada en su base. */
const drop = 'M0 0C-36 -8 -34 -50 0 -84C34 -50 36 -8 0 0Z';
const hairs = ['M-3 -76C-8 -104 -40 -112 -34 -152', 'M4 -76C10 -108 44 -110 46 -146'];
const seed = 'M0 -18C-19 -24 -19 -56 0 -68C19 -56 19 -24 0 -18Z';

/** Lo que se fija en el papel: contorno blanco, borde negro y adentro el color. */
const Sticker: React.FC<{ shapes: string[]; lines?: Array<[d: string, width: number, color: string]> }> = ({ shapes, lines = [] }) => (
  <>
    <g fill="none" stroke="#fff" strokeLinejoin="round" strokeLinecap="round">
      <path d={shapes.join('')} fill="#fff" strokeWidth={24} />
      {lines.map(([d, width]) => <path key={d} d={d} strokeWidth={width + 22} />)}
    </g>
    <g fill="none" stroke="#111" strokeLinejoin="round" strokeLinecap="round">
      <path d={shapes.join('')} fill="#111" strokeWidth={9} />
      {lines.map(([d, width]) => <path key={d} d={d} strokeWidth={width + 9} />)}
    </g>
    {lines.map(([d, width, color]) => <path key={d} d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />)}
  </>
);

interface NodeDrawingProps {
  node: NonNullable<LeafLook['node']>;
  label?: string;
  className?: string;
  /** Las flores aparecen de a poco cuando la tarjeta queda a la vista. */
  animated?: boolean;
}

/** Un nudo de cerca, donde la rama sale del tallo: con bolitas (macho), con pelitos (hembra), con las dos cosas, con semillas o pelado. */
export const NodeDrawing: React.FC<NodeDrawingProps> = ({ node, label, className, animated }) => {
  const male = node === 'macho' || node === 'hermafrodita';
  const female = node === 'hembra' || node === 'hermafrodita';
  const balls = node === 'hermafrodita' ? BALLS.slice(0, 4) : BALLS;
  const drops = node === 'hermafrodita' ? DROPS.slice(0, 1) : DROPS;
  const stem = 'M150 396C146 300 154 190 148 8';
  const branch = 'M152 238C214 214 296 150 352 62';
  const twig = 'M148 250C116 236 82 208 56 168';
  const leaf = 'M56 172C6 150 -2 86 18 34C66 58 90 118 56 172Z';
  const stipules = ['M162 232C186 214 190 190 184 162C164 178 154 204 162 232Z', 'M138 246C116 230 110 206 116 180C134 196 144 220 138 246Z'];
  return (
    <svg className={`dia-hoja ${className || ''}`} viewBox="0 0 400 400" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <Sticker shapes={[leaf, ...stipules]} lines={[[twig, 9, STEM], [branch, 20, STEM], [stem, 32, STEM]]} />
      <path d="M160 392C156 300 164 190 158 14" fill="none" stroke={GREEN.shade} strokeWidth={9} strokeLinecap="round" />
      <path d={leaf} fill={GREEN.fill} />
      <path d="M56 172C30 130 20 84 18 34C66 58 90 118 56 172Z" fill={GREEN.shade} />
      <path d="M56 172C36 130 24 84 18 40" fill="none" stroke={GREEN.light} strokeWidth={4} strokeLinecap="round" />
      {stipules.map((d) => <path key={d} d={d} fill={GREEN.shade} stroke="#111" strokeWidth={4} strokeLinejoin="round" />)}
      {female && (
        <g className={animated ? 'dia-hoja-marca' : undefined} style={{ '--i': 0 } as React.CSSProperties}>
          {drops.map(([x, y, turn]) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
              <Sticker shapes={[drop]} lines={hairs.map((d) => [d, 11, '#FFF6DC'])} />
              <path d={drop} fill="#A6CF4F" />
              <path d="M0 0C36 -8 34 -50 0 -84Z" fill="#8DBB3B" />
            </g>
          ))}
        </g>
      )}
      {node === 'semillas' && (
        <g className={animated ? 'dia-hoja-marca' : undefined} style={{ '--i': 0 } as React.CSSProperties}>
          {SEEDED.map(([x, y, turn]) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(1.35)`}>
              <Sticker shapes={[drop]} />
              <path d={drop} fill="#A6CF4F" />
              <path d="M0 0C36 -8 34 -50 0 -84Z" fill="#8DBB3B" />
              <path d="M0 -84C-26 -64 -26 -20 0 -8C26 -20 26 -64 0 -84Z" fill="#4E6B1C" />
              <path d={seed} fill="#9A6432" stroke="#111" strokeWidth={4} strokeLinejoin="round" />
              <path d="M-7 -30Q-2 -40 -8 -52M5 -26Q9 -38 4 -48M1 -56Q-1 -60 2 -63" fill="none" stroke="#5A3515" strokeWidth={3.4} strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
      {male && (
        <g className={animated ? 'dia-hoja-marca' : undefined} style={{ '--i': 1 } as React.CSSProperties}>
          <Sticker shapes={balls.map(([x, y, r]) => `M${x - r} ${y}a${r} ${r * 1.1} 0 1 0 ${r * 2} 0a${r} ${r * 1.1} 0 1 0 ${-r * 2} 0Z`)} lines={balls.map(([x, y]) => [`M196 220Q${(196 + x) / 2 + 12} ${y - 44} ${x} ${y - 14}`, 6, STEM])} />
          {balls.map(([x, y, r]) => (
            <g key={`${x}${y}`}>
              <ellipse cx={x} cy={y} rx={r} ry={r * 1.1} fill="#A6CF4F" />
              <path d={`M${x} ${y - r}Q${x - r * 0.72} ${y} ${x} ${y + r}M${x} ${y - r}Q${x + r * 0.72} ${y} ${x} ${y + r}`} fill="none" stroke="#6E9A2C" strokeWidth={3} strokeLinecap="round" />
              <path d={`M${x - r * 0.62} ${y - r * 0.3}Q${x - r * 0.5} ${y - r * 0.68} ${x - r * 0.16} ${y - r * 0.8}`} fill="none" stroke="#F3FAD2" strokeWidth={4} strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
};
