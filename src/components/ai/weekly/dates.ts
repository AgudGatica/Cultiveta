import type { WeekRange } from '../../../utils/weeklyRecap';
import { dayName } from '../../../utils/weeklyRecapCards';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const day = (date: string) => Number(date.slice(8, 10));
const month = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1];

/** "13 al 19 de diciembre" (o "27 de diciembre al 2 de enero"). */
export const weekText = ({ from, to }: WeekRange): string =>
  month(from) === month(to) ? `${day(from)} al ${day(to)} de ${month(to)}` : `${day(from)} de ${month(from)} al ${day(to)} de ${month(to)}`;

/** "vie 18", o "vie 20 nov" si es de otro mes. */
export const shortDay = (date: string, near: string): string =>
  `${dayName(date).slice(0, 3)} ${day(date)}${date.slice(0, 7) === near.slice(0, 7) ? '' : ` ${month(date).slice(0, 3)}`}`;
