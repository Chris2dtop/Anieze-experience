import * as THREE from 'three';
import { safeMediaUrl } from '../safe.js';
import { loadCoutureBusts, createArchitecturalBrandSign, createParisianOlivePlanter } from './materials.js';

const botanical = './assets/decor/art_olive_botanical.jpg';
const roseArt = './assets/decor/art_rose_botanical.jpg';
const parisLantern = './assets/decor/art_paris_lantern.jpg';
const campaign = ['nkisi_front', 'elara_front', 'jagaban_front', 'nomad15_front', 'nomad21_front', 'nomad23_front'].map(
  (name) => './assets/products/web/' + name + '.jpg'
);

const presets = new Map([
  ['editorial_mix', { label: 'Haussmann Boutique Vitrines', lower: campaign, upper: [botanical, parisLantern, roseArt] }],
  ['product_campaign', { label: 'ANIEZE Avenue Campaign', lower: campaign, upper: campaign }],
  ['warm_gallery', { label: 'Parisian Art & Botanicals', lower: [parisLantern, botanical, roseArt], upper: [botanical, roseArt, parisLantern] }],
  ['bare_architectural', { label: 'Pure Haussmann Architecture', lower: [], upper: [] }]
]);

function createParisTwilightSkyDome() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.00, '#1e2c44'); // deep Parisian dusk blue
  grad.addColorStop(0.32, '#3c4f6d'); // classic slate-blue twilight
  grad.addColorStop(0.56, '#8e777d'); // soft mauve-rose cloud band
  grad.addColorStop(0.73, '#dca57e'); // warm golden-hour horizon glow
  grad.addColorStop(1.00, '#3a3432'); // grounded stone bounce
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(95, 32, 24),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
}

/** Authentic Parisian interlocking fan-pattern cobblestones (pavés en éventail) */
function createParisPavesTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25292e';
  ctx.fillRect(0, 0, 512, 512);

  // Overlapping fan arcs (pavés en éventail)
  const fanW = 128;
  const fanH = 128;
  for (let gy = -1; gy <= 5; gy++) {
    for (let gx = -1; gx <= 5; gx++) {
      const cx = gx * fanW + (gy % 2 === 0 ? 0 : fanW * 0.5);
      const cy = gy * fanH;
      for (let ring = 1; ring <= 4; ring++) {
        const radius = ring * 26;
        const count = ring * 4 + 2;
        for (let i = 0; i < count; i++) {
          const ang = -Math.PI * 0.85 + (i / (count - 1)) * Math.PI * 0.70;
          const px = cx + Math.cos(ang) * radius;
          const py = cy + Math.sin(ang) * radius;
          const shade = 78 + ((gx * 23 + gy * 31 + ring * 13 + i * 19) & 31);
          const warm = (i + ring) % 3 === 0 ? 6 : 0;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang + Math.PI / 2);
          ctx.fillStyle = `rgb(${shade + warm}, ${shade + 2}, ${shade + 7})`;
          ctx.beginPath();
          ctx.roundRect(-10, -8, 20, 16, 3);
          ctx.fill();
          ctx.strokeStyle = 'rgba(22,24,28,0.65)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 28);
  tex.anisotropy = 8;
  return tex;
}

/** Carved cream Lutetian limestone (pierre de taille) with crisp ashlar stone joints */
function createHaussmannLimestoneTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5d8c4';
  ctx.fillRect(0, 0, 512, 512);

  const rowH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * rowH;
    const offset = (row % 2) * 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset;
      const delta = ((row * 17 + (col + 4) * 11) % 14) - 7;
      ctx.fillStyle = `rgb(${230 + delta}, ${216 + delta}, ${196 + delta})`;
      ctx.fillRect(x + 2, y + 2, 124, rowH - 4);
      // Subtle limestone pores & warm patina
      ctx.fillStyle = 'rgba(130,112,92,0.06)';
      ctx.fillRect(x + 2, y + rowH - 12, 124, 10);
    }
    // Deep carved horizontal Haussmann ashlar channel
    ctx.fillStyle = 'rgba(102,88,72,0.34)';
    ctx.fillRect(0, y, 512, 3);
    ctx.fillStyle = 'rgba(255,248,236,0.45)';
    ctx.fillRect(0, y + 3, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 3);
  tex.anisotropy = 8;
  return tex;
}

/** Standing-seam Parisian slate-blue zinc Mansard roof texture */
function createParisZincRoofTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3a4654');
  grad.addColorStop(0.5, '#4b5a6b');
  grad.addColorStop(1, '#333e4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Standing vertical zinc seams (joints debout)
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = 'rgba(18,24,30,0.55)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(195,212,228,0.22)';
    ctx.fillRect(x + 3, 0, 2, 256);
  }
  // Subtle horizontal zinc overlaps
  for (let y = 64; y < 256; y += 64) {
    ctx.fillStyle = 'rgba(20,25,32,0.22)';
    ctx.fillRect(0, y, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 1);
  tex.anisotropy = 8;
  return tex;
}

/** Ornate Parisian Haussmann wrought-iron scrollwork balustrade (balcon filant) */
function createWroughtIronBalconyTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  ctx.strokeStyle = '#181e1d';
  ctx.fillStyle = '#181e1d';

  // Top & bottom iron rails
  ctx.fillRect(0, 12, 512, 16);
  ctx.fillRect(0, 44, 512, 8);
  ctx.fillRect(0, 224, 512, 16);

  // Repeating Haussmann scroll medallions & vertical balusters
  for (let i = 0; i < 4; i++) {
    const bx = i * 128;
    // Main vertical bars
    ctx.fillRect(bx + 4, 16, 8, 218);
    ctx.fillRect(bx + 60, 48, 6, 180);
    // Top frieze circles
    ctx.lineWidth = 5;
    for (let r = 0; r < 4; r++) {
      ctx.beginPath();
      ctx.arc(bx + 18 + r * 30, 32, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Classic Parisian C-scrolls & central oval medallion
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.ellipse(bx + 64, 138, 28, 52, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner gold-patina medallion accent
    ctx.strokeStyle = '#7c653d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(bx + 64, 138, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#181e1d';

    // Flanking S-scrolls
    ctx.lineWidth = 5.5;
    for (const dir of [-1, 1]) {
      const sx = bx + 64 + dir * 42;
      ctx.beginPath();
      ctx.arc(sx, 96, 15, 0, Math.PI * 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, 180, 15, Math.PI * 0.35, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(22, 1);
  tex.anisotropy = 8;
  return tex;
}

/** Authentic blue-and-green Parisian enamel street plaque */
function createParisStreetSignMesh() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#144734'; // Paris heritage green border
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#12386c'; // Iconic Parisian enamel cobalt blue
  ctx.fillRect(14, 14, 484, 228);
  ctx.strokeStyle = '#f2efe6';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 208);

  ctx.fillStyle = '#f6f3ea';
  ctx.textAlign = 'center';
  ctx.font = '600 28px "Host Grotesk", Helvetica, Arial, sans-serif';
  ctx.fillText('1er ARR.', 256, 72);
  ctx.font = '700 44px "Host Grotesk", Helvetica, Arial, sans-serif';
  ctx.fillText('RUE SAINT-HONORÉ', 256, 148);
  ctx.font = '500 22px "Host Grotesk", Helvetica, Arial, sans-serif';
  ctx.fillStyle = '#d7e2f2';
  ctx.fillText('A N I E Z E  ·  P A R I S', 256, 200);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.59),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.15 })
  );
}

/** Sculpted cast-iron Parisian Oudry / Haussmann réverbère streetlamp */
function createParisReverbereLamp(ironMat, brassMat, glassMat, glowMat) {
  const lamp = new THREE.Group();

  // Lathe-turned cast-iron pedestal + fluted column profile
  const profile = [
    new THREE.Vector2(0.28, 0.00),
    new THREE.Vector2(0.28, 0.14),
    new THREE.Vector2(0.22, 0.22),
    new THREE.Vector2(0.24, 0.36),
    new THREE.Vector2(0.18, 0.62),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.14, 0.86),
    new THREE.Vector2(0.10, 1.05),
    new THREE.Vector2(0.075, 2.85),
    new THREE.Vector2(0.11, 2.98),
    new THREE.Vector2(0.068, 3.12),
    new THREE.Vector2(0.17, 3.28),
    new THREE.Vector2(0.19, 3.36)
  ];
  const pole = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), ironMat);
  pole.castShadow = true;
  lamp.add(pole);

  // Brass decorative neck ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 16), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.98;
  lamp.add(collar);

  // Tapered 6-sided Parisian lantern glass body
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.15, 0.62, 6, 1, false), glassMat);
  lanternGlass.position.y = 3.68;
  lamp.add(lanternGlass);

  // Warm glowing filament globe inside the lantern
  const filament = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), glowMat);
  filament.position.y = 3.66;
  lamp.add(filament);

  // 6 vertical dark cast-iron lantern ribs
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.010, 0.65, 6), ironMat);
    rib.position.set(Math.cos(ang) * 0.205, 3.68, Math.sin(ang) * 0.205);
    rib.rotation.z = -Math.cos(ang) * 0.17;
    rib.rotation.x = Math.sin(ang) * 0.17;
    lamp.add(rib);
  }

  // Ornate stepped Parisian lantern roof cap + pointed finial
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), ironMat);
  cap.position.y = 4.12;
  lamp.add(cap);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 8), brassMat);
  finial.position.y = 4.35;
  lamp.add(finial);

  return lamp;
}

export function buildParisStreetside(scene, { isMobile, mats, gltfLoader, sculpturalForms }) {
  scene.background = new THREE.Color('#4a586d');
  scene.fog = new THREE.FogExp2('#6e6b73', 0.0075);
  scene.environmentIntensity = 0.68;

  scene.add(createParisTwilightSkyDome());

  const groups = {};
  for (const key of ['upperWalls', 'lowerWalls', 'planters', 'busts']) {
    groups[key] = new THREE.Group();
    scene.add(groups[key]);
  }

  // Authentic Parisian material palette
  const haussmannStoneTex = createHaussmannLimestoneTexture();
  const haussmannLimestone = new THREE.MeshStandardMaterial({
    map: haussmannStoneTex,
    bumpMap: haussmannStoneTex,
    bumpScale: 0.035,
    color: '#efe3d2',
    roughness: 0.78,
    metalness: 0.04
  });
  const carvedTrimStone = new THREE.MeshStandardMaterial({
    color: '#ece0ce',
    roughness: 0.72,
    metalness: 0.04
  });
  const parisIron = new THREE.MeshStandardMaterial({
    color: '#192622', // Classic Parisian heritage dark green-iron
    metalness: 0.72,
    roughness: 0.34
  });
  const boutiqueLacquer = new THREE.MeshStandardMaterial({
    color: '#161b1d', // Deep Parisian boutique wood lacquer
    metalness: 0.25,
    roughness: 0.28
  });
  const agedBrass = new THREE.MeshStandardMaterial({
    color: '#b89252',
    metalness: 0.84,
    roughness: 0.26
  });
  const zincRoofTex = createParisZincRoofTexture();
  const parisZincRoof = new THREE.MeshStandardMaterial({
    map: zincRoofTex,
    bumpMap: zincRoofTex,
    bumpScale: 0.025,
    color: '#738598',
    metalness: 0.52,
    roughness: 0.42
  });
  const balconyTex = createWroughtIronBalconyTexture();
  const balconyRailMat = new THREE.MeshStandardMaterial({
    map: balconyTex,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    metalness: 0.65,
    roughness: 0.35
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffe6bc',
    emissive: '#ffb868',
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.78,
    roughness: 0.16,
    metalness: 0.12
  });
  const lampFilamentMat = new THREE.MeshStandardMaterial({
    color: '#fff4da',
    emissive: '#ffbd66',
    emissiveIntensity: 2.6,
    roughness: 0.1
  });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: '#ffe0b2',
    emissive: '#e89d58',
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.28
  });
  const vitrineGlassMat = new THREE.MeshStandardMaterial({
    color: '#d4e4ee',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    roughness: 0.08,
    metalness: 0.7
  });

  // 1. Interlocking Parisian pavés street + raised dark-granite sidewalks (trottoirs)
  const pavesTex = createParisPavesTexture();
  const pavesMat = new THREE.MeshStandardMaterial({
    map: pavesTex,
    bumpMap: pavesTex,
    bumpScale: 0.06,
    color: '#9aa0a8',
    roughness: 0.24,
    metalness: 0.32
  });
  const streetMesh = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.24, 70), pavesMat);
  streetMesh.position.set(0, -0.12, -6);
  streetMesh.receiveShadow = true;
  scene.add(streetMesh);

  const graniteSidewalkMat = new THREE.MeshStandardMaterial({
    color: '#6b6c70',
    roughness: 0.56,
    metalness: 0.12
  });

  // Helper for crisp architectural geometry
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  const loader = new THREE.TextureLoader();
  const textures = new Map();
  function texture(url) {
    if (!textures.has(url)) {
      const map = loader.load(url);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      textures.set(url, map);
    }
    return textures.get(url);
  }

  const slots = new Map();
  const lowerPrintGeo = new THREE.PlaneGeometry(2.35, 2.95);
  const upperPrintGeo = new THREE.PlaneGeometry(1.55, 2.30);
  const oliveGeo = new THREE.PlaneGeometry(1.55, 1.95);
  const oliveMat = new THREE.MeshStandardMaterial({
    map: texture(safeMediaUrl('./assets/decor/botanical_olive.png')),
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.78,
    color: new THREE.Color('#fff4e4')
  });
  const crowns = [];

  // 2. Haussmannian Facades (Left & Right) with Continuous Balcon Filant, Mansard Roofs, Dormers & Réverbères
  for (const side of [-1, 1]) {
    const face = side < 0 ? 'L' : 'R';
    const faceRotY = -side * Math.PI / 2;

    // Raised granite Parisian trottoir (sidewalk + beveled curbstone)
    addBox(3.4, 0.18, 66, graniteSidewalkMat, side * 7.8, 0.09, -6);
    addBox(0.22, 0.20, 66, carvedTrimStone, side * 6.12, 0.10, -6);

    // Main Haussmannian ashlar limestone facade (ground + 2nd + 3rd floor band)
    addBox(1.1, 9.6, 64, haussmannLimestone, side * 8.95, 4.8, -6);

    // Prominent Haussmann horizontal stone cornices & entablatures
    addBox(0.85, 0.28, 64, carvedTrimStone, side * 8.22, 4.18, -6); // Ground-floor cornice
    addBox(1.15, 0.22, 64, carvedTrimStone, side * 7.88, 4.46, -6); // Continuous balcon filant stone slab
    addBox(0.95, 0.34, 64, carvedTrimStone, side * 8.12, 9.25, -6); // Main roofline entablature cornice
    addBox(0.45, 0.16, 64, carvedTrimStone, side * 8.28, 8.85, -6); // Dentil molding line

    // Continuous ornate wrought-iron balcon filant running the entire avenue length
    const railPlane = new THREE.Mesh(new THREE.PlaneGeometry(63.6, 1.02), balconyRailMat);
    railPlane.position.set(side * 7.34, 5.06, -6);
    railPlane.rotation.y = faceRotY;
    scene.add(railPlane);
    // Brass-accented top handrail bar
    addBox(0.06, 0.055, 63.6, agedBrass, side * 7.34, 5.56, -6);

    // Iconic angled Parisian slate-blue zinc Mansard roof (toit mansardé)
    const mansard = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 64), parisZincRoof);
    mansard.position.set(side * 9.05, 10.95, -6);
    mansard.rotation.z = side * 0.34;
    scene.add(mansard);
    // Upper zinc ridge molding
    addBox(0.55, 0.22, 64, parisIron, side * 9.65, 12.65, -6);

    // Parisian enamel street plaque near the Forecourt entrance
    const plaque = createParisStreetSignMesh();
    plaque.position.set(side * 8.38, 3.62, 22.8);
    plaque.rotation.y = faceRotY;
    scene.add(plaque);

    // 7 Haussmann architectural bays per side (z = 19 down to -29, step 8m)
    for (let bay = 0; bay < 7; bay++) {
      const z = 19 - bay * 8;

      // Carved limestone vertical pilasters framing each bay
      addBox(0.42, 9.2, 0.65, carvedTrimStone, side * 8.32, 4.6, z + 4.0);

      // Carved stone balcony corbels (consoles) under the balcon filant
      for (const cz of [z - 1.6, z + 1.6]) {
        addBox(0.75, 0.42, 0.24, carvedTrimStone, side * 7.98, 4.22, cz);
      }

      // Ground-floor Haussmann boutique vitrine (lacquered dark surround + brass trim + arch keystone)
      addBox(0.32, 3.65, 4.85, boutiqueLacquer, side * 8.34, 1.92, z);
      addBox(0.22, 0.34, 0.48, carvedTrimStone, side * 8.26, 3.88, z); // Carved keystone
      addBox(0.14, 3.18, 4.32, warmWindowMat, side * 8.24, 1.98, z); // Warm boutique interior glow
      addBox(0.04, 3.16, 4.30, vitrineGlassMat, side * 8.06, 1.98, z); // Subtle glass reflection
      // Thin vertical brass vitrine mullions
      for (const mz of [-2.12, -1.22, 1.22, 2.12]) {
        addBox(0.06, 3.22, 0.045, agedBrass, side * 8.08, 1.98, z + mz);
      }

      // 2nd-Floor Tall Haussmann French Window (Porte-Fenêtre) + Classical Stone Pediment
      addBox(0.28, 3.25, 2.15, carvedTrimStone, side * 8.34, 6.28, z); // Carved surround
      addBox(0.38, 0.24, 2.45, carvedTrimStone, side * 8.28, 8.02, z); // Classical triangular/lintel pediment
      addBox(0.18, 2.86, 1.78, parisIron, side * 8.28, 6.28, z);       // Dark window frame
      addBox(0.10, 2.72, 1.64, warmWindowMat, side * 8.22, 6.28, z);   // Warm apartment glow
      // Classic French double-casement crossbars
      addBox(0.06, 2.72, 0.04, parisIron, side * 8.15, 6.28, z);
      addBox(0.06, 0.04, 1.64, parisIron, side * 8.15, 6.95, z);

      // Mansard Dormer Window (Lucarne) on the slate zinc roof
      addBox(0.85, 1.65, 1.32, carvedTrimStone, side * 8.72, 10.55, z);
      addBox(0.95, 0.24, 1.54, parisZincRoof, side * 8.70, 11.46, z);
      addBox(0.14, 1.24, 0.92, warmWindowMat, side * 8.28, 10.52, z);
      // Terracotta Parisian chimney stack on alternating bays
      if (bay % 2 === 1) {
        addBox(0.65, 1.25, 1.1, carvedTrimStone, side * 9.55, 12.95, z);
        for (const potZ of [-0.28, 0.28]) {
          const pot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.11, 0.42, 8),
            new THREE.MeshStandardMaterial({ color: '#a86446', roughness: 0.85 })
          );
          pot.position.set(side * 9.55, 13.75, z + potZ);
          scene.add(pot);
        }
      }

      // Editable Merchant Gallery Artwork Slots (Lower Vitrine + Upper Porte-Fenêtre)
      for (const tier of ['lower', 'upper']) {
        const upper = tier === 'upper';
        const mesh = new THREE.Mesh(
          upper ? upperPrintGeo : lowerPrintGeo,
          new THREE.MeshBasicMaterial({ fog: false, toneMapped: false })
        );
        mesh.position.set(side * (upper ? 8.11 : 8.14), upper ? 6.28 : 1.98, z);
        mesh.rotation.y = faceRotY;
        groups[upper ? 'upperWalls' : 'lowerWalls'].add(mesh);
        const id = tier + '-' + face + (bay + 1);
        slots.set(id, {
          id,
          tier,
          label: (upper ? 'Haussmann Window ' : 'Boutique Vitrine ') + face + (bay + 1),
          mesh,
          index: bay + (side > 0 ? 2 : 0)
        });
      }

      // Sculpted Cast-Iron Parisian Réverbère Streetlamps + Real-Photo Olive Planters
      if (bay % 2 === 0) {
        const lamp = createParisReverbereLamp(parisIron, agedBrass, lanternGlassMat, lampFilamentMat);
        lamp.position.set(side * 6.32, 0.18, z - 2.3);
        scene.add(lamp);

        const { group: planterObj, crown } = createParisianOlivePlanter({
          style: 'versailles',
          mats,
          oliveMat,
          seedIdx: bay + (side > 0 ? 3 : 0)
        });
        planterObj.position.set(side * 6.92, 0.18, z + 2.5);
        groups.planters.add(planterObj);
        crowns.push(crown);
      }
    }
  }

  // 3. Grand Haussmannian End-of-Avenue Building (z = -35.5) with Porte-Cochère, Balcon Filant & Mansard Roof
  addBox(19.6, 9.6, 1.2, haussmannLimestone, 0, 4.8, -35.5);
  addBox(20.0, 0.30, 1.5, carvedTrimStone, 0, 4.46, -35.2);
  addBox(20.2, 0.36, 1.6, carvedTrimStone, 0, 9.25, -35.2);
  const endMansard = new THREE.Mesh(new THREE.BoxGeometry(19.8, 3.6, 0.5), parisZincRoof);
  endMansard.position.set(0, 10.95, -35.75);
  endMansard.rotation.x = 0.34;
  scene.add(endMansard);

  // Grand arched Haussmann porte-cochère double doors + glowing fanlight transom
  addBox(4.8, 5.2, 0.35, carvedTrimStone, 0, 2.6, -34.85);
  addBox(4.0, 4.5, 0.25, parisIron, 0, 2.25, -34.72);
  addBox(3.6, 0.72, 0.14, warmWindowMat, 0, 4.25, -34.62);
  addBox(0.08, 3.8, 0.12, agedBrass, 0, 1.9, -34.58);
  // Two flanking 2nd-floor French windows (leaving the center bay 100% open & unobstructed for ANIEZE branding)
  for (const wx of [-6.4, 6.4]) {
    addBox(1.95, 2.85, 0.26, carvedTrimStone, wx, 6.45, -34.82);
    addBox(1.52, 2.46, 0.16, warmWindowMat, wx, 6.45, -34.72);
    addBox(0.06, 2.46, 0.12, parisIron, wx, 6.45, -34.62);
  }
  // Three dormers on the upper end Mansard roof
  for (const wx of [-5.2, 0, 5.2]) {
    addBox(1.32, 1.55, 0.85, carvedTrimStone, wx, 10.55, -35.25);
    addBox(0.92, 1.18, 0.16, warmWindowMat, wx, 10.52, -34.80);
  }
  const endRail = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 1.02), balconyRailMat);
  endRail.position.set(0, 5.06, -34.55);
  scene.add(endRail);

  // Unobstructed center-bay ANIEZE · DESIGNED IN PARIS architectural branding (zero pillars or beams crossing text)
  const endBrandSign = createArchitecturalBrandSign({ width: 9.2, height: 2.30, darkWall: false });
  endBrandSign.position.set(0, 7.42, -34.72);
  scene.add(endBrandSign);

  // Square Caisse de Versailles olive planters framing the foot of the rear Haussmann wall
  for (const [idx, px] of [-4.6, -2.9, 2.9, 4.6].entries()) {
    const { group: rearPlanter, crown: rearCrown } = createParisianOlivePlanter({
      style: 'versailles',
      mats,
      oliveMat,
      seedIdx: 10 + idx
    });
    rearPlanter.position.set(px, 0.0, -33.75);
    groups.planters.add(rearPlanter);
    crowns.push(rearCrown);
  }

  // Sculptural ANIEZE Couture Busts flanking the boutique avenue
  loadCoutureBusts(groups.busts, gltfLoader, [
    { x: -6.95, z: 8.5, rotY: 0.75, dark: false },
    { x: 6.95, z: -15.5, rotY: -0.75, dark: true }
  ], mats, sculpturalForms);

  // 4. Parisian Golden-Hour / Blue-Hour Lighting & Warm Streetlamp Pools
  scene.add(new THREE.HemisphereLight('#d6e4ff', '#6c5848', 1.15));
  const parisSun = new THREE.DirectionalLight('#ffc994', 2.4);
  parisSun.position.set(-14, 18, 14);
  scene.add(parisSun);

  const lampLights = [];
  for (const z of (isMobile ? [16.7, -15.3] : [16.7, 0.7, -15.3, -31.3])) {
    const side = (z === 16.7 || z === -15.3) ? -1 : 1;
    const pl = new THREE.PointLight('#ffbc73', 42, 18, 1.5);
    pl.position.set(side * 6.32, 3.72, z);
    scene.add(pl);
    lampLights.push(pl);
  }

  // 5. Merchant Decor & Collection State Manager (admin-only, brand-scoped localStorage)
  const state = { preset: 'editorial_mix', customSlots: {}, collections: {} };
  const searchParams = new URLSearchParams(window.location.search);
  const brandSlug = (searchParams.get('brand') || 'anieze').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'anieze';
  const isAdminPreview = searchParams.get('admin') === '1' || (() => {
    try { return Boolean(sessionStorage.getItem('anieze_admin_jwt')); } catch { return false; }
  })();
  const storageKey = 'atelier_streetside_decor_v1:' + brandSlug;

  function paint(slot) {
    const list = presets.get(state.preset)[slot.tier];
    const url = Object.hasOwn(state.customSlots, slot.id)
      ? state.customSlots[slot.id]
      : (list.length ? list[slot.index % list.length] : null);
    const safeUrl = url ? safeMediaUrl(url, '') : '';
    slot.mesh.visible = Boolean(safeUrl);
    slot.mesh.material.map = safeUrl ? texture(safeUrl) : null;
    slot.mesh.material.needsUpdate = true;
  }

  function save() {
    if (!isAdminPreview) return;
    const sanitizedSlots = {};
    for (const [slotId, val] of Object.entries(state.customSlots)) {
      if (!slots.has(slotId)) continue;
      if (val === null) {
        sanitizedSlots[slotId] = null;
      } else if (typeof val === 'string') {
        const clean = safeMediaUrl(val, '');
        if (clean) sanitizedSlots[slotId] = clean;
      }
    }
    const payload = {
      preset: state.preset,
      customSlots: sanitizedSlots,
      collections: { ...state.collections }
    };
    try { localStorage.setItem(storageKey, JSON.stringify(payload)); } catch { /* Storage may be disabled. */ }
  }

  let saved = null;
  if (isAdminPreview) {
    try { saved = JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { saved = null; }
  }
  if (saved && typeof saved === 'object') {
    if (typeof saved.preset === 'string' && presets.has(saved.preset)) {
      state.preset = saved.preset;
    }
  }
  for (const [key, group] of Object.entries(groups)) {
    const savedVis = (saved?.collections && Object.hasOwn(saved.collections, key) && typeof saved.collections[key] === 'boolean')
      ? saved.collections[key]
      : true;
    group.visible = savedVis;
    state.collections[key] = group.visible;
  }
  for (const slot of slots.values()) {
    if (saved?.customSlots && Object.hasOwn(saved.customSlots, slot.id)) {
      const val = saved.customSlots[slot.id];
      if (val === null) {
        state.customSlots[slot.id] = null;
      } else if (typeof val === 'string') {
        const clean = safeMediaUrl(val, '');
        if (clean) state.customSlots[slot.id] = clean;
      }
    }
    paint(slot);
  }

  let unlocked = false;
  return {
    id: 'streetside',
    name: 'Paris Street-Side',
    zoneLabels: ['01 · Rue Saint-Honoré', '02 · Balcons Haussmann', '03 · Passage du Soir'],
    introTitle: 'Evening on Rue Saint-Honoré',
    productOverrides: { 'elara-trench': { position: [3.8, 0, -21.5], rotationY: -0.48 } },
    updateBrandSign(info) {
      endBrandSign.updateBrand(info);
    },
    decor: {
      presets: Array.from(presets, ([id, preset]) => ({ id, label: preset.label })),
      slots: Array.from(slots.values(), ({ id, label, tier }) => ({ id, label, tier })),
      getState: () => ({ preset: state.preset, customSlots: { ...state.customSlots }, collections: { ...state.collections } }),
      applyPreset(key) {
        if (!presets.has(key)) return;
        state.preset = key;
        state.customSlots = {};
        slots.forEach(paint);
        save();
      },
      setSlotImage(id, url) {
        if (!slots.has(id)) return;
        const clean = url ? safeMediaUrl(url, '') : '';
        if (url && !clean) return;
        state.customSlots[id] = clean || null;
        paint(slots.get(id));
        save();
      },
      setCollectionVisible(key, visible) {
        if (!Object.hasOwn(groups, key)) return;
        groups[key].visible = Boolean(visible);
        state.collections[key] = groups[key].visible;
        save();
      }
    },
    beatPulse(beatKick, allCollected) {
      const base = (unlocked || allCollected ? 2.8 : 2.1) + beatKick * 0.55;
      lampFilamentMat.emissiveIntensity = base;
      lanternGlassMat.emissiveIntensity = 0.8 + beatKick * 0.25;
    },
    ambientUpdate(t) {
      crowns.forEach((crown, i) => { crown.rotation.z = 0.02 * Math.sin(t * 0.72 + i); });
    },
    unlockAllGlow() {
      unlocked = true;
      lampFilamentMat.emissiveIntensity = 3.0;
      lampLights.forEach((l) => { l.intensity = 56; });
    }
  };
}
