import React from 'react';
import { Moon } from 'lucide-react';
import type { Cultivation } from '../../../types';
import type { DeviceBindingState } from '../../../services/devicesService';
import { VENDOR_APP } from '../../../utils/deviceProblems';

/** "Critical", "Critical y Amnesia" o "Critical, Amnesia y 2 más". */
const namesOf = (crops: Array<Pick<Cultivation, 'name'>>): string => {
  const names = crops.map((c) => c.name);
  if (names.length > 3) return `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`;
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : names[0] || '';
};

interface LightOffNoteProps {
  /** Ambiente interior del cultivo (su luz es una sola para todas las plantas). */
  ambientName?: string | null;
  /** Las otras plantas de ese ambiente que siguen creciendo. */
  growing: Array<Pick<Cultivation, 'name'>>;
  /** ¿Se van a guardar las 0 horas en la luz? */
  applies: boolean;
  /** El enchufe de la luz (si tiene). */
  plug?: DeviceBindingState | null;
}

/** Qué pasa con la luz al pasar a una etapa de 0 horas (cosecha, secado, curado). */
export const LightOffNote: React.FC<LightOffNoteProps> = ({ ambientName, growing, applies, plug: device = null }) => {
  if (!applies && !growing.length) return null;
  const where = ambientName ? ` de ${ambientName}` : '';
  const app = VENDOR_APP[device?.vendor || 'tuya'];
  const plug = !device ? '' : device.stale ? ` Ojo: ${app} no responde y el enchufe sigue como estaba. Apagalo desde la app ${app}.` : ' Cultiveta deja el enchufe apagado.';
  return (
    <p id="stage-light-off-note" data-applies={applies ? 'true' : 'false'} className="text-xs font-bold text-warn-ink bg-white/70 border border-warn-line rounded-xl px-3 py-2 flex items-start gap-1.5">
      <Moon className="w-3.5 h-3.5 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
      <span>
        {!applies
          ? `En ${ambientName} siguen creciendo otras plantas (${namesOf(growing)}): la luz queda como está.`
          : growing.length
            ? `Con 0 horas, la luz${where} queda siempre apagada, también para las otras plantas (${namesOf(growing)}).${plug}`
            : `Con 0 horas, la luz${where} queda siempre apagada.${plug}`}
      </span>
    </p>
  );
};

export default LightOffNote;
