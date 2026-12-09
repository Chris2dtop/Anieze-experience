import * as THREE from 'three';

export function makeStoneTexture(baseHex, grainAmt = 16, streaks = true, seamAlpha = 0.14) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  if (streaks) {
    for (let i = 0; i < 110; i++) {
      const y = Math.random() * 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(235,198,162,0.045)' : 'rgba(18,11,8,0.065)';
      ctx.fillRect(0, y, 512, 1 + Math.random() * 6);
    }
  }
  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * grainAmt;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = `rgba(10,6,4,${seamAlpha})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedMaterials() {
  const warmPlasterTex = makeStoneTexture('#5a493e', 15, true, 0.14);
  warmPlasterTex.repeat.set(8, 3);
  const warmRibTex = makeStoneTexture('#3e3129', 14, true, 0.16);
  warmRibTex.repeat.set(4, 2);
  const darkFloorTex = makeStoneTexture('#241c17', 14, true, 0.18);
  darkFloorTex.repeat.set(10, 20);
  const obsidianTex = makeStoneTexture('#110d0c', 10, false, 0.12);
  obsidianTex.repeat.set(4, 12);
  const limestoneTex = makeStoneTexture('#c9bba8', 12, true, 0.10);
  limestoneTex.repeat.set(6, 4);
  const cobbleTex = makeStoneTexture('#7a6e63', 18, false, 0.22);
  cobbleTex.repeat.set(18, 28);

  return {
    matWarmWall: new THREE.MeshStandardMaterial({ map: warmPlasterTex, roughness: 0.84, metalness: 0.06 }),
    matWarmRib: new THREE.MeshStandardMaterial({ map: warmRibTex, roughness: 0.78, metalness: 0.08 }),
    matDarkWall: new THREE.MeshStandardMaterial({ map: obsidianTex, color: '#140f0d', roughness: 0.72, metalness: 0.14 }),
    matWarmFloor: new THREE.MeshStandardMaterial({ map: darkFloorTex, roughness: 0.24, metalness: 0.18 }),
    matRunwayFloor: new THREE.MeshStandardMaterial({ map: obsidianTex, color: '#0e0b0a', roughness: 0.12, metalness: 0.42 }),
    matPlinth: new THREE.MeshStandardMaterial({ map: warmRibTex, color: '#332822', roughness: 0.42, metalness: 0.12 }),
    matLimestone: new THREE.MeshStandardMaterial({ map: limestoneTex, roughness: 0.76, metalness: 0.04 }),
    matCobble: new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.68, metalness: 0.08 }),
    matBronze: new THREE.MeshStandardMaterial({ color: '#4a382b', roughness: 0.22, metalness: 0.88 }),
    matSculptObsidian: new THREE.MeshStandardMaterial({ color: '#1b1614', roughness: 0.26, metalness: 0.52 }),
    matRustGlow: new THREE.MeshStandardMaterial({ color: '#a64a25', emissive: '#b85024', emissiveIntensity: 2.8, roughness: 0.25 }),
    matCaramelGlow: new THREE.MeshStandardMaterial({ color: '#cf8c52', emissive: '#e09654', emissiveIntensity: 2.3, roughness: 0.25 }),
    matWarmCove: new THREE.MeshStandardMaterial({ color: '#ffdcb4', emissive: '#ffbd75', emissiveIntensity: 1.9, roughness: 0.35 })
  };
}

export function loadCoutureBusts(scene, gltfLoader, placements, mats, sculpturalForms) {
  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.16, 0.04),
    new THREE.Vector2(0.19, 0.16),
    new THREE.Vector2(0.145, 0.34),
    new THREE.Vector2(0.22, 0.58),
    new THREE.Vector2(0.245, 0.72),
    new THREE.Vector2(0.13, 0.80),
    new THREE.Vector2(0.075, 0.88),
    new THREE.Vector2(0.068, 0.98),
    new THREE.Vector2(0.01, 1.0)
  ];
  const bustGeo = new THREE.LatheGeometry(torsoProfile, 28);

  function addFallbackBust(cfg) {
    const g = new THREE.Group();
    g.position.set(cfg.x, 0, cfg.z);
    g.rotation.y = cfg.rotY;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.46, 0.92, 20),
      cfg.dark ? mats.matDarkWall : mats.matPlinth
    );
    base.position.y = 0.46;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const bust = new THREE.Mesh(bustGeo, cfg.dark ? mats.matBronze : mats.matSculptObsidian);
    bust.position.y = 1.22;
    bust.scale.set(1.12, 1.05, 0.76);
    bust.castShadow = true;
    g.add(bust);
    scene.add(g);
    sculpturalForms.push(g);
  }

  gltfLoader.load(
    './assets/models/anieze_couture_bust.glb',
    (gltf) => {
      placements.forEach((cfg) => {
        const inst = gltf.scene.clone(true);
        inst.position.set(cfg.x, 0, cfg.z);
        inst.rotation.y = cfg.rotY;
        inst.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        scene.add(inst);
        sculpturalForms.push(inst);
      });
    },
    undefined,
    () => placements.forEach(addFallbackBust)
  );
}

/**
 * Harmonized architectural rear-wall brand sign: official ANIEZE SVG logo or dynamic confirmed tenant signage + rule + tagline.
 * Use darkWall=true on obsidian/dark surfaces (Atelier Vault) and darkWall=false on cream limestone (Courtyard & Street-Side).
 */
export function createArchitecturalBrandSign({ width = 10.4, height = 2.6, darkWall = false } = {}) {
  const brandCanvas = document.createElement('canvas');
  brandCanvas.width = 2048;
  brandCanvas.height = 512;
  const bCtx = brandCanvas.getContext('2d');
  const brandTex = new THREE.CanvasTexture(brandCanvas);
  brandTex.colorSpace = THREE.SRGBColorSpace;
  brandTex.anisotropy = 8;

  const initialSlug = ((typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('brand')
    : 'anieze') || 'anieze').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'anieze';

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: brandTex, transparent: true, depthWrite: false, fog: false })
  );

  let renderGen = 0;

  function drawAnieze(logoImg = null) {
    bCtx.clearRect(0, 0, 2048, 512);
    if (logoImg) {
      const targetH = 195;
      const targetW = targetH * (logoImg.width / Math.max(1, logoImg.height));
      bCtx.drawImage(logoImg, (2048 - targetW) / 2, 72, targetW, targetH);
    } else {
      bCtx.fillStyle = darkWall ? '#f4f0e8' : '#14100e';
      bCtx.font = '700 160px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'middle';
      bCtx.fillText('ANIEZE', 1024, 175);
    }
    bCtx.fillStyle = darkWall ? '#d49a62' : '#8b5a34';
    bCtx.fillRect(1024 - 165, 305, 330, 4);
    bCtx.fillStyle = darkWall ? '#ece4d8' : '#1f1814';
    bCtx.font = '600 54px "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText('D E S I G N E D   I N   P A R I S', 1024, 378);
    brandTex.needsUpdate = true;
  }

  function updateBrand(info = {}) {
    const slug = String(info.slug || initialSlug || 'anieze').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'anieze';
    if (slug === 'anieze') {
      const gen = ++renderGen;
      mesh.visible = true;
      drawAnieze();
      mesh.userData.signState = {
        slug: 'anieze',
        titleText: 'ANIEZE',
        subText: 'D E S I G N E D   I N   P A R I S',
        visible: true
      };
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (gen === renderGen) drawAnieze(img);
      };
      img.src = darkWall ? './assets/brand/logo-light.svg' : './assets/brand/logo-black.svg';
      return;
    }

    if (!info.confirmed) {
      renderGen++;
      bCtx.clearRect(0, 0, 2048, 512);
      brandTex.needsUpdate = true;
      mesh.visible = false;
      mesh.userData.signState = { slug, titleText: '', subText: '', visible: false };
      return;
    }

    renderGen++;
    mesh.visible = true;
    bCtx.clearRect(0, 0, 2048, 512);

    const cleanName = String(info.name || slug || '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 40)
      .toUpperCase();

    let titleSize = 152;
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    while (titleSize > 64) {
      bCtx.font = `700 ${titleSize}px "Host Grotesk", "Helvetica Neue", Arial, sans-serif`;
      if (bCtx.measureText(cleanName).width <= 1800) break;
      titleSize -= 4;
    }
    bCtx.font = `700 ${titleSize}px "Host Grotesk", "Helvetica Neue", Arial, sans-serif`;
    bCtx.fillStyle = darkWall ? '#f4f0e8' : '#14100e';
    bCtx.fillText(cleanName, 1024, 175);

    const ruleColor = /^#[0-9a-fA-F]{6}$/.test(info.accent || '')
      ? info.accent
      : (darkWall ? '#d49a62' : '#8b5a34');
    bCtx.fillStyle = ruleColor;
    bCtx.fillRect(1024 - 165, 305, 330, 4);

    const rawTag = String(info.tagline || 'Interactive Showroom')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 48)
      .toUpperCase();
    const formattedTag = rawTag.length <= 26 ? rawTag.split('').join(' ') : rawTag;

    let subSize = 54;
    while (subSize > 30) {
      bCtx.font = `600 ${subSize}px "Host Grotesk", "Helvetica Neue", Arial, sans-serif`;
      if (bCtx.measureText(formattedTag).width <= 1800) break;
      subSize -= 2;
    }
    bCtx.font = `600 ${subSize}px "Host Grotesk", "Helvetica Neue", Arial, sans-serif`;
    bCtx.fillStyle = darkWall ? '#ece4d8' : '#1f1814';
    bCtx.fillText(formattedTag, 1024, 378);

    brandTex.needsUpdate = true;
    mesh.userData.signState = {
      slug,
      titleText: cleanName,
      subText: formattedTag,
      visible: true
    };
  }

  mesh.updateBrand = updateBrand;
  mesh.userData.updateBrand = updateBrand;
  updateBrand({ slug: initialSlug, confirmed: initialSlug === 'anieze' });

  return mesh;
}

/**
 * Grounded, architecturally authentic Parisian olive planter (zero floating leaves):
 * - style: 'medici' (sculpted limestone urn for Courtyard) or 'versailles' (classic Parisian Caisse de Versailles box for Street-Side)
 * - Includes dark raised soil mound + tapered woody olive trunk + 3 splayed branches + 3 crossed real-photo olive alpha cards seated firmly on the trunk.
 */
export function createParisianOlivePlanter({ style = 'medici', mats, oliveMat, seedIdx = 0 } = {}) {
  const g = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({ color: '#4d3c2e', roughness: 0.92, metalness: 0.02 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#241a13', roughness: 0.96, metalness: 0.0 });
  const versaillesGreenMat = new THREE.MeshStandardMaterial({ color: '#1b2b24', roughness: 0.52, metalness: 0.22 });
  const agedBrassMat = new THREE.MeshStandardMaterial({ color: '#b89252', roughness: 0.28, metalness: 0.82 });

  let soilY = 0.84;

  if (style === 'versailles') {
    const boxW = 0.82;
    const boxH = 0.78;
    const body = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxW), versaillesGreenMat);
    body.position.y = 0.08 + boxH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.06, 0.07, boxW + 0.06), versaillesGreenMat);
    trimTop.position.y = 0.08 + boxH;
    g.add(trimTop);
    const trimBot = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.06, 0.07, boxW + 0.06), versaillesGreenMat);
    trimBot.position.y = 0.11;
    g.add(trimBot);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, boxH + 0.12, 0.09), versaillesGreenMat);
        post.position.set(sx * (boxW / 2 - 0.02), (boxH + 0.12) / 2, sz * (boxW / 2 - 0.02));
        g.add(post);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), agedBrassMat);
        finial.position.set(sx * (boxW / 2 - 0.02), boxH + 0.15, sz * (boxW / 2 - 0.02));
        g.add(finial);
      }
    }
    soilY = 0.84;
  } else {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.76), mats.matLimestone);
    plinth.position.y = 0.08;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const urnProfile = [
      new THREE.Vector2(0.01, 0.16),
      new THREE.Vector2(0.28, 0.16),
      new THREE.Vector2(0.24, 0.24),
      new THREE.Vector2(0.15, 0.34),
      new THREE.Vector2(0.20, 0.44),
      new THREE.Vector2(0.36, 0.56),
      new THREE.Vector2(0.42, 0.74),
      new THREE.Vector2(0.47, 0.86),
      new THREE.Vector2(0.43, 0.88),
      new THREE.Vector2(0.38, 0.82)
    ];
    const urn = new THREE.Mesh(new THREE.LatheGeometry(urnProfile, 20), mats.matLimestone);
    urn.castShadow = true;
    urn.receiveShadow = true;
    g.add(urn);

    const bronzeLip = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.022, 8, 20), mats.matBronze);
    bronzeLip.rotation.x = Math.PI / 2;
    bronzeLip.position.y = 0.86;
    g.add(bronzeLip);
    soilY = 0.82;
  }

  // Raised organic soil/mulch mound seated cleanly inside the planter rim
  const soil = new THREE.Mesh(new THREE.SphereGeometry(0.37, 14, 10), soilMat);
  soil.scale.set(1.0, 0.28, 1.0);
  soil.position.y = soilY;
  g.add(soil);

  // Sculpted woody olive trunk anchored deep in the soil mound + 3 splayed branches
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.068, 0.78, 8), barkMat);
  trunk.position.set(0, soilY + 0.32, 0);
  trunk.rotation.z = ((seedIdx % 3) - 1) * 0.045;
  trunk.castShadow = true;
  g.add(trunk);

  for (let b = 0; b < 3; b++) {
    const ang = (b / 3) * Math.PI * 2 + seedIdx * 0.7;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.46, 6), barkMat);
    branch.position.set(Math.cos(ang) * 0.11, soilY + 0.68, Math.sin(ang) * 0.11);
    branch.rotation.z = -Math.cos(ang) * 0.42;
    branch.rotation.x = Math.sin(ang) * 0.42;
    g.add(branch);
  }

  // Dense crossed 3-card real-photo olive foliage seated firmly onto the woody branches (zero floating gap)
  const crown = new THREE.Group();
  crown.position.y = soilY + 0.82;
  const cardGeo = new THREE.PlaneGeometry(1.48, 1.54);
  for (let i = 0; i < 3; i++) {
    const card = new THREE.Mesh(cardGeo, oliveMat);
    card.rotation.y = (i * Math.PI) / 3 + seedIdx * 0.45;
    card.rotation.z = (i - 1) * 0.04;
    card.position.y = (i - 1) * 0.03;
    crown.add(card);
  }
  const sc = 0.94 + (seedIdx % 3) * 0.05;
  crown.scale.set(sc, sc, sc);
  g.add(crown);

  return { group: g, crown };
}
