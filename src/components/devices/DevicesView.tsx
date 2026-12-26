import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Droplets, ExternalLink, Lightbulb, Plug, Thermometer } from 'lucide-react';
import {
  BRAND_CONNECT,
  DEVICE_USES,
  SHOP_ITEMS,
  SHOP_SECTIONS,
  formatArs,
  mercadoLibreUrl,
  type DeviceUse,
  type ShopSection,
} from '../../data/deviceCatalog';
import type { Cultivation } from '../../types';
import { VENDOR_APP } from '../../utils/deviceProblems';
import { SmartLifePanel, type DevicesSummary } from './SmartLifePanel';

interface DevicesViewProps {
  /** Desde dónde se llegó (la luz, el ambiente o el riego de un cultivo): se resalta eso. */
  focus?: DeviceUse | null;
  /** Cultivos activos, para asignarles tomas y sensores. */
  cultivations?: Cultivation[];
  showToast?: (msg: string) => void;
}

const USE_ICON: Record<DeviceUse, React.ElementType> = { luz: Lightbulb, ambiente: Thermometer, riego: Droplets };
const SECTION_FOR_USE: Record<DeviceUse, ShopSection> = { luz: 'enchufes', ambiente: 'sensores', riego: 'riego' };
const CARD = 'bg-white rounded-[28px] p-5 sm:p-6 border border-line shadow-2xs';
const ITEM = 'bg-surface rounded-3xl p-4 border border-line';

/** Lo que se dice arriba: cuántos equipos hay o por qué no se ve ninguno. */
function summaryText({ state, count, down }: DevicesSummary): string {
  if (state === 'loading') return 'Leyendo tus equipos…';
  if (state === 'error') return 'No se pudo ver cómo están tus equipos.';
  const apps = down.map((v) => VENDOR_APP[v]).join(' y ');
  const many = down.length > 1;
  if (count > 0) {
    const s = count === 1 ? '' : 's';
    return `Tenés ${count} equipo${s} conectado${s}. Asigná cada toma o sensor a un cultivo: la luz sigue su horario y el ambiente se mide solo.${down.length ? ` Los de ${apps} no se ven: ahora no ${many ? 'responden' : 'responde'}.` : ''}`;
  }
  if (down.length) return `${apps} ${many ? 'están conectados, pero ahora no responden' : 'está conectado, pero ahora no responde'}. Abajo dice por qué y qué hacer.`;
  if (state === 'ready') return 'Ya conectaste una marca, pero todavía no aparece ningún equipo.';
  return 'Todavía no conectaste ningún equipo. Mientras tanto, la luz, el ambiente y el riego se cargan a mano en cada cultivo.';
}

/**
 * Equipos (traído de Órbita): los equipos conectados, cómo conectar uno nuevo por marca y, si todavía
 * no hay ninguno, qué comprar (primero la marca más fácil de conectar).
 * Todo va dentro de tarjetas blancas: sobre el fondo de color de la página los textos no se leen.
 */
export const DevicesView: React.FC<DevicesViewProps> = ({ focus = null, cultivations = [], showToast }) => {
  const [summary, setSummary] = useState<DevicesSummary>({ state: 'loading', count: 0, down: [] });
  // para qué sirven y qué comprar: solo si se sabe que no hay ninguno (no mientras se leen ni si la marca no responde)
  const noDevices = summary.state !== 'loading' && summary.state !== 'error' && !summary.count && !summary.down.length;
  const [section, setSection] = useState<ShopSection | 'todo'>(focus ? SECTION_FOR_USE[focus] : 'todo');
  const shown = useRef<DeviceUse | null>(null);

  useEffect(() => {
    if (focus) setSection(SECTION_FOR_USE[focus]);
  }, [focus]);
  // se va a lo que se vino a ver cuando ya cargó lo de arriba; si una marca no responde, eso (que está arriba) es lo primero
  const loading = summary.state === 'loading';
  const isDown = summary.down.length > 0;
  useEffect(() => {
    if (!focus || loading || shown.current === focus) return;
    shown.current = focus;
    if (isDown) return;
    const el = document.getElementById(`device-use-${focus}`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focus, loading, isDown]);

  const items = SHOP_ITEMS.filter((i) => section === 'todo' || i.section === section);

  return (
    <div id="devices-view" className="space-y-5 max-w-3xl mx-auto">
      <section id="devices-mine" className={`${CARD} space-y-3`}>
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-icon-bg text-brand">
            <Plug className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-ink">Equipos</h1>
            <p className="text-xs text-ink-muted">Enchufes, sensores y riego conectados a tus cultivos.</p>
          </div>
        </div>
        <p id="devices-summary" className="text-sm text-ink">
          {summaryText(summary)}
        </p>
      </section>

      {/* Arriba, conectar una marca o sumar otro equipo; abajo, Tus equipos (y desconectar cada marca) */}
      <SmartLifePanel cultivations={cultivations} showToast={showToast} onDevicesChange={setSummary} />

      {/* Con equipos conectados ya se sabe para qué sirven: queda plegado */}
      <section id="devices-uses" className={CARD}>
        <details className="group" open={noDevices || !!focus}>
          <summary className="min-h-11 flex items-center justify-between gap-2 text-sm font-bold text-ink cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            Qué hace cada equipo en tu cultivo
            <ChevronDown className="w-4 h-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid grid-cols-1 gap-3 pt-2">
            {DEVICE_USES.map((u) => {
              const Icon = USE_ICON[u.id];
              const on = focus === u.id;
              return (
                <div key={u.id} id={`device-use-${u.id}`} className={`${ITEM} flex gap-3 ${on ? 'border-brand ring-2 ring-brand/20' : ''}`}>
                  <div className="p-2 rounded-xl bg-icon-bg text-brand h-fit">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-ink">{u.title}</p>
                    <p className="text-xs text-ink-muted mt-0.5">{u.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      </section>

      {noDevices && (
        <section id="devices-shop" className={`${CARD} space-y-3`}>
          <div>
            <h2 className="text-sm font-bold text-ink">Qué comprar</h2>
            <p className="text-xs text-ink-muted mt-1">Si todavía no tenés equipos, estos sirven para una carpa. Primero, los más fáciles de conectar con Cultiveta.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de equipo">
            {(['todo', 'enchufes', 'sensores', 'riego'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={section === s}
                onClick={() => setSection(s)}
                className={`min-h-9 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  section === s ? 'bg-brand-deep text-white border-brand-deep' : 'bg-white text-ink border-line hover:bg-track'
                }`}
              >
                {s === 'todo' ? 'Todos' : SHOP_SECTIONS[s]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((i) => (
              <article key={i.id} className={`shop-item ${ITEM} flex flex-col gap-2`}>
                {i.recommended && (
                  <span className="self-start text-[11px] font-black tracking-wider uppercase bg-ok-bg border border-ok-line text-ok-ink px-1.5 py-0.5 rounded-md">
                    Ideal para empezar
                  </span>
                )}
                <div>
                  <p className="text-sm font-bold text-ink">{i.name}</p>
                  <p className="text-xs text-ink-subtle">
                    {i.brand} · {i.install}
                  </p>
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-xs text-ink-muted">{i.why}</p>
                  <p className="shop-connect text-xs font-semibold text-ink">{BRAND_CONNECT[i.brand]}</p>
                </div>
                {i.ars && (
                  <p className="text-xs font-bold text-ink">
                    {formatArs(i.ars[0])} – {formatArs(i.ars[1])} <span className="font-medium text-ink-subtle">(orientativo)</span>
                  </p>
                )}
                <a
                  href={mercadoLibreUrl(i.query)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cultiveta-btn-secondary text-xs justify-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buscar en Mercado Libre</span>
                </a>
              </article>
            ))}
          </div>
          <p className="text-xs text-ink-subtle">Precios orientativos. Cultiveta no vende estos equipos ni cobra por los enlaces.</p>
        </section>
      )}
    </div>
  );
};

export default DevicesView;
