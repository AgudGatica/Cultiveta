import React, { useEffect, useRef, useState } from 'react';
import { dec, parseDecimal } from '../../utils/formatNumber';

interface DecimalInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max' | 'step'> {
  value: number | '' | undefined;
  onValue: (value: number | '') => void;
  min?: number;
  max?: number;
  /** Por qué no sirve lo que se escribió (en vez del aviso de min y max). */
  problem?: string | null;
}

const show = (value: number | '') => dec(value, 4).replace('—', '');

/**
 * Un número con decimales, con coma o con punto. Es de texto a propósito: type="number" se come la coma en muchos
 * celulares (1,4 quedaba en 14). Lo que se escribe queda tal cual; el formulario recibe el número.
 */
export const DecimalInput: React.FC<DecimalInputProps> = ({ value = '', onValue, min, max, problem, onBlur, ...rest }) => {
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState({ text: show(value), value, typing: false });
  // Lo que cambia por escribir deja el texto como está; lo que cambia de afuera («Sin medir», una receta) lo reemplaza
  if (draft.typing) setDraft({ ...draft, value, typing: false });
  else if (!Object.is(draft.value, value)) setDraft({ text: show(value), value, typing: false });

  const low = min !== undefined && value !== '' && value < min;
  const high = max !== undefined && value !== '' && value > max;
  const range = min === undefined ? `Tiene que ser ${dec(max)} o menos.` : max === undefined ? `Tiene que ser ${dec(min)} o más.` : `Tiene que estar entre ${dec(min)} y ${dec(max)}.`;
  const wrong = problem || (low || high ? range : draft.text && parseDecimal(draft.text) === '' ? 'Escribí un número, por ejemplo 1,4.' : '');
  useEffect(() => ref.current?.setCustomValidity(wrong), [wrong]);

  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...rest}
      ref={ref}
      type="text"
      aria-invalid={wrong ? true : undefined}
      value={draft.text}
      onChange={(e) => {
        const text = e.target.value.replace(min !== undefined && min >= 0 ? /[^\d.,]/g : /[^\d.,-]/g, '');
        setDraft({ text, value, typing: true });
        onValue(parseDecimal(text));
      }}
      onBlur={(e) => {
        // lo que quedó a medias («1,») se completa con lo que se guardó
        if (/[.,]$/.test(draft.text) || parseDecimal(draft.text) !== value) setDraft({ text: show(value), value, typing: false });
        onBlur?.(e);
      }}
    />
  );
};
