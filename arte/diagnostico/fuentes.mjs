/**
 * De dónde sale cada foto de referencia del diagnóstico: quién la hizo, dónde está publicada y con qué permiso.
 * Solo entran fotos con licencia libre que permite usarlas en una app paga y recortarlas (CC BY, CC BY-SA, CC0 o dominio
 * público). Las que tienen "NC" (no comercial) o "ND" (sin cambios) o derechos reservados quedan afuera.
 * Las licencias de los artículos se leyeron del repositorio oficial de PubMed Central el 2026-12-24.
 */
const pmc = (id) => ({ origen: `https://pmc-oa-opendata.s3.amazonaws.com/${id}.1/` });
const inat = (obs) => `https://www.inaturalist.org/observations/${obs}`;

export const FUENTES = {
  llewellyn2023: { autor: 'Llewellyn y otros, 2023', obra: 'Plants 12(3):422', url: 'https://doi.org/10.3390/plants12030422', licencia: 'CC BY 4.0', ...pmc('PMC9920212') },
  cockson2019: { autor: 'Cockson y otros, 2019', obra: 'Applied Sciences 9(20):4432', url: 'https://doi.org/10.3390/app9204432', licencia: 'CC BY 4.0' },
  punja2019: { autor: 'Punja y otros, 2019', obra: 'Frontiers in Plant Science 10:1120', url: 'https://doi.org/10.3389/fpls.2019.01120', licencia: 'CC BY 4.0', ...pmc('PMC6811654') },
  punja2024: { autor: 'Punja y otros, 2024', obra: 'Plants 13(6):786', url: 'https://doi.org/10.3390/plants13060786', licencia: 'CC BY 4.0', ...pmc('PMC10974757') },
  punja2021: { autor: 'Punja, 2021', obra: 'Pest Management Science 77:3857', url: 'https://doi.org/10.1002/ps.6307', licencia: 'CC BY', ...pmc('PMC8451794') },
  punja2023: { autor: 'Punja y otros, 2023', obra: 'International Journal of Molecular Sciences 25:14', url: 'https://doi.org/10.3390/ijms25010014', licencia: 'CC BY 4.0', ...pmc('PMC10779078') },
  punja2023b: { autor: 'Punja, Sutton y Kim, 2023', obra: 'Journal of Cannabis Research 5:12', url: 'https://doi.org/10.1186/s42238-023-00178-9', licencia: 'CC BY 4.0', ...pmc('PMC10071647') },
  punja2025f: { autor: 'Punja y otros, 2025', obra: 'Journal of Fungi 11:528', url: 'https://doi.org/10.3390/jof11070528', licencia: 'CC BY 4.0', ...pmc('PMC12296103') },
  punja2020: { autor: 'Punja y Holmes, 2020', obra: 'Frontiers in Plant Science 11:718', url: 'https://doi.org/10.3389/fpls.2020.00718', licencia: 'CC BY 4.0', ...pmc('PMC7329997') },
  hadad2019: { autor: 'Hadad y otros, 2019', obra: 'Viruses 11:802', url: 'https://doi.org/10.3390/v11090802', licencia: 'CC BY 4.0', ...pmc('PMC6784094') },
  adkar2023: { autor: 'Adkar-Purushothama y otros, 2023', obra: 'Viruses 15:681', url: 'https://doi.org/10.3390/v15030681', licencia: 'CC BY 4.0', ...pmc('PMC10053334') },
  pulkoski2024: { autor: 'Pulkoski y Burrack, 2024', obra: 'Environmental Entomology 53', url: 'https://doi.org/10.1093/ee/nvad044', licencia: 'CC BY 4.0', ...pmc('PMC10878361') },
  lopez2025: { autor: 'López Restrepo y Kovalchuk, 2025', obra: 'Plants 14:931', url: 'https://doi.org/10.3390/plants14060931', licencia: 'CC BY 4.0', ...pmc('PMC11946862') },
  falcon2022: { autor: 'Falcón-Brindis y otros, 2022', obra: 'Insects 13:519', url: 'https://doi.org/10.3390/insects13060519', licencia: 'CC BY 4.0', ...pmc('PMC9225452') },
  anderson2021: { autor: 'Anderson y otros, 2021', obra: 'PLoS ONE 16:e0252985', url: 'https://doi.org/10.1371/journal.pone.0252985', licencia: 'CC BY 4.0', ...pmc('PMC8320997') },
  saloner2022: { autor: 'Saloner y Bernstein, 2022', obra: 'Frontiers in Plant Science 13:830224', url: 'https://doi.org/10.3389/fpls.2022.830224', licencia: 'CC BY 4.0', ...pmc('PMC9198551') },
  saloner2020: { autor: 'Saloner y Bernstein, 2020', obra: 'Frontiers in Plant Science 11:572293', url: 'https://doi.org/10.3389/fpls.2020.572293', licencia: 'CC BY 4.0', ...pmc('PMC7704455') },
  crispim2026: { autor: 'Crispim Massuela y otros, 2026', obra: 'Frontiers in Plant Science 17', url: 'https://doi.org/10.3389/fpls.2026.1930650', licencia: 'CC BY 4.0', ...pmc('PMC13581941') },
  cranshaw: { autor: 'Whitney Cranshaw, Colorado State University, Bugwood.org', obra: 'NC State Extension', url: 'https://content.ces.ncsu.edu/hemp-russet-mite-in-industrial-hemp', licencia: 'CC BY 4.0' },
  rikva: { autor: 'Rikva', obra: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:Spint_op_Cannabis_Sativa.jpg', licencia: 'Dominio público' },
  trav1085: { autor: 'Trav1085', obra: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:Cannabis_seedling_-_seven_days.jpg', licencia: 'CC BY-SA 3.0' },
  ctu: { autor: 'Cannabis Training University', obra: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:Cannabis_Nutrient_Deficiency.JPG', licencia: 'CC BY-SA 3.0' },
  bowieArana: { autor: 'Mike Bowie', obra: 'iNaturalist', url: inat(92339870), licencia: 'CC BY 4.0' },
  bowieMosca: { autor: 'Mike Bowie', obra: 'iNaturalist', url: inat(35973145), licencia: 'CC BY 4.0' },
  richmanMosca: { autor: 'Mark Richman', obra: 'iNaturalist', url: inat(78431891), licencia: 'CC BY 4.0' },
  richmanMinador: { autor: 'Mark Richman', obra: 'iNaturalist', url: inat(91223020), licencia: 'CC BY 4.0' },
  phalan: { autor: 'B. Phalan', obra: 'iNaturalist', url: inat(211194319), licencia: 'CC BY 4.0' },
  robeson: { autor: 'Senna Bryce Robeson', obra: 'iNaturalist', url: inat(242003447), licencia: 'CC BY 4.0' },
  balashov: { autor: 'Igor Balashov', obra: 'iNaturalist', url: inat(338861920), licencia: 'CC BY 4.0' },
  carnifex: { autor: 'carnifex', obra: 'iNaturalist', url: inat(9574197), licencia: 'CC BY 4.0' },
  sinani: { autor: 'Thomaz Ricardo Favreto Sinani', obra: 'iNaturalist', url: inat(216819756), licencia: 'CC BY 4.0' },
  carr: { autor: 'Joss Carr', obra: 'iNaturalist', url: inat(247117747), licencia: 'CC BY 4.0' },
  andreasen: { autor: 'Svavar Martin Andreasen', obra: 'iNaturalist', url: inat(252573788), licencia: 'CC BY 4.0' },
  alin: { autor: 'Alin', obra: 'iNaturalist', url: inat(363138870), licencia: 'CC BY 4.0' },
  berger: { autor: 'Matt Berger', obra: 'iNaturalist', url: inat(89996249), licencia: 'CC BY 4.0' },
  osipova: { autor: 'Алёна Осипова', obra: 'iNaturalist', url: inat(185747990), licencia: 'CC BY 4.0' },
  donnelly: { autor: 'Ryan Donnelly', obra: 'iNaturalist', url: inat(24482352), licencia: 'CC BY 4.0' },
  santoreHoja: { autor: 'Joey Santore', obra: 'iNaturalist', url: inat(29757822), licencia: 'CC BY 4.0' },
  santoreFlor: { autor: 'Joey Santore', obra: 'iNaturalist', url: inat(29936172), licencia: 'CC BY 4.0' },
  basov: { autor: 'Yurii Basov', obra: 'iNaturalist', url: inat(45760694), licencia: 'CC BY 4.0' },
  abair: { autor: 'Alex Abair', obra: 'iNaturalist', url: inat(6851393), licencia: 'CC BY 4.0' },
  abair2: { autor: 'Alex Abair', obra: 'iNaturalist', url: inat(34848225), licencia: 'CC BY 4.0' },
  tripsTabaci: { autor: 'Sin autor declarado', obra: 'iNaturalist', url: inat(44721095), licencia: 'CC0' },
  tripsFlor: { autor: 'Sin autor declarado', obra: 'iNaturalist', url: inat(10629194), licencia: 'CC0' },
  acaroBlanco: { autor: 'Sin autor declarado', obra: 'iNaturalist', url: inat(194318267), licencia: 'CC0' },
};
