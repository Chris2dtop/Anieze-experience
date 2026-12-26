import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ANIEZE_PRODUCTS, DEFAULT_LAYOUT_SLOTS, getSlotForIndex } from './products.js';
import { createSharedMaterials } from './sets/materials.js';
import { resolveSet, SET_REGISTRY } from './sets/index.js';
import { createWalkerSystem } from './walkers.js';
import { createVideoBudget, defaultMaxPlaying } from './video-budget.js';
import { createHost } from './host.js';
import { fetchBrandContext, hydrateSessionFromHash, whenSessionChecked, getAdminSession, trackShowroomEvent } from './supabase-sync.js';
import { initAdminEditor } from './admin-editor.js';
import { escapeHtml, safeExternalUrl, safeMediaUrl, tagShopLink } from './safe.js';

const params = new URLSearchParams(window.location.search);
const BRAND_SLUG = (params.get('brand') || 'anieze').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'anieze';
const DEEP_LINK_LOOK = params.get('look') || null;
const IS_RENDER = params.get('render') === '1';
const IS_AUTOPLAY = params.get('autoplay') === '1';
const CLEAN_SHOT = params.get('clean') === '1';
const EXCLUDE_SLUGS = new Set((params.get('exclude') || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
const REEL_TARGET_SEC = Math.max(0, Number(params.get('reel') || 0));
const START_ANGLE = (params.get('startAngle') || '').trim().toLowerCase();
const IS_EMBED = window.self !== window.top;
const IS_MOBILE_UA = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches;
if (IS_RENDER || CLEAN_SHOT) document.body.classList.add('render-mode');
if (params.get('vertical') === '1') document.body.classList.add('vertical-render');

// ANIEZE's screens wait on the first frame of their own film. The white studio photo looked like a blank board from
// across the room; it stays the picture in the piece's sheet and the bag. A new film needs a new frame here.
const FILM_FIRST_FRAMES = BRAND_SLUG !== 'anieze' ? {} : {
  'shiny-jagaban': 'assets/videos/stills/jagaban.jpg',
  'nkisi-trench': 'assets/videos/stills/nkisi.jpg',
  'nomad-look-15': 'assets/videos/stills/nomad15.jpg',
  'nomad-look-21': 'assets/videos/stills/nomad21.jpg',
  'nomad-look-23': 'assets/videos/stills/nomad23.jpg',
  'elara-trench': 'assets/videos/stills/elara.jpg'
};
// They are what a visitor looks at first. Asked for here, they arrive while the room is being built; its other pictures start after that.
for (const href of Object.values(FILM_FIRST_FRAMES)) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'image', crossOrigin: 'anonymous', href }));

const HEX_COLOR_RE = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/;
function validHex(val, fallback = null) {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim()) ? val.trim() : fallback;
}

function isReservedAniezeLogo(url) {
  if (typeof url !== 'string' || !url) return false;
  const pathOnly = url.split(/[?#]/)[0];
  return /^(?:\.\/|\/)?assets\/brand\//i.test(pathOnly);
}

function buildBrandWordmarkSvgUrl(name, colorHex) {
  const label = String(name || 'ATELIER').trim().toUpperCase().slice(0, 32) || 'ATELIER';
  const fill = validHex(colorHex, '#f5f5f3');
  const safeText = escapeHtml(label);
  const w = Math.max(120, Math.ceil(label.length * 22 + 24));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="48" viewBox="0 0 ${w} 48"><text x="4" y="34" fill="${fill}" font-family="Host Grotesk, Helvetica Neue, Arial, sans-serif" font-size="28" font-weight="700" letter-spacing="4">${safeText}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Active brand state (overridden live from Supabase `brands` table)
const activeBrand = {
  id: null,
  slug: BRAND_SLUG,
  name: BRAND_SLUG === 'anieze' ? 'ANIEZE' : BRAND_SLUG.toUpperCase(),
  tagline: BRAND_SLUG === 'anieze' ? 'Paris · Interactive Atelier' : 'Interactive Showroom',
  shopUrl: 'https://aniezeshop.com/',
  instagram: BRAND_SLUG === 'anieze' ? '@anieze._' : `@${BRAND_SLUG}`,
  logoDark: BRAND_SLUG === 'anieze' ? './assets/brand/logo-black.svg' : buildBrandWordmarkSvgUrl(BRAND_SLUG, '#f5f5f3'),
  logoLight: BRAND_SLUG === 'anieze' ? './assets/brand/logo-light.svg' : buildBrandWordmarkSvgUrl(BRAND_SLUG, '#ffffff'),
  accent: BRAND_SLUG === 'anieze' ? '#a64a25' : '#c8a97e',
  bg: BRAND_SLUG === 'anieze' ? '#f4f2f3' : '#121316',
  ink: BRAND_SLUG === 'anieze' ? '#000000' : '#f5f5f3'
};

function applyBrandIdentity(brandRow) {
  if (brandRow) {
    activeBrand.id = brandRow.id || null;
    activeBrand.slug = brandRow.slug || BRAND_SLUG;
    activeBrand.name = brandRow.name || activeBrand.name;
    const rawTagline = brandRow.tagline || activeBrand.tagline;
    const sanitized = activeBrand.slug === 'anieze'
      ? rawTagline.replace(/\s*3D\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim()
      : rawTagline;
    activeBrand.tagline = sanitized || (activeBrand.slug === 'anieze' ? 'Paris · Interactive Atelier' : 'Interactive Showroom');
    activeBrand.shopUrl = safeExternalUrl(brandRow.shop_url, activeBrand.shopUrl);
    activeBrand.instagram = brandRow.instagram_handle || activeBrand.instagram;
  }

  const rootStyle = document.documentElement.style;
  if (activeBrand.slug === 'anieze') {
    delete document.documentElement.dataset.tenantTheme;
    rootStyle.removeProperty('--brand-accent');
    rootStyle.removeProperty('--brand-bg');
    rootStyle.removeProperty('--brand-ink');
    rootStyle.setProperty('--ground', '#f4f2f3');
    rootStyle.setProperty('--ink', '#000000');
    rootStyle.setProperty('--paint-main', '#a64a25');
    activeBrand.accent = '#a64a25';
    activeBrand.bg = '#f4f2f3';
    activeBrand.ink = '#000000';
    activeBrand.logoDark = safeMediaUrl(brandRow?.logo_dark_url, './assets/brand/logo-black.svg');
    activeBrand.logoLight = safeMediaUrl(brandRow?.logo_light_url, './assets/brand/logo-light.svg');
  } else {
    const pal = brandRow?.palette || {};
    let localPal = null;
    try {
      localPal = JSON.parse(localStorage.getItem('atelier_palette_' + activeBrand.slug) || 'null');
    } catch {}
    const rawBg = typeof pal.bg === 'string' ? pal.bg.trim() : '';
    const rawInk = typeof pal.ink === 'string' ? pal.ink.trim() : '';
    const isLegacyDefault = (!rawBg || rawBg.toLowerCase() === '#0f0a08')
      && (!rawInk || rawInk.toLowerCase() === '#f4f2f3');

    const accent = validHex(pal.accent) || validHex(localPal?.accent) || activeBrand.accent || '#c8a97e';
    const bg = isLegacyDefault
      ? (validHex(localPal?.bg) || validHex(rawBg) || '#121316')
      : (validHex(rawBg) || validHex(localPal?.bg) || '#121316');
    const ink = isLegacyDefault
      ? (validHex(localPal?.ink) || validHex(rawInk) || '#f5f5f3')
      : (validHex(rawInk) || validHex(localPal?.ink) || '#f5f5f3');

    activeBrand.accent = accent;
    activeBrand.bg = bg;
    activeBrand.ink = ink;

    const rawDarkLogo = safeMediaUrl(brandRow?.logo_dark_url, '');
    const rawLightLogo = safeMediaUrl(brandRow?.logo_light_url, '');
    activeBrand.logoDark = (rawDarkLogo && !isReservedAniezeLogo(rawDarkLogo))
      ? rawDarkLogo
      : buildBrandWordmarkSvgUrl(activeBrand.name, activeBrand.ink);
    activeBrand.logoLight = (rawLightLogo && !isReservedAniezeLogo(rawLightLogo))
      ? rawLightLogo
      : buildBrandWordmarkSvgUrl(activeBrand.name, '#ffffff');

    rootStyle.setProperty('--paint-main', accent);
    rootStyle.setProperty('--brand-accent', accent);
    rootStyle.setProperty('--brand-bg', bg);
    rootStyle.setProperty('--brand-ink', ink);
    document.documentElement.dataset.tenantTheme = 'custom';
  }

  document.title = `${activeBrand.name} — ${activeBrand.tagline}`;
  const cleanHost = activeBrand.shopUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  const elLogoTop = document.getElementById('brand-logo-top');
  const elCinemaLogo = document.getElementById('cinema-logo');
  const elEndLogo = document.getElementById('endcard-logo');
  if (elLogoTop) { elLogoTop.src = activeBrand.logoDark; elLogoTop.alt = activeBrand.name; }
  if (elCinemaLogo) { elCinemaLogo.src = activeBrand.logoLight; elCinemaLogo.alt = activeBrand.name; }
  if (elEndLogo) { elEndLogo.src = activeBrand.logoDark; elEndLogo.alt = activeBrand.name; }

  const elShopPill = document.getElementById('shop-pill-link');
  const elModalShop = document.getElementById('modal-shop-link');
  const elEndSub = document.getElementById('endcard-sub');
  const elEndUrl = document.getElementById('endcard-url');
  const elEndIg = document.getElementById('endcard-ig');
  const elBrandTagEl = document.querySelector('.brand-pill .tag');
  const elVipEl = document.getElementById('vip-banner');
  if (elShopPill) { elShopPill.href = tagShopLink(activeBrand.shopUrl, 'menu'); elShopPill.textContent = cleanHost; }
  if (elModalShop) { elModalShop.href = tagShopLink(activeBrand.shopUrl, 'bag'); elModalShop.textContent = `Shop on ${cleanHost}`; }
  if (elEndSub) elEndSub.textContent = activeBrand.tagline;
  if (elEndUrl) elEndUrl.textContent = cleanHost;
  if (elEndIg) elEndIg.textContent = activeBrand.instagram;
  if (elBrandTagEl && activeBrand.slug !== 'anieze') {
    elBrandTagEl.textContent = activeBrand.tagline;
  }
  if (elVipEl && activeBrand.slug !== 'anieze') {
    elVipEl.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = `${activeBrand.name} Atelier Pass Unlocked`;
    elVipEl.appendChild(strong);
    elVipEl.appendChild(document.createTextNode(' — All curated pieces collected.'));
  }
}

// ---------------------------------------------------------------------------
// 1. Renderer, Scene & Warm High-Contrast Parisian Gallery Lighting
// ---------------------------------------------------------------------------
const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({
  antialias: !IS_MOBILE_UA,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: IS_RENDER || CLEAN_SHOT
});
const maxDpr = IS_RENDER ? 2 : (IS_MOBILE_UA ? 1.75 : 2);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f0a08');
scene.fog = new THREE.FogExp2('#130d0a', 0.022);

// The reflections come from a small bright studio (lightRoom). Its graphics programs are prepared while the room is being built.
const pmrem = new THREE.PMREMGenerator(renderer);
const studio = new RoomEnvironment();
renderer.setRenderTarget(new THREE.WebGLCubeRenderTarget(16, { type: THREE.HalfFloatType }));
renderer.compile(studio, new THREE.PerspectiveCamera());
renderer.setRenderTarget(null);
function lightRoom() { scene.environment = pmrem.fromScene(studio, 0.05).texture; }
scene.environmentIntensity = 0.26;

function getAdaptiveFov() {
  const portrait = window.innerHeight > window.innerWidth;
  if (IS_RENDER && (params.get('vertical') === '1' || portrait)) return 50;
  return portrait ? 56 : 44;
}

const MIN_EXPLORE_FOV = 26;
const MAX_EXPLORE_FOV = 78;
let userZoomFov = null;
let lastViewportPortrait = window.innerHeight > window.innerWidth;

function getEffectiveFov() {
  if (mode !== 'explore' || userZoomFov === null) return getAdaptiveFov();
  return THREE.MathUtils.clamp(userZoomFov, MIN_EXPLORE_FOV, MAX_EXPLORE_FOV);
}

function setExploreFov(nextFov) {
  const clamped = THREE.MathUtils.clamp(Number(nextFov) || getAdaptiveFov(), MIN_EXPLORE_FOV, MAX_EXPLORE_FOV);
  userZoomFov = clamped;
  if (mode === 'explore') {
    camera.fov = clamped;
    camera.updateProjectionMatrix();
  }
  return clamped;
}

function computePinchedFov(startFovDeg, distanceRatio) {
  const safeRatio = THREE.MathUtils.clamp(Number(distanceRatio) || 1, 0.25, 4.0);
  const halfRad = THREE.MathUtils.degToRad(startFovDeg * 0.5);
  const zoomedHalfRad = Math.atan(Math.tan(halfRad) / safeRatio);
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(zoomedHalfRad * 2), MIN_EXPLORE_FOV, MAX_EXPLORE_FOV);
}

const camera = new THREE.PerspectiveCamera(getAdaptiveFov(), window.innerWidth / window.innerHeight, 0.1, 140);
camera.position.set(0, 1.72, 18.0);
window.__getCameraFov = () => camera.fov;

// ---------------------------------------------------------------------------
// 2 & 3. Modular 3D Environment Set Engine (?set=streetside | ?set=atelier | ?set=courtyard)
// ---------------------------------------------------------------------------
// A link that names no room, or one that does not exist, opens on the street (Chris, 22 Dec 2026).
const askedSet = String(params.get('set') || '').trim().toLowerCase();
const SET_KEY = Object.hasOwn(SET_REGISTRY, askedSet) ? askedSet : 'streetside';
const mats = createSharedMaterials();
const { matDarkWall, matPlinth, matBronze, matRustGlow, matCaramelGlow } = mats;
const gltfLoader = new GLTFLoader();
const sculpturalForms = [];

// A2 (M2.1): one shared video budget for screens, the walking model and the courtyard wall. Videos load only when
// the visitor comes near; at most 2 play on phones, 3 on desktop. Off for video exports (?render=1): all play as before.
// The walking model (lower priority) waits until the screens' videos are handed over (the video list, then the
// brand's rows), so it never grabs a slot, and downloads, before the screens arrive. If the brand rows never come,
// it is let in 15 s after the video list.
let manifestScreensSettled = false;
let brandRowsSettled = false;
let lowPriorityFallback = false;
const videoBudget = createVideoBudget({
  maxPlaying: defaultMaxPlaying(),
  enabled: !IS_RENDER,
  lowPriorityReady: () => manifestScreensSettled && (brandRowsSettled || lowPriorityFallback)
});
window.__activeVideoCount = 0;
window.__videoBudgetSnapshot = () => videoBudget.snapshot();

const setDef = resolveSet(SET_KEY);
const activeSet = setDef.build(scene, {
  isMobile: IS_MOBILE_UA,
  mats,
  gltfLoader,
  sculpturalForms,
  videoBudget
});
window.__activeSetId = activeSet.id;

const elBrandTag = document.querySelector('.brand-pill .tag');
if (elBrandTag) elBrandTag.textContent = `Paris · ${activeSet.name.replace(/^Paris\s+/i, '')}`;
const elToggleSet = document.getElementById('toggle-set');
if (elToggleSet) {
  const keys = Object.keys(SET_REGISTRY);
  const nextKey = keys[(keys.indexOf(activeSet.id) + 1) % keys.length];
  const setWord = document.createElement('span'); // "Set: " on the toolbar, "Change room" in the phone menu
  setWord.className = 'row-name';
  setWord.textContent = 'Set: ';
  const setName = document.createElement('span');
  setName.className = 'row-value';
  setName.textContent = `${activeSet.name} ⇄`;
  elToggleSet.replaceChildren(setWord, setName);
  elToggleSet.addEventListener('click', () => {
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.set('set', nextKey);
    window.location.search = nextParams.toString();
  });
}
document.querySelectorAll('.zone-btn').forEach((btn) => {
  const zi = Number(btn.dataset.zone);
  if (activeSet.zoneLabels[zi]) {
    const parts = activeSet.zoneLabels[zi].split(' · ');
    const num = document.createElement('span'); // computers only: the phone menu has room for the name alone
    num.className = 'zone-num';
    num.textContent = `${parts[0]} `;
    btn.replaceChildren(num, parts[1]?.split(' ').pop() || '');
  }
});

// ---------------------------------------------------------------------------
// 4. Real Product Display Screens (Dynamic Multi-Tenant + Living Video Loops)
// ---------------------------------------------------------------------------
const imageLoader = new THREE.ImageLoader();
// Everything asked for on arrival is in. What nobody sees at first (the backs of the displays) waits for this.
const arrived = new Promise((go) => { THREE.DefaultLoadingManager.onLoad = go; setTimeout(go, 12000); });
const interactables = [];
const productNodes = new Map();
const activeCatalog = [];
const activeVideos = [];
const STORAGE_KEY = `atelier_collected_${BRAND_SLUG}`;
const collectedSet = new Set((() => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
})());
const walkerSystem = createWalkerSystem(scene, activeVideos, {
  videoBudget,
  setId: activeSet.id,
  brandSlug: BRAND_SLUG
});

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return y;
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines++;
      line = words[i];
      if (lines >= maxLines - 1) {
        let clipped = words.slice(i).join(' ');
        while (ctx.measureText(clipped).width > maxWidth && clipped.length > 3) {
          clipped = clipped.slice(0, -4) + '…';
        }
        ctx.fillText(clipped, x, y);
        return y + lineHeight;
      }
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function createEditorialFallbackCanvas(prod, sideLabel = 'LOOK') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  const accent = validHex(prod?.accent) || validHex(activeBrand.accent) || '#c8a97e';
  const bg = validHex(activeBrand.bg) || '#141216';
  const ink = validHex(activeBrand.ink) || '#f5f4f0';

  const grad = ctx.createLinearGradient(0, 0, 512, 680);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#0b0a0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 680);

  const glow = ctx.createRadialGradient(390, 150, 10, 390, 150, 260);
  glow.addColorStop(0, `${accent}44`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 680);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 636);

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 32, 448, 616);

  ctx.fillStyle = accent;
  ctx.font = '700 16px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(activeBrand.name || 'ATELIER').toUpperCase().slice(0, 24), 52, 54);

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.65;
  ctx.textAlign = 'right';
  ctx.fillText(sideLabel, 460, 54);
  ctx.globalAlpha = 1;

  const idxText = String(prod?.index || '01').padStart(2, '0');
  ctx.fillStyle = accent;
  ctx.font = '700 92px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(idxText, 50, 118);

  ctx.fillStyle = accent;
  ctx.fillRect(52, 232, 96, 3);

  ctx.fillStyle = ink;
  ctx.font = '600 32px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
  const nextY = wrapCanvasText(ctx, prod?.title || `Look ${idxText}`, 52, 266, 408, 40, 3);

  if (prod?.price) {
    ctx.fillStyle = accent;
    ctx.font = '700 24px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(String(prod.price), 52, Math.max(nextY + 18, 410));
  }

  if (prod?.material) {
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.78;
    ctx.font = '400 18px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
    wrapCanvasText(ctx, prod.material, 52, 540, 408, 25, 3);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(52, 624, 408, 1);

  return canvas;
}

function createEditorialFallbackTex(prod, sideLabel = 'LOOK') {
  const tex = new THREE.CanvasTexture(createEditorialFallbackCanvas(prod, sideLabel));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

const fallbackDataUrlCache = new Map();
function getEditorialFallbackDataUrl(prod, sideLabel = 'LOOK') {
  const key = `${prod?.id || ''}|${prod?.index || ''}|${prod?.title || ''}|${prod?.price || ''}|${prod?.material || ''}|${activeBrand.accent}|${sideLabel}`;
  if (fallbackDataUrlCache.has(key)) return fallbackDataUrlCache.get(key);
  const url = createEditorialFallbackCanvas(prod, sideLabel).toDataURL('image/png');
  fallbackDataUrlCache.set(key, url);
  return url;
}

// photoUrl: the piece's photo when url is a film frame; it takes the screen if the frame is missing.
function loadProductTexWithFallback(url, mat, prod, sideLabel, ownedTextures, photoUrl = '', after = null) {
  const cleanUrl = safeMediaUrl(url, '');
  if (!cleanUrl) {
    const fb = createEditorialFallbackTex(prod, sideLabel);
    ownedTextures.push(fb);
    return fb;
  }
  const tex = new THREE.Texture();
  const load = () => imageLoader.load(
    cleanUrl,
    (image) => { tex.image = image; tex.needsUpdate = true; },
    undefined,
    () => {
      const fb = photoUrl
        ? loadProductTexWithFallback(photoUrl, mat, prod, sideLabel, ownedTextures)
        : createEditorialFallbackTex(prod, sideLabel);
      if (!photoUrl) ownedTextures.push(fb);
      if (mat && !mat._disposed && mat.map === tex) { // not when the film already plays
        mat.map = fb;
        mat.emissiveMap = fb;
        mat.needsUpdate = true;
      }
      tex.dispose();
    }
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  ownedTextures.push(tex);
  if (after) after.then(() => { if (mat.map === tex && !mat._disposed) load(); }); // not when the piece has changed or gone
  else load();
  return tex;
}

// For tests: what each screen shows now, 'film', or the address of its picture ('card' for the text card).
window.__screens = () => Object.fromEntries([...productNodes].map(([id, { frontMat: { map } }]) => [id, map.isVideoTexture ? 'film' : (map.image?.src || (map.isCanvasTexture ? 'card' : ''))]));

function unlockAllVideos() {
  // With the budget on, only the videos it wants start (it is the only code that plays them).
  if (videoBudget.enabled) { videoBudget.unlock(); return; }
  activeVideos.forEach(v => {
    if (v.paused) v.play().catch(() => {});
  });
}
window.addEventListener('touchstart', unlockAllVideos, { passive: true });
window.addEventListener('pointerdown', unlockAllVideos, { passive: true });

function clearNodeVideo(node) {
  if (!node) return;
  if (node.prod?.id) videoBudget.unregister(node.prod.id);
  if (node.videoEl) {
    try { node.videoEl.pause(); } catch {}
    const vIdx = activeVideos.indexOf(node.videoEl);
    if (vIdx !== -1) activeVideos.splice(vIdx, 1);
    try {
      node.videoEl.removeAttribute('src');
      node.videoEl.load();
    } catch {}
    node.videoEl = null;
    node.videoAbsUrl = null;
    node.pendingLabel = null;
  }
  if (node.videoTex) {
    node.videoTex.dispose();
    node.videoTex = null;
  }
}

function attachVideoToMonolith(productId, videoUrl, label = 'Custom Video') {
  const node = productNodes.get(productId);
  if (!node) return;
  const isBlob = typeof videoUrl === 'string' && videoUrl.startsWith('blob:');
  const cleanVideoUrl = isBlob ? videoUrl : safeMediaUrl(videoUrl, '');
  if (!cleanVideoUrl) return;

  // The same file handed over twice (the video list and the brand's row both name it, one as "./assets/..."):
  // keep the player that has it, so the file is not downloaded a second time.
  const absUrl = isBlob ? cleanVideoUrl : new URL(cleanVideoUrl, window.location.href).href;
  if (!isBlob && node.videoEl && node.videoAbsUrl === absUrl) {
    node.sourceLabel = node.videoTex ? label : node.sourceLabel;
    node.pendingLabel = label;
    return;
  }

  clearNodeVideo(node);

  // Budget-managed: no file and no autoplay until the budget picks this screen. A blob URL (admin's
  // browser-only preview) stays outside the budget and plays at once.
  const managed = videoBudget.enabled && !isBlob;
  const video = document.createElement('video');
  if (!managed) video.src = cleanVideoUrl;
  video.loop = true;
  video.muted = true;
  video.defaultMuted = true;
  video.autoplay = !managed;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('muted', '');
  video.crossOrigin = 'anonymous';
  video.preload = managed ? 'none' : (IS_MOBILE_UA ? 'metadata' : 'auto');
  node.videoEl = video;
  node.videoAbsUrl = absUrl;

  // The picture stays until the film has a frame to show: switching at "can play" left the screen black until then.
  const showFilm = () => {
    if (node.videoEl !== video || node.frontMat._disposed) return;
    const vTex = new THREE.VideoTexture(video);
    vTex.needsUpdate = true; // that frame, not the next one
    vTex.colorSpace = THREE.SRGBColorSpace;
    vTex.minFilter = THREE.LinearFilter;
    vTex.magFilter = THREE.LinearFilter;

    if (node.videoTex) node.videoTex.dispose();
    node.videoTex = vTex;
    node.frontMat.map = vTex;
    node.frontMat.emissiveMap = vTex;
    node.frontMat.emissive.set('#ffffff');
    node.frontMat.emissiveIntensity = 0.96;
    node.frontMat.fog = false;
    node.frontMat.toneMapped = false;
    node.frontMat.needsUpdate = true;
    node.sourceLabel = node.pendingLabel || label;
    if (activeProductId === productId) showPieceLine(node);
  };
  video.addEventListener('canplay', () => {
    if (node.videoEl !== video || node.frontMat._disposed) return;
    if (!managed) video.play().catch(() => {});
    if (!activeVideos.includes(video)) activeVideos.push(video);
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(showFilm);
    else showFilm();
  }, { once: true });

  if (managed) {
    const worldPos = new THREE.Vector3();
    videoBudget.register(productId, {
      video,
      src: cleanVideoUrl,
      kind: 'screen',
      getPosition: () => node.group.getWorldPosition(worldPos),
      isVisible: () => node.group.visible !== false
    });
    return;
  }
  video.load();
}

function clearMonolithNodes() {
  productNodes.forEach((node) => {
    clearNodeVideo(node);
    if (node.frontMat) node.frontMat._disposed = true;
    if (node.backMat) node.backMat._disposed = true;
    (node.ownedTextures || []).forEach((t) => { try { t.dispose(); } catch {} });
    (node.ownedMats || []).forEach((m) => { try { m.dispose(); } catch {} });
    (node.ownedGeos || []).forEach((g) => { try { g.dispose(); } catch {} });
    if (node.group) scene.remove(node.group);
    if (node.spotLight) {
      scene.remove(node.spotLight);
      node.spotLight.dispose?.();
    }
  });
  productNodes.clear();
  interactables.length = 0;
}

function spawnMonolithNode(prod, idx, total) {
  if (!prod.hasExplicitPos) {
    const override = activeSet.productOverrides?.[prod.id];
    if (override) {
      prod.position = [...override.position];
      prod.rotationY = override.rotationY;
    }
  }

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];

  const group = new THREE.Group();
  group.position.set(prod.position[0], prod.position[1], prod.position[2]);
  group.rotation.y = prod.rotationY;
  if (prod.scale && prod.scale !== 1) {
    group.scale.set(prod.scale, prod.scale, prod.scale);
  }
  group.visible = prod.isVisible !== false && !EXCLUDE_SLUGS.has(String(prod.id || '').toLowerCase());

  const isHero = Boolean(prod.isHero || prod.id === 'elara-trench' || (BRAND_SLUG === 'anieze' && idx === total - 1 && total === 6));
  const plinthW = isHero ? 2.65 : 1.78;
  const plinthH = isHero ? 0.55 : 0.48;
  const plinthD = isHero ? 1.55 : 1.15;

  const plinthGeo = new THREE.BoxGeometry(plinthW, plinthH, plinthD);
  ownedGeos.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, isHero ? matDarkWall : matPlinth);
  plinth.position.y = plinthH / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const inlayGeo = new THREE.BoxGeometry(plinthW + 0.02, 0.028, plinthD + 0.02);
  ownedGeos.push(inlayGeo);
  const inlay = new THREE.Mesh(inlayGeo, isHero ? matCaramelGlow : matRustGlow);
  inlay.position.y = plinthH - 0.02;
  group.add(inlay);

  const frameW = isHero ? 2.18 : 1.62;
  const frameH = isHero ? 2.94 : 2.20;
  const frameY = plinthH + 0.14 + frameH / 2;

  const frameGroup = new THREE.Group();
  frameGroup.position.y = frameY;

  const bezelGeo = new THREE.BoxGeometry(frameW + 0.09, frameH + 0.09, 0.07);
  ownedGeos.push(bezelGeo);
  const bezel = new THREE.Mesh(bezelGeo, matBronze);
  bezel.castShadow = true;
  frameGroup.add(bezel);

  const accentHex = validHex(prod.accent) || validHex(activeBrand.accent) || '#cf8c52';
  const haloGeo = new THREE.PlaneGeometry(frameW + 0.24, frameH + 0.24);
  const haloMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.14, side: THREE.DoubleSide });
  ownedGeos.push(haloGeo);
  ownedMats.push(haloMat);
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.z = -0.05;
  frameGroup.add(halo);

  const frontMat = new THREE.MeshStandardMaterial({
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    roughness: 0.22,
    metalness: 0.02,
    fog: false,
    toneMapped: false
  });
  const firstFrame = FILM_FIRST_FRAMES[prod.id];
  const frontTex = loadProductTexWithFallback(firstFrame || prod.frontImg, frontMat, prod, 'FRONT', ownedTextures, firstFrame ? prod.frontImg : '');
  frontMat.map = frontTex;
  frontMat.emissiveMap = frontTex;
  ownedMats.push(frontMat);

  const frontGeo = new THREE.PlaneGeometry(frameW, frameH);
  ownedGeos.push(frontGeo);
  const frontPlane = new THREE.Mesh(frontGeo, frontMat);
  frontPlane.position.z = 0.039;
  frontPlane.userData = { productId: prod.id };
  frameGroup.add(frontPlane);
  interactables.push(frontPlane);

  const backMat = new THREE.MeshStandardMaterial({
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.02,
    fog: false,
    toneMapped: false
  });
  const altTex = loadProductTexWithFallback(prod.altImg, backMat, prod, 'DETAIL', ownedTextures, '', arrived);
  backMat.map = altTex;
  backMat.emissiveMap = altTex;
  ownedMats.push(backMat);

  const backGeo = new THREE.PlaneGeometry(frameW, frameH);
  ownedGeos.push(backGeo);
  const backPlane = new THREE.Mesh(backGeo, backMat);
  backPlane.position.z = -0.039;
  backPlane.rotation.y = Math.PI;
  backPlane.userData = { productId: prod.id };
  frameGroup.add(backPlane);
  interactables.push(backPlane);

  group.add(frameGroup);

  let spotLight = null;
  if (!isHero) {
    spotLight = new THREE.SpotLight('#ffe2be', 38, 12, Math.PI / 6.2, 0.58, 1.45);
    spotLight.position.set(prod.position[0] * 0.7, 5.8, prod.position[2] + 1.5);
    spotLight.target = frameGroup;
    scene.add(spotLight);
  }

  scene.add(group);
  productNodes.set(prod.id, {
    group,
    frameGroup,
    frontMat,
    backMat,
    spotLight,
    ownedGeos,
    ownedMats,
    ownedTextures,
    baseY: frameY,
    prod,
    videoEl: null,
    videoTex: null,
    sourceLabel: prod.frontImg ? 'Real Product Photo' : 'Atelier Look Plate'
  });
}

function spawnCatalog(items) {
  clearMonolithNodes();
  activeCatalog.splice(0, activeCatalog.length, ...items);
  activeCatalog.forEach((prod, i) => {
    spawnMonolithNode(prod, i, activeCatalog.length);
  });
}

function getVisibleProducts() {
  return activeCatalog.filter((p) => {
    const n = productNodes.get(p.id);
    return n && n.group.visible !== false;
  });
}

// ---------------------------------------------------------------------------
// 5. Unified Slow Continuous 3D Walk-Through Choreography (16:9 & 9:16)
// ---------------------------------------------------------------------------
const IS_VERTICAL = params.get('vertical') === '1' || window.innerHeight > window.innerWidth;
let ACTIVE_DURATION = 96.0;
window.__ACTIVE_DURATION = ACTIVE_DURATION;

function monolithShot(prod, dist) {
  const isHero = Boolean(prod.isHero || prod.id === 'elara-trench');
  const frameY = isHero ? (0.55 + 0.14 + 2.48 / 2) : (0.48 + 0.14 + 1.94 / 2);
  const fwd = new THREE.Vector3(Math.sin(prod.rotationY), 0, Math.cos(prod.rotationY));
  const target = new THREE.Vector3(prod.position[0], frameY - 0.10, prod.position[2]);
  const pos = new THREE.Vector3(prod.position[0], frameY - 0.02, prod.position[2]).addScaledVector(fwd, dist);
  return { pos, look: target };
}

let CINEMA_KEYFRAMES = [];
let VIDEO_SYNC_TRIGGERS = [];
let CINEMA_BEATS = [];
const triggeredSyncs = new Set();

function rebuildCinemaTimeline() {
  triggeredSyncs.clear();
  const z0 = activeSet.zoneLabels[0] || '01 · The Atrium';
  const z1 = activeSet.zoneLabels[1] || '02 · Craft Corridor';
  const z2 = activeSet.zoneLabels[2] || '03 · Runway Vault';

  if (REEL_TARGET_SEC > 0) {
    const visibleProds = getVisibleProducts();
    const introPos = START_ANGLE === 'atrium_diag'
      ? new THREE.Vector3(2.8, 1.72, 16.0)
      : new THREE.Vector3(0.0, 1.88, 19.2);
    const introLook = START_ANGLE === 'atrium_diag'
      ? new THREE.Vector3(-2.8, 1.65, 9.8)
      : new THREE.Vector3(0.0, 1.65, 6.0);
    const introMidPos = START_ANGLE === 'atrium_diag'
      ? new THREE.Vector3(1.1, 1.72, 14.2)
      : new THREE.Vector3(0.0, 1.78, 14.8);

    const targetDur = Math.min(58.0, Math.max(20.0, REEL_TARGET_SEC - 2.0));
    const introDur = 3.6;
    const endcardTail = 4.0;
    const n = Math.max(1, visibleProds.length);
    const perSlot = (targetDur - introDur - endcardTail) / n;
    const transitDur = Math.min(2.6, perSlot * 0.30);
    const holdDur = Math.max(3.2, perSlot - transitDur);

    const kfs = [
      { t: 0.0, pos: introPos, look: introLook },
      { t: introDur, pos: introMidPos, look: introLook }
    ];
    const syncs = [];
    const beats = [
      { t0: 0.3, t1: introDur - 0.1, slug: null, zone: z0, eyebrow: `${activeBrand.name} · Paris`, title: activeSet.introTitle || 'Enter the Paris Atelier', sub: 'Live display screens · Couture & Runway' }
    ];

    let lastShot = { pos: introMidPos, look: introLook };
    visibleProds.forEach((prod, i) => {
      const isHero = Boolean(prod.isHero || prod.id === 'elara-trench');
      const dist = IS_VERTICAL ? (isHero ? 4.45 : 3.55) : (isHero ? 4.05 : 3.20);
      const shot = monolithShot(prod, dist);
      const tSlotStart = introDur + i * perSlot;
      const tArrive = tSlotStart + transitDur;
      const tHoldEnd = tArrive + holdDur;

      if (i > 0) {
        const prev = visibleProds[i - 1];
        const midZ = Math.max(-20, Math.min(13, (prev.position[2] + prod.position[2]) / 2 + 1.5));
        kfs.push({
          t: tSlotStart + transitDur * 0.45,
          pos: new THREE.Vector3(0.0, 1.74, midZ),
          look: new THREE.Vector3(prod.position[0] * 0.35, 1.66, prod.position[2])
        });
      }

      const driftX = prod.position[0] < 0 ? 0.12 : (prod.position[0] > 0 ? -0.12 : 0.0);
      const lookTarget = isHero
        ? new THREE.Vector3(prod.position[0] * 0.72, shot.look.y + 0.16, prod.position[2] - 0.6)
        : shot.look;
      kfs.push({ t: tArrive, pos: shot.pos, look: lookTarget });
      kfs.push({ t: tHoldEnd, pos: shot.pos.clone().add(new THREE.Vector3(driftX, 0.04, -0.14)), look: lookTarget });

      syncs.push({ t: Math.max(0, tArrive - 1.2), id: prod.id });
      const beatZone = prod.position[2] > 3 ? z0 : (prod.position[2] > -10 ? z1 : z2);
      const numStr = String(i + 1).padStart(2, '0');
      beats.push({
        t0: tArrive - 0.25,
        t1: tHoldEnd,
        slug: prod.id,
        zone: beatZone,
        eyebrow: `Piece ${numStr}${prod.price ? ' · ' + prod.price : ''}`,
        title: prod.title || `Look ${numStr}`,
        sub: prod.material || prod.story || activeBrand.tagline
      });
      lastShot = { pos: shot.pos, look: lookTarget };
    });

    // Final pull-back revealing both the angled finale screen and ANIEZE · DESIGNED IN PARIS
    kfs.push({
      t: targetDur - 1.4,
      pos: new THREE.Vector3(0.3, 1.92, -16.8),
      look: new THREE.Vector3(0.4, 2.75, -28.0)
    });
    kfs.push({
      t: targetDur,
      pos: new THREE.Vector3(0.2, 1.96, -16.4),
      look: new THREE.Vector3(0.2, 2.85, -28.5)
    });

    ACTIVE_DURATION = targetDur;
    window.__ACTIVE_DURATION = ACTIVE_DURATION;
    CINEMA_KEYFRAMES = kfs;
    VIDEO_SYNC_TRIGGERS = syncs;
    CINEMA_BEATS = beats;
    return;
  }

  if (BRAND_SLUG === 'anieze' && activeCatalog.length === 6 && activeCatalog[0]?.id === 'shiny-jagaban' && EXCLUDE_SLUGS.size === 0) {
    const pShots = activeCatalog.map((p, i) => {
      const baseDist = IS_VERTICAL ? (i === 5 ? 4.55 : 3.55) : (i === 5 ? 4.10 : 3.20);
      return monolithShot(p, baseDist);
    });
    ACTIVE_DURATION = 96.0;
    window.__ACTIVE_DURATION = ACTIVE_DURATION;
    CINEMA_KEYFRAMES = [
      { t: 0.0,  pos: new THREE.Vector3(0.0, 1.88, 19.2), look: new THREE.Vector3(0.0, 1.65, 6.0) },
      { t: 5.5,  pos: new THREE.Vector3(0.0, 1.78, 14.8), look: new THREE.Vector3(-0.6, 1.62, 6.5) },
      { t: 8.5,  pos: pShots[0].pos, look: pShots[0].look },
      { t: 16.5, pos: pShots[0].pos.clone().add(new THREE.Vector3(0.14, 0.04, -0.14)), look: pShots[0].look },
      { t: 20.0, pos: new THREE.Vector3(0.0, 1.75, 11.4), look: new THREE.Vector3(0.9, 1.60, 5.5) },
      { t: 22.2, pos: pShots[1].pos, look: pShots[1].look },
      { t: 29.8, pos: pShots[1].pos.clone().add(new THREE.Vector3(-0.14, 0.04, -0.14)), look: pShots[1].look },
      { t: 33.0, pos: new THREE.Vector3(0.0, 1.72, 4.6), look: new THREE.Vector3(0.0, 1.58, -6.0) },
      { t: 36.0, pos: pShots[2].pos, look: pShots[2].look },
      { t: 44.5, pos: pShots[2].pos.clone().add(new THREE.Vector3(0.14, 0.03, -0.14)), look: pShots[2].look },
      { t: 48.0, pos: new THREE.Vector3(0.0, 1.72, -0.2), look: new THREE.Vector3(0.8, 1.58, -8.5) },
      { t: 50.2, pos: pShots[3].pos, look: pShots[3].look },
      { t: 57.8, pos: pShots[3].pos.clone().add(new THREE.Vector3(-0.14, 0.03, -0.14)), look: pShots[3].look },
      { t: 62.0, pos: new THREE.Vector3(0.0, 1.74, -10.4), look: new THREE.Vector3(0.0, 1.68, -24.0) },
      { t: 65.5, pos: pShots[4].pos, look: pShots[4].look },
      { t: 74.0, pos: pShots[4].pos.clone().add(new THREE.Vector3(0.14, 0.03, -0.14)), look: pShots[4].look },
      { t: 77.5, pos: new THREE.Vector3(0.0, 1.80, -16.8), look: new THREE.Vector3(0.0, 1.88, -24.0) },
      { t: 80.0, pos: pShots[5].pos, look: pShots[5].look },
      { t: 92.5, pos: pShots[5].pos.clone().add(new THREE.Vector3(0.0, 0.06, -0.55)), look: pShots[5].look },
      { t: 96.0, pos: pShots[5].pos.clone().add(new THREE.Vector3(0.0, 0.06, -0.65)), look: pShots[5].look }
    ];
    VIDEO_SYNC_TRIGGERS = [
      { t: 6.8,  id: activeCatalog[0].id },
      { t: 20.5, id: activeCatalog[1].id },
      { t: 34.2, id: activeCatalog[2].id },
      { t: 48.5, id: activeCatalog[3].id },
      { t: 63.8, id: activeCatalog[4].id },
      { t: 77.5, id: activeCatalog[5].id }
    ];
    CINEMA_BEATS = [
      { t0: 0.6,  t1: 5.8,  slug: null, zone: z0, eyebrow: `${activeBrand.name} · Paris`, title: activeSet.introTitle || 'Enter the 3D Atelier', sub: 'Live display screens · Couture & Runway' },
      { t0: 8.2,  t1: 16.6, slug: activeCatalog[0].id, zone: z0, eyebrow: 'Piece 01 · €320 · 1080p 360° Screen', title: activeCatalog[0].title, sub: 'Metallic-fleck knit · Sculpted Agbada shoulders' },
      { t0: 21.8, t1: 29.8, slug: activeCatalog[1].id, zone: z0, eyebrow: 'Piece 02 · €680 · 1080p 360° Screen', title: activeCatalog[1].title, sub: 'Wool & lambskin scales · 360° atelier screen' },
      { t0: 35.6, t1: 44.5, slug: activeCatalog[2].id, zone: z1, eyebrow: 'Piece 03 · NOMAD Paris Runway', title: activeCatalog[2].title, sub: 'Structured leather moto · Floor-length draped wrap' },
      { t0: 49.8, t1: 57.8, slug: activeCatalog[3].id, zone: z1, eyebrow: 'Piece 04 · NOMAD Paris Runway', title: activeCatalog[3].title, sub: 'Hand-painted monochrome print · Wide tailored wool' },
      { t0: 65.0, t1: 74.0, slug: activeCatalog[4].id, zone: z2, eyebrow: 'Piece 05 · NOMAD Paris Runway', title: activeCatalog[4].title, sub: 'Agbada shoulder knit · Ribbed sand tailoring' },
      { t0: 79.5, t1: 92.2, slug: activeCatalog[5].id, zone: z2, eyebrow: `Piece 06 · €790 · ${activeSet.name} Finale`, title: activeCatalog[5].title, sub: 'Full-length burnished lambskin · Live boutique film' }
    ];
    return;
  }

  // Dynamic timeline for multi-tenant custom catalogs
  const visibleProds = getVisibleProducts();
  if (!visibleProds.length) {
    ACTIVE_DURATION = 18.0;
    window.__ACTIVE_DURATION = ACTIVE_DURATION;
    CINEMA_KEYFRAMES = [
      { t: 0.0,  pos: new THREE.Vector3(0.0, 1.88, 19.2), look: new THREE.Vector3(0.0, 1.65, 6.0) },
      { t: 18.0, pos: new THREE.Vector3(0.0, 1.78, -18.0), look: new THREE.Vector3(0.0, 1.65, -28.0) }
    ];
    VIDEO_SYNC_TRIGGERS = [];
    CINEMA_BEATS = [
      { t0: 0.6, t1: 14.0, slug: null, zone: z0, eyebrow: `${activeBrand.name}`, title: activeSet.introTitle || activeBrand.name, sub: activeBrand.tagline }
    ];
    return;
  }

  const kfs = [
    { t: 0.0, pos: new THREE.Vector3(0.0, 1.88, 19.2), look: new THREE.Vector3(0.0, 1.65, 6.0) },
    { t: 5.5, pos: new THREE.Vector3(0.0, 1.78, 14.8), look: new THREE.Vector3(0.0, 1.62, 6.5) }
  ];
  const syncs = [];
  const beats = [
    { t0: 0.6, t1: 5.8, slug: null, zone: z0, eyebrow: `${activeBrand.name}`, title: activeSet.introTitle || activeBrand.name, sub: activeBrand.tagline }
  ];

  let lastShot = kfs[1];
  visibleProds.forEach((prod, i) => {
    const isHero = Boolean(prod.isHero || prod.id === 'elara-trench');
    const dist = IS_VERTICAL ? (isHero ? 4.55 : 3.55) : (isHero ? 4.10 : 3.20);
    const shot = monolithShot(prod, dist);
    const tArrive = 8.5 + i * 14.0;
    const tHoldEnd = tArrive + 8.0;

    if (i > 0) {
      const prev = visibleProds[i - 1];
      const midZ = Math.max(-22, Math.min(16, (prev.position[2] + prod.position[2]) / 2 + 2.0));
      kfs.push({
        t: tArrive - 2.4,
        pos: new THREE.Vector3(0.0, 1.74, midZ),
        look: new THREE.Vector3(prod.position[0] * 0.25, 1.62, prod.position[2])
      });
    }

    const driftX = prod.position[0] < 0 ? 0.14 : (prod.position[0] > 0 ? -0.14 : 0.0);
    kfs.push({ t: tArrive, pos: shot.pos, look: shot.look });
    kfs.push({ t: tHoldEnd, pos: shot.pos.clone().add(new THREE.Vector3(driftX, 0.04, -0.14)), look: shot.look });

    syncs.push({ t: Math.max(0, tArrive - 1.7), id: prod.id });
    const beatZone = prod.position[2] > 3 ? z0 : (prod.position[2] > -10 ? z1 : z2);
    const numStr = String(i + 1).padStart(2, '0');
    beats.push({
      t0: tArrive - 0.4,
      t1: tHoldEnd,
      slug: prod.id,
      zone: beatZone,
      eyebrow: `Piece ${numStr}${prod.price ? ' · ' + prod.price : ''}`,
      title: prod.title || `Look ${numStr}`,
      sub: prod.material || prod.story || activeBrand.tagline
    });
    lastShot = shot;
  });

  const endT = 8.5 + (visibleProds.length - 1) * 14.0 + 12.5;
  kfs.push({ t: endT, pos: lastShot.pos.clone().add(new THREE.Vector3(0.0, 0.06, -0.55)), look: lastShot.look });
  ACTIVE_DURATION = endT;
  window.__ACTIVE_DURATION = ACTIVE_DURATION;
  CINEMA_KEYFRAMES = kfs;
  VIDEO_SYNC_TRIGGERS = syncs;
  CINEMA_BEATS = beats;
}

if (BRAND_SLUG === 'anieze') {
  spawnCatalog(ANIEZE_PRODUCTS.map(p => ({ ...p, position: [...p.position], isHero: p.id === 'elara-trench' })));
} else {
  applyBrandIdentity(null);
}
rebuildCinemaTimeline();

function sampleCinemaCamera(t) {
  const kfs = CINEMA_KEYFRAMES;
  if (!kfs.length) return { pos: new THREE.Vector3(0, 1.72, 18.0), look: new THREE.Vector3(0, 1.65, 6.0) };
  if (t <= kfs[0].t) return { pos: kfs[0].pos.clone(), look: kfs[0].look.clone() };
  if (t >= kfs[kfs.length - 1].t) return { pos: kfs[kfs.length - 1].pos.clone(), look: kfs[kfs.length - 1].look.clone() };
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      const raw = (t - a.t) / Math.max(0.0001, b.t - a.t);
      const s = raw * raw * (3 - 2 * raw);
      return {
        pos: a.pos.clone().lerp(b.pos, s),
        look: a.look.clone().lerp(b.look, s)
      };
    }
  }
  return { pos: kfs[0].pos.clone(), look: kfs[0].look.clone() };
}

// ---------------------------------------------------------------------------
// 6. Interactive Controls, Ambient Audio, Onboarding Hint & Gamification
// ---------------------------------------------------------------------------
let mode = (IS_RENDER || IS_AUTOPLAY) ? 'tour' : 'explore';
if (mode === 'tour') document.body.classList.add('tour-active');
let tourTime = 0;
let yaw = 0, pitch = -0.02;
let lookPointerId = null, lastX = 0, lastY = 0;
let activeProductId = null;
let showingAltImg = false;
let targetCamPos = null, targetLookAt = null;
let atPiece = false; // the arrows or a tap have taken the visitor to a piece, and they have not moved on yet
let currentPieceIdx = -1;
const keys = {};

const joyVec = { x: 0, y: 0 };
let joyPointerId = null;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const elCinemaOverlay = document.getElementById('cinema-overlay');
const elCinemaZone = document.getElementById('cinema-zone-label');
const elCinemaCard = document.getElementById('cinema-card');
const elCinemaEyebrow = document.getElementById('cinema-eyebrow');
const elCinemaTitle = document.getElementById('cinema-title');
const elCinemaSub = document.getElementById('cinema-sub');
const elCinemaEndcard = document.getElementById('cinema-endcard');

const elDrawer = document.getElementById('product-drawer');
const elDrawerIndex = document.getElementById('drawer-index');
const elDrawerImg = document.getElementById('drawer-img');
const elDrawerTitle = document.getElementById('drawer-title');
const elDrawerPrice = document.getElementById('drawer-price');
const elDrawerMaterial = document.getElementById('drawer-material');
const elDrawerStory = document.getElementById('drawer-story');
const elBtnCollect = document.getElementById('btn-collect');
const elBtnShop = document.getElementById('btn-shop');
const elBtnShareLook = document.getElementById('btn-share-look');
const elCollectedCount = document.getElementById('collected-count');
const elCollectedTotal = document.getElementById('collected-total');
const elProgressFill = document.getElementById('progress-fill');
const elToggleTour = document.getElementById('toggle-tour');

const elModal = document.getElementById('lookbook-modal');
const elModalGrid = document.getElementById('modal-grid');
const elModalTitle = document.getElementById('modal-title');
const elModalEyebrow = document.getElementById('modal-eyebrow');
const elVipBanner = document.getElementById('vip-banner');
const elShareBtn = document.getElementById('btn-share-atelier');

const elOnboard = document.getElementById('onboard-hint');
const elToggleAudio = document.getElementById('toggle-audio');
const elAudioIcon = document.getElementById('audio-icon');

const elJoystick = document.getElementById('mobile-joystick');
const elJoyKnob = document.getElementById('joy-knob');
const elStepPrev = document.getElementById('step-prev');
const elStepNext = document.getElementById('step-next');
const elStepLabel = document.getElementById('step-label');

// Rearrange existing controls on phone widths only. The room, movement and original handlers are unchanged.
const phoneHud = window.matchMedia('(max-width: 820px), (pointer: coarse)');
const elRoomMenu = document.getElementById('mobile-room-menu');
const elRoomToggle = document.getElementById('mobile-room-toggle');
const elCredits = document.getElementById('room-credits');
const elZones = document.querySelector('.hud-center');
const elAtelierTop = document.querySelector('.hud-top');
const menuMoves = [
  [elZones, document.getElementById('mobile-room-zones')],
  [elToggleSet, document.getElementById('mobile-room-actions')],
  [elToggleTour, document.getElementById('mobile-room-actions')],
  [elToggleAudio, document.getElementById('mobile-room-actions')],
  [document.getElementById('shop-pill-link'), document.getElementById('mobile-room-actions')],
  [elCredits, elRoomMenu], // the last row
  // The piece sheet: Collect beside the photo, the shop button alone at the bottom.
  [elBtnCollect, document.getElementById('drawer-collect')]
].map(([item, destination]) => {
  const slot = document.createComment('desktop control position');
  item.before(slot);
  return { item, destination, slot };
});
// Phones: the joystick shows how it is used (the words "Drag to walk", and the knob glides up by itself) until the
// visitor has walked a metre with it. No other touch takes that away; tapping the knob like a button brings it back.
const walkedKey = 'atelier_walked';
let joyMetres = 0; // walked in this touch of the joystick
const showWalkHint = (on) => document.body.classList.toggle('walk-hint', on);
try { showWalkHint(sessionStorage.getItem(walkedKey) !== '1'); } catch { showWalkHint(true); }
function countJoyWalk(metres) {
  joyMetres += metres;
  if (joyMetres < 1 || !document.body.classList.contains('walk-hint')) return;
  showWalkHint(false);
  try { sessionStorage.setItem(walkedKey, '1'); } catch {}
}
function setRoomMenu(open, returnFocus = false) {
  elRoomMenu.hidden = !open;
  elRoomToggle.setAttribute('aria-expanded', String(open));
  elRoomToggle.setAttribute('aria-label', open ? 'Close room menu' : 'Open room menu');
  if (open) {
    for (const key of Object.keys(keys)) keys[key] = false;
    elRoomMenu.querySelector('button')?.focus({ preventScroll: true });
  } else {
    elCredits.open = false;
    if (returnFocus) elRoomToggle.focus({ preventScroll: true });
  }
}
function layoutRoomHud() {
  const mobile = !IS_RENDER && !IS_AUTOPLAY && !CLEAN_SHOT && phoneHud.matches;
  elAtelierTop.classList.toggle('mobile-room-hud', mobile);
  elRoomToggle.hidden = !mobile;
  if (!mobile) setRoomMenu(false);
  for (const { item, destination, slot } of menuMoves) {
    if (mobile && item.parentNode !== destination) destination.appendChild(item);
    else if (!mobile && item.previousSibling !== slot) slot.after(item);
  }
  const setWord = elToggleSet?.querySelector('.row-name');
  if (setWord) setWord.textContent = mobile ? 'Change room' : 'Set: ';
}
layoutRoomHud();
phoneHud.addEventListener('change', layoutRoomHud);
elRoomToggle.addEventListener('click', () => setRoomMenu(elRoomMenu.hidden, !elRoomMenu.hidden));
elRoomMenu.addEventListener('click', event => {
  if (event.target.closest('.zone-btn, #toggle-tour, #toggle-set')) setRoomMenu(false, true);
});
window.addEventListener('pointerdown', event => {
  if (!elRoomMenu.hidden && !elRoomMenu.contains(event.target) && !elRoomToggle.contains(event.target)) setRoomMenu(false);
  // Computers: a click elsewhere closes the credits card. In the phone menu that would move the rows under the finger,
  // and the tap would go to the wrong one: there they close with the menu.
  if (!phoneHud.matches && !elCredits.contains(event.target)) elCredits.open = false;
}, { capture: true, passive: true });
if (elOnboard) { // computers only
  const dismissOnboard = () => elOnboard.classList.add('hidden');
  setTimeout(dismissOnboard, 5500);
  window.addEventListener('pointerdown', dismissOnboard, { capture: true, passive: true, once: true });
  window.addEventListener('keydown', dismissOnboard, { passive: true, once: true });
}

const ambientAudio = new Audio();
ambientAudio.preload = 'none'; // 3 MB: it comes when the visitor asks for sound
ambientAudio.src = './assets/audio/tech_house_vibes.mp3';
ambientAudio.loop = true;
ambientAudio.volume = 0.35;

// B2.1: Chris's real cut-out welcome clip, standing in the Atelier and Street-Side rooms (ANIEZE only; nothing for
// ?render=1). A still until the visitor walks within 5 m, then the clip plays once through the shared video budget.
// Quiet during the guided film and while a piece or the bag is open. The soundtrack dips while his voice is on.
const host = createHost(scene, {
  setId: activeSet.id,
  brandSlug: BRAND_SLUG,
  videoBudget,
  isRender: IS_RENDER,
  isActive: () => mode === 'explore' && !elDrawer?.classList.contains('open') && !elModal?.classList.contains('open'),
  onVoiceChange: (on) => { ambientAudio.volume = on ? 0.1 : 0.35; },
  onFaceRequest: () => faceChris(),
  // On a phone the "Chris is here" button would sit on top of a piece the visitor has just been taken to.
  hideMeet: () => phoneHud.matches && atPiece
});
// Turn the visitor to face Chris (the "Chris is here" button).
function faceChris() {
  targetCamPos = null;
  atPiece = false;
  yaw = Math.atan2(-(host.spot.x - camera.position.x), -(host.spot.z - camera.position.z));
  pitch = -0.04;
}
// For the host check and its screenshots: stand the visitor at (x, z), facing Chris (or down the aisle).
window.__host = host ? {
  snapshot: () => host.snapshot(),
  replay: () => host.replay(),
  standAt: (x, z, face = true) => {
    targetCamPos = null;
    camera.position.set(x, 1.72, z);
    if (face) faceChris(); else { yaw = 0; pitch = -0.04; }
  },
  tapPoint: () => {
    const v = new THREE.Vector3(host.spot.x, host.spot.y + 1.15, host.spot.z).project(camera);
    return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight };
  }
} : null;
let audioPlaying = false;

if (elToggleAudio) {
  elToggleAudio.addEventListener('click', () => {
    if (audioPlaying) {
      ambientAudio.pause();
      audioPlaying = false;
      elToggleAudio.classList.remove('playing');
      elToggleAudio.setAttribute('aria-pressed', 'false');
      if (elAudioIcon) elAudioIcon.textContent = '🔇';
    } else {
      ambientAudio.play().then(() => {
        audioPlaying = true;
        elToggleAudio.classList.add('playing');
        elToggleAudio.setAttribute('aria-pressed', 'true');
        if (elAudioIcon) elAudioIcon.textContent = '🔊';
      }).catch(() => {});
    }
  });
}

function buildDeepLinkUrl(lookSlug = null) {
  const u = new URL(window.location.origin + window.location.pathname);
  if (activeBrand.slug !== 'anieze') u.searchParams.set('brand', activeBrand.slug);
  u.searchParams.set('set', activeSet.id);
  if (lookSlug) u.searchParams.set('look', lookSlug);
  return u.toString();
}

if (elShareBtn) {
  elShareBtn.addEventListener('click', async () => {
    const shareUrl = buildDeepLinkUrl(activeProductId);
    if (navigator.share) {
      try {
        await navigator.share({ title: `${activeBrand.name} — Interactive 3D Showroom`, text: `Explore ${activeBrand.name} in 3D`, url: shareUrl });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      elShareBtn.textContent = 'Link Copied ✓';
      setTimeout(() => { elShareBtn.textContent = 'Share 3D Showroom Link'; }, 2200);
    } catch {
      elShareBtn.textContent = shareUrl;
    }
  });
}

if (elBtnShareLook) {
  elBtnShareLook.addEventListener('click', async () => {
    if (!activeProductId) return;
    const url = buildDeepLinkUrl(activeProductId);
    try {
      await navigator.clipboard.writeText(url);
      elBtnShareLook.textContent = 'Direct Look Link Copied ✓';
      setTimeout(() => { elBtnShareLook.textContent = 'Copy direct link to this look'; }, 2200);
    } catch {
      elBtnShareLook.textContent = url;
    }
  });
}

if (elBtnShop) {
  elBtnShop.addEventListener('click', () => {
    trackShowroomEvent({
      brandId: activeBrand.id,
      setSlug: activeSet.id,
      itemSlug: activeProductId,
      eventType: 'cta_click',
      meta: { href: elBtnShop.href }
    });
  });
}

if (elJoystick && elJoyKnob) {
  const maxR = 32;
  const updateJoy = (clientX, clientY) => {
    const rect = elJoystick.querySelector('.joy-ring').getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    elJoyKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    joyVec.x = dx / maxR;
    joyVec.y = -dy / maxR;
    if (Math.abs(joyVec.x) > 0.08 || Math.abs(joyVec.y) > 0.08) {
      atPiece = false;
      targetCamPos = null;
      targetLookAt = null;
    }
  };

  elJoystick.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    joyPointerId = e.pointerId;
    joyMetres = 0;
    elJoystick.setPointerCapture(e.pointerId);
    elJoyKnob.classList.add('active');
    updateJoy(e.clientX, e.clientY);
  });

  elJoystick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  });

  const resetJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null;
    joyVec.x = 0;
    joyVec.y = 0;
    if (e.type === 'pointerup' && joyMetres < 0.1) showWalkHint(true); // tapped, not dragged
    elJoyKnob.classList.remove('active');
    elJoyKnob.style.transform = 'translate3d(0, 0, 0)';
  };
  elJoystick.addEventListener('pointerup', resetJoy);
  elJoystick.addEventListener('pointercancel', resetJoy);
}

function updateProgressUI() {
  const visibleProds = getVisibleProducts();
  const total = Math.max(1, visibleProds.length);
  const count = visibleProds.filter(p => collectedSet.has(p.id)).length;
  elCollectedCount.textContent = String(count);
  if (elCollectedTotal) elCollectedTotal.textContent = String(visibleProds.length);
  elProgressFill.style.width = `${(count / total) * 100}%`;
  if (visibleProds.length > 0 && count === visibleProds.length) {
    activeSet.unlockAllGlow();
    elModalEyebrow.textContent = `Showroom Unlocked · ${count} / ${visibleProds.length} Collected`;
    elModalTitle.textContent = `Your curated ${activeBrand.name} drop is ready`;
    if (elVipBanner) elVipBanner.classList.add('show');
  } else {
    elModalEyebrow.textContent = 'Your Atelier Bag';
    elModalTitle.textContent = `Discover all ${visibleProds.length} pieces to unlock the drop`;
    if (elVipBanner) elVipBanner.classList.remove('show');
  }
  if (elModal.classList.contains('open')) renderLookbookGrid();
}

function openBag() {
  renderLookbookGrid();
  elModal.classList.add('open');
}
arrived.then(renderLookbookGrid); // its photos come once the room is in (asked for together with the shop windows, they were fetched twice)

function renderLookbookGrid() {
  const visibleProds = getVisibleProducts();
  elModalGrid.innerHTML = visibleProds.map(p => {
    const unlocked = collectedSet.has(p.id);
    const safeHref = escapeHtml(tagShopLink(safeExternalUrl(p.url, activeBrand.shopUrl || '#'), p.id));
    const safeImgUrl = safeMediaUrl(p.frontImg, '') || getEditorialFallbackDataUrl(p, 'FRONT');
    const safeImg = escapeHtml(safeImgUrl);
    const safeTitle = escapeHtml(p.title);
    const safePrice = escapeHtml(p.price);
    return `
      <a class="mini-card ${unlocked ? '' : 'locked'}" href="${safeHref}" target="_blank" rel="noopener">
        <img fetchpriority="low" src="${safeImg}" alt="${safeTitle}" />
        <div class="mini-card-title">${safeTitle}</div>
        <div class="mini-card-price">${unlocked ? safePrice + ' · Shop →' : 'Undiscovered'}</div>
      </a>
    `;
  }).join('');

  const imgs = elModalGrid.querySelectorAll('img');
  imgs.forEach((img, idx) => {
    const prod = visibleProds[idx];
    if (!prod) return;
    img.addEventListener('error', () => {
      const fb = getEditorialFallbackDataUrl(prod, 'FRONT');
      if (img.src !== fb) img.src = fb;
    }, { once: true });
  });
}
updateProgressUI();

// The visitor's own direction takes over when the walk to a piece ends: point it at the piece too, or the view snaps
// back to where they looked before (after a look link: the end wall).
function keepFacingTarget() {
  const dir = targetLookAt.clone().sub(targetCamPos).normalize();
  yaw = Math.atan2(-dir.x, -dir.z);
  pitch = Math.asin(Math.max(-0.45, Math.min(0.45, dir.y)));
}

function focusPiece(idx, openDrawer = false) {
  const visibleProds = getVisibleProducts();
  if (!visibleProds.length) return;
  const safeIdx = ((idx % visibleProds.length) + visibleProds.length) % visibleProds.length;
  currentPieceIdx = safeIdx;
  const p = visibleProds[safeIdx];
  const node = productNodes.get(p.id);
  if (!node) return;
  atPiece = true;

  if (elStepLabel) elStepLabel.textContent = `${String(safeIdx + 1).padStart(2, '0')} / ${String(visibleProds.length).padStart(2, '0')}`;
  const portrait = window.innerHeight > window.innerWidth;
  const isHero = Boolean(p.isHero || p.id === 'elara-trench');
  const dist = isHero ? (portrait ? 4.4 : 3.8) : (portrait ? 3.55 : 3.15);
  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), node.group.rotation.y);
  targetCamPos = new THREE.Vector3(node.group.position.x, 1.72, node.group.position.z).addScaledVector(forward, dist);
  targetLookAt = new THREE.Vector3(node.group.position.x, node.baseY - 0.08, node.group.position.z);
  keepFacingTarget();

  const zPos = node.group.position.z;
  const zoneIdx = zPos > 3 ? 0 : (zPos > -10 ? 1 : 2);
  document.querySelectorAll('.zone-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.zone) === zoneIdx));

  if (openDrawer) openProductDrawer(p.id);
}

if (elStepPrev && elStepNext) {
  elStepPrev.addEventListener('click', () => {
    mode = 'explore';
    document.body.classList.remove('tour-active');
    closeProductDrawer();
    const visibleCount = Math.max(1, getVisibleProducts().length);
    focusPiece(currentPieceIdx <= 0 ? visibleCount - 1 : currentPieceIdx - 1, false);
  });
  elStepNext.addEventListener('click', () => {
    mode = 'explore';
    document.body.classList.remove('tour-active');
    closeProductDrawer();
    focusPiece(currentPieceIdx + 1, false);
  });
}

// The look open in the drawer (a ?look= link, a tap, the step buttons) keeps its screen video playing.
let drawerPinnedId = null;
const tourPinnedIds = new Set(); // filled by refreshTourPins (guided film)
function setDrawerPin(id) {
  if (drawerPinnedId && drawerPinnedId !== id && !tourPinnedIds.has(drawerPinnedId)) videoBudget.unpin(drawerPinnedId);
  drawerPinnedId = id || null;
  if (drawerPinnedId) videoBudget.pin(drawerPinnedId);
}

function closeProductDrawer() {
  setDrawerPin(null);
  elDrawer.classList.remove('open');
  elDrawer.setAttribute('aria-hidden', 'true');
  activeProductId = null;
  targetCamPos = null;
}

function openProductDrawer(id) {
  const node = productNodes.get(id);
  if (!node || !node.group.visible) return;
  activeProductId = id;
  atPiece = true;
  setDrawerPin(id);
  showPieceInDrawer(node);
  elDrawer.classList.add('open');
  elDrawer.setAttribute('aria-hidden', 'false');
  // A piece link opens before the brand is known: it is counted as soon as it is, after the visit itself.
  brandContextDone.then(() => trackShowroomEvent({
    brandId: activeBrand.id,
    setSlug: activeSet.id,
    itemSlug: id,
    eventType: 'look_click'
  }));
}

// "Piece 03 · The Craft Corridor · NOMAD Paris Runway" on computers; phones show "Piece 03".
function showPieceLine(node) {
  const where = document.createElement('span');
  where.className = 'drawer-where';
  where.textContent = ` · ${node.prod.zone} · ${node.sourceLabel}`;
  elDrawerIndex.replaceChildren(`Piece ${node.prod.index}`, where);
}

// The sheet's words, photo and buttons, and the walk to the piece. Used again when saved details change an open piece.
function showPieceInDrawer(node) {
  const p = node.prod;
  showingAltImg = false;
  const visibleProds = getVisibleProducts();
  currentPieceIdx = visibleProds.findIndex(item => item.id === p.id);
  if (elStepLabel && currentPieceIdx >= 0) {
    elStepLabel.textContent = `${String(currentPieceIdx + 1).padStart(2, '0')} / ${String(visibleProds.length).padStart(2, '0')}`;
  }

  showPieceLine(node);
  document.getElementById('drawer-scroll').scrollTop = 0;
  const frontFb = getEditorialFallbackDataUrl(p, 'FRONT');
  elDrawerImg.dataset.fallbackSrc = frontFb;
  elDrawerImg.src = safeMediaUrl(p.frontImg, '') || frontFb;
  elDrawerImg.alt = p.title;
  elDrawerTitle.textContent = p.title;
  elDrawerPrice.textContent = p.price;
  elDrawerMaterial.textContent = p.material;
  elDrawerStory.textContent = p.story;
  elBtnShop.href = tagShopLink(safeExternalUrl(p.url, activeBrand.shopUrl || '#'), p.id);
  elBtnShop.textContent = p.ctaLabel || (p.ctaType === 'enquire' ? 'Enquire about this look →' : (p.ctaType === 'edition' ? 'Reserve numbered Edition →' : `Shop on ${activeBrand.name} →`));

  const isCol = collectedSet.has(p.id);
  elBtnCollect.textContent = isCol ? 'Collected in your Atelier Bag ✓' : 'Collect piece (+1)';
  elBtnCollect.classList.toggle('collected', isCol);

  const portrait = window.innerHeight > window.innerWidth;
  const isHero = Boolean(p.isHero || p.id === 'elara-trench');
  const dist = isHero ? (portrait ? 4.4 : 3.8) : (portrait ? 3.55 : 3.15);
  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), node.group.rotation.y);
  targetCamPos = new THREE.Vector3(node.group.position.x, 1.75, node.group.position.z).addScaledVector(forward, dist);
  targetLookAt = new THREE.Vector3(node.group.position.x, node.baseY, node.group.position.z);
  keepFacingTarget();
}

// A piece link (?look=) opens its piece at once: ANIEZE's pieces are built in, so a slow or silent database cannot leave
// the visitor in an empty room. Another brand's pieces come with its saved rows, so its link opens then. Only once: a
// sheet the visitor has closed stays closed.
let lookLinkOpened = false;
function openLookLink() {
  if (lookLinkOpened || IS_RENDER || !productNodes.get(DEEP_LINK_LOOK)?.group.visible) return;
  lookLinkOpened = true;
  openProductDrawer(DEEP_LINK_LOOK);
}

elDrawerImg.addEventListener('error', () => {
  const fb = elDrawerImg.dataset.fallbackSrc;
  if (fb && elDrawerImg.src !== fb) elDrawerImg.src = fb;
});

document.getElementById('drawer-close').addEventListener('click', closeProductDrawer);

document.getElementById('angle-toggle').addEventListener('click', () => {
  if (!activeProductId) return;
  const node = productNodes.get(activeProductId);
  if (!node) return;
  const p = node.prod;
  showingAltImg = !showingAltImg;
  const sideLabel = showingAltImg ? 'DETAIL' : 'FRONT';
  const fb = getEditorialFallbackDataUrl(p, sideLabel);
  elDrawerImg.dataset.fallbackSrc = fb;
  elDrawerImg.src = safeMediaUrl(showingAltImg ? p.altImg : p.frontImg, '') || fb;
});

elBtnCollect.addEventListener('click', () => {
  if (!activeProductId) return;
  collectedSet.add(activeProductId);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(collectedSet))); } catch {}
  elBtnCollect.textContent = 'Collected in your Atelier Bag ✓';
  elBtnCollect.classList.add('collected');
  updateProgressUI();
  trackShowroomEvent({
    brandId: activeBrand.id,
    setSlug: activeSet.id,
    itemSlug: activeProductId,
    eventType: 'collect'
  });
  const visibleProds = getVisibleProducts();
  const collectedCount = visibleProds.filter(p => collectedSet.has(p.id)).length;
  if (visibleProds.length > 0 && collectedCount === visibleProds.length) {
    setTimeout(openBag, 450);
  }
});

document.getElementById('open-lookbook').addEventListener('click', openBag);
document.getElementById('modal-close').addEventListener('click', () => elModal.classList.remove('open'));
elModal.addEventListener('click', (e) => { if (e.target === elModal) elModal.classList.remove('open'); });

const ZONE_VIEWS = [
  { pos: new THREE.Vector3(0, 1.72, 16.5), yaw: 0 },
  { pos: new THREE.Vector3(0, 1.72, 2.5), yaw: 0 },
  { pos: new THREE.Vector3(0, 1.72, -11.5), yaw: 0 }
];
document.querySelectorAll('.zone-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    mode = 'explore';
    userZoomFov = null;
    camera.fov = getAdaptiveFov();
    camera.updateProjectionMatrix();
    document.body.classList.remove('tour-active');
    elToggleTour.textContent = 'Watch Film';
    elCinemaOverlay.classList.remove('visible');
    elCinemaEndcard.classList.remove('show');
    closeProductDrawer();
    atPiece = false;
    const idx = Number(btn.dataset.zone);
    document.querySelectorAll('.zone-btn').forEach(b => b.classList.toggle('active', b === btn));
    targetCamPos = ZONE_VIEWS[idx].pos.clone();
    targetLookAt = new THREE.Vector3(0, 1.65, ZONE_VIEWS[idx].pos.z - 8);
    yaw = ZONE_VIEWS[idx].yaw;
    pitch = -0.02;
  });
});

elToggleTour.addEventListener('click', () => {
  if (mode === 'tour') {
    mode = 'explore';
    camera.fov = getEffectiveFov();
    camera.updateProjectionMatrix();
    document.body.classList.remove('tour-active');
    elToggleTour.textContent = 'Watch Film';
    elCinemaOverlay.classList.remove('visible');
    elCinemaEndcard.classList.remove('show');
  } else {
    mode = 'tour';
    camera.fov = getAdaptiveFov();
    camera.updateProjectionMatrix();
    tourTime = 0;
    document.body.classList.add('tour-active');
    closeProductDrawer();
    elToggleTour.textContent = 'Exit Film';
    elCinemaOverlay.classList.add('visible');
    trackShowroomEvent({ brandId: activeBrand.id, setSlug: activeSet.id, eventType: 'film_start' });
  }
});

const activeCanvasPointers = new Map();
let pointerPinchStartDist = 0;
let pointerPinchStartFov = camera.fov;
let activeTouchPinch = false;
let touchPinchStartDist = 0;
let touchPinchStartFov = camera.fov;
let gestureStartFov = camera.fov;
let pinchSuppressTapUntil = 0;

function getTargetTouchDist(touches) {
  if (!touches || touches.length < 2) return 0;
  return Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
}

renderer.domElement.addEventListener('touchstart', (e) => {
  if (mode !== 'explore') return;
  if (e.targetTouches.length >= 2) {
    if (e.cancelable) e.preventDefault();
    lookPointerId = null;
    activeTouchPinch = true;
    pinchSuppressTapUntil = performance.now() + 260;
    touchPinchStartDist = Math.max(8, getTargetTouchDist(e.targetTouches));
    touchPinchStartFov = camera.fov;
  }
}, { passive: false });

renderer.domElement.addEventListener('touchmove', (e) => {
  if (!activeTouchPinch || mode !== 'explore') return;
  if (e.targetTouches.length >= 2) {
    if (e.cancelable) e.preventDefault();
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
    const dist = getTargetTouchDist(e.targetTouches);
    if (dist > 0 && touchPinchStartDist > 0) {
      setExploreFov(computePinchedFov(touchPinchStartFov, dist / touchPinchStartDist));
    }
  }
}, { passive: false });

const endTouchPinch = (e) => {
  if (!activeTouchPinch) return;
  if (!e.targetTouches || e.targetTouches.length < 2) {
    activeTouchPinch = false;
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
  }
};
renderer.domElement.addEventListener('touchend', endTouchPinch, { passive: true });
renderer.domElement.addEventListener('touchcancel', endTouchPinch, { passive: true });

// WebKit / Instagram WKWebView native GestureEvent fallback & bounce guard
renderer.domElement.addEventListener('gesturestart', (e) => {
  if (e.cancelable) e.preventDefault();
  if (mode === 'explore') {
    gestureStartFov = camera.fov;
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
  }
}, { passive: false });
renderer.domElement.addEventListener('gesturechange', (e) => {
  if (e.cancelable) e.preventDefault();
  if (!activeTouchPinch && mode === 'explore' && typeof e.scale === 'number' && e.scale > 0) {
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
    setExploreFov(computePinchedFov(gestureStartFov, e.scale));
  }
}, { passive: false });
renderer.domElement.addEventListener('gestureend', (e) => {
  if (e.cancelable) e.preventDefault();
  pinchSuppressTapUntil = performance.now() + 260;
}, { passive: false });

// Trackpad / wheel zoom for desktop
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode !== 'explore') return;
  e.preventDefault();
  const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
  setExploreFov(computePinchedFov(camera.fov, factor));
}, { passive: false });

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (mode !== 'explore' || e.pointerId === joyPointerId) return;
  activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activeCanvasPointers.size >= 2 || activeTouchPinch) {
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
    const pts = [...activeCanvasPointers.values()];
    if (pts.length >= 2) {
      pointerPinchStartDist = Math.max(8, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      pointerPinchStartFov = camera.fov;
    }
    return;
  }
  if (lookPointerId !== null) return;
  lookPointerId = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  renderer.domElement.dataset.downX = e.clientX;
  renderer.domElement.dataset.downY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (activeCanvasPointers.has(e.pointerId)) {
    activeCanvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (mode === 'explore' && activeCanvasPointers.size >= 2) {
    lookPointerId = null;
    pinchSuppressTapUntil = performance.now() + 260;
    if (!activeTouchPinch && pointerPinchStartDist > 0) {
      const pts = [...activeCanvasPointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 0) {
        setExploreFov(computePinchedFov(pointerPinchStartFov, dist / pointerPinchStartDist));
      }
    }
    return;
  }
  if (e.pointerId !== lookPointerId || mode !== 'explore' || activeTouchPinch) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  targetCamPos = null;
  atPiece = false;
  const sens = IS_MOBILE_UA ? 0.0046 : 0.0032;
  yaw -= dx * sens;
  pitch = Math.max(-0.45, Math.min(0.45, pitch - dy * (sens * 0.78)));
});
const endLook = (e) => {
  activeCanvasPointers.delete(e.pointerId);
  if (activeCanvasPointers.size < 2) pointerPinchStartDist = 0;
  if (e.pointerId !== lookPointerId) return;
  lookPointerId = null;
  const moved = Math.hypot(
    e.clientX - Number(renderer.domElement.dataset.downX || 0),
    e.clientY - Number(renderer.domElement.dataset.downY || 0)
  );
  if (moved < 10 && mode === 'explore' && !activeTouchPinch && performance.now() >= pinchSuppressTapUntil) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactables, false);
    // A tap on Chris replays his welcome (unless a product screen is in front of him).
    if (host && host.handleTap(raycaster, hits.length ? hits[0].distance : Infinity)) return;
    if (hits.length > 0 && hits[0].object.userData.productId) {
      const hitNode = productNodes.get(hits[0].object.userData.productId);
      if (hitNode && hitNode.group.visible) {
        openProductDrawer(hits[0].object.userData.productId);
      }
    }
  }
};
window.addEventListener('pointerup', endLook);
window.addEventListener('pointercancel', (e) => {
  activeCanvasPointers.delete(e.pointerId);
  if (activeCanvasPointers.size < 2) pointerPinchStartDist = 0;
  if (e.pointerId === lookPointerId) lookPointerId = null;
});

window.addEventListener('keydown', (e) => {
  if (!elRoomMenu.hidden) {
    if (e.code === 'Escape') { e.preventDefault(); setRoomMenu(false, true); }
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Escape') {
    elCredits.open = false;
    closeProductDrawer();
    elModal.classList.remove('open');
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

window.addEventListener('resize', () => {
  const nowPortrait = window.innerHeight > window.innerWidth;
  if (nowPortrait !== lastViewportPortrait) {
    lastViewportPortrait = nowPortrait;
    userZoomFov = null;
  }
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = getEffectiveFov();
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Live Multi-Tenant Supabase Sync + Admin Editor + Deep-Link Hydration
// ---------------------------------------------------------------------------
let adminController = null;
function ensureAdminEditor() {
  if (adminController || IS_RENDER) return;
  adminController = initAdminEditor({
    scene,
    camera,
    renderer,
    activeSetId: activeSet.id,
    activeSet,
    activeBrand,
    productNodes,
    interactables,
    walkerSystem,
    attachVideoToMonolith,
    onVisibilityChanged: updateProgressUI
  });
  if (activeBrand.id && adminController.refreshFromScene) {
    adminController.refreshFromScene(activeBrand);
  }
}

hydrateSessionFromHash();
if (params.get('admin') === '1' || getAdminSession().token) {
  ensureAdminEditor();
}
whenSessionChecked().then((sess) => {
  if (sess && sess.token) ensureAdminEditor();
});

function buildCatalogItemFromRow(row, idx, total) {
  const rawSlug = typeof row.slug === 'string' ? row.slug.trim() : '';
  const id = rawSlug.replace(/[^a-zA-Z0-9_-]/g, '') || `look-${String(idx + 1).padStart(2, '0')}`;
  const slot = getSlotForIndex(idx, total);
  const override = activeSet.productOverrides?.[id];

  const hasExplicitPos = row.pos_x !== null && row.pos_x !== undefined && Number.isFinite(Number(row.pos_x))
    && row.pos_y !== null && row.pos_y !== undefined && Number.isFinite(Number(row.pos_y))
    && row.pos_z !== null && row.pos_z !== undefined && Number.isFinite(Number(row.pos_z));

  const position = hasExplicitPos
    ? [Number(row.pos_x), Number(row.pos_y), Number(row.pos_z)]
    : (override?.position ? [...override.position] : [...slot.position]);

  const hasRot = row.rot_y !== null && row.rot_y !== undefined && Number.isFinite(Number(row.rot_y));
  const rotationY = hasRot ? Number(row.rot_y) : (override?.rotationY ?? slot.rotationY);

  const hasScale = row.scale !== null && row.scale !== undefined && Number.isFinite(Number(row.scale)) && Number(row.scale) > 0;
  const scale = hasScale ? Number(row.scale) : 1;

  const indexStr = String(idx + 1).padStart(2, '0');
  const zone = position[2] > 3
    ? (activeSet.zoneLabels[0]?.split(' · ').pop() || 'Zone 01')
    : (position[2] > -10
      ? (activeSet.zoneLabels[1]?.split(' · ').pop() || 'Zone 02')
      : (activeSet.zoneLabels[2]?.split(' · ').pop() || 'Zone 03'));

  return {
    id,
    index: indexStr,
    zone,
    title: row.title || `Look ${indexStr}`,
    category: row.category || 'Collection',
    price: row.price || '',
    material: row.material || '',
    story: row.story || '',
    ctaType: row.cta_type || 'shopify',
    ctaLabel: row.cta_label || '',
    url: safeExternalUrl(row.cta_url, activeBrand.shopUrl || 'https://aniezeshop.com/'),
    frontImg: safeMediaUrl(row.front_img, ''),
    altImg: safeMediaUrl(row.alt_img, ''),
    videoUrl: safeMediaUrl(row.video_url, ''),
    position,
    rotationY,
    scale,
    hasExplicitPos,
    isHero: Boolean(slot.isHero && !hasExplicitPos),
    isVisible: row.is_visible !== false,
    accent: activeBrand.accent || '#cf8c52'
  };
}

const brandContextDone = fetchBrandContext(BRAND_SLUG, activeSet.id, { decor: activeSet.decor, walkers: walkerSystem }).then(({ brand, items, connected, decor }) => {
  window.__supabaseConnected = connected;
  if (brand) {
    applyBrandIdentity(brand);
    if (activeBrand.slug !== 'anieze') activeSet.updateBrandSign?.({ // ANIEZE's own sign is up already: painting it again showed plain letters for a moment
      slug: activeBrand.slug,
      name: activeBrand.name,
      tagline: activeBrand.tagline,
      accent: activeBrand.accent,
      confirmed: true
    });
  } else if (BRAND_SLUG !== 'anieze') {
    applyBrandIdentity({ slug: BRAND_SLUG });
    activeSet.updateBrandSign?.({ slug: BRAND_SLUG, confirmed: false });
  }

  if (decor && activeSet.decor) {
    if (!decor.preset) {
      activeSet.decor.applyPreset('editorial_mix');
      if (decor.customSlots && typeof decor.customSlots === 'object') {
        for (const [slotId, url] of Object.entries(decor.customSlots)) {
          if (url === null) {
            activeSet.decor.setSlotImage(slotId, null);
          } else if (typeof url === 'string') {
            const clean = safeMediaUrl(url, '');
            if (clean) activeSet.decor.setSlotImage(slotId, clean);
          }
        }
      }
    }
    for (const k of ['upperWalls', 'lowerWalls', 'planters', 'busts']) {
      if (!Object.hasOwn(decor.collections || {}, k)) {
        activeSet.decor.setCollectionVisible(k, true);
      }
    }
    if (typeof decor.walkers !== 'boolean') {
      walkerSystem.setVisible?.(true);
    }
  }

  if (connected && items.length > 0) {
    const monolithRows = items.filter(r => r.item_type === 'monolith' || !r.item_type);
    if (BRAND_SLUG === 'anieze') {
      const bySlug = new Map(monolithRows.map(r => [r.slug, r]));
      const openNode = productNodes.get(activeProductId);
      const shown = JSON.stringify(openNode?.prod);
      productNodes.forEach((node, slug) => {
        const row = bySlug.get(slug);
        if (!row || row.is_visible === false || EXCLUDE_SLUGS.has(String(slug || '').toLowerCase())) {
          node.group.visible = false;
          return;
        }
        node.group.visible = true;
        const px = Number(row.pos_x);
        const py = Number(row.pos_y);
        const pz = Number(row.pos_z);
        const ry = Number(row.rot_y);
        const setOverride = activeSet.productOverrides?.[slug];
        const isLegacyCenteredFinale = slug === 'elara-trench'
          && Number.isFinite(px) && Number.isFinite(pz)
          && Math.abs(px) < 0.05 && Math.abs(pz + 24.0) < 0.25
          && (!Number.isFinite(ry) || Math.abs(ry) < 0.05);

        if (isLegacyCenteredFinale && setOverride) {
          node.group.position.set(setOverride.position[0], setOverride.position[1], setOverride.position[2]);
          node.prod.position = [...setOverride.position];
          node.group.rotation.y = setOverride.rotationY;
          node.prod.rotationY = setOverride.rotationY;
        } else {
          if (Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz)) {
            node.group.position.set(px, py, pz);
            node.prod.position = [px, py, pz];
          }
          if (Number.isFinite(ry)) {
            node.group.rotation.y = ry;
            node.prod.rotationY = ry;
          }
        }
        if (row.scale && Number(row.scale) !== 1) node.group.scale.set(Number(row.scale), Number(row.scale), Number(row.scale));
        if (row.title) node.prod.title = row.title;
        if (row.price) node.prod.price = row.price;
        if (row.material) node.prod.material = row.material;
        if (row.story) node.prod.story = row.story;
        if (row.cta_type) node.prod.ctaType = row.cta_type;
        if (row.cta_url) {
          const safeCta = safeExternalUrl(row.cta_url, '');
          if (safeCta) node.prod.url = safeCta;
        }
        if (row.front_img) {
          const safeFront = safeMediaUrl(row.front_img, '');
          if (safeFront && safeFront !== node.prod.frontImg) {
            node.prod.frontImg = safeFront;
            const nextFrontTex = loadProductTexWithFallback(safeFront, node.frontMat, node.prod, 'FRONT', node.ownedTextures);
            node.frontMat.map = nextFrontTex;
            node.frontMat.emissiveMap = nextFrontTex;
            node.frontMat.needsUpdate = true;
          }
        }
        if (row.alt_img) {
          const safeAlt = safeMediaUrl(row.alt_img, '');
          if (safeAlt && safeAlt !== node.prod.altImg) {
            node.prod.altImg = safeAlt;
            const nextAltTex = loadProductTexWithFallback(safeAlt, node.backMat, node.prod, 'DETAIL', node.ownedTextures, '', arrived);
            node.backMat.map = nextAltTex;
            node.backMat.emissiveMap = nextAltTex;
            node.backMat.needsUpdate = true;
          }
        }
        if (row.video_url) {
          const safeVid = safeMediaUrl(row.video_url, '');
          if (safeVid) attachVideoToMonolith(slug, safeVid, 'Brand Video');
        }
      });
      // A piece link is already open: show what was saved for that piece, or close it if the brand hides it.
      if (openNode && !openNode.group.visible) closeProductDrawer();
      else if (openNode && JSON.stringify(openNode.prod) !== shown) showPieceInDrawer(openNode);
    } else {
      const visibleRows = monolithRows.filter(r => r.is_visible !== false);
      const dynamicItems = visibleRows.map((row, idx) => buildCatalogItemFromRow(row, idx, visibleRows.length));
      spawnCatalog(dynamicItems);
      dynamicItems.forEach((prod) => {
        if (prod.videoUrl) attachVideoToMonolith(prod.id, prod.videoUrl, 'Brand Video');
      });
    }
    rebuildCinemaTimeline();
    updateProgressUI();
    if (IS_RENDER && !IS_AUTOPLAY) {
      updateSceneAtTime(tourTime);
      renderer.render(scene, camera);
    }
  }

  adminController?.refreshFromScene?.(activeBrand);

  const safeDeepLinkSlug = DEEP_LINK_LOOK && activeCatalog.some(p => p.id === DEEP_LINK_LOOK) ? DEEP_LINK_LOOK : null;
  if (!IS_RENDER) {
    trackShowroomEvent({
      brandId: activeBrand.id,
      setSlug: activeSet.id,
      itemSlug: safeDeepLinkSlug,
      eventType: IS_EMBED ? 'embed_view' : 'view'
    });
  }

  openLookLink();
}).catch(() => {});

const manifestScreensDone = fetch('./assets/videos/manifest.json')
  .then(r => r.ok ? r.json() : null)
  .then(manifest => {
    if (!manifest || !manifest.screens || BRAND_SLUG !== 'anieze') return;
    return Promise.allSettled(Object.entries(manifest.screens).map(([id, cfg]) => {
      if (!cfg || !cfg.video) return null;
      return fetch(cfg.video, { method: 'HEAD' }).then(res => {
        if (res.ok) attachVideoToMonolith(id, cfg.video, cfg.sourceLabel || 'Video Loop');
      }).catch(() => {});
    }));
  })
  .catch(() => {});
manifestScreensDone.then(() => {
  manifestScreensSettled = true;
  setTimeout(() => { lowPriorityFallback = true; }, 15000);
});
brandContextDone.then(() => { brandRowsSettled = true; });

// ---------------------------------------------------------------------------
// 7. Scene Update & Deterministic Frame-Stepping Hook
// ---------------------------------------------------------------------------
function updateSceneAtTime(t) {
  let idx = 0;
  productNodes.forEach((node) => {
    node.frameGroup.position.y = node.baseY + Math.sin(t * 1.15 + idx * 1.1) * 0.024;
    idx++;
  });
  sculpturalForms.forEach((b, bi) => {
    b.rotation.y = Math.sin(t * 0.35 + bi * 1.5) * 0.14;
  });
  activeSet.ambientUpdate(t);
  walkerSystem.update(t, camera);

  const BPM = 124;
  const beatPhase = (t * (BPM / 60)) % 1;
  const beatKick = Math.pow(1 - beatPhase, 3.2);
  activeSet.beatPulse(beatKick, collectedSet.size === getVisibleProducts().length && getVisibleProducts().length > 0);

  if (mode === 'tour') {
    VIDEO_SYNC_TRIGGERS.forEach((tr) => {
      if (t >= tr.t && !triggeredSyncs.has(tr.id)) {
        triggeredSyncs.add(tr.id);
        const node = productNodes.get(tr.id);
        if (node && node.videoEl && node.group.visible) {
          try {
            node.videoEl.currentTime = 0;
            // With the budget on, the screen is pinned (see refreshTourPins) and the budget plays it.
            if (!videoBudget.enabled) node.videoEl.play().catch(() => {});
          } catch {}
        }
      }
    });

    const sample = sampleCinemaCamera(t);
    const pos = sample.pos;
    const look = sample.look;

    const gaitY = Math.sin(t * 3.2) * 0.011 + beatKick * 0.008;
    const gaitX = Math.cos(t * 1.6) * 0.007;
    camera.position.set(pos.x + gaitX, pos.y + gaitY, pos.z);
    camera.lookAt(look);

    if (!CLEAN_SHOT) {
      elCinemaOverlay.classList.add('visible');
      const activeBeat = CINEMA_BEATS.find(b => t >= b.t0 && t <= b.t1);
      const beatHidden = activeBeat?.slug && productNodes.get(activeBeat.slug)?.group.visible === false;
      if (activeBeat && !beatHidden) {
        elCinemaZone.textContent = activeBeat.zone;
        elCinemaEyebrow.textContent = activeBeat.eyebrow;
        elCinemaTitle.textContent = activeBeat.title;
        elCinemaSub.textContent = activeBeat.sub;
        elCinemaCard.classList.add('show');
      } else {
        elCinemaCard.classList.remove('show');
      }
      elCinemaEndcard.classList.toggle('show', t >= ACTIVE_DURATION - 3.5);
    } else {
      elCinemaOverlay.classList.remove('visible');
      elCinemaEndcard.classList.remove('show');
    }
  }
}

window.__setRenderTime = (t) => {
  mode = 'tour';
  tourTime = t;
  window.__tourTime = tourTime;
  window.__tourDone = tourTime >= ACTIVE_DURATION;
  updateSceneAtTime(t);
  renderer.render(scene, camera);
};
window.__tourTime = 0;
window.__tourDone = false;
window.__atelierReady = true;
openLookLink();

// Guided film: the screen the film is showing and the next one (3 s ahead, so it has loaded) are pinned.
function refreshTourPins() {
  const want = new Set();
  if (mode === 'tour') {
    let current = null;
    let next = null;
    VIDEO_SYNC_TRIGGERS.forEach((tr) => {
      if (tr.t <= tourTime && (!current || tr.t >= current.t)) current = tr;
      if (tr.t > tourTime && tr.t - tourTime <= 3 && (!next || tr.t < next.t)) next = tr;
    });
    [current, next].forEach((tr) => {
      const node = tr && productNodes.get(tr.id);
      if (node && node.group.visible) want.add(tr.id);
    });
  }
  tourPinnedIds.forEach((id) => {
    if (!want.has(id)) {
      tourPinnedIds.delete(id);
      if (id !== drawerPinnedId) videoBudget.unpin(id);
    }
  });
  want.forEach((id) => {
    if (!tourPinnedIds.has(id)) { tourPinnedIds.add(id); videoBudget.pin(id); }
  });
}

// The budget decides 4 times a second, not every frame.
let lastBudgetTick = -Infinity;
function tickVideoBudget() {
  if (!videoBudget.enabled) return;
  const now = performance.now();
  if (now - lastBudgetTick < 250) return;
  lastBudgetTick = now;
  refreshTourPins();
  videoBudget.update(camera.position);
  window.__activeVideoCount = videoBudget.playingCount();
}

const clock = new THREE.Clock();
let roomGraphicsLost = false;
renderer.domElement.addEventListener('webglcontextlost', () => {
  roomGraphicsLost = true;
  ambientAudio.pause();
  for (const { id } of videoBudget.snapshot()) videoBudget.unregister(id);
  for (const video of activeVideos) video.pause?.();
}, { once: true });
function animate() {
  if ((IS_RENDER && !IS_AUTOPLAY) || roomGraphicsLost) return;
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.getElapsedTime();

  if (mode === 'tour') {
    tourTime += dt;
    if (IS_AUTOPLAY) {
      if (tourTime >= ACTIVE_DURATION) tourTime = ACTIVE_DURATION;
    } else if (tourTime > ACTIVE_DURATION + 0.5) {
      tourTime = 0;
      triggeredSyncs.clear();
    }
    window.__tourTime = tourTime;
    window.__tourDone = tourTime >= ACTIVE_DURATION;
    updateSceneAtTime(tourTime);
  } else {
    updateSceneAtTime(elapsed);
    if (targetCamPos) {
      camera.position.lerp(targetCamPos, 0.08);
      if (targetLookAt) camera.lookAt(targetLookAt);
      if (camera.position.distanceTo(targetCamPos) < 0.05) targetCamPos = null;
    } else {
      const speed = 5.2 * dt;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      if (keys.KeyW || keys.ArrowUp) camera.position.addScaledVector(fwd, speed);
      if (keys.KeyS || keys.ArrowDown) camera.position.addScaledVector(fwd, -speed);
      if (keys.KeyA || keys.ArrowLeft) camera.position.addScaledVector(right, -speed);
      if (keys.KeyD || keys.ArrowRight) camera.position.addScaledVector(right, speed);
      if (Math.abs(joyVec.y) > 0.05) camera.position.addScaledVector(fwd, speed * joyVec.y);
      if (Math.abs(joyVec.x) > 0.05) camera.position.addScaledVector(right, speed * joyVec.x);
      if (joyPointerId !== null) countJoyWalk(speed * Math.hypot(joyVec.x, joyVec.y));
      camera.position.x = Math.max(-5.2, Math.min(5.2, camera.position.x));
      camera.position.z = Math.max(-27.5, Math.min(19.5, camera.position.z));
      camera.position.y = 1.72;
      const lookDir = new THREE.Vector3(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch)
      );
      camera.lookAt(camera.position.clone().add(lookDir));
    }
  }
  if (host) host.update(dt, camera);
  tickVideoBudget();
  renderer.render(scene, camera);
}

// A phone's first visit has some 20 graphics programs to prepare (it keeps them for the next one). The first frame would wait
// for them one by one, 3 s on a Mac. So: ask for all of them at once, and draw when they are ready.
async function openRoom() {
  lightRoom();
  renderer.compile(scene, camera);
  const asked = performance.now();
  while (performance.now() - asked < 5000 && !renderer.info.programs.every((program) => program.isReady())) await new Promise((go) => setTimeout(go, 16));
  if (roomGraphicsLost) throw new Error('The graphics were lost while the room opened');
  animate();
}

if (IS_RENDER) {
  lightRoom();
  if (IS_AUTOPLAY) animate();
  else {
    updateSceneAtTime(0);
    renderer.render(scene, camera);
  }
}
export const roomOpen = IS_RENDER ? Promise.resolve() : openRoom(); // index.html shows the room when it is drawn
