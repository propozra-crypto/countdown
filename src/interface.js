import { BLOCK_BY_ID, BlockId, getBlockDefinition } from './blocks.js';
import { getItem, cloneStack, makeStack } from './items.js';

function button(id) {
  return document.getElementById(id);
}

function itemForBlock(item) {
  if (!item?.blockId) return null;
  return BLOCK_BY_ID.get(item.blockId) ?? null;
}

export class GameInterface {
  constructor({ inventory, crafting, furnaces, atlas, callbacks = {} }) {
    this.inventory = inventory;
    this.crafting = crafting;
    this.furnaces = furnaces;
    this.atlas = atlas;
    this.callbacks = callbacks;
    this.cursorStack = null;
    this.activeGridSize = 2;
    this.activeFurnaceKey = null;
    this.currentModal = null;
    this.toastTimer = 0;
    this.iconCache = new Map();
    this.touchEnabled = navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;

    this._buildSlots();
    this._bindEvents();
    this.render();
    this.setTouchEnabled(this.touchEnabled);
  }

  get isModalOpen() {
    return Boolean(this.currentModal);
  }

  start() {
    button('start-screen')?.classList.add('is-hidden');
    this.setPaused(false);
    this.callbacks.onStart?.();
  }

  pause() {
    if (this.currentModal === 'pause') return;
    this.closeModal();
    this.currentModal = 'pause';
    button('pause-modal')?.classList.remove('is-hidden');
    this.callbacks.onPause?.();
  }

  resume() {
    if (this.currentModal === 'pause') {
      button('pause-modal')?.classList.add('is-hidden');
      this.currentModal = null;
    }
    this.callbacks.onResume?.();
  }

  showDeath() {
    this.closeModal();
    this.currentModal = 'death';
    button('death-modal')?.classList.remove('is-hidden');
  }

  openInventory() {
    if (this.currentModal) return;
    this.activeGridSize = 2;
    this.currentModal = 'inventory';
    button('inventory-modal')?.classList.remove('is-hidden');
    this.render();
    this.callbacks.onModalOpen?.();
  }

  openWorkbench() {
    this.closeModal();
    this.activeGridSize = 3;
    this.currentModal = 'workbench';
    button('workbench-modal')?.classList.remove('is-hidden');
    this.render();
    this.callbacks.onModalOpen?.();
  }

  openFurnace(key) {
    this.closeModal();
    this.activeFurnaceKey = key;
    this.furnaces.open(key);
    this.currentModal = 'furnace';
    button('furnace-modal')?.classList.remove('is-hidden');
    this.renderFurnace();
    this.callbacks.onModalOpen?.();
  }

  closeModal() {
    if (!this.currentModal) return;
    for (const id of ['pause-modal', 'inventory-modal', 'workbench-modal', 'furnace-modal', 'death-modal']) {
      button(id)?.classList.add('is-hidden');
    }
    this.currentModal = null;
    this._returnCursorStack();
    this.callbacks.onModalClose?.();
    this.render();
  }

  setPaused(paused) {
    button('pause-button')?.classList.toggle('is-active', Boolean(paused));
  }

  setTouchEnabled(enabled) {
    this.touchEnabled = Boolean(enabled);
    const controls = button('touch-controls');
    if (controls) controls.classList.toggle('is-hidden', !this.touchEnabled);
    const desktopHint = button('desktop-hint');
    if (desktopHint) desktopHint.classList.toggle('is-hidden', this.touchEnabled);
  }

  setHealth(health, maxHealth = 20) {
    const meter = button('health-meter');
    if (!meter) return;
    const ratio = Math.max(0, Math.min(1, health / maxHealth));
    meter.style.setProperty('--health', `${ratio * 100}%`);
    meter.setAttribute('aria-label', `Здоровье: ${Math.ceil(health)} из ${maxHealth}`);
    const value = button('health-value');
    if (value) value.textContent = `${Math.ceil(health)}/${maxHealth}`;
  }

  setTarget(target) {
    const label = button('target-label');
    const hint = button('target-hint');
    if (!label || !hint) return;
    if (!target) {
      label.textContent = '';
      hint.textContent = '';
      return;
    }
    const block = getBlockDefinition(target.blockId);
    label.textContent = block?.name ?? '';
    hint.textContent = block?.id === BlockId.CRAFTING_TABLE || block?.id === BlockId.FURNACE
      ? 'E · ИСПОЛЬЗОВАТЬ'
      : this.touchEnabled ? 'УДЕРЖИВАЙТЕ ⛏' : 'ЛКМ · РАЗРУШИТЬ';
  }

  setBiome(biome, x, z) {
    const labels = { plains: 'РАВНИНЫ', desert: 'ПУСТЫНЯ', mountains: 'ГОРЫ' };
    const label = button('biome-label');
    if (label) label.textContent = `${labels[biome] ?? 'МИР'} · ${Math.floor(x)}, ${Math.floor(z)}`;
  }

  setWorldStats(stats) {
    const chunks = button('chunk-count');
    const faces = button('face-count');
    if (chunks) chunks.textContent = String(stats.chunks).padStart(2, '0');
    if (faces) faces.textContent = stats.exposedFaces.toLocaleString('ru-RU');
  }

  setStatus(text, state = 'ready') {
    const element = button('world-status');
    if (!element) return;
    element.querySelector('[data-status-text]').textContent = text;
    element.dataset.state = state;
  }

  showToast(text, duration = 2200) {
    const toast = button('toast');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), duration);
  }

  render() {
    this._renderHotbar();
    this._renderInventoryGrid();
    this._renderCraftingGrid(2, button('inventory-craft-grid'), this.crafting.inventoryGrid);
    this._renderCraftingGrid(3, button('workbench-craft-grid'), this.crafting.workbenchGrid);
    this._renderCraftOutput(2, button('inventory-craft-output'), this.crafting.inventoryGrid);
    this._renderCraftOutput(3, button('workbench-craft-output'), this.crafting.workbenchGrid);
    this.renderFurnace();
    if (this.cursorStack) this._renderCursor();
    else button('cursor-stack')?.classList.remove('is-visible');
  }

  renderFurnace() {
    const furnace = this.furnaces.get(this.activeFurnaceKey);
    if (!furnace) return;
    this._renderStackInElement(button('furnace-input-slot'), furnace.input, 'input');
    this._renderStackInElement(button('furnace-fuel-slot'), furnace.fuel, 'fuel');
    this._renderStackInElement(button('furnace-output-slot'), furnace.output, 'output');
    const fuelFill = button('furnace-fuel-fill');
    const cookFill = button('furnace-cook-fill');
    if (fuelFill) fuelFill.style.height = `${furnace.burnTotal > 0 ? Math.min(100, furnace.burnTime / furnace.burnTotal * 100) : 0}%`;
    if (cookFill) cookFill.style.width = `${Math.min(100, furnace.cookTime / 8 * 100)}%`;
  }

  _buildSlots() {
    const hotbar = button('hotbar');
    const inventoryRoots = [button('inventory-slots'), button('workbench-inventory-slots')].filter(Boolean);
    const inventoryCraft = button('inventory-craft-grid');
    const workbenchCraft = button('workbench-craft-grid');
    hotbar?.replaceChildren();
    for (const root of inventoryRoots) root.replaceChildren();
    inventoryCraft?.replaceChildren();
    workbenchCraft?.replaceChildren();

    for (let index = 0; index < 9; index += 1) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'hotbar-slot';
      slot.dataset.hotbarSlot = String(index);
      slot.setAttribute('aria-label', `Ячейка быстрого доступа ${index + 1}`);
      const key = document.createElement('span');
      key.className = 'slot-key';
      key.textContent = String(index + 1);
      slot.append(key);
      hotbar?.append(slot);
    }

    for (let index = 0; index < this.inventory.size; index += 1) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'item-slot';
      slot.dataset.inventorySlot = String(index);
      slot.setAttribute('aria-label', `Ячейка инвентаря ${index + 1}`);
      for (const root of inventoryRoots) {
        const clonedSlot = root === inventoryRoots[0] ? slot : slot.cloneNode(true);
        root.append(clonedSlot);
      }
    }

    this._makeCraftSlots(inventoryCraft, 2);
    this._makeCraftSlots(workbenchCraft, 3);
  }

  _makeCraftSlots(parent, size) {
    if (!parent) return;
    parent.style.setProperty('--grid-size', size);
    for (let index = 0; index < size * size; index += 1) {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'item-slot craft-slot';
      slot.dataset.craftSlot = String(index);
      slot.dataset.craftSize = String(size);
      slot.setAttribute('aria-label', `Ячейка рецепта ${index + 1}`);
      parent.append(slot);
    }
  }

  _bindEvents() {
    button('start-button')?.addEventListener('click', () => this.start());
    button('inventory-button')?.addEventListener('click', () => this.openInventory());
    button('pause-button')?.addEventListener('click', () => this.pause());
    button('resume-button')?.addEventListener('click', () => this.resume());
    button('pause-close')?.addEventListener('click', () => this.resume());
    button('respawn-button')?.addEventListener('click', () => {
      button('death-modal')?.classList.add('is-hidden');
      this.currentModal = null;
      this.callbacks.onRespawn?.();
    });
    button('inventory-close')?.addEventListener('click', () => this.closeModal());
    button('workbench-close')?.addEventListener('click', () => this.closeModal());
    button('furnace-close')?.addEventListener('click', () => this.closeModal());
    button('save-button')?.addEventListener('click', () => this.callbacks.onSave?.());
    button('export-button')?.addEventListener('click', () => this.callbacks.onExport?.());
    button('import-button')?.addEventListener('click', () => button('import-file')?.click());
    button('import-file')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) this.callbacks.onImport?.(file);
      event.target.value = '';
    });
    button('volume-slider')?.addEventListener('input', (event) => this.callbacks.onVolume?.(Number(event.target.value) / 100));
    button('sensitivity-slider')?.addEventListener('input', (event) => this.callbacks.onSensitivity?.(Number(event.target.value)));
    button('mute-button')?.addEventListener('click', (event) => {
      const muted = event.currentTarget.dataset.muted !== 'true';
      event.currentTarget.dataset.muted = String(muted);
      event.currentTarget.textContent = muted ? 'ЗВУК ВЫКЛ.' : 'ЗВУК ВКЛ.';
      this.callbacks.onMute?.(muted);
    });

    button('hotbar')?.addEventListener('click', (event) => {
      const slot = event.target.closest('[data-hotbar-slot]');
      if (slot) this.inventory.selectHotbar(Number(slot.dataset.hotbarSlot));
    });

    for (const modalId of ['inventory-modal', 'workbench-modal', 'furnace-modal']) {
      button(modalId)?.addEventListener('click', (event) => this._handleSlotClick(event));
    }

    button('inventory-craft-output')?.addEventListener('click', () => this._craft(2));
    button('workbench-craft-output')?.addEventListener('click', () => this._craft(3));
    button('furnace-output-slot')?.addEventListener('click', () => this._takeFurnaceOutput());

    const pad = button('joystick');
    const updateJoystick = (event) => {
      const rect = pad.getBoundingClientRect();
      const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.36);
      let x = (event.clientX - rect.left - rect.width / 2) / radius;
      let y = (event.clientY - rect.top - rect.height / 2) / radius;
      const length = Math.hypot(x, y);
      if (length > 1) { x /= length; y /= length; }
      const knob = pad.querySelector('.joystick-knob');
      knob.style.transform = `translate(calc(-50% + ${x * radius * 0.72}px), calc(-50% + ${y * radius * 0.72}px))`;
      this.callbacks.onJoystick?.(x, y);
    };
    pad?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      pad.setPointerCapture(event.pointerId);
      updateJoystick(event);
    });
    pad?.addEventListener('pointermove', (event) => {
      if (pad.hasPointerCapture(event.pointerId)) updateJoystick(event);
    });
    const releaseJoystick = () => {
      const knob = pad?.querySelector('.joystick-knob');
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
      this.callbacks.onJoystick?.(0, 0);
    };
    pad?.addEventListener('pointerup', releaseJoystick);
    pad?.addEventListener('pointercancel', releaseJoystick);

    button('touch-jump')?.addEventListener('pointerdown', (event) => { event.preventDefault(); this.callbacks.onJump?.(); });
    button('touch-break')?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      this.callbacks.onBreakHold?.(true);
    });
    const releaseBreak = () => this.callbacks.onBreakHold?.(false);
    button('touch-break')?.addEventListener('pointerup', releaseBreak);
    button('touch-break')?.addEventListener('pointercancel', releaseBreak);
    button('touch-break')?.addEventListener('lostpointercapture', releaseBreak);
    button('touch-place')?.addEventListener('click', () => this.callbacks.onPlace?.());
    button('touch-use')?.addEventListener('click', () => this.callbacks.onUse?.());
    button('touch-sprint')?.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      this.callbacks.onSprint?.(true);
    });
    const releaseSprint = () => this.callbacks.onSprint?.(false);
    button('touch-sprint')?.addEventListener('pointerup', releaseSprint);
    button('touch-sprint')?.addEventListener('pointercancel', releaseSprint);
    button('touch-sprint')?.addEventListener('lostpointercapture', releaseSprint);
  }

  _handleSlotClick(event) {
    const inventorySlot = event.target.closest('[data-inventory-slot]');
    if (inventorySlot) {
      this._swapWithCursor(
        () => this.inventory.slots[Number(inventorySlot.dataset.inventorySlot)],
        (stack) => this.inventory.setSlot(Number(inventorySlot.dataset.inventorySlot), stack),
      );
      return;
    }
    const craftSlot = event.target.closest('[data-craft-slot]');
    if (craftSlot) {
      const size = Number(craftSlot.dataset.craftSize);
      const grid = this.crafting.getGrid(size);
      const index = Number(craftSlot.dataset.craftSlot);
      this._swapWithCursor(() => grid[index], (stack) => { grid[index] = cloneStack(stack); this.render(); });
      return;
    }
    const furnaceSlot = event.target.closest('[data-furnace-slot]');
    if (furnaceSlot && furnaceSlot.dataset.furnaceSlot !== 'output') {
      const furnace = this.furnaces.get(this.activeFurnaceKey);
      const slotName = furnaceSlot.dataset.furnaceSlot;
      this._swapWithCursor(() => furnace?.[slotName], (stack) => {
        if (!furnace) return;
        furnace[slotName] = cloneStack(stack);
        this.furnaces.onChange?.();
        this.renderFurnace();
      });
    }
  }

  _swapWithCursor(getStack, setStack) {
    const slotStack = getStack();
    if (!this.cursorStack) {
      if (!slotStack) return;
      this.cursorStack = cloneStack(slotStack);
      setStack(null);
    } else if (!slotStack) {
      setStack(this.cursorStack);
      this.cursorStack = null;
    } else if (slotStack.id === this.cursorStack.id) {
      const item = getItem(slotStack.id);
      const amount = Math.min(this.cursorStack.count, item.maxStack - slotStack.count);
      if (amount > 0) {
        slotStack.count += amount;
        this.cursorStack.count -= amount;
        setStack(slotStack);
        if (this.cursorStack.count <= 0) this.cursorStack = null;
      } else {
        setStack(this.cursorStack);
        this.cursorStack = slotStack;
      }
    } else {
      setStack(this.cursorStack);
      this.cursorStack = cloneStack(slotStack);
    }
    this.render();
  }

  _craft(size) {
    const grid = this.crafting.getGrid(size);
    const recipe = this.crafting.findRecipe(grid, size);
    if (!recipe || !this._canFit(recipe.result.id, recipe.result.count)) return;
    const output = this.crafting.craft(grid, size);
    if (!output) return;
    const remainder = this.inventory.addItem(output.id, output.count);
    if (remainder > 0) this.showToast('Недостаточно места в инвентаре');
    else this.callbacks.onCraft?.();
    this.render();
  }

  _canFit(id, count) {
    const item = getItem(id);
    if (!item) return false;
    let space = 0;
    for (const stack of this.inventory.slots) {
      if (!stack) space += item.maxStack;
      else if (stack.id === id) space += Math.max(0, item.maxStack - stack.count);
      if (space >= count) return true;
    }
    return false;
  }

  _takeFurnaceOutput() {
    const furnace = this.furnaces.get(this.activeFurnaceKey);
    if (!furnace?.output) return;
    const remainder = this.inventory.addItem(furnace.output.id, furnace.output.count);
    const taken = furnace.output.count - remainder;
    if (taken <= 0) return;
    furnace.output.count = remainder;
    if (remainder <= 0) furnace.output = null;
    this.callbacks.onCollectSmelt?.();
    this.furnaces.onChange?.();
    this.render();
  }

  _renderHotbar() {
    const hotbar = button('hotbar');
    if (!hotbar) return;
    for (let index = 0; index < 9; index += 1) {
      const slot = hotbar.querySelector(`[data-hotbar-slot="${index}"]`);
      this._renderStackInElement(slot, this.inventory.slots[index], `hotbar ${index + 1}`);
      slot?.classList.toggle('is-selected', this.inventory.selectedHotbar === index);
    }
  }

  _renderInventoryGrid() {
    for (const root of [button('inventory-slots'), button('workbench-inventory-slots')].filter(Boolean)) {
      for (let index = 0; index < this.inventory.size; index += 1) {
        this._renderStackInElement(root.querySelector(`[data-inventory-slot="${index}"]`), this.inventory.slots[index], `слот ${index + 1}`);
      }
    }
  }

  _renderCraftingGrid(size, root, grid) {
    if (!root) return;
    for (let index = 0; index < size * size; index += 1) {
      this._renderStackInElement(root.querySelector(`[data-craft-slot="${index}"]`), grid[index], 'ингредиент');
    }
  }

  _renderCraftOutput(size, outputButton, grid) {
    if (!outputButton) return;
    const recipe = this.crafting.findRecipe(grid, size);
    const available = Boolean(recipe && this._canFit(recipe.result.id, recipe.result.count));
    outputButton.disabled = !available;
    outputButton.title = recipe ? `${recipe.name} · создать` : 'Подберите рецепт';
    this._renderStackInElement(outputButton, recipe ? makeStack(recipe.result.id, recipe.result.count) : null, 'результат');
    let label = outputButton.querySelector('.craft-result-label');
    if (!label) {
      label = document.createElement('span');
      label.className = 'craft-result-label';
      outputButton.append(label);
    }
    label.textContent = recipe?.name ?? 'РЕЗУЛЬТАТ';
  }

  _renderStackInElement(element, stack, label) {
    if (!element) return;
    const slotKey = element.querySelector('.slot-key');
    element.replaceChildren();
    if (slotKey) element.append(slotKey);
    element.classList.toggle('has-item', Boolean(stack));
    element.title = stack ? `${getItem(stack.id)?.name ?? stack.id} ×${stack.count}` : label;
    if (!stack) return;
    const item = getItem(stack.id);
    if (!item) return;
    const icon = document.createElement('span');
    icon.className = 'item-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.style.setProperty('--item-color', item.color);
    const iconUrl = this._iconUrl(stack.id);
    if (iconUrl) icon.style.backgroundImage = `url("${iconUrl}")`;
    else icon.textContent = item.symbol ?? item.name.slice(0, 2);
    element.append(icon);
    if (stack.count > 1) {
      const count = document.createElement('span');
      count.className = 'item-count';
      count.textContent = String(stack.count);
      element.append(count);
    }
    if (item.maxDurability) {
      const durability = document.createElement('span');
      durability.className = 'durability-track';
      const fill = document.createElement('i');
      fill.style.width = `${Math.max(0, stack.durability / item.maxDurability * 100)}%`;
      durability.append(fill);
      element.append(durability);
    }
    if (element.classList.contains('craft-output')) {
      const resultLabel = document.createElement('span');
      resultLabel.className = 'craft-result-label';
      resultLabel.textContent = 'РЕЗУЛЬТАТ';
      element.append(resultLabel);
    }
  }

  _iconUrl(itemId) {
    if (this.iconCache.has(itemId)) return this.iconCache.get(itemId);
    const item = getItem(itemId);
    const block = itemForBlock(item);
    const tileName = block?.faces.top ?? block?.faces.side;
    const tile = tileName ? this.atlas.tiles[tileName] : null;
    if (!tile || !this.atlas.canvas) {
      this.iconCache.set(itemId, null);
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.drawImage(this.atlas.canvas, tile.x, tile.y, 16, 16, 0, 0, 32, 32);
    const url = canvas.toDataURL('image/png');
    this.iconCache.set(itemId, url);
    return url;
  }

  _renderCursor() {
    const cursor = button('cursor-stack');
    if (!cursor) return;
    cursor.textContent = `${getItem(this.cursorStack.id)?.name ?? this.cursorStack.id} ×${this.cursorStack.count}`;
    cursor.classList.add('is-visible');
  }

  _returnCursorStack() {
    if (!this.cursorStack) return;
    const remainder = this.inventory.addItem(this.cursorStack.id, this.cursorStack.count, this.cursorStack.durability);
    if (remainder > 0) this.callbacks.onDropCursor?.(this.cursorStack.id, remainder);
    this.cursorStack = null;
    button('cursor-stack')?.classList.remove('is-visible');
  }
}
