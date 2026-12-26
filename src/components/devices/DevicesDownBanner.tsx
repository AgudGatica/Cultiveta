import React from 'react';
import { WifiOff } from 'lucide-react';
import { downBrands, useDevicesOverview } from '../../services/devicesService';
import { VENDOR_APP } from '../../utils/deviceProblems';
import { agoText } from '../../utils/timeText';

interface DevicesDownBannerProps {
  /** Lleva a Equipos, donde dice por qué y cómo se arregla. */
  onOpenDevices?: () => void;
  now?: number;
}

/** En el inicio: una marca de equipos asignados dejó de responder (si no, un corte puede pasar semanas sin que se note). */
export const DevicesDownBanner: React.FC<DevicesDownBannerProps> = ({ onOpenDevices, now = Date.now() }) => {
  const down = downBrands(useDevicesOverview());
  if (!down.length) return null;
  return (
    <div id="home-devices-down" role="status" className="p-3.5 rounded-2xl bg-white border border-coral/40 text-ink text-xs flex items-center justify-between gap-3 shadow-xs">
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 text-error shrink-0" aria-hidden="true" />
        <span>
          {down.map((d) => (
            <span key={d.vendor} className="block">
              <b>{VENDOR_APP[d.vendor]} no responde</b>
              {d.since ? ` (${agoText(d.since, now)})` : ''}: Cultiveta no puede ver ni manejar esos equipos.
              {d.bindings
                .filter((b) => b.role === 'light' && b.loaded?.pending)
                .map((b) => (
                  <b key={b.id} className="home-light-pending block text-error">
                    La luz de {b.cultivationName} sigue con el horario de antes.
                  </b>
                ))}
            </span>
          ))}
        </span>
      </div>
      {onOpenDevices && (
        <button type="button" onClick={onOpenDevices} className="min-h-11 px-3 rounded-xl bg-error hover:brightness-95 text-white font-bold cursor-pointer text-xs shrink-0">
          Ver qué hacer
        </button>
      )}
    </div>
  );
};

export default DevicesDownBanner;
