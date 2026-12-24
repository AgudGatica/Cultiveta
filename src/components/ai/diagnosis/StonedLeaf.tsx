import React from 'react';
import { LeafDrawing } from './LeafDrawing';

const EYES: Array<[number, number]> = [[158, 196], [243, 196]];

/** La hojita que ya pegó: ojos rojos a media asta, sonrisa y humito. Sale cuando la foto no es de una planta. */
export const StonedLeaf: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`dia-fumada ${className || ''}`} aria-hidden="true">
    <LeafDrawing look={{}} />
    <svg viewBox="0 0 400 400">
      {EYES.map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={38} ry={33} fill="#FFC9C4" stroke="#111" strokeWidth={8} />
          <path d={`M${x - 32} ${y + 8}q9 1 13 7M${x + 32} ${y + 8}q-10 0 -14 8M${x - 12} ${y + 28}q2 -7 8 -9`} fill="none" stroke="#E0322B" strokeWidth={3.4} strokeLinecap="round" />
          <circle cx={x + 3} cy={y + 9} r={13} fill="#111" />
          <circle cx={x + 7} cy={y + 13} r={4} fill="#fff" />
          {/* el párpado, a media asta */}
          <path d={`M${x - 38} ${y + 4}C${x - 38} ${y - 45} ${x + 38} ${y - 45} ${x + 38} ${y + 4}Z`} fill="#2C8E3E" stroke="#111" strokeWidth={8} strokeLinejoin="round" />
        </g>
      ))}
      <path d="M148 254C166 282 214 288 250 262" fill="none" stroke="#111" strokeWidth={9} strokeLinecap="round" />
      <g transform="rotate(-9 246 264)">
        <path d="M238 256L330 250V278L238 272Z" fill="#FFFDF4" stroke="#111" strokeWidth={7} strokeLinejoin="round" />
        <path d="M322 250.500H336Q342 264 336 277.500H322Z" fill="#FF6A2B" stroke="#111" strokeWidth={6} strokeLinejoin="round" />
      </g>
      <g className="dia-humo" fill="none" strokeLinecap="round">
        {['M346 226C330 204 366 188 348 162', 'M370 214C356 190 388 172 372 142'].map((d) => (
          <React.Fragment key={d}><path d={d} stroke="#111" strokeWidth={17} /><path d={d} stroke="#fff" strokeWidth={9} /></React.Fragment>
        ))}
      </g>
    </svg>
  </div>
);
