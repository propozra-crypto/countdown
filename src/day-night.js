import * as THREE from 'three';
import { BlockId } from './blocks.js';

const DAY_LENGTH_SECONDS = 720;

export class DayNightCycle {
  constructor(scene, sunLight, ambientLight, fog, { time = 0.28 } = {}) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.ambientLight = ambientLight;
    this.fog = fog;
    this.time = time;
    this.elapsed = 0;
    this.dayColor = new THREE.Color(0x9ecbd7);
    this.nightColor = new THREE.Color(0x18273e);
    this.currentColor = new THREE.Color();
    this.sunOrb = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe3a2, fog: false }));
    this.moonOrb = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 8), new THREE.MeshBasicMaterial({ color: 0xe1ecff, fog: false }));
    this.scene.add(this.sunOrb, this.moonOrb);
    this.update(0);
  }

  update(deltaTime) {
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);
    this.elapsed += dt;
    this.time = (this.time + dt / DAY_LENGTH_SECONDS) % 1;
    const angle = this.time * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(angle);
    const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.16, 0.32);
    const orbitRadius = 92;
    this.sunLight.position.set(Math.cos(angle) * orbitRadius, sunHeight * orbitRadius, 30);
    this.sunLight.intensity = 0.08 + daylight * 2.25;
    this.sunLight.color.setRGB(1, 0.78 + daylight * 0.18, 0.56 + daylight * 0.39);
    this.ambientLight.intensity = 0.18 + daylight * 1.55;
    this.ambientLight.color.setRGB(0.42 + daylight * 0.43, 0.5 + daylight * 0.43, 0.76 + daylight * 0.24);
    this.currentColor.copy(this.nightColor).lerp(this.dayColor, daylight);
    this.scene.background.copy(this.currentColor);
    if (this.fog) this.fog.color.copy(this.currentColor);
    this.sunOrb.position.copy(this.sunLight.position).multiplyScalar(0.75);
    this.moonOrb.position.copy(this.sunLight.position).multiplyScalar(-0.9);
    this.sunOrb.visible = sunHeight > -0.16;
    this.moonOrb.visible = sunHeight < 0.25;
    this.scene.userData.daylight = daylight;
  }

  get isNight() {
    return (this.scene.userData.daylight ?? 1) < 0.22;
  }

  serialize() {
    return this.time;
  }
}

export class TorchLightManager {
  constructor(scene, world, { maxLights = 10, scanRadius = 10 } = {}) {
    this.scene = scene;
    this.world = world;
    this.maxLights = maxLights;
    this.scanRadius = scanRadius;
    this.lights = new Map();
    this.scanTimer = 0;
  }

  update(deltaTime, position) {
    this.scanTimer -= Math.min(deltaTime, 0.1);
    if (this.scanTimer > 0) return;
    this.scanTimer = 0.35;
    const centerX = Math.floor(position.x);
    const centerY = Math.floor(position.y + 1);
    const centerZ = Math.floor(position.z);
    const found = [];
    for (let y = centerY - 5; y <= centerY + 5; y += 1) {
      for (let z = centerZ - this.scanRadius; z <= centerZ + this.scanRadius; z += 1) {
        for (let x = centerX - this.scanRadius; x <= centerX + this.scanRadius; x += 1) {
          if (this.world.getBlock(x, y, z) !== BlockId.TORCH) continue;
          const distance = (x - position.x) ** 2 + (y - position.y) ** 2 + (z - position.z) ** 2;
          found.push({ key: `${x},${y},${z}`, x, y, z, distance });
        }
      }
    }
    found.sort((a, b) => a.distance - b.distance);
    const keep = new Set(found.slice(0, this.maxLights).map((entry) => entry.key));
    for (const [key, light] of this.lights) {
      if (keep.has(key)) continue;
      this.scene.remove(light);
      light.dispose?.();
      this.lights.delete(key);
    }
    for (const entry of found.slice(0, this.maxLights)) {
      if (this.lights.has(entry.key)) continue;
      const light = new THREE.PointLight(0xffb755, 1.8, 9, 2);
      light.position.set(entry.x + 0.5, entry.y + 0.65, entry.z + 0.5);
      this.scene.add(light);
      this.lights.set(entry.key, light);
    }
  }

  dispose() {
    for (const light of this.lights.values()) this.scene.remove(light);
    this.lights.clear();
  }
}
