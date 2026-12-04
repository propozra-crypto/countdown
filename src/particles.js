import * as THREE from 'three';
import { getBlockDefinition } from './blocks.js';

export class BlockParticles {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.geometry = new THREE.BoxGeometry(0.105, 0.105, 0.105);
    this.materials = new Map();
  }

  burst(blockId, position, count = 12) {
    const block = getBlockDefinition(blockId);
    const color = block?.swatch ?? '#ffffff';
    if (!this.materials.has(color)) {
      this.materials.set(color, new THREE.MeshLambertMaterial({ color }));
    }
    const material = this.materials.get(color);
    for (let index = 0; index < count; index += 1) {
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.position.set(position.x + (Math.random() - 0.5) * 0.72, position.y + (Math.random() - 0.5) * 0.72, position.z + (Math.random() - 0.5) * 0.72);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const velocity = new THREE.Vector3((Math.random() - 0.5) * 3.4, 1 + Math.random() * 4.2, (Math.random() - 0.5) * 3.4);
      this.scene.add(mesh);
      this.particles.push({ mesh, velocity, life: 0.65 + Math.random() * 0.5, age: 0 });
    }
  }

  update(deltaTime) {
    const dt = Math.min(deltaTime, 0.05);
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.age += dt;
      particle.velocity.y -= 10 * dt;
      particle.mesh.position.addScaledVector(particle.velocity, dt);
      particle.mesh.rotation.x += dt * 4;
      particle.mesh.rotation.y += dt * 3;
      if (particle.age >= particle.life) {
        this.scene.remove(particle.mesh);
        this.particles.splice(index, 1);
      }
    }
  }

  dispose() {
    for (const particle of this.particles) this.scene.remove(particle.mesh);
    this.particles.length = 0;
    this.geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
}
