/**
 * Equipos inteligentes (traído de la app de referencia Órbita): las marcas que Cultiveta va a poder
 * conectar y la guía de "Qué comprar" para quien todavía no tiene ninguno.
 * Los precios son orientativos (Argentina, 2026) y los botones abren una búsqueda en Mercado Libre.
 */

export type DeviceBrandId = 'tuya' | 'ewelink' | 'shelly';

export interface DeviceBrand {
  id: DeviceBrandId;
  label: string;
  /** La app del fabricante donde se agregan los equipos. */
  app: string;
  description: string;
}

export const DEVICE_BRANDS: DeviceBrand[] = [
  {
    id: 'tuya',
    label: 'Smart Life / Tuya',
    app: 'Smart Life',
    description: 'Enchufes, zapatillas y sensores de la app Smart Life o Tuya Smart. Muchas marcas genéricas usan Smart Life por dentro.',
  },
  {
    id: 'ewelink',
    label: 'Sonoff / eWeLink',
    app: 'eWeLink',
    description: 'Relés, enchufes y sensores Sonoff (TH, SNZB-02) de la app eWeLink.',
  },
  {
    id: 'shelly',
    label: 'Shelly',
    app: 'Shelly',
    description: 'Enchufes, relés y sensores Shelly, conectados por la nube de Shelly.',
  },
];

/** Para qué sirve cada tipo de equipo dentro de un cultivo. */
export type DeviceUse = 'luz' | 'ambiente' | 'riego';

export const DEVICE_USES: Array<{ id: DeviceUse; title: string; text: string }> = [
  {
    id: 'luz',
    title: 'Enchufe para la luz',
    text: 'La luz se prende y se apaga sola con el horario del cultivo, y ves si está prendida y cuánto falta para el próximo cambio. Con enchufe se pueden usar los superciclos.',
  },
  {
    id: 'ambiente',
    title: 'Sensor de temperatura y humedad',
    text: 'El ambiente se mide solo, todo el día, sin cargarlo a mano. Puede prender el extractor o el humidificador según lo que mide.',
  },
  {
    id: 'riego',
    title: 'Bomba de riego o sonda de sustrato',
    text: 'Riega los segundos que elijas y se apaga sola. Con la sonda ves cuánta agua tiene la maceta y puede regar cuando se seca.',
  },
];

export type ShopSection = 'enchufes' | 'sensores' | 'riego';

export type ShopBrand = 'Sonoff' | 'Shelly' | 'Smart Life';

/** Qué tiene que hacer la persona para conectar cada marca con Cultiveta, de la más fácil a la más difícil. */
export const BRAND_CONNECT: Record<ShopBrand, string> = {
  Sonoff: 'Se conecta iniciando sesión en eWeLink.',
  Shelly: 'Se conecta copiando dos datos de la app Shelly.',
  'Smart Life': 'Conectarlo lleva un paso técnico en la web de Tuya.',
};

export interface ShopItem {
  id: string;
  section: ShopSection;
  brand: ShopBrand;
  name: string;
  why: string;
  /** Búsqueda en Mercado Libre. */
  query: string;
  /** Precio orientativo en pesos [desde, hasta]. Sin dato, no se muestra ninguno. */
  ars?: [number, number];
  install: 'Enchufar y usar' | 'Cableado básico' | 'Necesita un puente';
  /** Ideal para empezar. */
  recommended?: boolean;
}

export const SHOP_SECTIONS: Record<ShopSection, string> = {
  enchufes: 'Enchufes y relés',
  sensores: 'Sensores',
  riego: 'Riego',
};

/**
 * En cada sección, primero la marca más fácil de conectar. Ojo al sumar equipos: en Argentina son 220 V y
 * ficha tipo I (el Sonoff S31, por ejemplo, es de 120 V con ficha de Estados Unidos: no va).
 */
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'sonoff-s26', section: 'enchufes', brand: 'Sonoff', name: 'Enchufe Wi-Fi Sonoff S26', why: 'Prende y apaga la luz sin cablear nada. Pedilo de 220 V y con ficha argentina (tipo I): también se vende con fichas de otros países.', query: 'sonoff s26 enchufe wifi', install: 'Enchufar y usar', recommended: true },
  { id: 'sonoff-mini', section: 'enchufes', brand: 'Sonoff', name: 'Sonoff Basic / Mini', why: 'Barato y confiable, pero hay que cablearlo: si no sabés de electricidad, que lo ponga un electricista.', query: 'sonoff basic r4 mini r4', ars: [12000, 20000], install: 'Cableado básico' },
  { id: 'shelly-plug', section: 'enchufes', brand: 'Shelly', name: 'Shelly Plug S', why: 'Enchufe con medición y muy buena terminación. Viene con ficha europea: necesita un adaptador.', query: 'shelly plug s enchufe wifi medicion', ars: [18000, 26000], install: 'Enchufar y usar' },
  { id: 'enchufe-medicion', section: 'enchufes', brand: 'Smart Life', name: 'Enchufe Wi-Fi con medición', why: 'Prende la luz y te dice cuánto consume.', query: 'enchufe inteligente wifi medidor consumo', ars: [26000, 32000], install: 'Enchufar y usar' },
  { id: 'zapatilla', section: 'enchufes', brand: 'Smart Life', name: 'Zapatilla Wi-Fi de 4 tomas', why: 'Cuatro equipos (luz, extractor, humidificador, bomba) en un solo aparato.', query: 'zapatilla regleta wifi inteligente medidor', ars: [60000, 80000], install: 'Enchufar y usar' },
  { id: 'shelly-ht', section: 'sensores', brand: 'Shelly', name: 'Shelly H&T', why: 'Mide temperatura y humedad por Wi-Fi, sin puente. Va a pilas o por USB-C. Avisa cuando algo cambia y, si no, cada dos horas.', query: 'shelly h&t sensor temperatura humedad wifi', install: 'Enchufar y usar', recommended: true },
  { id: 'sonoff-th', section: 'sensores', brand: 'Sonoff', name: 'Sonoff SNZB-02', why: 'Mide temperatura y humedad, a pila. No es Wi-Fi: necesita además un puente Zigbee de Sonoff, que se compra aparte.', query: 'sonoff snzb-02 sensor temperatura humedad', install: 'Necesita un puente' },
  { id: 'sensor-th', section: 'sensores', brand: 'Smart Life', name: 'Sensor Wi-Fi de temperatura y humedad', why: 'Lo mínimo para ver el ambiente sin cargarlo a mano. No necesita puente.', query: 'sensor temperatura humedad tuya wifi', ars: [25000, 35000], install: 'Enchufar y usar' },
  { id: 'sensor-sustrato', section: 'sensores', brand: 'Smart Life', name: 'Sonda de humedad para la maceta', why: 'Muestra cuánta agua tiene la maceta; hace falta para regar por humedad. Casi todas son Zigbee y necesitan además un puente. Cultiveta solo lee las de Smart Life.', query: 'sensor humedad suelo tuya', ars: [14000, 20000], install: 'Necesita un puente' },
  { id: 'bomba-sonoff', section: 'riego', brand: 'Sonoff', name: 'Enchufe Sonoff S26 para la bomba', why: 'Riega los segundos que elijas y se apaga solo, aunque se corte internet. Pedilo de 220 V y con ficha argentina (tipo I).', query: 'sonoff s26 enchufe wifi', install: 'Enchufar y usar', recommended: true },
  { id: 'bomba-enchufe', section: 'riego', brand: 'Shelly', name: 'Enchufe con medición para la bomba', why: 'Con medición detecta si la bomba trabaja en seco. Viene con ficha europea: necesita un adaptador.', query: 'shelly plug s enchufe wifi medicion', ars: [18000, 26000], install: 'Enchufar y usar' },
  { id: 'valvula', section: 'riego', brand: 'Sonoff', name: 'Válvula de riego Sonoff SWV', why: 'Va en la canilla, a pilas. No es Wi-Fi: necesita además un puente Zigbee. Todavía no la probamos con Cultiveta.', query: 'sonoff swv valvula riego inteligente', ars: [26000, 34000], install: 'Necesita un puente' },
];

/** Búsqueda en Mercado Libre Argentina ("enchufe wifi" → listado.mercadolibre.com.ar/enchufe-wifi). */
export function mercadoLibreUrl(query: string): string {
  const slug = query.trim().toLowerCase().replace(/\s+/g, '-');
  return `https://listado.mercadolibre.com.ar/${encodeURIComponent(slug).replace(/%2D/gi, '-')}`;
}

export const formatArs = (n: number): string => `$${Math.round(n).toLocaleString('es-AR')}`;
