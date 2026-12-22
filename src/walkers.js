import * as THREE from 'three';
import { safeMediaUrl } from './safe.js';

/**
 * Modular Real-Human Walker Engine for ANIEZE 3D Sets
 * Supports pre-matted stacked-alpha MP4s (left=decontaminated RGB, 8px gutter, right=alpha luma)
 * as well as legacy broadcast green-dominance chroma keying on the GPU.
 */
export function createStackedAlphaMaterial(
  map,
  { widthPx = 720, heightPx = 1280, gutterPx = 8 } = {}
) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uMap: { value: map },
      uWidthPx: { value: widthPx },
      uHeightPx: { value: heightPx },
      uGutterPx: { value: gutterPx }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uWidthPx;
      uniform float uHeightPx;
      uniform float uGutterPx;
      varying vec2 vUv;

      void main() {
        float totalW = max(2.0, uWidthPx * 2.0 + uGutterPx);
        float leftMaxU = uWidthPx / totalW;
        float rightMinU = (uWidthPx + uGutterPx) / totalW;

        // Inset by 2 texels from the gutter and outer frame edges so LinearFilter
        // and H.264 4:2:0 chroma subsampling never bleed across the center gutter.
        float insetU = 2.0 / totalW;
        float insetV = 1.5 / max(1.0, uHeightPx);

        vec2 clampedUv = clamp(vUv, 0.0, 1.0);
        float v = mix(insetV, 1.0 - insetV, clampedUv.y);
        float uRgb = mix(insetU, leftMaxU - insetU, clampedUv.x);
        float uAlpha = mix(rightMinU + insetU, 1.0 - insetU, clampedUv.x);

        vec3 col = texture2D(uMap, vec2(uRgb, v)).rgb;
        vec3 alphaSample = texture2D(uMap, vec2(uAlpha, v)).rgb;
        float alpha = dot(alphaSample, vec3(0.299, 0.587, 0.114));

        float edgeX = smoothstep(0.0, 0.01, clampedUv.x) * smoothstep(1.0, 0.99, clampedUv.x);
        float edgeY = smoothstep(0.0, 0.005, clampedUv.y) * smoothstep(1.0, 0.99, clampedUv.y);
        alpha *= edgeX * edgeY;

        if (alpha < 0.04) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

export function createChromaKeyMaterial(map, threshold = 0.14, smoothness = 0.10, spillStrength = 0.85) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map },
      uThreshold: { value: threshold },
      uSmoothness: { value: smoothness },
      uSpillStrength: { value: spillStrength }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uThreshold;
      uniform float uSmoothness;
      uniform float uSpillStrength;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 col = tex.rgb;

        // Broadcast green-dominance key: high on studio green screen, <= 0 on skin, black leather, hair & gold
        float maxRB = max(col.r, col.b);
        float greenness = col.g - maxRB;

        // 1.0 = foreground person, 0.0 = green screen background
        float alpha = 1.0 - smoothstep(uThreshold, uThreshold + max(0.01, uSmoothness), greenness);

        // Despill: clamp excess green bounce on hair and glossy black leather
        float despilledG = min(col.g, maxRB + 0.015);
        col.g = mix(col.g, despilledG, uSpillStrength * smoothstep(0.02, uThreshold + uSmoothness, greenness));

        // Soft edge vignette on plane borders to avoid any stray frame edge pixels
        float edgeX = smoothstep(0.0, 0.025, vUv.x) * smoothstep(1.0, 0.975, vUv.x);
        float edgeY = smoothstep(0.0, 0.015, vUv.y) * smoothstep(1.0, 0.985, vUv.y);
        alpha *= tex.a * edgeX * edgeY;

        if (alpha < 0.04) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

export function createWalkerSystem(scene, activeVideos, { videoBudget = null, setId = null, brandSlug: brandOpt = null } = {}) {
  const walkers = [];
  window.__walkers = walkers;
  const texLoader = new THREE.TextureLoader();
  const urlParams = new URLSearchParams(window.location.search);
  const isSteppedRender = urlParams.get('render') === '1' && urlParams.get('autoplay') !== '1';
  // A2: with the shared budget on, the walking model's video loads and plays only when the budget gives it a slot
  // (after the screens: priority 1), and the model is hidden while its video is not playing (no frozen cut-out).
  // Phone tweak (Chris, 9 Dec): the walking model ranks by the nearest point of its route (it keeps its slot while it
  // walks away and back), and competes with the screens by distance: at the entrance it takes the 2nd phone slot.
  // Copies of the same clip (placeholders elsewhere in the room) share ONE <video>: one download, one slot, and
  // every copy shows while that video plays. The budget holds new starts until the walker list has been read.
  // A copy marked "placeholder" in the manifest never takes a product screen's slot on phones (2 slots): while the
  // visitor is nearest that copy, the walker asks only for a spare slot there (desktop, 3 slots: by distance).
  // Likewise on phones once the visitor has walked on past the far end of the route (the model is behind them),
  // so the corridor screens ahead get both phone slots.
  const budgetOn = Boolean(videoBudget && videoBudget.enabled);
  let walkersVisible = true;
  const sharedByUrl = new Map(); // video url -> { video, tex, routes: [{ start, end, placeholder }], nearestPlaceholder }
  const shownSincePlay = new Set(); // videos that have shown a frame since they last started playing
  if (budgetOn) videoBudget.hold('walkers', 5000);
  // The room and brand come from main.js (falling back to the address for older callers).
  const activeSetId = String(setId || window.__activeSetId || urlParams.get('set') || 'atelier').toLowerCase();
  const brandSlug = String(brandOpt || urlParams.get('brand') || 'anieze').toLowerCase();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  function nearestRoutePoint(shared, cam, out) {
    let best = Infinity;
    shared.routes.forEach(({ start, end, placeholder }) => {
      let pastEnd = false;
      if (!cam) { tmpA.copy(start); } else {
        tmpB.subVectors(end, start);
        const len2 = tmpB.lengthSq();
        const raw = len2 > 0 ? ((cam.x - start.x) * tmpB.x + (cam.z - start.z) * tmpB.z) / len2 : 0;
        pastEnd = raw > 1; // the visitor has walked on past the far end of this route: the model is behind them
        tmpA.copy(start).addScaledVector(tmpB, Math.min(1, Math.max(0, raw)));
      }
      tmpA.y = start.y + 1.0;
      const d = cam ? Math.hypot(tmpA.x - cam.x, tmpA.z - cam.z) : 0;
      if (d < best) { best = d; out.copy(tmpA); shared.nearestPlaceholder = placeholder; shared.nearestPastEnd = pastEnd; }
    });
    return out;
  }

  // Soft grounded floor contact shadow texture
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128; sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d');
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
  sGrad.addColorStop(0.55, 'rgba(0,0,0,0.20)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0.0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(sCanvas);

  function spawnWalker(cfg) {
    const videoUrl = cfg.video ? safeMediaUrl(cfg.video) : '';
    const imageUrl = cfg.image ? safeMediaUrl(cfg.image) : '';
    if (!videoUrl && !imageUrl) return;

    const group = new THREE.Group();
    const height = cfg.height || 1.92;
    const width = height * (cfg.aspect || (9 / 16));

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);

    let mat;
    let videoEl = null;
    let videoTex = null;
    const isStackedAlpha = cfg.mode === 'stacked_alpha';

    const walkerId = `walker:${cfg.id || walkers.length}`;
    const startPos = new THREE.Vector3(...(cfg.start || [-0.8, 0.02, 11.5]));
    const endPos = new THREE.Vector3(...(cfg.end || [-0.8, 0.02, -10.0]));
    const shared = budgetOn && videoUrl ? sharedByUrl.get(videoUrl) : null;
    let registerShared = false;
    if (shared) {
      // Another copy of a clip already in the room: reuse its player and picture (no second download, no extra slot).
      videoEl = shared.video;
      videoTex = shared.tex;
      shared.routes.push({ start: startPos, end: endPos, placeholder: Boolean(cfg.placeholder) });
      mat = isStackedAlpha
        ? createStackedAlphaMaterial(videoTex, { widthPx: cfg.widthPx ?? 720, heightPx: cfg.heightPx ?? 1280, gutterPx: cfg.gutterPx ?? 8 })
        : createChromaKeyMaterial(videoTex, cfg.threshold ?? 0.14, cfg.smoothness ?? 0.10, cfg.spillStrength ?? 0.85);
    } else if (videoUrl) {
      const video = document.createElement('video');
      if (!budgetOn) video.src = videoUrl;
      video.loop = true;
      video.muted = true;
      video.defaultMuted = true;
      video.autoplay = !isSteppedRender && !budgetOn;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('muted', '');
      video.crossOrigin = 'anonymous';
      video.preload = budgetOn ? 'none' : 'auto';
      videoEl = video;

      if (!activeVideos.includes(video)) activeVideos.push(video);

      const vTex = new THREE.VideoTexture(video);
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.generateMipmaps = false;
      videoTex = vTex;

      mat = isStackedAlpha
        ? createStackedAlphaMaterial(vTex, {
            widthPx: cfg.widthPx ?? 720,
            heightPx: cfg.heightPx ?? 1280,
            gutterPx: cfg.gutterPx ?? 8
          })
        : createChromaKeyMaterial(
            vTex,
            cfg.threshold ?? 0.14,
            cfg.smoothness ?? 0.10,
            cfg.spillStrength ?? 0.85
          );

      if (budgetOn) {
        // Registered below (once per clip), with the nearest point of all its copies' routes.
        sharedByUrl.set(videoUrl, { video, tex: vTex, routes: [{ start: startPos, end: endPos, placeholder: Boolean(cfg.placeholder) }], nearestPlaceholder: false, nearestPastEnd: false });
        registerShared = true;
      } else if (!isSteppedRender) {
        const tryPlay = () => { video.play().catch(() => {}); };
        video.addEventListener('canplay', tryPlay, { once: true });
        video.addEventListener('loadeddata', tryPlay, { once: true });
        video.load();
        tryPlay();
      } else {
        video.load();
      }
    } else if (imageUrl) {
      const imgTex = texLoader.load(imageUrl);
      if (isStackedAlpha) {
        imgTex.minFilter = THREE.LinearFilter;
        imgTex.magFilter = THREE.LinearFilter;
        imgTex.generateMipmaps = false;
        mat = createStackedAlphaMaterial(imgTex, {
          widthPx: cfg.widthPx ?? 720,
          heightPx: cfg.heightPx ?? 1280,
          gutterPx: cfg.gutterPx ?? 8
        });
      } else if (cfg.chromaKey) {
        mat = createChromaKeyMaterial(imgTex, cfg.threshold ?? 0.14, cfg.smoothness ?? 0.10, cfg.spillStrength ?? 0.85);
      } else {
        mat = new THREE.MeshBasicMaterial({ map: imgTex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
      }
    }

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    plane.position.y = height / 2 - 0.10;
    plane.renderOrder = 5;
    plane.frustumCulled = false;
    if (cfg.mirror) plane.scale.x = -1; // a mirrored copy, so two copies of one clip do not look identical
    group.add(plane);

    group.position.copy(startPos);
    scene.add(group);

    if (budgetOn && videoEl) group.visible = false; // shown once its video plays
    if (registerShared) {
      const entry = sharedByUrl.get(videoUrl);
      const rankPos = new THREE.Vector3();
      videoBudget.register(walkerId, {
        video: videoEl,
        src: videoUrl,
        kind: 'walker',
        priority: 0,
        getPosition: (cam) => nearestRoutePoint(entry, cam, rankPos),
        getPriority: () => ((entry.nearestPlaceholder || entry.nearestPastEnd) && videoBudget.maxPlaying < 3 ? 1 : 0),
        isVisible: () => walkersVisible
      });
    }

    walkers.push({
      id: cfg.id,
      group,
      plane,
      videoEl,
      videoTex,
      startPos,
      endPos,
      speed: cfg.speed || 0.026,
      phase: cfg.phase || 0,
      billboard: cfg.billboard !== false,
      staticWalk: Boolean(cfg.staticWalk)
    });
  }

  // Load any configured walkers from assets/shoppers/manifest.json
  fetch('./assets/shoppers/manifest.json')
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (!data || !Array.isArray(data.walkers)) return;
      // Placeholders: an entry with "sets" appears only in those rooms; "defaultBrandOnly" keeps it out of other
      // brands' showrooms. Checked once per clip; copies of a clip are spawned in list order after the check.
      const wanted = data.walkers.filter((w) => {
        if (Array.isArray(w.sets) && !w.sets.includes(activeSetId)) return false;
        if (w.defaultBrandOnly && brandSlug !== 'anieze') return false;
        return Boolean(safeMediaUrl(w.video || w.image));
      });
      const checks = new Map();
      wanted.forEach((w) => {
        const u = safeMediaUrl(w.video || w.image);
        if (!checks.has(u)) checks.set(u, fetch(u, { method: 'HEAD' }).then((res) => res.ok).catch(() => false));
      });
      return Promise.all(wanted.map((w) => checks.get(safeMediaUrl(w.video || w.image)))).then((oks) => {
        wanted.forEach((w, i) => { if (oks[i]) spawnWalker(w); });
      });
    })
    .catch(() => {})
    .finally(() => { if (budgetOn) videoBudget.release('walkers'); });

  return {
    setVisible(visible) {
      walkersVisible = Boolean(visible);
      walkers.forEach((w) => { w.group.visible = walkersVisible; });
    },
    isVisible() {
      return walkersVisible;
    },
    update(t, camera) {
      walkers.forEach((w) => {
        // With the budget on, a video walker shows only while its video plays (the budget decides when). Once it has
        // shown, it stays up while playing: at each loop of the clip the browser reports "no frame yet" for ~0.2 s,
        // which would make the model blink out every 6 s; the texture still holds the last frame.
        let showing = true;
        if (budgetOn && w.videoEl) {
          const v = w.videoEl;
          if (v.paused) shownSincePlay.delete(v);
          else if (v.readyState >= 2) shownSincePlay.add(v);
          showing = !v.paused && shownSincePlay.has(v);
        }
        w.group.visible = walkersVisible && showing;
        if (!w.group.visible) return;
        if (w.videoEl) {
          if (isSteppedRender) {
            if (!w.videoEl.paused) w.videoEl.pause();
            const dur = w.videoEl.duration;
            if (w.videoEl.readyState >= 1 && Number.isFinite(dur) && dur > 0) {
              const targetTime = ((t % dur) + dur) % dur;
              if (Math.abs(w.videoEl.currentTime - targetTime) > 0.03) {
                w.videoEl.currentTime = targetTime;
              }
            }
          } else if (!budgetOn && w.videoEl.paused && w.videoEl.readyState >= 2) {
            w.videoEl.play().catch(() => {});
          }
          if (w.videoTex && w.videoEl.readyState >= 2) {
            w.videoTex.needsUpdate = true;
          }
        }
        if (!w.staticWalk) {
          const rawCycle = (t * w.speed + w.phase) % 1;
          const cycle = rawCycle < 0 ? rawCycle + 1 : rawCycle;
          // Smooth ping-pong stroll along the runway/aisle
          const p = cycle < 0.5 ? (cycle * 2) : (2 - cycle * 2);
          w.group.position.lerpVectors(w.startPos, w.endPos, p);
          w.plane.position.y = (w.plane.geometry.parameters.height / 2 - 0.10) + Math.abs(Math.sin(t * 5.2 + w.phase * 6)) * 0.014;
        }
        if (w.billboard && camera) {
          // Cylindrical billboard: face camera horizontally while staying upright
          w.group.lookAt(camera.position.x, w.group.position.y, camera.position.z);
        }
      });
    }
  };
}
