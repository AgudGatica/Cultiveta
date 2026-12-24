/** Pasos que se repiten en varios problemas. */
import type { ProblemStep } from './types';

export const PH_STEPS: ProblemStep[] = [
  { title: 'Llevá el pH del agua a 6,5', detail: 'Medí el agua ya preparada, con el fertilizante puesto. En tierra va entre 6,2 y 6,8.', only: ['tierra'] },
  { title: 'Llevá el pH del agua a 6,0', detail: 'Medí el agua ya preparada, con el fertilizante puesto. En coco o turba va entre 5,8 y 6,2.', only: ['sustrato'] },
  { title: 'Llevá el pH del tanque a 5,8', detail: 'Medilo todos los días hasta que se quede quieto. Va entre 5,6 y 6,0.', only: ['hidro'] },
];

export const MICROS_STEPS: ProblemStep[] = [
  { title: 'Usá un fertilizante completo', detail: 'Uno que en la etiqueta diga micronutrientes quelatados, con la dosis que indica.', only: ['tierra', 'sustrato', 'hidro'] },
  { title: 'Sumá humus y algas', detail: 'Dos centímetros de humus de lombriz arriba y un riego con extracto de algas: traen micronutrientes de a poco.', only: ['living_soil'] },
];

export const FLUSH_STEPS: ProblemStep[] = [
  { title: 'Lavá la maceta', detail: 'Pasale despacio una o dos veces su volumen en agua a buen pH y dejá que escurra todo.', only: ['tierra', 'sustrato'] },
  { title: 'Cambiá la solución del tanque', detail: 'Vaciá, enjuagá y prepará de nuevo con media dosis.', only: ['hidro'] },
];

export const DRY_STEP: ProblemStep = {
  title: 'Dejá secar antes de volver a regar',
  detail: 'Regá cuando los primeros 3 cm estén secos y la maceta se sienta liviana al levantarla.',
  only: ['tierra', 'living_soil', 'sustrato'],
};

/** Lo que se puede rociar y lo que no, para los bichos. */
export const SOAP_STEP: ProblemStep = {
  title: 'Rociá jabón potásico por abajo',
  detail: 'Con la dosis del envase (suele ser 10 a 20 g por litro), la luz apagada y mojando bien el envés. Repetí a los 5 días: no mata los huevos.',
};
