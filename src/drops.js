import * as THREE from 'three';
import { getBlockDefinition } from './blocks.js';
import { getItem } from './items.js';

export class DropSystem {
  constructor(scene, world, inventory, audio) {
    this.scene = scene;
    this.world = world;
    this.inventory = inventory;
    this.audio = audio;
    this.drops = [];
    this.geometry = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    this.materials = new Map();
  }

  spawn(itemId, position, count = 1) {
    const item = getItem(itemId);
    if (!item || count <= 0) return;
    const materialKey = item.color;
    if (!this.materials.has(materialKey)) {
      this.materials.set(materialKey, new THREE.MeshLambertMaterial({ color: materialKey }));
    }
    const mesh = new THREE.Mesh(this.geometry, this.materials.get(materialKey));
    mesh.position.set(position.x, position.y + 0.25, position.z);
    mesh.userData.itemId = itemId;
    this.scene.add(mesh);
    this.drops.push({
      id: itemId,
      count: Math.floor(count),
      mesh,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 2, 2.2 + Math.random(), (Math.random() - 0.5) * 2),
      age: 0,
      bob: Math.random() * Math.PI * 2,
    });
  }

  update(deltaTime, playerPosition) {
    const dt = Math.min(deltaTime, 0.05);
    for (let index = this.drops.length - 1; index >= 0; index -= 1) {
      const drop = this.drops[index];
      drop.age += dt;
      drop.bob += dt * 2.8;
      const distance = drop.mesh.position.distanceTo(playerPosition);
      if (distance < 1.35) {
        const remainder = this.inventory.addItem(drop.id, drop.count);
        if (remainder === 0) {
          this.audio?.play('pickup');
          this._remove(index);
          continue;
        }
        drop.count = remainder;
      } else if (distance < 3.2) {
        const pull = playerPosition.clone().sub(drop.mesh.position).normalize();
        drop.velocity.addScaledVector(pull, dt * 7);
      }

      const sampleX = Math.floor(drop.mesh.position.x);
      const sampleY = Math.floor(drop.mesh.position.y - 0.16);
      const sampleZ = Math.floor(drop.mesh.position.z);
      const ground = this.world.getBlock(sampleX, sampleY, sampleZ);
      const isSolid = getBlockDefinition(ground)?.solid ?? false;
      if (isSolid) {
        drop.mesh.position.y = Math.max(drop.mesh.position.y, sampleY + 1.14);
        drop.velocity.y = drop.velocity.y < -0.4 ? -drop.velocity.y * 0.24 : 0;
        drop.velocity.x *= 0.82;
        drop.velocity.z *= 0.82;
      } else {
        drop.velocity.y -= 9.8 * dt;
      }
      drop.mesh.position.addScaledVector(drop.velocity, dt);
      drop.mesh.position.y += Math.sin(drop.bob) * dt * 0.055;
      drop.mesh.rotation.y += dt * 1.8;
      if (drop.age > 300) this._remove(index);
    }
  }

  serialize() {
    return this.drops.map((drop) => ({ id: drop.id, count: drop.count, position: drop.mesh.position.toArray(), age: drop.age }));
  }

  restore(items) {
    for (const drop of [...this.drops]) this._remove(this.drops.indexOf(drop));
    for (const data of items ?? []) {
      if (!data || !getItem(data.id) || !Array.isArray(data.position) || data.position.length !== 3 || !data.position.every(Number.isFinite)) continue;
      this.spawn(data.id, new THREE.Vector3(data.position[0], data.position[1] - 0.25, data.position[2]), Math.max(1, Math.min(64, data.count | 0)));
      this.drops[this.drops.length - 1].age = Math.max(0, Number(data.age) || 0);
    }
  }

  _remove(index) {
    const [drop] = this.drops.splice(index, 1);
    if (drop) this.scene.remove(drop.mesh);
  }

  dispose() {
    for (let index = this.drops.length - 1; index >= 0; index -= 1) this._remove(index);
    this.geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
}
