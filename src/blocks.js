export const BlockId = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  OAK_LOG: 5,
  OAK_LEAVES: 6,
  PLANKS: 7,
  COAL_ORE: 8,
  IRON_ORE: 9,
  DIAMOND_ORE: 10,
  WATER: 11,
  BEDROCK: 12,
  COBBLESTONE: 13,
  SANDSTONE: 14,
  CRAFTING_TABLE: 15,
  FURNACE: 16,
  TORCH: 17,
});

function defineBlock(id, key, name, swatch, faces, options = {}) {
  const solid = options.solid ?? true;
  return Object.freeze({
    id,
    key,
    name,
    swatch,
    solid,
    occludesFaces: options.occludesFaces ?? solid,
    transparent: options.transparent ?? false,
    fluid: options.fluid ?? false,
    shape: options.shape ?? 'cube',
    hardness: options.hardness ?? 1,
    tool: options.tool ?? null,
    minToolLevel: options.minToolLevel ?? 0,
    drop: options.drop === undefined ? key : options.drop,
    faces: Object.freeze(faces),
  });
}

export const BLOCK_TYPES = Object.freeze([
  defineBlock(BlockId.GRASS, 'grass', 'Трава', '#6da34d', {
    top: 'grass_top', side: 'grass_side', bottom: 'dirt',
  }, { hardness: 0.6, tool: 'shovel', drop: 'dirt' }),
  defineBlock(BlockId.DIRT, 'dirt', 'Земля', '#896043', {
    top: 'dirt', side: 'dirt', bottom: 'dirt',
  }, { hardness: 0.5, tool: 'shovel' }),
  defineBlock(BlockId.STONE, 'stone', 'Камень', '#858a85', {
    top: 'stone', side: 'stone', bottom: 'stone',
  }, { hardness: 1.6, tool: 'pickaxe', drop: 'cobblestone' }),
  defineBlock(BlockId.SAND, 'sand', 'Песок', '#d5c181', {
    top: 'sand', side: 'sand', bottom: 'sand',
  }, { hardness: 0.5, tool: 'shovel' }),
  defineBlock(BlockId.OAK_LOG, 'oak_log', 'Дубовое бревно', '#98633c', {
    top: 'oak_log_top', side: 'oak_log_side', bottom: 'oak_log_top',
  }, { hardness: 1.2, tool: 'axe' }),
  defineBlock(BlockId.OAK_LEAVES, 'oak_leaves', 'Листва', '#64884d', {
    top: 'oak_leaves', side: 'oak_leaves', bottom: 'oak_leaves',
  }, { hardness: 0.25, drop: 'oak_leaves' }),
  defineBlock(BlockId.PLANKS, 'planks', 'Доски', '#b1844c', {
    top: 'planks', side: 'planks', bottom: 'planks',
  }, { hardness: 1, tool: 'axe' }),
  defineBlock(BlockId.COAL_ORE, 'coal_ore', 'Угольная руда', '#525650', {
    top: 'coal_ore', side: 'coal_ore', bottom: 'coal_ore',
  }, { hardness: 2, tool: 'pickaxe', drop: 'coal' }),
  defineBlock(BlockId.IRON_ORE, 'iron_ore', 'Железная руда', '#a4775a', {
    top: 'iron_ore', side: 'iron_ore', bottom: 'iron_ore',
  }, { hardness: 3, tool: 'pickaxe', minToolLevel: 1, drop: 'raw_iron' }),
  defineBlock(BlockId.DIAMOND_ORE, 'diamond_ore', 'Алмазная руда', '#4ea8a8', {
    top: 'diamond_ore', side: 'diamond_ore', bottom: 'diamond_ore',
  }, { hardness: 4, tool: 'pickaxe', minToolLevel: 2, drop: 'diamond' }),
  defineBlock(BlockId.WATER, 'water', 'Вода', '#75c5d4', {
    top: 'water', side: 'water', bottom: 'water',
  }, { solid: false, occludesFaces: false, transparent: true, fluid: true, hardness: Infinity, drop: null }),
  defineBlock(BlockId.BEDROCK, 'bedrock', 'Коренная порода', '#343b3a', {
    top: 'bedrock', side: 'bedrock', bottom: 'bedrock',
  }, { hardness: Infinity, drop: null }),
  defineBlock(BlockId.COBBLESTONE, 'cobblestone', 'Булыжник', '#777d78', {
    top: 'cobblestone', side: 'cobblestone', bottom: 'cobblestone',
  }, { hardness: 2, tool: 'pickaxe' }),
  defineBlock(BlockId.SANDSTONE, 'sandstone', 'Песчаник', '#c9b274', {
    top: 'sandstone', side: 'sandstone', bottom: 'sandstone',
  }, { hardness: 1.1, tool: 'pickaxe' }),
  defineBlock(BlockId.CRAFTING_TABLE, 'crafting_table', 'Верстак', '#a87949', {
    top: 'crafting_table_top', side: 'crafting_table_side', bottom: 'planks',
  }, { hardness: 1.2, tool: 'axe' }),
  defineBlock(BlockId.FURNACE, 'furnace', 'Печь', '#787d78', {
    top: 'furnace_top', side: 'furnace_side', bottom: 'furnace_top',
  }, { hardness: 2, tool: 'pickaxe' }),
  defineBlock(BlockId.TORCH, 'torch', 'Факел', '#f7b75a', {
    top: 'torch', side: 'torch', bottom: 'torch',
  }, { solid: false, occludesFaces: false, shape: 'torch', hardness: 0.1, drop: 'torch' }),
]);

export const BLOCK_BY_ID = new Map(BLOCK_TYPES.map((block) => [block.id, block]));
export const BLOCK_BY_KEY = new Map(BLOCK_TYPES.map((block) => [block.key, block]));

export function getBlockDefinition(id) {
  if (id === BlockId.AIR) return null;
  return BLOCK_BY_ID.get(id) ?? null;
}
