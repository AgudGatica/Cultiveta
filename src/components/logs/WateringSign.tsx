import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import type { WateringNews } from '../../hooks/useWateringTransition';
import './riego.css';

/** El agua del cartel, renderizada en Blender (arte/riego/splash.py). */
const WATER = {
  /** Cómo se abre al pegar: 12 cuadros en una grilla de 4 por 3. */
  burst: new URL('../../assets/riego/estallido.webp', import.meta.url).href,
  /** Ya abierta, y la misma con las ondas en otro lugar: al pasar de una a otra parece que se mueve. */
  splash: new URL('../../assets/riego/splash.webp', import.meta.url).href,
  ripple: new URL('../../assets/riego/splash-b.webp', import.meta.url).href,
  shadow: new URL('../../assets/riego/sombra.webp', import.meta.url).href,
  /** Cuatro gotas sueltas: redonda, parada e inclinada para cada lado. */
  drops: new URL('../../assets/riego/gotas.webp', import.meta.url).href,
};

const ready: HTMLImageElement[] = [];
/** Baja las imágenes mientras se llena el formulario: el agua no puede llegar tarde a su propio ruido. */
export function preloadSplash() {
  if (ready.length || typeof Image === 'undefined') return;
  Object.values(WATER).forEach((src) => {
    const img = new Image();
    img.src = src;
    ready.push(img);
  });
}

/** Gotas que salen volando: ángulo (0 = derecha, 90 = arriba), distancia y tamaño (en --r: el 1 % del cartel). */
const DROPS = [
  [4, 66, 6], [22, 58, 4], [37, 74, 7.5], [52, 62, 4.5], [66, 80, 5.5], [81, 68, 8], [97, 84, 4.5], [112, 66, 6.5],
  [127, 78, 4], [143, 64, 7], [158, 76, 5], [176, 62, 6.5], [199, 58, 4.5], [221, 50, 6], [320, 50, 5], [342, 60, 6.5],
];

/** Cuál de las cuatro gotas va con cada dirección: se estiran para donde vuelan. */
const dropShape = (angle: number) => (Math.abs(angle - 90) < 18 ? 1 : angle % 180 < 25 || angle % 180 > 155 ? 0 : angle % 180 < 90 ? 2 : 3);

const number = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Los litros suben de a saltos: son los golpecitos del sonido "festejo" (arte/sonidos/efectos.mjs, FESTEJO.litros). */
const COUNT_FROM = 300;
const COUNT_STEP = 62;
const COUNT_STEPS = 8;

function useCountUp(total: number, startsIn: number, still: boolean) {
  const [step, setStep] = useState(still ? COUNT_STEPS : 0);
  useEffect(() => {
    if (still) return undefined;
    const timers = Array.from({ length: COUNT_STEPS }, (_, k) => window.setTimeout(() => setStep(k + 1), startsIn + COUNT_FROM + k * COUNT_STEP));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [startsIn, still]);
  // con los mismos decimales que el total, para que el número no cambie de ancho a cada rato
  const decimals = Math.min(2, (String(total).split('.')[1] || '').length);
  return step === COUNT_STEPS ? total : Number(((total * step) / COUNT_STEPS).toFixed(decimals));
}

/**
 * Las animaciones, en hora con el sonido: el navegador las arranca recién cuando terminó de preparar las imágenes
 * (y las de los XP, cuando llegan), pero el sonido no espera. Se les pone a todas la hora en que apareció el cartel.
 */
function useInTimeWithSound(leaving: boolean, ...late: unknown[]) {
  const sign = useRef<HTMLDivElement>(null);
  const start = useRef<CSSNumberish | null>(null);
  useLayoutEffect(() => {
    if (leaving) return;
    start.current ??= document.timeline?.currentTime ?? null;
    if (start.current === null) return;
    sign.current?.getAnimations?.({ subtree: true }).forEach((a) => { a.startTime = start.current; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving, ...late]);
  return sign;
}

/** El título, en dos renglones. */
export const signTitle = (w: WateringNews): [string, string] => (w.kind !== 'tanque' ? ['¡Riego', 'hecho!'] : w.solutionChange ? ['¡Solución', 'nueva!'] : ['¡Tanque', 'al día!']);

interface WateringSignProps {
  watering: WateringNews;
  /** Los XP que dio este riego (llegan un instante después de guardarlo). */
  xp?: number;
  /** Días seguidos con registros. */
  streak?: number;
  /** En cuántos milisegundos pega el agua: ahí aparece el cartel. */
  startsIn: number;
  leaving: boolean;
  /** Con "menos movimiento": aparece y se va, sin volar ni rebotar. */
  still: boolean;
}

/** "¡Riego hecho!": el cartel que salta del agua, con los litros, la planta, los XP y la racha. */
export const WateringSign: React.FC<WateringSignProps> = ({ watering, xp, streak = 0, startsIn, leaving, still }) => {
  const liters = useCountUp(watering.liters, startsIn, still);
  const sign = useInTimeWithSound(leaving, !!xp, streak > 1);
  const [top, bottom] = signTitle(watering);
  const reading = [watering.ph && `pH ${number(watering.ph)}`, watering.ec && `EC ${number(watering.ec)}`].filter(Boolean).join(' · ');
  return (
    <div ref={sign} className="rie-lugar" data-quieto={still || undefined} data-se-va={leaving || undefined} style={{ '--pega': `${startsIn}ms` } as React.CSSProperties}>
      <div className="rie-cartel">
        <div className="rie-estallido">
          <i className="rie-onda" />
          <i className="rie-onda rie-onda-2" />
          <div className="rie-agua">
            <img className="rie-sombra" src={WATER.shadow} alt="" />
            <i className="rie-abre" style={{ backgroundImage: `url(${WATER.burst})` }} />
            <img className="rie-splash" src={WATER.splash} alt="" />
            <img className="rie-ondea" src={WATER.ripple} alt="" />
          </div>
          {DROPS.map(([angle, far, size], i) => {
            const a = (angle * Math.PI) / 180;
            return (
              <i
                key={angle}
                className="rie-gota"
                style={{
                  '--x': `calc(${(Math.cos(a) * far).toFixed(1)} * var(--r))`,
                  '--y': `calc(${(-Math.sin(a) * far * 0.9).toFixed(1)} * var(--r))`,
                  '--t': `calc(${size} * var(--r))`,
                  '--dura': `${(0.72 + (i % 4) * 0.09).toFixed(2)}s`,
                } as React.CSSProperties}
              >
                <b><u style={{ backgroundImage: `url(${WATER.drops})`, backgroundPositionX: `${(dropShape(angle) * 100) / 3}%` }} /></b>
              </i>
            );
          })}
        </div>
        <p className="rie-titulo">
          <span>{top}</span>
          <span>{bottom}</span>
        </p>
        {watering.liters > 0 ? (
          <p className="rie-litros"><b>{number(liters)}</b> {watering.liters === 1 ? 'litro' : 'litros'}</p>
        ) : (
          reading && <p className="rie-litros rie-litros-chico"><b>{reading}</b></p>
        )}
        {watering.crop && <p className="rie-planta">{watering.crop}</p>}
        {!!xp && <p className="rie-xp">+{xp} XP</p>}
        {streak > 1 && <p className="rie-racha"><Flame aria-hidden="true" /> {streak} días seguidos</p>}
      </div>
    </div>
  );
};
