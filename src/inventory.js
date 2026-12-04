import { cloneStack, getItem, makeStack } from './items.js';

export class Inventory {
  constructor({ size = 36, onChange = null } = {}) {
    this.size = size;
    this.hotbarSize = 9;
    this.slots = Array(size).fill(null);
    this.selectedHotbar = 0;
    this.onChange = onChange;
  }

  initializeStarterKit() {
    this.slots[0] = makeStack('grass', 64);
    this.slots[1] = makeStack('dirt', 64);
    this.slots[2] = makeStack('stone', 64);
    this.slots[3] = makeStack('planks', 48);
    this.slots[4] = makeStack('torch', 16);
    this.slots[5] = makeStack('crafting_table', 1);
    this.slots[6] = makeStack('furnace', 1);
    this.slots[7] = makeStack('wooden_pickaxe', 1);
    this.slots[8] = makeStack('wooden_axe', 1);
    this.slots[9] = makeStack('sand', 32);
    this.slots[10] = makeStack('oak_log', 8);
    this.slots[11] = makeStack('coal', 8);
    this.slots[12] = makeStack('stick', 16);
    this._changed();
  }

  get selectedStack() {
    return this.slots[this.selectedHotbar];
  }

  selectHotbar(index) {
    if (!Number.isInteger(index)) return;
    this.selectedHotbar = ((index % this.hotbarSize) + this.hotbarSize) % this.hotbarSize;
    this._changed();
  }

  cycleHotbar(direction) {
    this.selectHotbar(this.selectedHotbar + Math.sign(direction));
  }

  getItemCount(id) {
    return this.slots.reduce((total, stack) => total + (stack?.id === id ? stack.count : 0), 0);
  }

  hasItem(id, count = 1) {
    return this.getItemCount(id) >= count;
  }

  addItem(id, count = 1, durability = undefined) {
    const item = getItem(id);
    if (!item || count <= 0) return count;
    let remaining = Math.floor(count);
    if (item.maxStack > 1) {
      for (const stack of this.slots) {
        if (stack?.id !== id || stack.count >= item.maxStack) continue;
        const amount = Math.min(remaining, item.maxStack - stack.count);
        stack.count += amount;
        remaining -= amount;
        if (remaining === 0) break;
      }
    }
    while (remaining > 0) {
      const empty = this.slots.findIndex((stack) => !stack);
      if (empty < 0) break;
      const amount = Math.min(remaining, item.maxStack);
      this.slots[empty] = makeStack(id, amount, durability);
      remaining -= amount;
    }
    this._changed();
    return remaining;
  }

  removeItem(id, count = 1) {
    if (count <= 0 || !this.hasItem(id, count)) return false;
    let remaining = count;
    for (let index = 0; index < this.slots.length && remaining > 0; index += 1) {
      const stack = this.slots[index];
      if (stack?.id !== id) continue;
      const amount = Math.min(remaining, stack.count);
      stack.count -= amount;
      remaining -= amount;
      if (stack.count <= 0) this.slots[index] = null;
    }
    this._changed();
    return true;
  }

  consumeSlot(index, amount = 1) {
    const stack = this.slots[index];
    if (!stack || stack.count < amount) return false;
    stack.count -= amount;
    if (stack.count <= 0) this.slots[index] = null;
    this._changed();
    return true;
  }

  damageSelectedTool(amount = 1) {
    const stack = this.selectedStack;
    const item = stack ? getItem(stack.id) : null;
    if (!stack || !item?.maxDurability) return false;
    stack.durability = (stack.durability ?? item.maxDurability) - amount;
    if (stack.durability <= 0) this.slots[this.selectedHotbar] = null;
    this._changed();
    return true;
  }

  setSlot(index, stack) {
    if (index < 0 || index >= this.size) return false;
    this.slots[index] = cloneStack(stack);
    this._changed();
    return true;
  }

  serialize() {
    return { slots: this.slots.map(cloneStack), selectedHotbar: this.selectedHotbar };
  }

  restore(state) {
    if (!state || !Array.isArray(state.slots)) return;
    this.slots = Array.from({ length: this.size }, (_, index) => {
      const stack = state.slots[index];
      const item = stack ? getItem(stack.id) : null;
      if (!item) return null;
      const count = Math.max(1, Math.min(item.maxStack, Math.floor(stack.count || 1)));
      return { id: item.id, count, ...(item.maxDurability ? { durability: Math.max(1, Math.min(item.maxDurability, stack.durability ?? item.maxDurability)) } : {}) };
    });
    this.selectedHotbar = Math.max(0, Math.min(this.hotbarSize - 1, Math.floor(state.selectedHotbar || 0)));
    this._changed();
  }

  _changed() {
    this.onChange?.(this);
  }
}
