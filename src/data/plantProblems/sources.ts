/** De dónde sale cada cosa. Se muestra al final del diagnóstico, y el detalle está en arte/diagnostico/INVESTIGACION.md. */
export interface ProblemSource {
  name: string;
  url: string;
}

const pmc = (id: string) => `https://pmc.ncbi.nlm.nih.gov/articles/${id}`;
const usu = (page: string) => `https://extension.usu.edu/planthealth/ipm/notes_ag/${page}`;

export const PROBLEM_SOURCES: Record<string, ProblemSource> = {
  cockson: { name: 'Cockson y otros, 2019: carencias y excesos en vegetativo', url: 'https://doi.org/10.3390/app9204432' },
  llewellyn: { name: 'Llewellyn y otros, 2023: carencias en floración', url: pmc('PMC9920212') },
  llewellynluz: { name: 'Estudio de luz en cannabis', url: pmc('PMC9551646') },
  omafra: { name: 'Gobierno de Ontario: guía de carencias en cáñamo', url: 'https://www.ontario.ca/files/2023-12/omafra-nutrient-deficiency-id-guide-for-hemp-en-2023-12-15_0.pdf' },
  usu: { name: 'Universidad de Utah: carencias en cáñamo', url: usu('hemp-nutrient-deficiencies') },
  usu2: { name: 'Universidad de Utah: ácaro blanco', url: usu('hemp-broad-mite.php') },
  usu3: { name: 'Universidad de Utah: trips', url: usu('hemp-thrips.php') },
  usu4: { name: 'Universidad de Utah: moho del cogollo', url: usu('hemp-bud-rot') },
  usu5: { name: 'Universidad de Utah: manchas de hoja', url: usu('hemp-leaf-spot') },
  unlp: { name: 'Universidad Nacional de La Plata: Cannabis y salud', url: 'https://sedici.unlp.edu.ar/bitstream/handle/10915/201751/Documento_completo.pdf?sequence=1' },
  inta: { name: 'INTA: control de plagas en la huerta', url: 'https://www.argentina.gob.ar/sites/default/files/2023/08/inta_control_de_plagas_en_la_huerta.pdf' },
  ncstate: { name: 'Universidad de Carolina del Norte: nutrientes en cáñamo', url: 'https://content.ces.ncsu.edu/hemp-leaf-tissue-nutrient-ranges' },
  ncstate2: { name: 'Universidad de Carolina del Norte: ácaro bronceado', url: 'https://content.ces.ncsu.edu/hemp-russet-mite-in-industrial-hemp' },
  cornell: { name: 'Universidad de Cornell: cómo distinguir la causa', url: 'https://hemp.cals.cornell.edu/files/2024/01/Abiotic-vs-Biotic-Issues-96bce4e72ea62c20.pdf' },
  cornell2: { name: 'Universidad de Cornell: estrés por trasplante', url: 'https://cals.cornell.edu/school-integrative-plant-science/school-sections/horticulture-section/outreach-and-extension/pandemic-vegetable-gardening/pandemic-vegetable-gardening-2021-archive/avoid-transplant-shock' },
  csu: { name: 'Universidad de Colorado: ácaros del cáñamo', url: 'https://agsci.colostate.edu/agbio/ipm-pests/twospotted-spider-mite/' },
  purdue: { name: 'Universidad de Purdue: plagas de interior', url: 'https://www.extension.entm.purdue.edu/publications/E-275/E-275.pdf' },
  oregon: { name: 'Universidad de Oregón: orugas del cogollo', url: 'https://extension.oregonstate.edu/catalog/em-9626-corn-earworm-management-hemp' },
  oregon2: { name: 'Universidad de Oregón: viroide', url: 'https://extension.oregonstate.edu/catalog/em-9570-hop-latent-viroid-hemp' },
  oregon3: { name: 'Universidad de Oregón: machos y hembras en cáñamo', url: 'https://extension.oregonstate.edu/catalog/pub/em9279' },
  pnw: { name: 'Universidades del Pacífico Noroeste: oídio', url: 'https://pnwhandbooks.org/plantdisease/host-disease/hemp-cannabis-sativa-powdery-mildew' },
  ucipm2: { name: 'Universidad de California: cochinillas', url: 'https://ipm.ucanr.edu/QT/mealybugscard.html' },
  ucipm: { name: 'Universidad de California: mosquitas del sustrato', url: 'https://ipm.ucanr.edu/home-and-landscape/fungus-gnats/' },
  vatech: { name: 'Virginia Tech: pudrición de raíz en hidroponía', url: 'https://www.pubs.ext.vt.edu/SPES/spes-834-pythium-root-rot-in-hydroponic-lettuce-identification-prevention-and-management.html' },
  saloner: { name: 'Saloner y Bernstein, 2020: nitrógeno', url: pmc('PMC7704455') },
  saloner2: { name: 'Saloner y Bernstein, 2022: amonio', url: pmc('PMC9198551') },
  anderson: { name: 'Anderson y otros, 2021: dosis de nitrógeno', url: pmc('PMC8320997') },
  shiponi: { name: 'Shiponi y Bernstein, 2021: fósforo', url: 'https://doi.org/10.3389/fpls.2021.657323' },
  morad: { name: 'Morad y Bernstein, 2023: magnesio', url: 'https://doi.org/10.3390/plants12142676' },
  yep: { name: 'Yep y otros, 2020: sales', url: pmc('PMC7424260') },
  crispim: { name: 'Crispim Massuela y otros, 2026: sequía', url: pmc('PMC13581941') },
  kim: { name: 'Kim y otros, 2025: frío y color violeta', url: pmc('PMC12309197') },
  punja2019: { name: 'Punja y otros, 2019: enfermedades', url: pmc('PMC6811654') },
  punja2020: { name: 'Punja y Holmes, 2020: hermafroditas', url: pmc('PMC7329997') },
  punja2021: { name: 'Punja, 2021: enfermedades emergentes', url: pmc('PMC8451794') },
  punja2023: { name: 'Punja y otros, 2023: viroide', url: pmc('PMC10779078') },
  punja2023b: { name: 'Punja y otros, 2023: maduración', url: pmc('PMC10071647') },
  punja2024: { name: 'Punja y otros, 2024: patógenos', url: pmc('PMC10974757') },
  hadad: { name: 'Hadad y otros, 2019: virus', url: pmc('PMC6784094') },
  gwinn: { name: 'Gwinn y otros, 2023: moho y toxinas', url: pmc('PMC10620813') },
  gwe: { name: 'GrowWeedEasy (divulgación)', url: 'https://www.growweedeasy.com' },
  gwepre: { name: 'GrowWeedEasy: cómo se ven las primeras flores (divulgación)', url: 'https://www.growweedeasy.com/preflowers' },
  sensi: { name: 'Sensi Seeds (divulgación)', url: 'https://sensiseeds.com/en/blog/cannabis-heat-stress-how-to-avoid-and-treat-it' },
};
