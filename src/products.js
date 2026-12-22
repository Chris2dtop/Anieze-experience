// Canonical architectural layout slots across Zones 0-2 (Atrium, Craft Corridor, Runway Vault)
export const DEFAULT_LAYOUT_SLOTS = [
  { position: [-3.6, 0, 10.5], rotationY: 0.42, zone: 'The Atrium', isHero: false },
  { position: [3.6, 0, 8.2], rotationY: -0.45, zone: 'The Atrium', isHero: false },
  { position: [-3.4, 0, -1.5], rotationY: 0.55, zone: 'The Craft Corridor', isHero: false },
  { position: [3.4, 0, -4.5], rotationY: -0.55, zone: 'The Craft Corridor', isHero: false },
  { position: [-3.5, 0, -16.5], rotationY: 0.48, zone: 'The Runway Vault', isHero: false },
  { position: [3.6, 0, -20.8], rotationY: -0.48, zone: 'The Runway Vault', isHero: true }
];

/**
 * Returns architectural placement for display screen index `i` of `total`.
 * Uses the 6 canonical slots first, then generates alternating aisle coordinates for >6 looks.
 */
export function getSlotForIndex(i, total = 6) {
  if (i >= 0 && i < DEFAULT_LAYOUT_SLOTS.length) {
    const s = DEFAULT_LAYOUT_SLOTS[i];
    return { position: [...s.position], rotationY: s.rotationY, zone: s.zone, isHero: s.isHero };
  }
  const extraIdx = Math.max(0, i - DEFAULT_LAYOUT_SLOTS.length);
  const side = extraIdx % 2 === 0 ? 1 : -1;
  const pairIdx = Math.floor(extraIdx / 2);
  const extraZPool = [-14.5, 3.5, 2.0, -10.5, 14.5, 13.5, -20.0];
  const z = extraIdx < extraZPool.length
    ? extraZPool[extraIdx]
    : Math.max(-21.5, 14.0 - pairIdx * 5.0);
  const x = side * 3.5;
  const rotationY = -side * 0.48;
  const zone = z > 3 ? 'The Atrium' : (z > -10 ? 'The Craft Corridor' : 'The Runway Vault');
  return { position: [x, 0, z], rotationY, zone, isHero: false };
}

// Real ANIEZE catalog & NOMAD Paris Runway pieces — https://aniezeshop.com/
export const ANIEZE_PRODUCTS = [
  {
    id: 'shiny-jagaban',
    index: '01',
    zone: 'The Atrium',
    title: 'Shiny Jagaban Sweater',
    category: 'Knitwear',
    price: '€320',
    material: 'Metallic-fleck heavy knit · Sculpted Agbada shoulders',
    story: 'Architectural draped Agbada shoulder wings in metallic-flecked charcoal heavy knit, paired with pleated raw indigo denim featuring red-and-white striped back pockets.',
    ctaType: 'shopify',
    ctaLabel: 'Shop on aniezeshop.com →',
    url: 'https://aniezeshop.com/',
    frontImg: 'assets/products/web/jagaban_front.jpg',
    altImg: 'assets/products/web/jagaban_alt.jpg',
    position: [-3.6, 0, 10.5],
    rotationY: 0.42,
    accent: '#A64A25'
  },
  {
    id: 'nkisi-trench',
    index: '02',
    zone: 'The Atrium',
    title: 'Nkisi Layered Trench',
    category: 'Coats',
    price: '€680',
    material: 'Architectural layered outerwear · Made-to-order (2–6 wks)',
    story: 'Layered proportions and sharp tailoring designed to move with presence through the city.',
    ctaType: 'shopify',
    ctaLabel: 'Choose size on aniezeshop.com →',
    url: 'https://aniezeshop.com/products/nkisi-layered-trench',
    frontImg: 'assets/products/web/nkisi_front.jpg',
    altImg: 'assets/products/web/nkisi_alt.jpg',
    position: [3.6, 0, 8.2],
    rotationY: -0.45,
    accent: '#CF8C52'
  },
  {
    id: 'nomad-look-15',
    index: '03',
    zone: 'The Craft Corridor',
    title: 'NOMAD Look 15 — Moto & Draped Wrap',
    category: 'Runway',
    price: 'Runway Edition',
    material: 'Structured leather moto · Floor-length draped wrap',
    story: 'Captured live on the NOMAD Paris street runway: cropped black leather moto jacket layered over sweeping architectural wrap trousers in motion.',
    ctaType: 'enquire',
    ctaLabel: 'Enquire about this runway look →',
    url: 'https://aniezeshop.com/pages/contact',
    frontImg: 'assets/products/web/nomad15_front.jpg',
    altImg: 'assets/products/web/nomad15_alt.jpg',
    position: [-3.4, 0, -1.5],
    rotationY: 0.55,
    accent: '#1B1B1D'
  },
  {
    id: 'nomad-look-21',
    index: '04',
    zone: 'The Craft Corridor',
    title: 'NOMAD Look 21 — Painted Art Jacket',
    category: 'Runway',
    price: 'Runway Edition',
    material: 'Hand-painted monochrome print · Wide tailored wool',
    story: 'From the NOMAD Paris street show: expressive black-and-cream hand-painted workwear jacket paired with fluid wide-leg black tailoring.',
    ctaType: 'enquire',
    ctaLabel: 'Enquire about this runway look →',
    url: 'https://aniezeshop.com/pages/contact',
    frontImg: 'assets/products/web/nomad21_front.jpg',
    altImg: 'assets/products/web/nomad21_alt.jpg',
    position: [3.4, 0, -4.5],
    rotationY: -0.55,
    accent: '#6E6E73'
  },
  {
    id: 'nomad-look-23',
    index: '05',
    zone: 'The Runway Vault',
    title: 'NOMAD Look 23 — Sculpted Knit & Sand',
    category: 'Runway',
    price: 'Runway Edition',
    material: 'Sculpted Agbada knit · Ribbed sand tailoring',
    story: 'Street-runway silhouette pairing ANIEZE’s signature broad-shoulder metallic-fleck knit with wide ribbed sand trousers and a structured black leather tote.',
    ctaType: 'enquire',
    ctaLabel: 'Enquire about this runway look →',
    url: 'https://aniezeshop.com/pages/contact',
    frontImg: 'assets/products/web/nomad23_front.jpg',
    altImg: 'assets/products/web/nomad23_alt.jpg',
    position: [-3.5, 0, -16.5],
    rotationY: 0.48,
    accent: '#A64A25'
  },
  {
    id: 'elara-trench',
    index: '06',
    zone: 'The Runway Vault',
    title: 'Elara Lambskin Trench',
    category: 'Coats',
    price: '€790',
    material: '100% Lambskin leather · Full-length silhouette',
    story: 'The runway centerpiece: full-length burnished lambskin leather that catches every highlight down the catwalk.',
    ctaType: 'shopify',
    ctaLabel: 'Choose size on aniezeshop.com →',
    url: 'https://aniezeshop.com/products/elara-leather-trench-100-lambskin',
    frontImg: 'assets/products/web/elara_front.jpg',
    altImg: 'assets/products/web/elara_alt.jpg',
    position: [3.6, 0, -20.8],
    rotationY: -0.48,
    accent: '#CF8C52'
  }
];
