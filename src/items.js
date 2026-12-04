import { BLOCK_BY_KEY } from './blocks.js';

const ITEM_LIST = [
  { id: 'grass', name: 'Травяной блок', color: '#6da34d', blockId: BLOCK_BY_KEY.get('grass').id },
  { id: 'dirt', name: 'Земля', color: '#896043', blockId: BLOCK_BY_KEY.get('dirt').id },
  { id: 'stone', name: 'Камень', color: '#858a85', blockId: BLOCK_BY_KEY.get('stone').id },
  { id: 'sand', name: 'Песок', color: '#d5c181', blockId: BLOCK_BY_KEY.get('sand').id },
  { id: 'oak_log', name: 'Дубовое бревно', color: '#98633c', blockId: BLOCK_BY_KEY.get('oak_log').id },
  { id: 'oak_leaves', name: 'Листва', color: '#64884d', blockId: BLOCK_BY_KEY.get('oak_leaves').id },
  { id: 'planks', name: 'Дубовые доски', color: '#b1844c', blockId: BLOCK_BY_KEY.get('planks').id },
  { id: 'coal_ore', name: 'Угольная руда', color: '#525650', blockId: BLOCK_BY_KEY.get('coal_ore').id },
  { id: 'iron_ore', name: 'Железная руда', color: '#a4775a', blockId: BLOCK_BY_KEY.get('iron_ore').id },
  { id: 'diamond_ore', name: 'Алмазная руда', color: '#4ea8a8', blockId: BLOCK_BY_KEY.get('diamond_ore').id },
  { id: 'cobblestone', name: 'Булыжник', color: '#777d78', blockId: BLOCK_BY_KEY.get('cobblestone').id },
  { id: 'sandstone', name: 'Песчаник', color: '#c9b274', blockId: BLOCK_BY_KEY.get('sandstone').id },
  { id: 'crafting_table', name: 'Верстак', color: '#a87949', blockId: BLOCK_BY_KEY.get('crafting_table').id },
  { id: 'furnace', name: 'Печь', color: '#787d78', blockId: BLOCK_BY_KEY.get('furnace').id },
  { id: 'torch', name: 'Факел', color: '#f7b75a', blockId: BLOCK_BY_KEY.get('torch').id },
  { id: 'stick', name: 'Палка', color: '#b1844c', maxStack: 64, symbol: '│' },
  { id: 'coal', name: 'Уголь', color: '#252a28', maxStack: 64, symbol: '●' },
  { id: 'raw_iron', name: 'Необработанное железо', color: '#c58b61', maxStack: 64, symbol: 'Fe' },
  { id: 'iron_ingot', name: 'Железный слиток', color: '#dfc9ad', maxStack: 64, symbol: 'Fe' },
  { id: 'diamond', name: 'Алмаз', color: '#58d1c2', maxStack: 64, symbol: '◆' },
  { id: 'wooden_pickaxe', name: 'Деревянная кирка', color: '#b1844c', tool: 'pickaxe', level: 1, maxStack: 1, maxDurability: 59, symbol: '⛏' },
  { id: 'stone_pickaxe', name: 'Каменная кирка', color: '#8a908a', tool: 'pickaxe', level: 2, maxStack: 1, maxDurability: 131, symbol: '⛏' },
  { id: 'iron_pickaxe', name: 'Железная кирка', color: '#d5c2ae', tool: 'pickaxe', level: 3, maxStack: 1, maxDurability: 250, symbol: '⛏' },
  { id: 'wooden_axe', name: 'Деревянный топор', color: '#b1844c', tool: 'axe', level: 1, maxStack: 1, maxDurability: 59, symbol: '⚒' },
  { id: 'stone_axe', name: 'Каменный топор', color: '#8a908a', tool: 'axe', level: 2, maxStack: 1, maxDurability: 131, symbol: '⚒' },
  { id: 'iron_axe', name: 'Железный топор', color: '#d5c2ae', tool: 'axe', level: 3, maxStack: 1, maxDurability: 250, symbol: '⚒' },
  { id: 'wooden_shovel', name: 'Деревянная лопата', color: '#b1844c', tool: 'shovel', level: 1, maxStack: 1, maxDurability: 59, symbol: '╱' },
  { id: 'stone_shovel', name: 'Каменная лопата', color: '#8a908a', tool: 'shovel', level: 2, maxStack: 1, maxDurability: 131, symbol: '╱' },
  { id: 'iron_shovel', name: 'Железная лопата', color: '#d5c2ae', tool: 'shovel', level: 3, maxStack: 1, maxDurability: 250, symbol: '╱' },
];

export const ITEMS = new Map(ITEM_LIST.map((item) => [item.id, Object.freeze({ maxStack: 64, ...item })]));
export const ITEM_IDS = Object.freeze(ITEM_LIST.map((item) => item.id));

export function getItem(id) {
  return ITEMS.get(id) ?? null;
}

export function getBlockItem(blockId) {
  for (const item of ITEM_LIST) {
    if (item.blockId === blockId) return ITEMS.get(item.id);
  }
  return null;
}

export function makeStack(id, count = 1, durability = undefined) {
  const item = getItem(id);
  if (!item || count <= 0) return null;
  const stack = { id, count: Math.min(Math.floor(count), item.maxStack) };
  if (item.maxDurability) stack.durability = durability ?? item.maxDurability;
  return stack;
}

export function cloneStack(stack) {
  return stack ? { ...stack } : null;
}
