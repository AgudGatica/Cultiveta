/**
 * Las láminas que recibe la IA: cada cuadro lleva abajo el id del problema que muestra. Van las fotos más claras de cada uno
 * (dos o tres si el problema cambia mucho entre vegetativo y flora). Sin foto confiable, la IA se guía por la descripción.
 * [foto, rótulo] cuando el id no dice lo que hay que mirar en esa lámina.
 */
export const LAMINAS = [
  {
    titulo: 'CARENCIAS 1: nitrógeno, fósforo, potasio, calcio',
    fotos: ['nitrogeno-escala', 'nitrogeno-vege', 'nitrogeno-planta', 'fosforo-hoja', 'fosforo-escala', 'fosforo-vege', 'fosforo-planta', 'potasio-hoja', 'potasio-vege', 'potasio-vege2', 'potasio-planta', 'calcio-hoja', 'calcio-hoja2', 'calcio-vege', 'calcio-punta'],
  },
  {
    titulo: 'CARENCIAS 2: magnesio, azufre, hierro, manganeso, boro, zinc, cobre',
    fotos: ['magnesio-escala', 'magnesio-vege', 'magnesio-punta', 'magnesio-planta', 'azufre-escala', 'azufre-punta', 'azufre-vege', 'hierro-vege', 'hierro-hoja', 'manganeso-hoja', 'manganeso-vege', 'boro-punta', 'boro-avanzada', 'zinc-hoja', 'cobre-punta'],
  },
  {
    titulo: 'EXCESOS, AGUA Y RAÍZ',
    fotos: ['exceso-n-hojas', 'exceso-n-planta2', 'amonio-punta', 'exceso-mn-inicio', 'exceso-mn-hoja', 'exceso-boro-hoja', 'sequia-planta', 'raiz-planta', 'raiz-raices', 'raiz-tallo', 'raiz-marchita', 'raiz-base', 'mal-plantula-caida', 'mal-plantula-bandeja', 'mal-plantula-base'],
  },
  {
    titulo: 'HONGOS, BACTERIAS Y VIRUS',
    fotos: ['oidio-hoja', 'oidio-inicio', 'oidio-cogollo', 'oidio-punta', 'botrytis-cogollo', 'botrytis-adentro', 'botrytis-avanzada', 'botrytis-hoja', 'fusarium-cogollo', 'mancha-hoja', 'mancha-hoja2', 'viroide-planta', 'viroide-cogollo', 'virus-hojas', 'virus-hojas2'],
  },
  {
    titulo: 'BICHOS',
    fotos: ['aranuela-dano', 'aranuela-bicho', 'acaro-bronceado-punta', 'acaro-bronceado-bicho', 'acaro-blanco-bicho', 'pulgon-tallo', 'pulgon-bicho', 'mosca-grupo', 'trips-dano', 'trips-bicho', 'minador-hoja', 'mosquita-trampa', 'oruga-planta', 'cochinilla-grupo', 'hormiga-corte'],
  },
  {
    titulo: 'SANA Y COSAS NORMALES',
    fotos: ['sana-planta', 'sana-vege', 'sana-hoja', 'sana-plantula', 'sana-joven', 'vejez-planta', 'vejez-punta', 'violeta-cogollo', 'violeta-cogollo2', 'variegada-hoja', 'variegada-hojas'],
  },
  // siempre la última: es la única que viaja cuando preguntan si es macho o hembra
  {
    titulo: 'FLORES: MACHO, HEMBRA Y HERMAFRODITA',
    fotos: ['macho-nudo', 'macho-bolita', 'macho-flores', 'macho-abierta', ['semillas-cogollo', 'semillas (es hembra)'], ['semillas-cascara', 'semillas (es hembra)'], 'hembra-nudo', 'hembra-pelos', ['verde-cogollo', 'hembra en flor'], 'herma-cogollo', 'herma-cerca'],
  },
];
