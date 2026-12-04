import { getItem, cloneStack } from './items.js';

const R = (id, count = 1) => Object.freeze({ id, count });

export const RECIPES = Object.freeze([
  { name: 'Доски', grid: 2, shape: [['oak_log']], result: R('planks', 4) },
  { name: 'Палки', grid: 2, shape: [['planks'], ['planks']], result: R('stick', 4) },
  { name: 'Верстак', grid: 2, shape: [['planks', 'planks'], ['planks', 'planks']], result: R('crafting_table') },
  { name: 'Факелы', grid: 2, shapeless: ['coal', 'stick'], result: R('torch', 4) },
  { name: 'Деревянная кирка', grid: 3, shape: [['planks', 'planks', 'planks'], [null, 'stick', null], [null, 'stick', null]], result: R('wooden_pickaxe') },
  { name: 'Каменная кирка', grid: 3, shape: [['cobblestone', 'cobblestone', 'cobblestone'], [null, 'stick', null], [null, 'stick', null]], result: R('stone_pickaxe') },
  { name: 'Железная кирка', grid: 3, shape: [['iron_ingot', 'iron_ingot', 'iron_ingot'], [null, 'stick', null], [null, 'stick', null]], result: R('iron_pickaxe') },
  { name: 'Деревянный топор', grid: 3, shape: [['planks', 'planks'], ['planks', 'stick'], [null, 'stick']], result: R('wooden_axe') },
  { name: 'Каменный топор', grid: 3, shape: [['cobblestone', 'cobblestone'], ['cobblestone', 'stick'], [null, 'stick']], result: R('stone_axe') },
  { name: 'Железный топор', grid: 3, shape: [['iron_ingot', 'iron_ingot'], ['iron_ingot', 'stick'], [null, 'stick']], result: R('iron_axe') },
  { name: 'Деревянная лопата', grid: 2, shape: [['planks'], ['stick']], result: R('wooden_shovel') },
  { name: 'Каменная лопата', grid: 2, shape: [['cobblestone'], ['stick']], result: R('stone_shovel') },
  { name: 'Железная лопата', grid: 2, shape: [['iron_ingot'], ['stick']], result: R('iron_shovel') },
  { name: 'Печь', grid: 3, shape: [['cobblestone', 'cobblestone', 'cobblestone'], ['cobblestone', null, 'cobblestone'], ['cobblestone', 'cobblestone', 'cobblestone']], result: R('furnace') },
]);

function matchesShaped(recipeShape, grid, size, mirror = false) {
  const shapeHeight = recipeShape.length;
  const shapeWidth = Math.max(...recipeShape.map((row) => row.length));
  if (shapeWidth > size || shapeHeight > size) return false;
  for (let offsetY = 0; offsetY <= size - shapeHeight; offsetY += 1) {
    for (let offsetX = 0; offsetX <= size - shapeWidth; offsetX += 1) {
      let matches = true;
      for (let y = 0; y < size && matches; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const shapeY = y - offsetY;
          const shapeX = mirror ? shapeWidth - 1 - (x - offsetX) : x - offsetX;
          const expected = shapeY >= 0 && shapeY < shapeHeight && shapeX >= 0 && shapeX < shapeWidth
            ? recipeShape[shapeY]?.[shapeX] ?? null
            : null;
          const actual = grid[y * size + x]?.id ?? null;
          if (actual !== expected) { matches = false; break; }
        }
      }
      if (matches) return true;
    }
  }
  return false;
}

function matchesShapeless(recipe, grid) {
  const actual = grid.filter(Boolean).map((stack) => stack.id).sort();
  const expected = [...recipe.shapeless].sort();
  return actual.length === expected.length && actual.every((id, index) => id === expected[index]);
}

export class CraftingSystem {
  constructor() {
    this.inventoryGrid = Array(4).fill(null);
    this.workbenchGrid = Array(9).fill(null);
    this.activeGridSize = 2;
  }

  getGrid(size = this.activeGridSize) {
    return size === 3 ? this.workbenchGrid : this.inventoryGrid;
  }

  findRecipe(grid = this.getGrid(), size = Math.sqrt(grid.length)) {
    if (!grid.some(Boolean)) return null;
    for (const recipe of RECIPES) {
      if (recipe.grid > size) continue;
      const matches = recipe.shapeless
        ? matchesShapeless(recipe, grid)
        : matchesShaped(recipe.shape, grid, size) || this._isMirrorable(recipe) && matchesShaped(recipe.shape, grid, size, true);
      if (matches) return recipe;
    }
    return null;
  }

  craft(grid = this.getGrid(), size = Math.sqrt(grid.length)) {
    const recipe = this.findRecipe(grid, size);
    if (!recipe) return null;
    if (!recipe.shapeless) {
      // The matcher rejects extra ingredients, so every occupied cell belongs to the recipe.
      for (let index = 0; index < grid.length; index += 1) {
        const stack = grid[index];
        if (!stack) continue;
        stack.count -= 1;
        if (stack.count <= 0) grid[index] = null;
      }
    } else {
      const used = new Set();
      for (const ingredient of recipe.shapeless) {
        const index = grid.findIndex((stack, slot) => stack?.id === ingredient && !used.has(slot));
        if (index >= 0) {
          used.add(index);
          grid[index].count -= 1;
          if (grid[index].count <= 0) grid[index] = null;
        }
      }
    }
    return { ...recipe.result };
  }

  _isMirrorable(recipe) {
    return recipe.name.includes('топор');
  }

  serialize() {
    return {
      inventoryGrid: this.inventoryGrid.map(cloneStack),
      workbenchGrid: this.workbenchGrid.map(cloneStack),
    };
  }

  restore(state) {
    if (!state) return;
    const sanitize = (grid, length) => Array.from({ length }, (_, index) => {
      const stack = grid?.[index];
      if (!stack || typeof stack.id !== 'string' || !getItem(stack.id)) return null;
      return { ...stack, count: Math.max(1, Math.min(getItem(stack.id).maxStack, Math.floor(stack.count || 1))) };
    });
    this.inventoryGrid = sanitize(state.inventoryGrid, 4);
    this.workbenchGrid = sanitize(state.workbenchGrid, 9);
  }
}
