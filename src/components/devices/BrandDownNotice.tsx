import React from 'react';
import { ExternalLink, RefreshCw, WifiOff } from 'lucide-react';
import type { DeviceBindingState, DeviceVendor } from '../../services/devicesService';
import { CLIMATE_ROLES } from '../../utils/deviceRules';
import { TUYA_PLATFORM_URL, TUYA_RENEW_HELP_URL, VENDOR_APP, isTuyaExpired, pendingText, whileDown } from '../../utils/deviceProblems';
import { agoText, dayTimeText } from '../../utils/timeText';

interface BrandDownNoticeProps {
  vendor: DeviceVendor;
  /** Por qué no responde (el error, ya en castellano). */
  reason?: string | null;
  /** La última vez que se pudo leer algún equipo de esa marca. */
  since?: number | null;
  /** Lo que tiene asignado de esa marca. */
  bindings: DeviceBindingState[];
  busy?: boolean;
  onRetry: () => void;
  now?: number;
}

const roleName = (b: DeviceBindingState): string =>
  b.role === 'light'
    ? 'Luz'
    : b.role === 'pump'
      ? 'Bomba de riego'
      : b.role === 'climate'
        ? (b.climateRole && CLIMATE_ROLES[b.climateRole]?.label) || 'Equipo'
        : b.role === 'sensor_soil'
          ? 'Sonda de sustrato'
          : 'Sensor de ambiente';

/**
 * Una marca conectada que dejó de responder: desde cuándo, por qué, qué sigue haciendo cada equipo solo y cómo
 * se arregla (con la prueba de IoT Core de Tuya vencida, los pasos para renovarla).
 */
export const BrandDownNotice: React.FC<BrandDownNoticeProps> = ({ vendor, reason = null, since = null, bindings, busy = false, onRetry, now = Date.now() }) => {
  const app = VENDOR_APP[vendor];
  const why = (reason || '').replace(new RegExp(`^${app}: `), '');
  const expired = vendor === 'tuya' && isTuyaExpired(why);
  return (
    <section id={`device-down-${vendor}`} role="status" className="bg-white rounded-[28px] p-5 sm:p-6 border-2 border-coral shadow-2xs space-y-3">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-2xl bg-coral/15 text-error shrink-0">
          <WifiOff className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-ink">{app} no responde</h2>
          <p className="device-down-since text-sm text-ink">
            {since ? `Cultiveta no puede ver ni manejar esos equipos desde ${dayTimeText(since, now)} (${agoText(since, now)}).` : 'Cultiveta no puede ver ni manejar esos equipos.'}
          </p>
        </div>
      </div>

      {why && <p className="device-down-why text-xs font-bold text-error">{why}</p>}

      {expired && (
        <div className="device-down-steps rounded-2xl bg-surface border border-line p-3 space-y-2">
          <p className="text-xs font-bold text-ink">Cómo renovarlo (gratis)</p>
          <ol className="list-decimal pl-5 space-y-1 text-xs text-ink-muted">
            <li>
              Entrá a{' '}
              <a className="text-brand font-bold" href={TUYA_PLATFORM_URL} target="_blank" rel="noopener noreferrer">
                iot.tuya.com
              </a>{' '}
              con la cuenta que creaste para conectar Smart Life.
            </li>
            <li>
              Andá a <b>Cloud → Cloud Services → IoT Core → View Details</b>.
            </li>
            <li>
              Tocá <b>Extend Trial Period</b>, elegí <b>6 Months</b> y mandá el pedido.
            </li>
          </ol>
          <p className="text-xs text-ink-muted">Tuya lo revisa en uno o dos días hábiles. Cuando lo aprueba, Cultiveta vuelve a leer tus equipos sola: no hace falta conectar nada de nuevo.</p>
          <a className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-brand" href={TUYA_RENEW_HELP_URL} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            Ayuda de Tuya (en inglés)
          </a>
        </div>
      )}

      {bindings.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-ink">Mientras tanto</p>
          <ul className="space-y-1.5">
            {bindings.map((b) => (
              <li key={b.id} className="device-down-item rounded-2xl bg-surface border border-line px-3 py-2 text-xs text-ink-muted">
                <b className="text-ink">
                  {roleName(b)} de {b.cultivationName}
                </b>
                <span className="block">{whileDown(b, now)}</span>
                {pendingText(b) && <span className="device-down-pending block font-bold text-error">{pendingText(b)}</span>}
              </li>
            ))}
          </ul>
          {bindings.some((b) => b.role === 'light' || b.role === 'climate') && <p className="text-xs text-ink-muted">Para cambiar algo ahora, usá la app {app}.</p>}
        </div>
      )}

      <button type="button" id={`${vendor}-retry`} disabled={busy} onClick={onRetry} className="cultiveta-btn-primary text-xs disabled:opacity-50">
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>{busy ? 'Probando…' : 'Volver a probar'}</span>
      </button>
    </section>
  );
};

export default BrandDownNotice;
