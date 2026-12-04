import * as THREE from 'three';
import { BlockId, getBlockDefinition } from './blocks.js';
import { getItem } from './items.js';

function makeCrackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return { canvas, context: canvas.getContext('2d'), texture, stage: -1 };
}

const CRACKS = [
  [[8, 5], [12, 8], [10, 11], [15, 16]],
  [[8, 5], [12, 8], [10, 11], [15, 16], [10, 11], [6, 14], [4, 19]],
  [[8, 5], [12, 8], [10, 11], [15, 16], [10, 11], [6, 14], [4, 19], [15, 16], [20, 14], [23, 10]],
  [[8, 5], [12, 8], [10, 11], [15, 16], [10, 11], [6, 14], [4, 19], [15, 16], [20, 14], [23, 10], [15, 16], [14, 23], [9, 27]],
];

export class BlockInteraction {
  constructor({ scene, world, player, inventory, particles, drops, audio, onChange = null }) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.inventory = inventory;
    this.particles = particles;
    this.drops = drops;
    this.audio = audio;
    this.onChange = onChange;
    this.target = null;
    this.breakHeld = false;
    this.breakTargetKey = null;
    this.breakProgress = 0;
    this.crack = makeCrackTexture();
    this.crackMaterial = new THREE.MeshBasicMaterial({
      map: this.crack.texture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), this.crackMaterial);
    this.crackMesh.visible = false;
    this.crackMesh.frustumCulled = false;
    this.scene.add(this.crackMesh);
  }

  setTarget(target) {
    this.target = target;
    if (!target || target.blockId === BlockId.WATER) this._resetBreak();
  }

  setBreakHeld(value) {
    this.breakHeld = Boolean(value);
    if (!this.breakHeld) this._resetBreak();
  }

  update(deltaTime) {
    if (!this.breakHeld || !this.target) return;
    const target = this.target;
    const block = getBlockDefinition(target.blockId);
    if (!block || !Number.isFinite(block.hardness) || block.hardness <= 0) {
      this._resetBreak();
      return;
    }
    const key = `${target.x},${target.y},${target.z}`;
    if (this.breakTargetKey !== key) {
      this.breakTargetKey = key;
      this.breakProgress = 0;
    }
    const toolStack = this.inventory.selectedStack;
    const tool = toolStack ? getItem(toolStack.id) : null;
    const effective = block.tool && tool?.tool === block.tool && (tool.level ?? 0) >= block.minToolLevel;
    const speed = effective ? 1 + (tool.level - 1) * 0.68 : (block.tool ? 0.36 : 0.7);
    const required = Math.max(0.13, block.hardness * 0.7 / speed);
    this.breakProgress += Math.min(deltaTime, 0.05) / required;
    this._updateCrack(target, this.breakProgress);
    if (this.breakProgress >= 1) this._breakBlock(target, block, tool);
  }

  placeSelected() {
    const target = this.target;
    const stack = this.inventory.selectedStack;
    const item = stack ? getItem(stack.id) : null;
    if (!target || !item?.blockId || !stack) return false;
    const { x, y, z } = target.place;
    if (this.world.getBlock(x, y, z) !== BlockId.AIR) return false;
    if (this._overlapsPlayer(x, y, z)) return false;
    this.world.setBlock(x, y, z, item.blockId);
    this.inventory.consumeSlot(this.inventory.selectedHotbar, 1);
    this.audio?.play('place', item.blockId % 5);
    this._resetBreak();
    this.onChange?.();
    return true;
  }

  interactBlock() {
    if (!this.target) return false;
    const block = getBlockDefinition(this.target.blockId);
    if (block?.id === BlockId.CRAFTING_TABLE || block?.id === BlockId.FURNACE) {
      this.onChange?.({ action: 'interact', target: this.target });
      return true;
    }
    return false;
  }

  dispose() {
    this.scene.remove(this.crackMesh);
    this.crackMesh.geometry.dispose();
    this.crackMaterial.dispose();
    this.crack.texture.dispose();
  }

  _breakBlock(target, block, tool) {
    const position = new THREE.Vector3(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    this.world.removeBlock(target.x, target.y, target.z);
    this.particles.burst(block.id, position, 13);
    const canHarvest = block.minToolLevel === 0 || tool?.tool === block.tool && (tool.level ?? 0) >= block.minToolLevel;
    if (block.drop && canHarvest) this.drops.spawn(block.drop, position, 1);
    if (tool?.maxDurability) this.inventory.damageSelectedTool(1);
    this.audio?.play('break', block.id % 4);
    this._resetBreak();
    this.onChange?.({ action: 'broken', block, position });
  }

  _updateCrack(target, progress) {
    const stage = Math.min(CRACKS.length - 1, Math.floor(progress * CRACKS.length));
    this.crackMesh.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    this.crackMesh.visible = true;
    if (this.crack.stage === stage) return;
    this.crack.stage = stage;
    const context = this.crack.context;
    context.clearRect(0, 0, 32, 32);
    context.strokeStyle = 'rgba(25, 22, 20, 0.9)';
    context.lineWidth = 2;
    context.lineCap = 'square';
    context.lineJoin = 'miter';
    context.beginPath();
    const points = CRACKS[stage];
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.stroke();
    context.fillStyle = 'rgba(25, 22, 20, 0.88)';
    context.fillRect(6, 17, 2, 2);
    this.crack.texture.needsUpdate = true;
  }

  _resetBreak() {
    this.breakProgress = 0;
    this.breakTargetKey = null;
    this.crackMesh.visible = false;
    this.crack.stage = -1;
    this.crack.context.clearRect(0, 0, 32, 32);
    this.crack.texture.needsUpdate = true;
  }

  _overlapsPlayer(x, y, z) {
    const player = this.player.position;
    const radius = 0.31;
    const height = 1.8;
    return player.x + radius > x && player.x - radius < x + 1 &&
      player.y + height > y && player.y < y + 1 &&
      player.z + radius > z && player.z - radius < z + 1;
  }
}
