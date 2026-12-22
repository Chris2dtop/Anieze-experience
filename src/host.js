// B2.1: Chris's real cut-out welcome clip standing in the live rooms (Chris chose "B, room light" on 11 Dec 2026).
//
// What the visitor sees:
//   - from afar, a still picture of Chris (56 KB) standing on the floor, with a soft contact + cast shadow;
//   - within 5 m (walking the room, not during the guided film or with a piece open), the clip plays once: the still
//     fades into the video, captions show, then it fades back to the still; a tap on him replays it;
//   - his voice is muxed natively inside the single MP4 (starts muted for autoplay; "Hear Chris" unmutes with
//     hardware-locked A/V sync and zero drift-correction overhead).
//
// What it costs: nothing on arrival but the still. The muxed clip (1.8 MB) is handed to the shared video budget
// (src/video-budget.js) only when it should play, so it never downloads from afar and never holds a slot from afar;
// while it plays it is pinned, which still counts inside the 2 (phone) / 3 (desktop) cap. Captions (0.2 KB) load on
// first play.
//
// Off (nothing built, nothing requested) for video exports (?render=1), for brands other than ANIEZE (Chris is the
// ANIEZE host; the showroom is shared by other brands), and in rooms without a spot (the Courtyard).
//
// Runtime media lives in assets/host/live/ (only the 3 runtime files; raw/ and work/ are git-ignored).
import * as THREE from 'three';

const MEDIA_BASE = './assets/host/live/';

export const HOST_MEDIA = {
  id: 'chris_host_welcome',
  video: 'chris_host_welcome_stacked_alpha.mp4',
  captions: 'chris_host_welcome.en.vtt',
  still: 'chris_host_still_stacked_alpha.jpg',
  widthPx: 640,
  heightPx: 1130,
  gutterPx: 8,
  duration: 8.63,
  height: 2.5, // card height in metres (1.85 m body + hat and shoes)
  aspect: 0.5664,
  padBottomPx: 50,
  yOffset: -0.025 // sinks the flat-cut soles 2.5 cm so the floor hides the cut
};

// Brands that show the host (Chris is ANIEZE's founder).
export const HOST_BRANDS = ['anieze'];

// Where he stands, per room, and the room-matched Side B light.
export const HOST_SPOTS = {
  atelier: {
    // Entrance, right of the aisle, shifted 0.5 m right so the product screen at (3.6, 8.2) is clear behind him.
    pos: [2.75, 0, 12.6],
    floorY: 0,
    look: {
      roomTint: '#ffeed8', tintMix: 0.16, exposure: 1.03,
      rimColor: '#ffe0ad', rimStrength: 0.24, rimDir: [0.45, 0.85],
      groundColor: '#1d100a', groundStrength: 0.34,
      fogColor: '#14241d', fogDensity: 0.0085,
      shadowOffset: [-0.22, -0.38], shadowScale: [0.96, 1.52], shadowRotY: 0.45, shadowOpacity: 0.72
    }
  },
  streetside: {
    // On the raised right-hand sidewalk (top at y 0.18), near where the visitor arrives (0, 18): 7.7 m away, so the
    // "Chris is here" button shows on arrival. In front of the first screen (3.6, 8.2), between the lamp (6.32, 16.7)
    // and the planter (6.92, 5.5). Moved from (6.7, -5) after Chris's iPhone test (11 Dec): there he was 24 m away,
    // off a phone screen and behind that screen.
    pos: [6.7, 0.18, 14.2],
    floorY: 0.18,
    look: {
      roomTint: '#e6ecf8', tintMix: 0.13, exposure: 1.06,
      rimColor: '#ffca85', rimStrength: 0.28, rimDir: [0.76, 0.58],
      groundColor: '#393b42', groundStrength: 0.28,
      fogColor: '#343e52', fogDensity: 0.0055,
      shadowOffset: [-0.36, 0.12], shadowScale: [1.42, 0.92], shadowRotY: -0.22, shadowOpacity: 0.66
    }
  }
};

const TRIGGER_M = 5.0; // plays once when the visitor comes this close, with him on screen
const IN_VIEW_NDC = 0.85; // "on screen": his chest inside the middle 85% of the screen's width (and in front)
const BUTTON_M = 8.0; // "Hear Chris" shows within this distance (once his clip has been handed over)
const ABANDON_M = 9.0; // walking this far away mid-clip stops it (it can play again on the next approach)
const FADE_IN_S = 0.35;
const FADE_OUT_S = 0.45;
const REFUSED_S = 0.8; // ready but still paused this long with the voice on: the phone refused the sound

// ---------------------------------------------------------------------------------------------------------------
// Captions (WebVTT)
function parseVttTime(str) {
  const parts = String(str).trim().split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(str) || 0;
}

export function parseVtt(raw) {
  const cues = [];
  const blocks = String(raw || '').replace(/\r\n/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx < 0) continue;
    const [startStr, endStr] = lines[arrowIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const text = lines.slice(arrowIdx + 1).join(' ').trim();
    if (text) cues.push({ start: parseVttTime(startStr), end: parseVttTime(endStr), text });
  }
  return cues;
}

// ---------------------------------------------------------------------------------------------------------------
// Side B material: stacked-alpha still/video crossfade (premultiplied, no dark halo), room tint, 4-tap edge rim light,
// floor bounce near the shoes, gentle room fog. Both textures use NoColorSpace so still and video match seamlessly.
function createHostMaterial({ videoTex, stillTex, look }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uVideoMap: { value: videoTex },
      uStillMap: { value: stillTex },
      uBlend: { value: 0.0 },
      uWidthPx: { value: HOST_MEDIA.widthPx },
      uHeightPx: { value: HOST_MEDIA.heightPx },
      uGutterPx: { value: HOST_MEDIA.gutterPx },
      uRoomTint: { value: new THREE.Color(look.roomTint) },
      uTintMix: { value: look.tintMix },
      uExposure: { value: look.exposure },
      uRimColor: { value: new THREE.Color(look.rimColor) },
      uRimStrength: { value: look.rimStrength },
      uRimDir: { value: new THREE.Vector2(...look.rimDir).normalize() },
      uGroundColor: { value: new THREE.Color(look.groundColor) },
      uGroundStrength: { value: look.groundStrength },
      uFogColor: { value: new THREE.Color(look.fogColor) },
      uFogDensity: { value: look.fogDensity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vViewDist;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uVideoMap;
      uniform sampler2D uStillMap;
      uniform float uBlend;
      uniform float uWidthPx;
      uniform float uHeightPx;
      uniform float uGutterPx;
      uniform vec3 uRoomTint;
      uniform float uTintMix;
      uniform float uExposure;
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform vec2 uRimDir;
      uniform vec3 uGroundColor;
      uniform float uGroundStrength;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vViewDist;

      vec4 sampleStacked(sampler2D tex, vec2 uv) {
        float totalW = max(2.0, uWidthPx * 2.0 + uGutterPx);
        float leftMaxU = uWidthPx / totalW;
        float rightMinU = (uWidthPx + uGutterPx) / totalW;
        float insetU = 2.0 / totalW;
        float insetV = 1.5 / max(1.0, uHeightPx);
        vec2 cUv = clamp(uv, 0.0, 1.0);
        float v = mix(insetV, 1.0 - insetV, cUv.y);
        float uRgb = mix(insetU, leftMaxU - insetU, cUv.x);
        float uAlpha = mix(rightMinU + insetU, 1.0 - insetU, cUv.x);
        vec3 rgb = texture2D(tex, vec2(uRgb, v)).rgb;
        float a = dot(texture2D(tex, vec2(uAlpha, v)).rgb, vec3(0.299, 0.587, 0.114));
        return vec4(rgb, a);
      }

      float sampleAlphaOnly(sampler2D tex, vec2 uv) {
        float totalW = max(2.0, uWidthPx * 2.0 + uGutterPx);
        float rightMinU = (uWidthPx + uGutterPx) / totalW;
        float insetU = 2.0 / totalW;
        float insetV = 1.5 / max(1.0, uHeightPx);
        vec2 cUv = clamp(uv, 0.0, 1.0);
        float v = mix(insetV, 1.0 - insetV, cUv.y);
        float uAlpha = mix(rightMinU + insetU, 1.0 - insetU, cUv.x);
        return dot(texture2D(tex, vec2(uAlpha, v)).rgb, vec3(0.299, 0.587, 0.114));
      }

      void main() {
        vec4 st = sampleStacked(uStillMap, vUv);
        vec4 vd = (uBlend > 0.001) ? sampleStacked(uVideoMap, vUv) : st;

        // Premultiplied crossfade: no dark halo while the front-facing still fades into the side-on first frame.
        vec3 preSt = st.rgb * st.a;
        vec3 preVd = vd.rgb * vd.a;
        float alpha = mix(st.a, vd.a, uBlend);
        vec3 col = (alpha > 0.001) ? (mix(preSt, preVd, uBlend) / alpha) : vec3(0.0);

        float edgeX = smoothstep(0.0, 0.01, vUv.x) * smoothstep(1.0, 0.99, vUv.x);
        float edgeY = smoothstep(0.0, 0.005, vUv.y) * smoothstep(1.0, 0.99, vUv.y);
        alpha *= edgeX * edgeY;
        if (alpha < 0.04) discard;

        // 1. Room white balance
        col = col * uExposure;
        col = mix(col, col * uRoomTint, uTintMix);

        // 2. Light wrap from the mask edge (mobile-friendly 4-tap cross on the dominant alpha map)
        vec2 step1 = vec2(6.0 / max(1.0, uWidthPx), 6.0 / max(1.0, uHeightPx));
        bool useVideoAlpha = uBlend >= 0.5;
        float aR = useVideoAlpha ? sampleAlphaOnly(uVideoMap, vUv + vec2(step1.x, 0.0)) : sampleAlphaOnly(uStillMap, vUv + vec2(step1.x, 0.0));
        float aL = useVideoAlpha ? sampleAlphaOnly(uVideoMap, vUv - vec2(step1.x, 0.0)) : sampleAlphaOnly(uStillMap, vUv - vec2(step1.x, 0.0));
        float aU = useVideoAlpha ? sampleAlphaOnly(uVideoMap, vUv + vec2(0.0, step1.y)) : sampleAlphaOnly(uStillMap, vUv + vec2(0.0, step1.y));
        float aD = useVideoAlpha ? sampleAlphaOnly(uVideoMap, vUv - vec2(0.0, step1.y)) : sampleAlphaOnly(uStillMap, vUv - vec2(0.0, step1.y));
        vec2 grad = vec2(aL - aR, aD - aU);
        float gradMag = length(grad);
        if (gradMag > 0.015) {
          vec2 rimNormal = grad / gradMag;
          float rimFacing = pow(max(0.0, dot(rimNormal, normalize(uRimDir))), 1.35);
          float upperBodyMask = smoothstep(0.36, 0.68, vUv.y);
          float rimBand = smoothstep(0.04, 0.62, gradMag) * upperBodyMask * smoothstep(0.25, 0.85, alpha);
          col += uRimColor * (rimFacing * rimBand * uRimStrength);
        }

        // 3. Floor bounce near the shoes and trouser hems
        float footGround = 1.0 - smoothstep(0.04, 0.26, vUv.y);
        col = mix(col, col * (vec3(0.65) + uGroundColor * 0.65), footGround * uGroundStrength);

        // 4. Gentle room fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
        col = mix(col, uFogColor, clamp(fogFactor * 0.45, 0.0, 0.28));

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(1.0, 0.56);
  const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 102);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.36)');
  g.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

function makeCastShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 118, 12, 128, 134, 118);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------------------------------------------------------
// On-screen captions and the "Hear Chris" button (styled in src/styles.css).
function createHostUi() {
  const wrap = document.createElement('div');
  wrap.className = 'host-ui';
  wrap.id = 'host-ui';
  const caption = document.createElement('div');
  caption.className = 'host-caption';
  caption.id = 'host-caption';
  caption.setAttribute('aria-live', 'polite');
  const hear = document.createElement('button');
  hear.type = 'button';
  hear.className = 'host-hear';
  hear.id = 'host-hear';
  hear.textContent = '🔊 Hear Chris';
  hear.setAttribute('aria-label', "Hear Chris's welcome");
  wrap.append(caption, hear);
  document.body.appendChild(wrap);
  return { wrap, caption, hear };
}

// ---------------------------------------------------------------------------------------------------------------
/**
 * Puts the host in the room, or returns null when this room / brand / mode has none.
 * @param {THREE.Scene} scene
 * @param {{ setId: string, brandSlug: string, videoBudget: object, isRender: boolean,
 *           isActive?: () => boolean, onVoiceChange?: (on: boolean) => void, onFaceRequest?: () => void,
 *           hideMeet?: () => boolean }} opts
 */
export function createHost(scene, { setId, brandSlug, videoBudget, isRender = false, isActive = () => true, onVoiceChange = null, onFaceRequest = null, hideMeet = () => false } = {}) {
  const spot = HOST_SPOTS[String(setId || '').toLowerCase()];
  if (isRender || !spot || !HOST_BRANDS.includes(String(brandSlug || '').toLowerCase())) return null;
  if (!videoBudget || !videoBudget.enabled) return null;

  const budgetId = `host:${HOST_MEDIA.id}`;
  const [sx, , sz] = spot.pos;
  const floorY = spot.floorY;
  const cardH = HOST_MEDIA.height;
  const cardW = cardH * HOST_MEDIA.aspect;
  const padBottomM = (HOST_MEDIA.padBottomPx / HOST_MEDIA.heightPx) * cardH;
  const rankPos = { x: sx, y: floorY + 1.5, z: sz };

  // Still (loads on arrival: 56 KB). The host stays hidden until it has loaded.
  const stillTex = new THREE.TextureLoader().load(
    MEDIA_BASE + HOST_MEDIA.still,
    () => { root.visible = true; },
    undefined,
    () => { root.visible = false; failed = true; }
  );
  // Both stillTex and videoTex use NoColorSpace because createHostMaterial is a raw ShaderMaterial (toneMapped: false)
  // that outputs directly without sRGB re-encoding.
  stillTex.colorSpace = THREE.NoColorSpace;
  stillTex.minFilter = THREE.LinearFilter;
  stillTex.magFilter = THREE.LinearFilter;
  stillTex.generateMipmaps = false;

  const material = createHostMaterial({ videoTex: stillTex, stillTex, look: spot.look });

  const root = new THREE.Group();
  root.name = 'host';
  root.position.set(sx, 0, sz);
  root.visible = false;

  const billboard = new THREE.Group();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), material);
  card.name = 'host-card';
  // The sole row (50 px above the bottom of the clip) sits on the floor, sunk 2.5 cm so the floor hides the flat cut.
  card.position.y = floorY + cardH / 2 - padBottomM + HOST_MEDIA.yOffset;
  card.renderOrder = 5;
  billboard.add(card);

  // Tap target: a narrow invisible box around his body so taps beside him still reach product screens behind.
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 1.9, 0.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.name = 'host-tap';
  hitProxy.position.y = floorY + 0.98;
  billboard.add(hitProxy);
  root.add(billboard);

  const look = spot.look;
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.56),
    new THREE.MeshBasicMaterial({ map: makeContactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.94 })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = floorY + 0.012;
  const cast = new THREE.Mesh(
    new THREE.PlaneGeometry(look.shadowScale[0], look.shadowScale[1]),
    new THREE.MeshBasicMaterial({ map: makeCastShadowTexture(), transparent: true, depthWrite: false, opacity: look.shadowOpacity })
  );
  cast.rotation.x = -Math.PI / 2;
  cast.rotation.z = look.shadowRotY;
  cast.position.set(look.shadowOffset[0], floorY + 0.009, look.shadowOffset[1]);
  root.add(cast, contact);
  scene.add(root);

  const ui = createHostUi();

  // ---- state
  let failed = false;
  let video = null; // created on first play (no network request on arrival)
  let videoTex = null;
  let registered = false;
  let wantsPlay = false; // controls whether the video budget may play the clip
  let state = 'idle'; // idle | starting | playing | done
  let playedOnce = false;
  let hasFrame = false;
  let blend = 0;
  let lastDist = Infinity;
  let cues = null; // captions, fetched on first play
  let captionText = '';
  let voiceOn = false;
  let plays = 0;
  let refusedFor = 0;
  let soundRefusals = 0;

  function loadCaptions() {
    if (cues) return;
    cues = [];
    fetch(MEDIA_BASE + HOST_MEDIA.captions)
      .then((r) => (r.ok ? r.text() : ''))
      .then((raw) => { cues = parseVtt(raw); })
      .catch(() => {});
  }

  function applyMuteState() {
    if (!video) return;
    video.muted = !voiceOn;
    video.defaultMuted = !voiceOn;
    if (voiceOn) video.removeAttribute('muted');
    else video.setAttribute('muted', '');
  }

  function ensureVideo() {
    if (video) return;
    video = document.createElement('video');
    video.loop = false;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.crossOrigin = 'anonymous';
    video.preload = 'none';
    applyMuteState();

    videoTex = new THREE.VideoTexture(video);
    videoTex.colorSpace = THREE.NoColorSpace;
    videoTex.minFilter = THREE.LinearFilter;
    videoTex.magFilter = THREE.LinearFilter;
    videoTex.generateMipmaps = false;
    material.uniforms.uVideoMap.value = videoTex;

    video.addEventListener('playing', () => {
      if (!wantsPlay) return;
      state = 'playing';
    });
    video.addEventListener('timeupdate', () => { if (!video.paused && video.currentTime > 0) hasFrame = true; });
    video.addEventListener('ended', () => {
      wantsPlay = false;
      videoBudget.unpin(budgetId);
      state = 'done';
      playedOnce = true;
    });

    // Registered once: re-registering would download the clip again. isVisible() says when it may play.
    videoBudget.register(budgetId, {
      video,
      src: MEDIA_BASE + HOST_MEDIA.video,
      kind: 'host',
      priority: 0,
      getPosition: () => rankPos,
      // Not once the clip has reached its end: the budget's tick can come before the 'ended' event, and play() on an
      // ended video starts it again from the top (with his voice on, the first word would be heard again).
      isVisible: () => wantsPlay && !video.ended
    });
    registered = true;
  }

  function start() {
    if (failed) return;
    ensureVideo();
    loadCaptions();
    applyMuteState();
    if (state === 'done' || video.ended) { try { video.currentTime = 0; } catch {} }
    hasFrame = false;
    wantsPlay = true;
    state = 'starting';
    plays++;
    // Pinned while he speaks: gets a slot inside the 2 / 3 cap even if a screen is nearer.
    videoBudget.pin(budgetId);
  }

  function stop() {
    wantsPlay = false;
    if (registered) videoBudget.unpin(budgetId);
    if (video && !video.paused) { try { video.pause(); } catch {} }
    if (!playedOnce && video) { try { video.currentTime = 0; } catch {} }
    state = playedOnce ? 'done' : 'idle';
  }

  // One button, two jobs: "Chris is here →" while near but off screen, then "Hear Chris" to unmute native MP4 audio.
  let cue = null; // 'meet' | 'hear' | null
  let cueSide = 1; // +1: he is to the visitor's right
  function renderButton() {
    if (cue === 'meet') {
      ui.hear.classList.remove('on');
      ui.hear.textContent = cueSide > 0 ? '👋 Chris is here →' : '← 👋 Chris is here';
      ui.hear.setAttribute('aria-label', 'Turn to Chris');
      ui.hear.removeAttribute('aria-pressed');
    } else {
      ui.hear.classList.toggle('on', voiceOn);
      ui.hear.textContent = voiceOn ? '🔊 Voice on · tap to mute' : '🔊 Hear Chris';
      ui.hear.setAttribute('aria-label', voiceOn ? "Mute Chris's voice" : "Hear Chris's welcome");
      ui.hear.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
    }
  }

  function setVoice(on) {
    voiceOn = on;
    applyMuteState();
    renderButton();
    if (typeof onVoiceChange === 'function') { try { onVoiceChange(on); } catch {} }
  }

  ui.hear.addEventListener('click', (e) => {
    e.stopPropagation();
    if (cue === 'meet') {
      if (typeof onFaceRequest === 'function') { try { onFaceRequest(); } catch {} }
      if (state === 'idle' || state === 'done') start();
      return;
    }
    if (voiceOn) {
      setVoice(false);
      return;
    }
    setVoice(true);
    if (state === 'idle' || state === 'done') {
      start();
    }
    // Inside the user gesture: unlock unmuted playback immediately on iOS Safari.
    if (video && video.src) {
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  });

  const tmpCam = new THREE.Vector3();
  const chest = new THREE.Vector3(sx, floorY + 1.2, sz);
  const tmpNdc = new THREE.Vector3();
  let inView = false;
  const tmpRight = new THREE.Vector3();
  function isOnScreen(camera) {
    camera.updateMatrixWorld();
    tmpRight.setFromMatrixColumn(camera.matrixWorld, 0);
    cueSide = tmpRight.x * (sx - camera.position.x) + tmpRight.z * (sz - camera.position.z) >= 0 ? 1 : -1;
    tmpNdc.copy(chest).project(camera);
    return tmpNdc.z < 1 && Math.abs(tmpNdc.x) <= IN_VIEW_NDC && Math.abs(tmpNdc.y) <= 1;
  }

  const api = {
    root,
    spot: { x: sx, y: floorY, z: sz },

    update(dt, camera) {
      if (!camera) return;
      tmpCam.copy(camera.position);
      billboard.rotation.y = Math.atan2(tmpCam.x - sx, tmpCam.z - sz);
      const dist = Math.hypot(tmpCam.x - sx, tmpCam.z - sz);
      lastDist = dist;
      inView = isOnScreen(camera);
      let active = true;
      try { active = isActive() !== false; } catch { active = true; }

      if (!active || failed) {
        if (state === 'starting' || state === 'playing') stop();
      } else {
        if (state === 'idle' && !playedOnce && dist <= TRIGGER_M && inView) start();
        if ((state === 'starting' || state === 'playing') && dist > ABANDON_M) {
          playedOnce = false;
          stop();
        }
      }

      // Crossfade, driven by the clip itself (no fade into an empty picture while downloading).
      const t = video ? video.currentTime || 0 : 0;
      const speaking = state === 'playing' && video && !video.paused && hasFrame;
      if (speaking && t < HOST_MEDIA.duration - FADE_OUT_S) blend = Math.min(1, blend + dt / FADE_IN_S);
      else blend = Math.max(0, blend - dt / FADE_OUT_S);
      material.uniforms.uBlend.value = blend;

      // Captions (always on while he speaks).
      let text = '';
      if (speaking && cues && cues.length) {
        const activeCue = cues.find((c) => t >= c.start && t <= c.end);
        if (activeCue) text = activeCue.text;
      }
      if (text !== captionText) {
        captionText = text;
        if (text) ui.caption.textContent = text;
        ui.caption.classList.toggle('show', Boolean(text));
      }

      // Phones only let sound start from inside a tap. If his start with the voice on was refused anyway (he sits
      // ready but paused), he plays without sound rather than freezing; "Hear Chris" shows again, and a tap on it
      // while he plays turns the sound on.
      if (state === 'starting' && voiceOn && video && video.src && video.paused && video.readyState >= 2) {
        refusedFor += dt;
        if (refusedFor > REFUSED_S) { refusedFor = 0; soundRefusals++; setVoice(false); }
      } else {
        refusedFor = 0;
      }

      // The button near him: "Hear Chris" while he is on screen or speaking, else "Chris is here →".
      // "Hear Chris" only once his clip has been handed over (video.src set), so its tap can start the sound inside
      // the tap itself, as phones require; before that he starts on his own at 5 m, silently.
      const near = active && !failed && root.visible && dist <= BUTTON_M;
      const handedOver = Boolean(video && video.src);
      const nextCue = !near ? null
        : ((inView || state === 'playing' || state === 'starting')
          ? (handedOver ? 'hear' : null)
          : (playedOnce || hideMeet() ? null : 'meet'));
      const lastSide = ui.hear.dataset.side;
      if (nextCue !== cue || (nextCue === 'meet' && lastSide !== String(cueSide))) {
        cue = nextCue;
        ui.hear.dataset.side = String(cueSide);
        renderButton();
      }
      ui.hear.classList.toggle('show', Boolean(cue));
    },

    handleTap(raycaster, productDistance = Infinity) {
      if (failed || !root.visible) return false;
      let ok = true;
      try { ok = isActive() !== false; } catch { ok = true; }
      if (!ok) return false;
      const hits = raycaster.intersectObject(hitProxy, false);
      if (!hits.length || hits[0].distance > productDistance) return false;
      if (state === 'idle' || state === 'done') {
        start();
        // Inside the tap: phones allow sound to start only here (with his voice on).
        if (voiceOn && video && video.src) {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
      return true;
    },

    replay() { if (state === 'idle' || state === 'done') start(); },

    snapshot() {
      const vt = video ? Math.round((video.currentTime || 0) * 1000) / 1000 : 0;
      const vp = video ? video.paused : true;
      const voiceActive = Boolean(voiceOn && video && !video.muted && !vp);
      return {
        state, playedOnce, wantsPlay, plays, blend: Math.round(blend * 100) / 100,
        dist: Number.isFinite(lastDist) ? Math.round(lastDist * 100) / 100 : null, inView,
        visible: root.visible, failed, videoCreated: Boolean(video), registered,
        videoTime: vt,
        videoPaused: vp,
        captionText, buttonShown: ui.hear.classList.contains('show'), cue, cueSide, voiceOn,
        voiceTime: voiceOn && video ? vt : null,
        voicePaused: !voiceActive,
        // His voice is the clip's own sound track: what the element really does (Chromium counts decoded audio).
        sound: video ? { muted: video.muted, audioBytes: Number.isFinite(video.webkitAudioDecodedByteCount) ? video.webkitAudioDecodedByteCount : null, refusals: soundRefusals } : null,
        spot: { x: sx, y: floorY, z: sz }
      };
    }
  };
  return api;
}
