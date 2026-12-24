/**
 * Las fotos de referencia del diagnóstico. Cada una:
 *   id · p (problema de src/data/plantProblems/) · f (fuente) · a (archivo en originales/) · c (recorte en %: izquierda,
 *   arriba, derecha, abajo) · t (qué hay que mirar) · e (etapa) · g (qué tan avanzado) · v (qué se ve).
 * `tira`: varios recortes seguidos en una sola imagen (la misma planta semana a semana).
 * El primer recorte de cada problema es el más claro: es el que se compara con la foto de la persona.
 */
const L = 'llewellyn2023';
const C = 'cockson2019';
const G = 'plants-12-00422-g00';

// Figura S1 de Llewellyn 2023: una planta por fila (qué le faltaba) y una columna por semana de floración
const SEMANA = { 2: [7.95, 22.6], 3: [23.4, 38.05], 4: [38.95, 53.5], 5: [54.4, 68.9], 6: [69.85, 84.45], 7: [85.3, 99.8] };
const FILA = { n: 13.46, p: 24.54, k: 35.67, ca: 46.52, mg: 57.38, s: 68.22 };
const semanas = (fila, cuales) => cuales.map((s) => [SEMANA[s][0], FILA[fila] + 0.12, SEMANA[s][1], FILA[fila] + 9.1]);

export const FOTOS = [
  // ---------------------------------------------------------------- carencias
  { id: 'nitrogeno-escala', p: 'falta-nitrogeno', f: L, a: G + '2.jpg', c: [70, 12, 100, 52], t: 'La hoja entera pasa de verde a amarillo', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'nitrogeno-hoja', p: 'falta-nitrogeno', f: L, a: G + '2.jpg', c: [9.5, 14, 67, 52], t: 'Se aclara primero desde la punta', e: 'flora', g: 'inicio', v: 'hoja' },
  { id: 'nitrogeno-planta', p: 'falta-nitrogeno', f: L, a: G + '2.jpg', c: [57, 56.5, 90, 97], t: 'Empieza abajo y sube por la planta', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'nitrogeno-vege', p: 'falta-nitrogeno', f: C, a: 'p04-6.jpg', c: [6.2, 38.8, 30, 67.6], t: 'Hojas de abajo pálidas y amarillas', e: 'vege', g: 'media', v: 'planta' },
  { id: 'nitrogeno-vege2', p: 'falta-nitrogeno', f: C, a: 'p04-6.jpg', c: [6.2, 69.2, 27, 98.3], t: 'Las de abajo se secan y caen', e: 'vege', g: 'avanzada', v: 'planta' },
  { id: 'nitrogeno-semanas', p: 'falta-nitrogeno', f: L, a: 'S1.png', tira: semanas('n', [3, 4, 5, 7]), t: 'Semanas 3, 4, 5 y 7 de floración sin nitrógeno', e: 'flora', g: 'avanzada', v: 'tira', semanas: [3, 4, 5, 7] },

  { id: 'fosforo-hoja', p: 'falta-fosforo', f: L, a: G + '3.jpg', c: [2, 33.5, 51, 73], t: 'Puntitos amarillos que se vuelven manchas secas', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'fosforo-escala', p: 'falta-fosforo', f: L, a: G + '3.jpg', c: [52, 75.5, 100, 100], t: 'Hoja oscura con puntitos, después manchada', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'fosforo-vege', p: 'falta-fosforo', f: C, a: 'p04-6.jpg', c: [37.4, 38.8, 67.4, 67.8], t: 'Manchas verde oliva que se secan', e: 'vege', g: 'media', v: 'hoja' },
  { id: 'fosforo-vege2', p: 'falta-fosforo', f: C, a: 'p04-6.jpg', c: [37.5, 69.4, 67.4, 98.4], t: 'Bordes quemados en hojas viejas', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'fosforo-planta', p: 'falta-fosforo', f: L, a: G + '3.jpg', c: [57, 29.5, 97.5, 73], t: 'Hojas secas y retorcidas, cogollos chicos', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'fosforo-semanas', p: 'falta-fosforo', f: L, a: 'S1.png', tira: semanas('p', [4, 5, 6, 7]), t: 'Semanas 4 a 7 de floración sin fósforo', e: 'flora', g: 'avanzada', v: 'tira', semanas: [4, 5, 6, 7] },

  { id: 'potasio-vege', p: 'falta-potasio', f: C, a: 'p06-7.jpg', c: [68.9, 8.2, 98.7, 37], t: 'El borde se pone amarillo desde los dientes', e: 'vege', g: 'inicio', v: 'hoja' },
  { id: 'potasio-hoja', p: 'falta-potasio', f: L, a: G + '4.jpg', c: [30, 29.5, 97, 49], t: 'Bordes y venas chicas marrones', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'potasio-vege2', p: 'falta-potasio', f: C, a: 'p06-7.jpg', c: [68.9, 69.6, 98.7, 98.5], t: 'El amarillo entra desde el borde', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'potasio-planta', p: 'falta-potasio', f: L, a: G + '4.jpg', c: [0, 64, 100, 90], t: 'Puntas y bordes tostados en toda la planta', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'potasio-semanas', p: 'falta-potasio', f: L, a: 'S1.png', tira: semanas('k', [4, 5, 6, 7]), t: 'Semanas 4 a 7 de floración sin potasio', e: 'flora', g: 'avanzada', v: 'tira', semanas: [4, 5, 6, 7] },

  { id: 'calcio-hoja', p: 'falta-calcio', f: L, a: G + '5.jpg', c: [1, 9, 45.5, 36], t: 'Puntitos amarillos y marrones con la hoja verde', e: 'flora', g: 'inicio', v: 'hoja' },
  { id: 'calcio-hoja2', p: 'falta-calcio', f: L, a: G + '5.jpg', c: [0, 44, 38, 66], t: 'Los puntos se juntan cerca del borde', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'calcio-vege', p: 'falta-calcio', f: C, a: 'p04-6.jpg', c: [68.8, 38.8, 98.5, 67.8], t: 'Se mueren los brotes nuevos', e: 'vege', g: 'media', v: 'punta' },
  { id: 'calcio-vege2', p: 'falta-calcio', f: C, a: 'p04-6.jpg', c: [68.8, 8.4, 98.5, 37.2], t: 'Brote nuevo angosto y pálido en la base', e: 'vege', g: 'inicio', v: 'punta' },
  { id: 'calcio-punta', p: 'falta-calcio', f: L, a: G + '5.jpg', c: [2, 74, 55, 99], t: 'Bordes manchados y puntas dobladas', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'calcio-semanas', p: 'falta-calcio', f: L, a: 'S1.png', tira: semanas('ca', [4, 5, 6, 7]), t: 'Semanas 4 a 7 de floración sin calcio', e: 'flora', g: 'avanzada', v: 'tira', semanas: [4, 5, 6, 7] },

  { id: 'magnesio-escala', p: 'falta-magnesio', f: L, a: G + '6.jpg', c: [47, 37, 100, 58], t: 'Amarillo entre las venas, que siguen verdes', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'magnesio-vege', p: 'falta-magnesio', f: C, a: 'p06-7.jpg', c: [37.6, 38.9, 67.7, 67.9], t: 'Venas verdes marcadas, fondo claro', e: 'vege', g: 'inicio', v: 'hoja' },
  { id: 'magnesio-punta', p: 'falta-magnesio', f: L, a: G + '6.jpg', c: [4, 66, 48.5, 99.5], t: 'Llega a las hojas que rodean el cogollo', e: 'flora', g: 'media', v: 'punta' },
  { id: 'magnesio-vege2', p: 'falta-magnesio', f: C, a: 'p06-7.jpg', c: [37.6, 69.6, 67.7, 98.5], t: 'Amarilla y con manchas marrones', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'magnesio-planta', p: 'falta-magnesio', f: L, a: G + '6.jpg', c: [56, 60.5, 90, 94], t: 'Toda la planta amarilla', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'magnesio-semanas', p: 'falta-magnesio', f: L, a: 'S1.png', tira: semanas('mg', [4, 5, 6, 7]), t: 'Semanas 4 a 7 de floración sin magnesio', e: 'flora', g: 'avanzada', v: 'tira', semanas: [4, 5, 6, 7] },

  { id: 'azufre-escala', p: 'falta-azufre', f: L, a: G + '7.jpg', c: [50, 31.2, 100, 44.5], t: 'Amarillea desde la base de los folíolos', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'azufre-punta', p: 'falta-azufre', f: L, a: G + '7.jpg', c: [2, 6, 48.5, 25.7], t: 'Las hojas de arriba, más claras', e: 'flora', g: 'inicio', v: 'punta' },
  { id: 'azufre-vege', p: 'falta-azufre', f: C, a: 'p06-7.jpg', c: [6.3, 69.6, 36.2, 98.5], t: 'Brotes nuevos pálidos en toda la planta', e: 'vege', g: 'avanzada', v: 'planta' },
  { id: 'azufre-planta', p: 'falta-azufre', f: L, a: G + '7.jpg', c: [0, 52, 100, 99.5], t: 'Amarillo por toda la planta', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'azufre-semanas', p: 'falta-azufre', f: L, a: 'S1.png', tira: semanas('s', [4, 5, 6, 7]), t: 'Semanas 4 a 7 de floración sin azufre', e: 'flora', g: 'avanzada', v: 'tira', semanas: [4, 5, 6, 7] },

  { id: 'hierro-vege', p: 'falta-hierro', f: C, a: 'p10-10.jpg', c: [25, 69.4, 52.9, 98.4], t: 'Hojas nuevas amarillas con venas verdes', e: 'vege', g: 'avanzada', v: 'punta' },
  { id: 'hierro-hoja', p: 'falta-hierro', f: C, a: 'p10-10.jpg', c: [20, 38.9, 47, 67.5], t: 'Hoja nueva casi amarilla', e: 'vege', g: 'media', v: 'hoja' },
  { id: 'hierro-inicio', p: 'falta-hierro', f: C, a: 'p10-10.jpg', c: [9.2, 8.3, 52.8, 37], t: 'El centro se aclara desde la base', e: 'vege', g: 'inicio', v: 'punta' },

  { id: 'manganeso-hoja', p: 'falta-manganeso', f: C, a: 'p07-8.jpg', c: [8, 38.6, 36, 67.3], t: 'Red de venas verdes sobre amarillo', e: 'vege', g: 'media', v: 'hoja' },
  { id: 'manganeso-vege', p: 'falta-manganeso', f: C, a: 'p07-8.jpg', c: [6.1, 69.1, 36, 98.1], t: 'Aparecen puntitos tostados', e: 'vege', g: 'avanzada', v: 'hoja' },

  { id: 'boro-punta', p: 'falta-boro', f: C, a: 'p07-8.jpg', c: [40, 38.7, 66, 67.6], t: 'La punta nueva sale deforme', e: 'vege', g: 'media', v: 'punta' },
  { id: 'boro-avanzada', p: 'falta-boro', f: C, a: 'p07-8.jpg', c: [37.6, 69.2, 67.6, 98.3], t: 'Se seca la punta de crecimiento', e: 'vege', g: 'avanzada', v: 'punta' },

  { id: 'zinc-hoja', p: 'falta-zinc', f: C, a: 'p10-10.jpg', c: [66, 69.6, 98.7, 98.6], t: 'Bordes tostados e irregulares', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'zinc-media', p: 'falta-zinc', f: C, a: 'p10-10.jpg', c: [62, 38.8, 98.7, 67.8], t: 'El borde amarillea desde los dientes', e: 'vege', g: 'media', v: 'hoja' },

  { id: 'cobre-punta', p: 'falta-cobre', f: C, a: 'p07-8.jpg', c: [69, 8.3, 98.9, 37], t: 'Hojas nuevas angostas y pálidas en la base', e: 'vege', g: 'inicio', v: 'punta' },
  { id: 'cobre-avanzada', p: 'falta-cobre', f: C, a: 'p07-8.jpg', c: [69, 69.3, 98.9, 98.4], t: 'Hojas caídas y enroscadas', e: 'vege', g: 'avanzada', v: 'planta' },

  // ---------------------------------------------------------------- excesos
  { id: 'exceso-n-hojas', p: 'exceso-nitrogeno', f: 'saloner2020', a: 'g001.jpg', tira: [[40.6, 29.4, 59.4, 53.9], [80.6, 29.4, 99.4, 53.9]], t: 'Normal a la izquierda; con exceso, más chica y oscura', e: 'vege', g: 'media', v: 'hoja' },
  { id: 'exceso-n-planta', p: 'exceso-nitrogeno', f: 'anderson2021', a: 'g001.png', c: [66.2, 42.8, 82, 61.2], t: 'Hojas caídas, con el borde dañado', e: 'vege', g: 'avanzada', v: 'planta' },
  { id: 'exceso-n-planta2', p: 'exceso-fertilizante', f: 'anderson2021', a: 'g001.png', c: [84.6, 42.8, 99.2, 61.2], t: 'Bordes secos por exceso de fertilizante', e: 'vege', g: 'avanzada', v: 'planta' },
  { id: 'amonio-punta', p: 'exceso-amonio', f: 'saloner2022', a: 'fpls-13-830224-g002.jpg', c: [1, 9, 99, 98], t: 'Puntas nuevas enroscadas y quemadas', e: 'vege', g: 'avanzada', v: 'punta' },
  { id: 'exceso-mn-inicio', p: 'exceso-manganeso', f: C, a: 'p08-9.jpg', c: [9.1, 38.1, 52.6, 67.3], t: 'El borde se aclara y se seca', e: 'vege', g: 'media', v: 'hoja' },
  { id: 'exceso-mn-hoja', p: 'exceso-manganeso', f: C, a: 'p08-9.jpg', c: [9.1, 68.9, 52.6, 98.4], t: 'Borde muerto en hojas de abajo', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'exceso-boro-hoja', p: 'exceso-boro', f: C, a: 'p08-9.jpg', c: [66, 69.2, 96, 98.4], t: 'Bordes y espacios entre venas quemados', e: 'vege', g: 'avanzada', v: 'hoja' },
  { id: 'exceso-boro-media', p: 'exceso-boro', f: C, a: 'p08-9.jpg', c: [54.7, 38.2, 86, 67.6], t: 'Puntitos amarillos en cada diente', e: 'vege', g: 'media', v: 'hoja' },

  // ---------------------------------------------------------------- riego
  { id: 'sequia-planta', p: 'falta-riego', f: 'crispim2026', a: 'fpls-17-1930650-g004.webp', c: [69.5, 20.9, 89.5, 39.8], t: 'Todas las hojas flojas, colgando', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'sequia-larga', p: 'falta-riego', f: 'crispim2026', a: 'fpls-17-1930650-g004.webp', c: [74.5, 65.2, 92.5, 93], t: 'Si sigue, amarillean y se secan las de abajo', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'sequia-control', p: 'sana', f: 'crispim2026', a: 'fpls-17-1930650-g004.webp', c: [3.5, 52.5, 30.5, 91.5], t: 'La misma genética, bien regada', e: 'flora', g: 'inicio', v: 'planta' },

  // ---------------------------------------------------------------- hongos, bacterias y virus
  { id: 'oidio-hoja', p: 'oidio', f: 'punja2021', a: 'PS-77-3857-g004.jpg', c: [34, 49.8, 68, 70.3], t: 'Manchas de polvo blanco', e: 'cualquiera', g: 'avanzada', v: 'hoja' },
  { id: 'oidio-inicio', p: 'oidio', f: 'punja2019', a: 'fpls-10-01120-g007.jpg', c: [50.3, 0.2, 99.8, 20.2], t: 'Arranca como harina salpicada', e: 'cualquiera', g: 'media', v: 'hoja' },
  { id: 'oidio-cogollo', p: 'oidio', f: 'punja2024', a: 'plants-13-00786-g014.jpg', c: [1, 53.8, 40.8, 95], t: 'También cubre el cogollo', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'oidio-punta', p: 'oidio', f: 'punja2019', a: 'fpls-10-01120-g007.jpg', c: [58, 24.8, 99.8, 50], t: 'Blanquea las hojas de la punta', e: 'flora', g: 'media', v: 'punta' },

  { id: 'botrytis-cogollo', p: 'botrytis', f: 'punja2019', a: 'fpls-10-01120-g004.jpg', c: [35.2, 0.4, 67, 23], t: 'Hojitas del cogollo secas y marrones', e: 'flora', g: 'media', v: 'cogollo' },
  { id: 'botrytis-adentro', p: 'botrytis', f: 'punja2021', a: 'PS-77-3857-g004.jpg', c: [33.9, 75.4, 67.2, 94.8], t: 'Por dentro, podrido y con pelusa gris', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'botrytis-avanzada', p: 'botrytis', f: 'punja2024', a: 'plants-13-00786-g014.jpg', c: [42.4, 53.8, 72.4, 95], t: 'El cogollo se deshace', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'botrytis-hoja', p: 'botrytis', f: 'punja2019', a: 'fpls-10-01120-g004.jpg', c: [8.4, 75.7, 49.6, 99.6], t: 'La hoja se quema desde la punta', e: 'flora', g: 'media', v: 'hoja' },
  { id: 'fusarium-cogollo', p: 'botrytis', f: 'punja2025f', a: 'jof-11-00528-g001.jpg', c: [50, 1.2, 99.3, 37], t: 'Otro moho (fusarium): pelusa blanca y rosada', e: 'flora', g: 'media', v: 'cogollo' },

  { id: 'raiz-planta', p: 'raiz-podrida', f: 'punja2024', a: 'plants-13-00786-g013.jpg', c: [1, 66.8, 52.8, 96.8], t: 'Sana a la izquierda, enferma a la derecha', e: 'vege', g: 'media', v: 'planta' },
  { id: 'raiz-raices', p: 'raiz-podrida', f: 'punja2024', a: 'plants-13-00786-g004.jpg', c: [34.2, 37, 63.6, 63.8], t: 'Raíces claras (sanas) y marrones (podridas)', e: 'cualquiera', g: 'avanzada', v: 'raiz' },
  { id: 'raiz-tallo', p: 'raiz-podrida', f: 'punja2024', a: 'plants-13-00786-g013.jpg', c: [54.2, 31.8, 98.9, 62.8], t: 'El tallo por dentro: verde sano, marrón enfermo', e: 'cualquiera', g: 'avanzada', v: 'tallo' },
  { id: 'raiz-marchita', p: 'raiz-podrida', f: 'punja2024', a: 'plants-13-00786-g014.jpg', c: [1, 1.4, 51.4, 47.6], t: 'Amarillea y se seca toda junta', e: 'flora', g: 'avanzada', v: 'planta' },
  { id: 'raiz-base', p: 'raiz-podrida', f: 'punja2021', a: 'PS-77-3857-g004.jpg', c: [40.5, 25.4, 67.9, 48.8], t: 'La base del tallo y las raíces, marrones', e: 'cualquiera', g: 'avanzada', v: 'raiz' },

  { id: 'mal-plantula-caida', p: 'mal-de-plantula', f: 'punja2024', a: 'plants-13-00786-g009.jpg', c: [51.2, 28.7, 99.2, 46.6], t: 'El tallito se afina, se dobla y cae', e: 'plantula', g: 'avanzada', v: 'planta' },
  { id: 'mal-plantula-bandeja', p: 'mal-de-plantula', f: 'punja2024', a: 'plants-13-00786-g009.jpg', c: [51.2, 1, 99.2, 25], t: 'Se caen varias juntas en la bandeja', e: 'plantula', g: 'avanzada', v: 'planta' },
  { id: 'mal-plantula-base', p: 'mal-de-plantula', f: 'punja2024', a: 'plants-13-00786-g009.jpg', c: [1, 50.2, 49.4, 67], t: 'El daño está al ras del sustrato', e: 'plantula', g: 'media', v: 'tallo' },

  { id: 'mancha-hoja', p: 'mancha-foliar', f: 'punja2024', a: 'plants-13-00786-g008.jpg', c: [0.9, 49.4, 25.3, 94.2], t: 'Manchas redondas con anillo y halo amarillo', e: 'cualquiera', g: 'media', v: 'hoja' },
  { id: 'mancha-hoja2', p: 'mancha-foliar', f: 'punja2024', a: 'plants-13-00786-g008.jpg', c: [27, 49.4, 53.1, 94.2], t: 'Las manchas crecen y se juntan', e: 'cualquiera', g: 'avanzada', v: 'hoja' },

  { id: 'viroide-planta', p: 'viroide', f: 'punja2023', a: 'ijms-25-00014-g008.jpg', c: [1.2, 6, 51.5, 89], t: 'Con viroide a la izquierda, sana a la derecha', e: 'vege', g: 'media', v: 'planta' },
  { id: 'viroide-cogollo', p: 'viroide', f: 'punja2024', a: 'plants-13-00786-g005.jpg', c: [1, 75.7, 34, 97.2], t: 'Cogollos chicos y flojos (izquierda)', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'viroide-entera', p: 'viroide', f: 'adkar2023', a: 'viruses-15-00681-g002.jpg', c: [70.3, 4, 98.8, 91], t: 'Hojas chicas y tallos finos', e: 'vege', g: 'media', v: 'planta' },

  { id: 'virus-hojas', p: 'virus', f: 'hadad2019', a: 'viruses-11-00802-g001.jpg', c: [1, 3, 36.4, 45], t: 'Amarillas entre venas y quebradizas', e: 'flora', g: 'avanzada', v: 'hoja' },
  { id: 'virus-hojas2', p: 'virus', f: 'hadad2019', a: 'viruses-11-00802-g001.jpg', c: [20, 55.5, 54.4, 95], t: 'Verde y amarillo mezclados, hoja deforme', e: 'flora', g: 'media', v: 'hoja' },

  // ---------------------------------------------------------------- bichos
  { id: 'aranuela-dano', p: 'aranuela', f: 'rikva', a: 'aranuela.jpg', dir: 'commons', c: [8, 0, 100, 100], t: 'Puntitos claros en la hoja y telita fina', e: 'cualquiera', g: 'media', v: 'hoja' },
  { id: 'aranuela-bicho', p: 'aranuela', f: 'bowieArana', a: 'aranuela-08.jpg', dir: 'inaturalist', c: [0, 0, 100, 100], t: 'Con lupa: dos manchas oscuras en el cuerpo', e: 'cualquiera', g: 'media', v: 'bicho' },
  { id: 'aranuela-hoja', p: 'aranuela', f: 'robeson', a: 'aranuela-18.jpg', dir: 'inaturalist', c: [25, 0, 100, 100], t: 'Hoja picada, casi blanca (otra planta)', e: 'cualquiera', g: 'avanzada', v: 'hoja' },

  { id: 'acaro-bronceado-punta', p: 'acaro-bronceado', f: 'cranshaw', a: '5574606.jpg', dir: 'cranshaw', c: [0, 0, 100, 93.5], t: 'Bordes doblados hacia arriba, verde apagado', e: 'cualquiera', g: 'media', v: 'punta' },
  { id: 'acaro-bronceado-bicho', p: 'acaro-bronceado', f: 'cranshaw', a: '5574608.jpg', dir: 'cranshaw', c: [0, 0, 100, 93.5], t: 'Con mucha lupa: gusanitos claros', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'acaro-blanco-bicho', p: 'acaro-blanco', f: 'acaroBlanco', a: 'v194318267-0.jpg', dir: 'inaturalist', c: [20, 5, 80, 65], t: 'Con mucha lupa: óvalos transparentes (otra planta)', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'pulgon-tallo', p: 'pulgones', f: 'lopez2025', a: 'plants-14-00931-g002.jpg', c: [9.5, 2, 49.4, 61], t: 'En fila sobre el tallo', e: 'cualquiera', g: 'media', v: 'tallo' },
  { id: 'pulgon-tallo2', p: 'pulgones', f: 'lopez2025', a: 'plants-14-00931-g002.jpg', c: [59, 2, 98.8, 61], t: 'Se amontonan en tallos y pecíolos', e: 'cualquiera', g: 'avanzada', v: 'tallo' },
  { id: 'pulgon-bicho', p: 'pulgones', f: 'lopez2025', a: 'plants-14-00931-g002.jpg', c: [9, 63.4, 41.3, 98.6], t: 'De cerca: cuerpo de pera y patas largas', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'mosca-grupo', p: 'mosca-blanca', f: 'bowieMosca', a: 'mosca-01.jpg', dir: 'inaturalist', c: [0, 0, 100, 100], t: 'Grupos de alitas blancas abajo de la hoja', e: 'cualquiera', g: 'avanzada', v: 'bicho' },
  { id: 'mosca-una', p: 'mosca-blanca', f: 'richmanMosca', a: 'mosca-07.jpg', dir: 'inaturalist', c: [5, 15, 95, 82], t: 'De cerca: mide 1 a 2 mm', e: 'cualquiera', g: 'inicio', v: 'bicho' },

  { id: 'trips-dano', p: 'trips', f: 'tripsTabaci', a: 'v44721095-0.jpg', dir: 'inaturalist', c: [5, 22, 95, 96], t: 'Raspones plateados y el bicho finito (otra planta)', e: 'cualquiera', g: 'media', v: 'hoja' },
  { id: 'trips-bicho', p: 'trips', f: 'tripsFlor', a: 'v10629194-6.jpg', dir: 'inaturalist', c: [12, 22, 88, 72], t: 'De cerca: 1 a 2 mm, alargado', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'minador-hoja', p: 'minador', f: 'phalan', a: 'minador-09.jpg', dir: 'inaturalist', c: [2, 2, 98, 80], t: 'Caminitos claros dentro de la hoja (otra planta)', e: 'cualquiera', g: 'media', v: 'hoja' },
  { id: 'minador-hoja2', p: 'minador', f: 'richmanMinador', a: 'minador-15.jpg', dir: 'inaturalist', c: [2, 5, 98, 98], t: 'El túnel se ensancha y se seca (otra planta)', e: 'cualquiera', g: 'avanzada', v: 'hoja' },

  { id: 'mosquita-trampa', p: 'mosquita-sustrato', f: 'balashov', a: 'sciaridae-12.jpg', dir: 'inaturalist', c: [5, 22, 100, 100], t: 'Mosquitas negras en una trampa amarilla', e: 'cualquiera', g: 'media', v: 'bicho' },
  { id: 'mosquita-cerca', p: 'mosquita-sustrato', f: 'carnifex', a: 'v9574197-0.jpg', dir: 'inaturalist', c: [5, 2, 95, 92], t: 'De cerca: patas y antenas largas', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'oruga-planta', p: 'orugas', f: 'falcon2022', a: 'insects-13-00519-g001a.jpg', c: [14, 12, 78, 72], t: 'Oruga comiendo la planta', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'cochinilla-grupo', p: 'cochinillas', f: 'carr', a: 'cochinilla-12.jpg', dir: 'inaturalist', c: [4, 2, 96, 98], t: 'Bichitos con pelusa blanca (otra planta)', e: 'cualquiera', g: 'media', v: 'bicho' },
  { id: 'cochinilla-cerca', p: 'cochinillas', f: 'andreasen', a: 'cochinilla-18.jpg', dir: 'inaturalist', c: [0, 5, 100, 95], t: 'De cerca: flecos y cola blanca', e: 'cualquiera', g: 'media', v: 'bicho' },

  { id: 'hormiga-hoja', p: 'hormigas', f: 'sinani', a: 'hormiga-16.jpg', dir: 'inaturalist', c: [0, 5, 100, 100], t: 'Cortadora: corta medialunas en el borde', e: 'cualquiera', g: 'media', v: 'bicho' },
  { id: 'hormiga-corte', p: 'hormigas', f: 'sinani', a: 'hormiga-20.jpg', dir: 'inaturalist', c: [10, 0, 95, 100], t: 'El borde queda cortado prolijo (otra planta)', e: 'cualquiera', g: 'media', v: 'hoja' },

  { id: 'caracol-bicho', p: 'caracoles', f: 'alin', a: 'caracol-05.jpg', dir: 'inaturalist', c: [15, 0, 95, 100], t: 'Salen de noche y dejan rastro de baba', e: 'cualquiera', g: 'media', v: 'bicho' },

  // ---------------------------------------------------------------- cosas normales y flores
  { id: 'sana-planta', p: 'sana', f: L, a: G + '1.jpg', c: [2, 3.2, 41, 48], t: 'Floración sana: verde parejo hasta abajo', e: 'flora', g: 'inicio', v: 'planta' },
  { id: 'sana-vege', p: 'sana', f: 'donnelly', a: 'cannabis-01.jpg', dir: 'inaturalist', c: [2, 5, 98, 88], t: 'Vegetativo sano: verde parejo, hojas abiertas', e: 'vege', g: 'inicio', v: 'planta' },
  { id: 'sana-hoja', p: 'sana', f: 'santoreHoja', a: 'cannabis-25.jpg', dir: 'inaturalist', c: [2, 2, 98, 88], t: 'Hoja sana: verde y sin manchas', e: 'vege', g: 'inicio', v: 'hoja' },
  { id: 'sana-plantula', p: 'sana', f: 'trav1085', a: 'plantula-siete.jpg', dir: 'commons', c: [5, 2, 95, 80], t: 'Plántula de una semana', e: 'plantula', g: 'inicio', v: 'planta' },
  { id: 'sana-joven', p: 'sana', f: 'basov', a: 'cannabis-32.jpg', dir: 'inaturalist', c: [2, 18, 98, 62], t: 'Planta joven sana, desde arriba', e: 'vege', g: 'inicio', v: 'planta' },

  { id: 'vejez-planta', p: 'envejecimiento', f: L, a: G + '1.jpg', c: [54, 57.5, 97, 96], t: 'Bien alimentada, semana 7: amarillean las viejas', e: 'flora', g: 'media', v: 'planta' },
  { id: 'vejez-punta', p: 'envejecimiento', f: L, a: 'S3.png', c: [81, 46, 98.6, 97], t: 'Hoja grande que se apaga al final', e: 'flora', g: 'media', v: 'planta' },

  { id: 'violeta-cogollo', p: 'violeta-natural', f: 'punja2020', a: 'fpls-11-00718-g001.jpg', c: [66.8, 52.9, 99.4, 71.8], t: 'Violeta por genética, en una planta sana', e: 'flora', g: 'inicio', v: 'cogollo' },
  { id: 'violeta-cogollo2', p: 'violeta-natural', f: 'punja2020', a: 'fpls-11-00718-g001.jpg', c: [33.4, 52.9, 66, 71.8], t: 'Las venas y hojitas toman color', e: 'flora', g: 'inicio', v: 'cogollo' },

  { id: 'variegada-hoja', p: 'variegada', f: 'punja2023', a: 'ijms-25-00014-g004b.jpg', c: [74.3, 50.6, 98.4, 92.8], t: 'Partes sin color, repartidas al azar', e: 'cualquiera', g: 'inicio', v: 'hoja' },
  { id: 'variegada-hojas', p: 'variegada', f: 'punja2023', a: 'ijms-25-00014-g004b.jpg', c: [1.4, 50.6, 49.8, 92.8], t: 'Mitad verde y mitad amarilla, con borde neto', e: 'cualquiera', g: 'inicio', v: 'hoja' },

  { id: 'herma-cogollo', p: 'hermafrodita', f: 'punja2020', a: 'fpls-11-00718-g003.jpg', c: [6, 0.6, 50, 27.6], t: '«Bananas» amarillas que salen del cogollo', e: 'flora', g: 'media', v: 'cogollo' },
  { id: 'herma-cerca', p: 'hermafrodita', f: 'punja2020', a: 'fpls-11-00718-g002.jpg', c: [60, 1, 99.4, 40], t: 'De cerca: bananas amarillas entre los pelos', e: 'flora', g: 'inicio', v: 'cogollo' },
  { id: 'semillas-cogollo', p: 'semillas', f: 'punja2020', a: 'fpls-11-00718-g009.jpg', c: [52, 0.4, 99.2, 25], t: 'Cogollo lleno de semillas', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'semillas-cascara', p: 'semillas', f: 'hacker2', a: 'hembra-43.jpg', dir: 'inaturalist', c: [20, 18, 82, 82], t: 'Cáscaras abiertas que ya soltaron la semilla', e: 'flora', g: 'avanzada', v: 'cogollo' },

  { id: 'macho-nudo', p: 'macho', f: 'duttaRoy', a: 'macho-37.jpg', dir: 'inaturalist', c: [4, 30, 94, 78], t: 'En el nudo: bolitas que cuelgan de un cabito', e: 'cualquiera', g: 'inicio', v: 'tallo' },
  { id: 'macho-flores', p: 'macho', f: 'berger', a: 'cannabis-15.jpg', dir: 'inaturalist', c: [2, 5, 100, 100], t: 'Bolitas en racimo que se abren', e: 'flora', g: 'media', v: 'cogollo' },
  { id: 'macho-bolita', p: 'macho', f: 'osipova', a: 'macho-27.jpg', dir: 'inaturalist', c: [15, 15, 98, 80], t: 'Bolitas colgando en el nudo, sin pelitos', e: 'cualquiera', g: 'inicio', v: 'tallo' },
  { id: 'macho-abierta', p: 'macho', f: 'hacker', a: 'macho-13.jpg', dir: 'inaturalist', c: [2, 4, 100, 100], t: 'Abierta: cinco pétalos y larga polen', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'hembra-nudo', p: 'hembra', f: 'swankysweden', a: 'hembra-nudo.jpg', dir: 'commons', c: [0, 26, 100, 68], t: 'Recién mostrando: pelitos finos en el nudo', e: 'cualquiera', g: 'inicio', v: 'tallo' },
  { id: 'hembra-pelos', p: 'hembra', f: 'santoreFlor', a: 'hembra-02.jpg', dir: 'inaturalist', c: [2, 22, 98, 92], t: 'Pelitos blancos que salen de a dos', e: 'cualquiera', g: 'inicio', v: 'tallo' },

  { id: 'madura-cogollo', p: 'cosecha', f: 'punja2020', a: 'fpls-11-00718-g001.jpg', c: [39, 77.2, 66.4, 99.4], t: 'La mayoría de los pelos, marrones y metidos', e: 'flora', g: 'avanzada', v: 'cogollo' },
  { id: 'verde-cogollo', p: 'cosecha', f: 'punja2020', a: 'fpls-11-00718-g001.jpg', c: [67, 28.3, 99.4, 47.8], t: 'Todavía no: pelos blancos y parados', e: 'flora', g: 'inicio', v: 'cogollo' },
];
