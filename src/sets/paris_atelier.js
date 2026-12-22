import * as THREE from 'three';
import { loadCoutureBusts, createArchitecturalBrandSign, makeStoneTexture } from './materials.js';

export function buildParisAtelier(scene, { isMobile, mats, gltfLoader, sculpturalForms }) {
  // Cohesive botanical sage-teal Parisian Atelier palette all the way through
  scene.background = new THREE.Color('#1f3231');
  scene.fog = new THREE.FogExp2('#233837', 0.012);
  scene.environmentIntensity = 0.46;

  const sageAtriumTex = makeStoneTexture('#2e4746', 12, true, 0.10);
  sageAtriumTex.repeat.set(8, 3);
  const sageRibTex = makeStoneTexture('#223635', 12, true, 0.12);
  sageRibTex.repeat.set(4, 2);
  const sageAtriumFloorTex = makeStoneTexture('#1e2f2f', 10, true, 0.12);
  sageAtriumFloorTex.repeat.set(10, 20);
  const sageVaultTex = makeStoneTexture('#243a39', 12, true, 0.11);
  sageVaultTex.repeat.set(6, 6);
  const sageFloorTex = makeStoneTexture('#182727', 10, false, 0.14);
  sageFloorTex.repeat.set(6, 12);

  const matAtriumWall = new THREE.MeshStandardMaterial({ map: sageAtriumTex, roughness: 0.70, metalness: 0.07 });
  const matAtriumRib = new THREE.MeshStandardMaterial({ map: sageRibTex, roughness: 0.66, metalness: 0.09 });
  const matAtriumFloor = new THREE.MeshStandardMaterial({ map: sageAtriumFloorTex, roughness: 0.22, metalness: 0.28 });
  const matVaultWall = new THREE.MeshStandardMaterial({ map: sageVaultTex, roughness: 0.66, metalness: 0.08 });
  const matVaultFloor = new THREE.MeshStandardMaterial({ map: sageFloorTex, roughness: 0.18, metalness: 0.34 });
  const matApricotGlow = new THREE.MeshStandardMaterial({
    color: '#f2a179',
    emissive: '#e8885c',
    emissiveIntensity: 2.2,
    roughness: 0.24
  });
  const matChampagneGlow = new THREE.MeshStandardMaterial({
    color: '#f6d6a8',
    emissive: '#f0be7a',
    emissiveIntensity: 2.0,
    roughness: 0.24
  });

  function addBox(w, h, d, mat, x, y, z, cast = true, recv = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    scene.add(m);
    return m;
  }

  // Floors & subtle apricot-champagne runway guide inlays
  addBox(14, 0.2, 32, matAtriumFloor, 0, -0.1, 6, false, true);
  addBox(0.06, 0.015, 30, matApricotGlow, -1.9, 0.008, 6, false, false);
  addBox(0.06, 0.015, 30, matApricotGlow, 1.9, 0.008, 6, false, false);

  addBox(16, 0.2, 22, matVaultFloor, 0, -0.1, -21, false, true);
  addBox(3.4, 0.22, 18, matVaultFloor, 0, 0.11, -19.5, true, true);
  addBox(0.06, 0.035, 18, matChampagneGlow, -1.72, 0.22, -19.5, false, false);
  addBox(0.06, 0.035, 18, matChampagneGlow, 1.72, 0.22, -19.5, false, false);

  // Atrium & Craft Corridor enclosure (warm terracotta-clay plaster)
  addBox(0.4, 7.2, 32, matAtriumWall, -6.8, 3.6, 6, false, true);
  addBox(0.4, 7.2, 32, matAtriumWall, 6.8, 3.6, 6, false, true);
  addBox(14, 0.4, 32, matAtriumRib, 0, 7.2, 6, false, true);
  addBox(14, 7.2, 0.4, matAtriumWall, 0, 3.6, 22, false, true);

  // Runway Vault deep botanical sage-teal enclosure
  addBox(0.5, 8.2, 22, matVaultWall, -7.8, 4.1, -21, false, true);
  addBox(0.5, 8.2, 22, matVaultWall, 7.8, 4.1, -21, false, true);
  addBox(16, 0.5, 22, matVaultWall, 0, 8.2, -21, false, true);
  addBox(16, 8.2, 0.5, matVaultWall, 0, 4.1, -31.8, false, true);

  // Elevated, unobstructed rear-wall ANIEZE · DESIGNED IN PARIS architectural branding
  const vaultBrandSign = createArchitecturalBrandSign({ width: 9.8, height: 2.45, darkWall: true });
  vaultBrandSign.position.set(0, 6.05, -31.46);
  scene.add(vaultBrandSign);

  // Ribbed colonnade + suspended bronze linear pendant luminaires
  for (let z = 16; z >= -8; z -= 4.8) {
    addBox(0.7, 7.0, 0.7, matAtriumRib, -6.2, 3.5, z, true, true);
    addBox(0.7, 7.0, 0.7, matAtriumRib, 6.2, 3.5, z, true, true);
    addBox(13.2, 0.55, 0.55, matAtriumRib, 0, 6.8, z, true, true);
    addBox(11.4, 0.05, 0.09, mats.matWarmCove, 0, 6.5, z - 0.28, false, false);

    const pGroup = new THREE.Group();
    pGroup.position.set(0, 5.25, z - 2.4);
    const rodL = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.55, 8), mats.matBronze);
    rodL.position.set(-1.35, 0.78, 0);
    const rodR = rodL.clone();
    rodR.position.x = 1.35;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.06, 0.08), mats.matBronze);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.025, 0.045), mats.matWarmCove);
    glow.position.y = -0.035;
    pGroup.add(rodL, rodR, bar, glow);
    scene.add(pGroup);
  }

  // Runway Vault architectural portal arches (alternating apricot-terracotta & champagne glow)
  for (let i = 0; i < 4; i++) {
    const z = -12 - i * 4.5;
    addBox(0.55, 7.6, 0.55, matVaultWall, -5.8, 3.8, z, true, true);
    addBox(0.55, 7.6, 0.55, matVaultWall, 5.8, 3.8, z, true, true);
    addBox(12.1, 0.55, 0.55, matVaultWall, 0, 7.6, z, true, true);
    const stripMat = i % 2 === 0 ? matApricotGlow : matChampagneGlow;
    addBox(0.08, 7.2, 0.08, stripMat, -5.5, 3.6, z, false, false);
    addBox(0.08, 7.2, 0.08, stripMat, 5.5, 3.6, z, false, false);
    addBox(11.1, 0.08, 0.08, stripMat, 0, 7.3, z, false, false);
  }

  // Blender-sculpted ANIEZE Couture Busts
  loadCoutureBusts(scene, gltfLoader, [
    { x: -4.7, z: 15.2, rotY: 0.45, dark: false },
    { x: 4.7,  z: 15.2, rotY: -0.45, dark: false },
    { x: -5.1, z: -24.4, rotY: 0.45, dark: true },
    { x: 5.1,  z: -24.4, rotY: -0.45, dark: true }
  ], mats, sculpturalForms);

  // Bronze garment rails
  function addGarmentRail(x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 12), mats.matBronze);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 1.68;
    g.add(bar);
    for (const sx of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.7, 12), mats.matBronze);
      leg.position.set(sx, 0.85, 0);
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.55), mats.matBronze);
      foot.position.set(sx, 0.02, 0);
      g.add(foot);
    }
    scene.add(g);
  }
  addGarmentRail(-5.4, 5.0, Math.PI / 2);
  addGarmentRail(5.4, 2.0, Math.PI / 2);

  // Warm, uplifting gallery lighting
  scene.add(new THREE.HemisphereLight('#ffe9d6', '#334846', 0.65));
  const shadowRes = isMobile ? 1024 : 2048;

  const sunSpot = new THREE.SpotLight('#ffe4c8', 110, 34, Math.PI / 4.6, 0.60, 1.35);
  sunSpot.position.set(2.8, 6.8, 14.5);
  sunSpot.target.position.set(-0.6, 0, 9.2);
  sunSpot.castShadow = true;
  sunSpot.shadow.mapSize.set(shadowRes, shadowRes);
  sunSpot.shadow.bias = -0.0005;
  scene.add(sunSpot, sunSpot.target);

  const corridorLight = new THREE.PointLight('#ffcea8', 42, 22, 1.5);
  corridorLight.position.set(0, 5.2, -2.8);
  scene.add(corridorLight);

  const vaultWarmLight = new THREE.PointLight('#f0a278', 56, 26, 1.45);
  vaultWarmLight.position.set(0, 5.0, -18.5);
  scene.add(vaultWarmLight);

  const heroSpot = new THREE.SpotLight('#fff4e6', 120, 26, Math.PI / 6.2, 0.52, 1.25);
  heroSpot.position.set(0, 7.2, -20.8);
  heroSpot.target.position.set(0, 3.2, -31.0);
  heroSpot.castShadow = true;
  heroSpot.shadow.mapSize.set(shadowRes, shadowRes);
  heroSpot.shadow.bias = -0.0004;
  scene.add(heroSpot, heroSpot.target);

  // Soft warm champagne dust motes
  const dustCount = isMobile ? 120 : 240;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 12.5;
    dustPos[i * 3 + 1] = 0.4 + Math.random() * 6.2;
    dustPos[i * 3 + 2] = 18 - Math.random() * 48;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: '#fce2c4', size: 0.045, transparent: true, opacity: 0.46 })
  );
  scene.add(dustPoints);

  return {
    id: 'atelier',
    name: 'Paris Atelier',
    zoneLabels: ['01 · The Atrium', '02 · Craft Corridor', '03 · Runway Vault'],
    introTitle: 'Enter the Paris Atelier',
    // Shift final display screen gracefully off-center so ANIEZE · DESIGNED IN PARIS stays 100% unobstructed
    productOverrides: {
      'elara-trench': { position: [3.6, 0, -20.8], rotationY: -0.48 }
    },
    updateBrandSign(info) {
      vaultBrandSign.updateBrand(info);
    },
    beatPulse(beatKick, allCollected) {
      matApricotGlow.emissiveIntensity = 2.0 + beatKick * 1.1;
      matChampagneGlow.emissiveIntensity = 1.85 + beatKick * 1.0;
      vaultWarmLight.intensity = (allCollected ? 82 : 54) + beatKick * 16;
    },
    ambientUpdate(t) {
      dustPoints.position.y = Math.sin(t * 0.35) * 0.12;
    },
    unlockAllGlow() {
      vaultWarmLight.intensity = 88;
    }
  };
}
