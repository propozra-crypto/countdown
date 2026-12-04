import { cloneStack, makeStack } from './items.js';

const COAL_BURN_SECONDS = 80;
const IRON_SMELT_SECONDS = 8;

function keyFor(position) {
  return `${position.x},${position.y},${position.z}`;
}

export class FurnaceSystem {
  constructor({ onChange = null } = {}) {
    this.furnaces = new Map();
    this.activeKey = null;
    this.onChange = onChange;
    this.onProgress = null;
    this.onSmelt = null;
    this.progressRefresh = 0;
  }

  open(position) {
    const key = typeof position === 'string' ? position : keyFor(position);
    if (!this.furnaces.has(key)) {
      this.furnaces.set(key, { key, input: null, fuel: null, output: null, burnTime: 0, burnTotal: 0, cookTime: 0 });
    }
    this.activeKey = key;
    return this.furnaces.get(key);
  }

  get(key = this.activeKey) {
    return key ? this.furnaces.get(key) ?? null : null;
  }

  update(deltaTime) {
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);
    if (dt === 0) return;
    let changed = false;
    let progressed = false;
    for (const furnace of this.furnaces.values()) {
      const canOutput = !furnace.output || furnace.output.id === 'iron_ingot' && furnace.output.count < 64;
      if (furnace.burnTime <= 0 && furnace.input?.id === 'raw_iron' && furnace.fuel?.id === 'coal' && canOutput) {
        furnace.fuel.count -= 1;
        if (furnace.fuel.count <= 0) furnace.fuel = null;
        furnace.burnTime = COAL_BURN_SECONDS;
        furnace.burnTotal = COAL_BURN_SECONDS;
        changed = true;
      }
      if (furnace.burnTime > 0 && furnace.input?.id === 'raw_iron' && canOutput) {
        furnace.burnTime = Math.max(0, furnace.burnTime - dt);
        furnace.cookTime += dt;
        progressed = true;
        if (furnace.cookTime >= IRON_SMELT_SECONDS) {
          furnace.input.count -= 1;
          if (furnace.input.count <= 0) furnace.input = null;
          if (furnace.output) furnace.output.count += 1;
          else furnace.output = makeStack('iron_ingot', 1);
          furnace.cookTime -= IRON_SMELT_SECONDS;
          this.onSmelt?.();
          changed = true;
        }
      } else if (furnace.cookTime > 0) {
        furnace.cookTime = Math.max(0, furnace.cookTime - dt * 0.5);
        progressed = true;
      }
    }
    if (changed) this.onChange?.();
    this.progressRefresh += dt;
    if (progressed && this.progressRefresh >= 0.18) {
      this.progressRefresh = 0;
      this.onProgress?.();
    }
  }

  serialize() {
    return [...this.furnaces.values()].map((furnace) => ({
      ...furnace,
      input: cloneStack(furnace.input),
      fuel: cloneStack(furnace.fuel),
      output: cloneStack(furnace.output),
    }));
  }

  restore(states) {
    this.furnaces.clear();
    for (const state of states ?? []) {
      if (!state || typeof state.key !== 'string') continue;
      this.furnaces.set(state.key, {
        key: state.key,
        input: cloneStack(state.input),
        fuel: cloneStack(state.fuel),
        output: cloneStack(state.output),
        burnTime: Math.max(0, Number(state.burnTime) || 0),
        burnTotal: Math.max(0, Number(state.burnTotal) || 0),
        cookTime: Math.max(0, Number(state.cookTime) || 0),
      });
    }
  }
}
