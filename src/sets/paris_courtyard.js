import * as THREE from 'three';
import { safeMediaUrl } from '../safe.js';
import { loadCoutureBusts, createArchitecturalBrandSign, createParisianOlivePlanter } from './materials.js';

function createGoldenHourSkyDome() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.00, '#2a3954'); // deep Parisian dusk zenith
  grad.addColorStop(0.32, '#5a6680'); // soft twilight slate
  grad.addColorStop(0.55, '#ba886b'); // warm rose-amber mid-sky
  grad.addColorStop(0.72, '#eab384'); // golden-hour horizon glow
  grad.addColorStop(1.00, '#46352b'); // grounded warm earth bounce
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(95, 32, 24),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
}

/**
 * Procedural museum-grade warm linen/terracotta canvas textures for curated gallery presets
 * (zero external network latency, blends seamlessly with real photography).
 */
function createWarmGalleryCanvasTex(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');

  const palettes = [
    { bg: '#dfd3c3', strokes: ['#a85d3b', '#231b17', '#f5ede2', '#c89b6e'] },
    { bg: '#e6dccf', strokes: ['#7c4a2d', '#c98850', '#1d1714', '#f7f1e8'] },
    { bg: '#d8cbb8', strokes: ['#3d2b22', '#b96c45', '#efe6d8', '#8d7158'] }
  ];
  const pal = palettes[variant % palettes.length];
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 512, 680);

  // Subtle linen weave
  ctx.strokeStyle = 'rgba(60,42,30,0.04)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 680; y += 6) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }

  // Organic Parisian abstract architectural forms
  ctx.save();
  ctx.fillStyle = pal.strokes[0];
  ctx.beginPath();
  ctx.ellipse(210 + (variant * 35) % 90, 260, 155, 220, -0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.strokes[2];
  ctx.beginPath();
  ctx.ellipse(320 - (variant * 25) % 80, 410, 130, 185, 0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pal.strokes[1];
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(95, 520 - (variant * 40) % 120);
  ctx.bezierCurveTo(190, 220, 340, 440, 425, 165);
  ctx.stroke();

  ctx.fillStyle = pal.strokes[3];
  ctx.globalAlpha = 0.72;
  ctx.fillRect(72, 92, 145, 230);
  ctx.restore();

  // Subtle museum mat border
  ctx.strokeStyle = 'rgba(255,250,242,0.85)';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 490, 658);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CURATED_PRESETS = {
  editorial_mix: {
    label: 'ANIEZE Editorial & Botanical Gallery',
    lower: [
      './assets/products/web/nkisi_front.jpg',
      './assets/decor/art_olive_botanical.jpg',
      './assets/products/web/elara_front.jpg',
      './assets/products/web/jagaban_front.jpg',
      '__canvas_0__',
      './assets/products/web/nomad15_front.jpg',
      './assets/products/web/nomad21_front.jpg',
      './assets/products/web/shearling_front.jpg',
      './assets/products/web/nomad23_front.jpg'
    ],
    upper: [
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_1__',
      './assets/products/web/nkisi_alt.jpg',
      '__canvas_2__',
      './assets/products/web/elara_alt.jpg',
      './assets/decor/art_olive_botanical.jpg',
      './assets/products/web/jagaban_alt.jpg',
      '__canvas_0__',
      './assets/products/web/arco_front.jpg'
    ]
  },
  product_campaign: {
    label: 'Full ANIEZE Product Campaign',
    lower: [
      './assets/products/web/jagaban_front.jpg',
      './assets/products/web/nkisi_front.jpg',
      './assets/products/web/nomad15_front.jpg',
      './assets/products/web/nomad21_front.jpg',
      './assets/products/web/nomad23_front.jpg',
      './assets/products/web/elara_front.jpg',
      './assets/products/web/shearling_front.jpg',
      './assets/products/web/arco_front.jpg',
      './assets/products/web/oro_front.jpg'
    ],
    upper: [
      './assets/products/web/jagaban_alt.jpg',
      './assets/products/web/nkisi_alt.jpg',
      './assets/products/web/nomad15_alt.jpg',
      './assets/products/web/nomad21_alt.jpg',
      './assets/products/web/nomad23_alt.jpg',
      './assets/products/web/elara_alt.jpg',
      './assets/products/web/shearling_alt.jpg',
      './assets/products/web/arco_alt.jpg',
      './assets/products/web/zaya_front.jpg'
    ]
  },
  warm_gallery: {
    label: 'Warm Parisian Fine Art & Botanicals',
    lower: [
      '__canvas_0__',
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_1__',
      '__canvas_2__',
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_0__',
      '__canvas_1__',
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_2__'
    ],
    upper: [
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_2__',
      '__canvas_0__',
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_1__',
      '__canvas_2__',
      './assets/decor/art_olive_botanical.jpg',
      '__canvas_0__',
      '__canvas_1__'
    ]
  },
  bare_architectural: {
    label: 'Minimal Limestone (No Wall Art)',
    lower: [],
    upper: []
  }
};

export function buildParisCourtyard(scene, { isMobile, mats, gltfLoader, sculpturalForms, videoBudget = null }) {
  scene.background = new THREE.Color('#d29a6c');
  scene.fog = new THREE.FogExp2('#d09b6e', 0.0048);
  scene.environmentIntensity = 0.65;

  scene.add(createGoldenHourSkyDome());

  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  const canvasTextures = [
    createWarmGalleryCanvasTex(0),
    createWarmGalleryCanvasTex(1),
    createWarmGalleryCanvasTex(2)
  ];

  function getDecorTexture(src) {
    if (!src) return null;
    if (src === '__canvas_0__') return canvasTextures[0];
    if (src === '__canvas_1__') return canvasTextures[1];
    if (src === '__canvas_2__') return canvasTextures[2];
    if (texCache.has(src)) return texCache.get(src);
    const t = texLoader.load(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texCache.set(src, t);
    return t;
  }

  const matWater = new THREE.MeshStandardMaterial({
    color: '#1f282e',
    roughness: 0.06,
    metalness: 0.85
  });
  const matWindowGlow = new THREE.MeshStandardMaterial({
    color: '#ffdfad',
    emissive: '#f5a962',
    emissiveIntensity: 1.45,
    roughness: 0.25
  });
  const matSlateRunway = new THREE.MeshStandardMaterial({
    color: '#1b1817',
    roughness: 0.22,
    metalness: 0.28
  });

  function addBox(w, h, d, mat, x, y, z, cast = true, recv = true, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  }

  // Expansive limestone cobblestone courtyard plaza
  addBox(42, 0.2, 76, mats.matCobble, 0, -0.1, -6, false, true);

  // Raised dark slate fashion catwalk running the length of the courtyard
  addBox(3.8, 0.16, 50, matSlateRunway, 0, 0.08, -4.5, true, true);
  addBox(0.06, 0.03, 50, mats.matCaramelGlow, -1.92, 0.16, -4.5, false, false);
  addBox(0.06, 0.03, 50, mats.matCaramelGlow, 1.92, 0.16, -4.5, false, false);

  // Sleek flanking architectural reflecting pools along the Promenade
  for (const side of [-1, 1]) {
    addBox(1.85, 0.14, 24, mats.matLimestone, side * 3.25, 0.07, -14.0, true, true);
    addBox(1.6, 0.04, 23.6, matWater, side * 3.25, 0.15, -14.0, false, true);
  }

  // Toggleable scene collections (v1.1 Merchant Customization)
  const upperWallsGroup = new THREE.Group();
  const lowerWallsGroup = new THREE.Group();
  const plantersGroup = new THREE.Group();
  const bustsGroup = new THREE.Group();
  scene.add(upperWallsGroup, lowerWallsGroup, plantersGroup, bustsGroup);

  const wallSlots = [];

  // Haussmann Limestone Arcade Colonnades flanking left & right (x = ±7.8)
  for (const side of [-1, 1]) {
    const wallX = side * 8.6;
    const sideCode = side < 0 ? 'L' : 'R';
    const faceRotY = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    // Main limestone facade wall
    addBox(0.8, 10.5, 62, mats.matLimestone, wallX, 5.25, -5, true, true);
    // Classic Parisian cornice moldings
    addBox(1.3, 0.35, 62, mats.matLimestone, wallX - side * 0.25, 5.4, -5, true, true);
    addBox(1.5, 0.45, 62, mats.matLimestone, wallX - side * 0.35, 10.4, -5, true, true);

    // Colonnade pilasters & editable Upper + Lower Gallery Wall Slots
    let bayIdx = 0;
    for (let z = 19; z >= -27; z -= 5.2) {
      bayIdx += 1;
      const bayZ = z - 2.6;
      addBox(0.75, 10.2, 0.75, mats.matLimestone, side * 7.75, 5.1, z, true, true);

      // Upper Bronze Frame + Warm Backing
      addBox(0.18, 3.0, 2.2, mats.matBronze, side * 8.15, 7.6, bayZ, false, false);
      addBox(0.14, 2.75, 1.95, matWindowGlow, side * 8.12, 7.6, bayZ, false, false);

      // Upper Editable Artwork Plane (sits cleanly inside bronze bezel)
      const upperArtMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: new THREE.Color('#fff5e4'),
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.04
      });
      const upperArtMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 2.64), upperArtMat);
      upperArtMesh.position.set(side * 8.03, 7.6, bayZ);
      upperArtMesh.rotation.y = faceRotY;
      upperWallsGroup.add(upperArtMesh);
      wallSlots.push({
        id: `upper-${sideCode}${bayIdx}`,
        label: `Upper ${side < 0 ? 'Left' : 'Right'} 0${bayIdx}`,
        tier: 'upper',
        bayIdx: bayIdx - 1,
        side: sideCode,
        mesh: upperArtMesh,
        mat: upperArtMat
      });

      // Lower Ground-Level Architectural Alcove + Brass Gallery Frame
      addBox(0.22, 4.1, 2.8, mats.matDarkWall, side * 8.18, 2.1, bayZ, false, true);
      const lowerFrame = new THREE.Group();
      addBox(0.10, 3.46, 2.38, mats.matBronze, side * 8.05, 2.25, bayZ, false, false, lowerFrame);
      const lowerArtMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: new THREE.Color('#fff4e6'),
        emissiveIntensity: 0.22,
        roughness: 0.38,
        metalness: 0.04
      });
      const lowerArtMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 3.30), lowerArtMat);
      lowerArtMesh.position.set(side * 7.98, 2.25, bayZ);
      lowerArtMesh.rotation.y = faceRotY;
      lowerFrame.add(lowerArtMesh);
      lowerWallsGroup.add(lowerFrame);
      wallSlots.push({
        id: `lower-${sideCode}${bayIdx}`,
        label: `Lower ${side < 0 ? 'Left' : 'Right'} 0${bayIdx}`,
        tier: 'lower',
        bayIdx: bayIdx - 1,
        side: sideCode,
        mesh: lowerArtMesh,
        frameGroup: lowerFrame,
        mat: lowerArtMat
      });
    }
  }

  // Grand Parisian Courtyard Rear Wall (z = -31.5) with Architectural Branding + Massive Wide Video Wall
  addBox(18.4, 11.4, 0.9, mats.matLimestone, 0, 5.7, -31.5, true, true);
  addBox(19.0, 0.5, 1.5, mats.matLimestone, 0, 11.3, -31.3, true, true);

  // 1. Upper Wall Architectural Branding: Official ANIEZE Logo or Dynamic Confirmed Tenant Signage
  const brandSign = createArchitecturalBrandSign({ width: 11.6, height: 2.9, darkWall: false });
  brandSign.position.set(0, 9.15, -30.96);
  scene.add(brandSign);

  // 2. Massive Wide Horizontal Cinema Video Wall spanning below the branding all the way down
  const wallW = 15.2;
  const wallH = 6.35;
  const wallY = 3.55;
  addBox(wallW + 0.36, wallH + 0.36, 0.32, mats.matBronze, 0, wallY, -30.98, false, true);
  addBox(wallW + 0.44, 0.08, 0.38, mats.matCaramelGlow, 0, wallY + wallH / 2 + 0.20, -30.94, false, false);
  addBox(wallW + 0.44, 0.08, 0.38, mats.matCaramelGlow, 0, wallY - wallH / 2 - 0.20, -30.94, false, false);

  const wideScreenMat = new THREE.MeshStandardMaterial({
    color: '#14100e',
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    roughness: 0.22,
    metalness: 0.04,
    fog: false,
    toneMapped: false
  });
  const wideScreen = new THREE.Mesh(new THREE.PlaneGeometry(wallW, wallH), wideScreenMat);
  wideScreen.position.set(0, wallY, -30.79);
  scene.add(wideScreen);

  // A2: with the shared video budget on, the wall loads and plays only when the visitor comes near (the budget is
  // the only code that plays it). Until then it shows a still frame of the same film (73 KB; Chris, 9 Dec), dark
  // only for the moment before that picture arrives.
  const WALL_VIDEO_URL = './assets/videos/courtyard_wall_wide.mp4';
  const WALL_POSTER_URL = './assets/videos/courtyard_wall_wide_poster.jpg';
  const wallBudgetOn = Boolean(videoBudget && videoBudget.enabled);
  let wallVideoShown = false;
  if (wallBudgetOn) {
    wideScreenMat.emissive.set('#000000');
    texLoader.load(WALL_POSTER_URL, (posterTex) => {
      if (wallVideoShown) { posterTex.dispose(); return; }
      posterTex.colorSpace = THREE.SRGBColorSpace;
      wideScreenMat.map = posterTex;
      wideScreenMat.emissiveMap = posterTex;
      wideScreenMat.color.set('#ffffff');
      wideScreenMat.emissive.set('#ffffff');
      wideScreenMat.needsUpdate = true;
    }, undefined, () => {});
  }
  const wallVideo = document.createElement('video');
  if (!wallBudgetOn) wallVideo.src = WALL_VIDEO_URL;
  wallVideo.loop = true;
  wallVideo.muted = true;
  wallVideo.defaultMuted = true;
  wallVideo.autoplay = !wallBudgetOn;
  wallVideo.playsInline = true;
  wallVideo.setAttribute('playsinline', '');
  wallVideo.setAttribute('webkit-playsinline', '');
  wallVideo.setAttribute('muted', '');
  wallVideo.crossOrigin = 'anonymous';
  wallVideo.preload = wallBudgetOn ? 'none' : 'auto';
  wallVideo.addEventListener('canplay', () => {
    if (!wallBudgetOn) wallVideo.play().catch(() => {});
    wallVideoShown = true;
    const vTex = new THREE.VideoTexture(wallVideo);
    vTex.colorSpace = THREE.SRGBColorSpace;
    vTex.minFilter = THREE.LinearFilter;
    vTex.magFilter = THREE.LinearFilter;
    wideScreenMat.map = vTex;
    wideScreenMat.emissiveMap = vTex;
    wideScreenMat.color.set('#ffffff');
    wideScreenMat.emissive.set('#ffffff');
    wideScreenMat.needsUpdate = true;
  }, { once: true });
  if (wallBudgetOn) {
    const wallPos = wideScreen.position.clone();
    videoBudget.register('courtyard-wall', {
      video: wallVideo,
      src: WALL_VIDEO_URL,
      kind: 'wall',
      getPosition: () => wallPos
    });
  } else {
    wallVideo.load();
    window.addEventListener('touchstart', () => { if (wallVideo.paused) wallVideo.play().catch(() => {}); }, { passive: true });
    window.addEventListener('pointerdown', () => { if (wallVideo.paused) wallVideo.play().catch(() => {}); }, { passive: true });
  }

  // v1.1 Real-Photo Alpha-Cutout Botanical Planter Urns (replaces CGI dodecahedrons)
  const oliveTex = texLoader.load('./assets/decor/botanical_olive.png');
  oliveTex.colorSpace = THREE.SRGBColorSpace;
  oliveTex.anisotropy = 8;

  const matBotanicalCard = new THREE.MeshStandardMaterial({
    map: oliveTex,
    transparent: true,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.02,
    color: new THREE.Color('#fff5e6') // warm golden-hour sunlight tint
  });

  const botanicalCrowns = [];
  function addPlanter(x, z, seedIdx) {
    const { group, crown } = createParisianOlivePlanter({
      style: 'medici',
      mats,
      oliveMat: matBotanicalCard,
      seedIdx
    });
    group.position.set(x, 0, z);
    botanicalCrowns.push({ crown, phase: seedIdx * 1.1 });
    plantersGroup.add(group);
  }

  let pIdx = 0;
  for (const z of [16.5, 6.0, -5.5, -17.5]) {
    addPlanter(-6.2, z, pIdx++);
    addPlanter(6.2, z, pIdx++);
  }

  // Blender-sculpted ANIEZE Couture Busts flanking entrance & golden-hour finale
  loadCoutureBusts(bustsGroup, gltfLoader, [
    { x: -4.7, z: 15.2, rotY: 0.45, dark: false },
    { x: 4.7,  z: 15.2, rotY: -0.45, dark: false },
    { x: -4.3, z: -21.8, rotY: 0.5, dark: true },
    { x: 4.3,  z: -21.8, rotY: -0.5, dark: true }
  ], mats, sculpturalForms);

  // Merchant Wall Gallery & Collection State Manager
  const decorState = {
    preset: 'editorial_mix',
    customSlots: {},
    collections: {
      upperWalls: true,
      lowerWalls: true,
      planters: true,
      busts: true
    }
  };

  function applySlotTexture(slot, src) {
    if (!src) {
      slot.mesh.visible = false;
      if (slot.frameGroup) slot.frameGroup.visible = false;
      return;
    }
    const tex = getDecorTexture(src);
    slot.mat.map = tex;
    slot.mat.emissiveMap = tex;
    slot.mat.needsUpdate = true;
    slot.mesh.visible = true;
    if (slot.frameGroup) slot.frameGroup.visible = true;
  }

  function applyPreset(presetKey) {
    const preset = CURATED_PRESETS[presetKey] || CURATED_PRESETS.editorial_mix;
    decorState.preset = presetKey;
    wallSlots.forEach((slot) => {
      const custom = decorState.customSlots[slot.id];
      if (custom !== undefined) {
        applySlotTexture(slot, custom);
        return;
      }
      const list = slot.tier === 'upper' ? preset.upper : preset.lower;
      const offset = slot.side === 'R' ? 3 : 0;
      const src = list.length ? list[(slot.bayIdx + offset) % list.length] : null;
      applySlotTexture(slot, src);
    });
  }

  const RASTER_DATA_URL_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
  const knownSlotIds = new Set(wallSlots.map((s) => s.id));

  function setSlotImage(slotId, imageUrl) {
    const slot = wallSlots.find((s) => s.id === slotId);
    if (!slot) return;
    if (!imageUrl) {
      decorState.customSlots[slotId] = null;
      applySlotTexture(slot, null);
      return;
    }
    const raw = String(imageUrl).trim();
    const safeUrl = safeMediaUrl(raw, '');
    if (safeUrl) {
      decorState.customSlots[slotId] = safeUrl;
      applySlotTexture(slot, safeUrl);
    } else if (RASTER_DATA_URL_RE.test(raw)) {
      decorState.customSlots[slotId] = raw;
      applySlotTexture(slot, raw);
    }
  }

  function setCollectionVisible(key, visible) {
    if (!Object.hasOwn(decorState.collections, key)) return;
    decorState.collections[key] = Boolean(visible);
    if (key === 'upperWalls') upperWallsGroup.visible = Boolean(visible);
    if (key === 'lowerWalls') lowerWallsGroup.visible = Boolean(visible);
    if (key === 'planters') plantersGroup.visible = Boolean(visible);
    if (key === 'busts') bustsGroup.visible = Boolean(visible);
  }

  // Admin-only, brand-scoped localStorage decor scratchpad (never read/written for signed-out shoppers)
  const searchParams = new URLSearchParams(window.location.search);
  const brandSlug = (searchParams.get('brand') || 'anieze').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'anieze';
  const isAdminPreview = searchParams.get('admin') === '1' || (() => {
    try { return Boolean(sessionStorage.getItem('anieze_admin_jwt')); } catch { return false; }
  })();
  const DECOR_STORAGE_KEY = 'atelier_courtyard_decor_v1:' + brandSlug; // gitleaks:allow (storage key name, not a secret)

  if (isAdminPreview) {
    try {
      const saved = JSON.parse(localStorage.getItem(DECOR_STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.preset === 'string' && Object.hasOwn(CURATED_PRESETS, saved.preset)) {
          decorState.preset = saved.preset;
        }
        if (saved.customSlots && typeof saved.customSlots === 'object') {
          for (const [slotId, val] of Object.entries(saved.customSlots)) {
            if (!knownSlotIds.has(slotId)) continue;
            if (val === null) {
              decorState.customSlots[slotId] = null;
            } else if (typeof val === 'string') {
              const clean = safeMediaUrl(val, '');
              if (clean) decorState.customSlots[slotId] = clean;
            }
          }
        }
        if (saved.collections && typeof saved.collections === 'object') {
          for (const [k, v] of Object.entries(saved.collections)) {
            if (Object.hasOwn(decorState.collections, k) && typeof v === 'boolean') {
              setCollectionVisible(k, v);
            }
          }
        }
      }
    } catch {}
  }
  applyPreset(decorState.preset);

  function saveDecorLocal() {
    if (!isAdminPreview) return;
    const sanitizedSlots = {};
    for (const [slotId, val] of Object.entries(decorState.customSlots)) {
      if (!knownSlotIds.has(slotId)) continue;
      if (val === null) {
        sanitizedSlots[slotId] = null;
      } else if (typeof val === 'string') {
        const clean = safeMediaUrl(val, '');
        if (clean) sanitizedSlots[slotId] = clean;
      }
    }
    const payload = {
      preset: decorState.preset,
      customSlots: sanitizedSlots,
      collections: { ...decorState.collections }
    };
    try { localStorage.setItem(DECOR_STORAGE_KEY, JSON.stringify(payload)); } catch {}
  }

  // Golden-hour outdoor lighting
  scene.add(new THREE.HemisphereLight('#ffe0bc', '#564336', 0.86));
  const shadowRes = isMobile ? 1024 : 2048;

  const goldenSun = new THREE.DirectionalLight('#ffbe78', 3.15);
  goldenSun.position.set(16, 18, 12);
  goldenSun.castShadow = true;
  goldenSun.shadow.mapSize.set(shadowRes, shadowRes);
  goldenSun.shadow.camera.left = -18;
  goldenSun.shadow.camera.right = 18;
  goldenSun.shadow.camera.top = 28;
  goldenSun.shadow.camera.bottom = -32;
  goldenSun.shadow.camera.near = 2;
  goldenSun.shadow.camera.far = 65;
  goldenSun.shadow.bias = -0.0005;
  scene.add(goldenSun);

  const heroLight = new THREE.SpotLight('#fff0d8', 95, 28, Math.PI / 5.5, 0.55, 1.2);
  heroLight.position.set(0, 8.2, -19.5);
  heroLight.target.position.set(0, 1.7, -24.0);
  scene.add(heroLight, heroLight.target);

  // Drifting golden-hour sunlit motes
  const moteCount = isMobile ? 120 : 240;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 14.0;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 8.0;
    motePos[i * 3 + 2] = 19 - Math.random() * 50;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: '#ffe5bd', size: 0.055, transparent: true, opacity: 0.48 })
  );
  scene.add(motes);

  return {
    id: 'courtyard',
    name: 'Paris Courtyard',
    zoneLabels: ['01 · Limestone Forecourt', '02 · Arcade Promenade', '03 · Golden-Hour Runway'],
    introTitle: 'Enter the Paris Courtyard',
    productOverrides: {
      'elara-trench': { position: [4.2, 0, -20.5], rotationY: -0.52 }
    },
    updateBrandSign(info) {
      brandSign.updateBrand(info);
    },
    decor: {
      presets: Object.entries(CURATED_PRESETS).map(([id, p]) => ({ id, label: p.label })),
      slots: wallSlots.map((s) => ({ id: s.id, label: s.label, tier: s.tier })),
      getState: () => ({ ...decorState, collections: { ...decorState.collections } }),
      applyPreset: (key) => {
        decorState.customSlots = {};
        applyPreset(key);
        saveDecorLocal();
      },
      setSlotImage: (slotId, url) => {
        setSlotImage(slotId, url);
        saveDecorLocal();
      },
      setCollectionVisible: (key, vis) => {
        setCollectionVisible(key, vis);
        saveDecorLocal();
      }
    },
    beatPulse(beatKick, allCollected) {
      mats.matCaramelGlow.emissiveIntensity = 1.8 + beatKick * 1.1;
      mats.matRustGlow.emissiveIntensity = 2.0 + beatKick * 1.2;
      heroLight.intensity = (allCollected ? 125 : 92) + beatKick * 16;
    },
    ambientUpdate(t) {
      motes.position.y = Math.sin(t * 0.3) * 0.16;
      motes.position.x = Math.cos(t * 0.2) * 0.12;
      // Gentle golden-hour breeze sway on real-photo botanicals
      botanicalCrowns.forEach(({ crown, phase }) => {
        crown.rotation.z = Math.sin(t * 0.85 + phase) * 0.025;
      });
    },
    unlockAllGlow() {
      heroLight.intensity = 135;
    }
  };
}
