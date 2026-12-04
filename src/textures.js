import * as THREE from 'three';

export const TILE_SIZE = 16;
export const ATLAS_COLUMNS = 4;

const TILE_NAMES = Object.freeze([
  'grass_top', 'grass_side', 'dirt', 'stone', 'sand', 'oak_log_side', 'oak_log_top',
  'oak_leaves', 'planks', 'coal_ore', 'iron_ore', 'diamond_ore', 'water', 'bedrock',
  'cobblestone', 'sandstone', 'crafting_table_top', 'crafting_table_side', 'furnace_top',
  'furnace_side', 'torch',
]);

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(ctx, colors, random, count, bounds = { x: 0, y: 0, width: 16, height: 16 }, maxSize = 2) {
  for (let index = 0; index < count; index += 1) {
    const x = bounds.x + Math.floor(random() * bounds.width);
    const y = bounds.y + Math.floor(random() * bounds.height);
    const width = Math.min(maxSize, 1 + Math.floor(random() * maxSize), bounds.x + bounds.width - x);
    const height = Math.min(maxSize, 1 + Math.floor(random() * maxSize), bounds.y + bounds.height - y);
    ctx.fillStyle = colors[Math.floor(random() * colors.length)];
    ctx.fillRect(x, y, width, height);
  }
}

function fillBase(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
}

function makeGrassTop(ctx, random) {
  fillBase(ctx, '#5e9846');
  scatter(ctx, ['#4d853c', '#75ad54', '#82b65a', '#3f7639', '#6ba34b'], random, 55);
  for (let index = 0; index < 5; index += 1) {
    const x = Math.floor(random() * 14);
    const y = Math.floor(random() * 14);
    ctx.fillStyle = random() > 0.5 ? '#3f7639' : '#86b95d';
    ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x + 1, y, 1, 2);
    ctx.fillRect(x + 2, y + 1, 1, 1);
  }
}

function makeGrassSide(ctx, random) {
  fillBase(ctx, '#8d603b');
  scatter(ctx, ['#70482f', '#a16d42', '#b27d4b', '#795033'], random, 35, { x: 0, y: 4, width: 16, height: 12 });
  ctx.fillStyle = '#4f853a';
  ctx.fillRect(0, 0, 16, 3);
  ctx.fillStyle = '#73aa4c';
  ctx.fillRect(0, 0, 16, 1);
  for (let x = 0; x < 16; x += 1) {
    if (random() > 0.53) {
      ctx.fillStyle = random() > 0.5 ? '#5d9742' : '#477c37';
      ctx.fillRect(x, 2, 1, 1 + Math.floor(random() * 3));
    }
  }
  scatter(ctx, ['#4a7e39', '#70a84b'], random, 10, { x: 0, y: 0, width: 16, height: 2 }, 1);
}

function makeDirt(ctx, random) {
  fillBase(ctx, '#8e603b');
  scatter(ctx, ['#71482f', '#a16d43', '#bb8150', '#7e5234', '#99673e'], random, 54);
  for (let index = 0; index < 4; index += 1) {
    ctx.fillStyle = '#69452f';
    ctx.fillRect(Math.floor(random() * 15), Math.floor(random() * 15), 2, 1);
  }
}

function makeStone(ctx, random) {
  fillBase(ctx, '#898e8a');
  scatter(ctx, ['#737a77', '#a1a59d', '#656d6c', '#969a94', '#7d827f'], random, 56);
  ctx.fillStyle = '#626a67';
  ctx.fillRect(3, 4, 3, 1);
  ctx.fillRect(5, 4, 1, 2);
  ctx.fillRect(11, 11, 3, 1);
  ctx.fillRect(11, 12, 1, 2);
  ctx.fillStyle = '#afb1a6';
  ctx.fillRect(4, 3, 2, 1);
  ctx.fillRect(12, 10, 2, 1);
}

function makeSand(ctx, random) {
  fillBase(ctx, '#d2c084');
  scatter(ctx, ['#c1ad70', '#e1d19b', '#bfae78', '#eee0ad', '#daca91'], random, 45);
  for (let index = 0; index < 8; index += 1) {
    ctx.fillStyle = random() > 0.5 ? '#a99866' : '#f0e1b1';
    ctx.fillRect(Math.floor(random() * 16), Math.floor(random() * 16), 1, 1);
  }
}

function makeLogSide(ctx, random) {
  fillBase(ctx, '#a16d42');
  for (const x of [1, 4, 9, 14]) {
    ctx.fillStyle = x === 9 ? '#75472e' : '#825332';
    ctx.fillRect(x, 0, x === 9 ? 2 : 1, 16);
  }
  ctx.fillStyle = '#bd8956';
  ctx.fillRect(2, 0, 1, 16);
  ctx.fillRect(11, 0, 1, 16);
  scatter(ctx, ['#70472f', '#c08a57', '#946039'], random, 24, undefined, 1);
}

function makeLogTop(ctx, random) {
  const rings = ['#75492f', '#ba8754', '#d0a16a', '#93613d', '#d7ae78'];
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const distance = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      ctx.fillStyle = rings[Math.floor(distance / 2.35) % rings.length];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = '#70452e';
  ctx.fillRect(7, 7, 2, 2);
  scatter(ctx, ['#e0b77e', '#845332'], random, 12, undefined, 1);
}

function makeLeaves(ctx, random) {
  fillBase(ctx, '#5f8a48');
  for (let y = 0; y < 16; y += 2) {
    for (let x = 0; x < 16; x += 2) {
      const pick = random();
      ctx.fillStyle = pick < 0.28 ? '#47743c' : pick < 0.53 ? '#79a654' : pick < 0.78 ? '#6a984d' : '#568043';
      ctx.fillRect(x, y, 2, 2);
      if (random() > 0.62) {
        ctx.fillStyle = pick > 0.5 ? '#8eb45d' : '#3e6b38';
        ctx.fillRect(x + Math.floor(random() * 2), y + Math.floor(random() * 2), 1, 1);
      }
    }
  }
}

function makePlanks(ctx, random) {
  fillBase(ctx, '#b2844e');
  scatter(ctx, ['#a37443', '#c2945a', '#cba36a', '#95683d'], random, 34);
  for (const y of [0, 5, 10, 15]) {
    ctx.fillStyle = '#805a38';
    ctx.fillRect(0, y, 16, 1);
    if (y < 15) {
      ctx.fillStyle = '#d0a36a';
      ctx.fillRect(0, y + 1, 16, 1);
    }
  }
  ctx.fillStyle = '#815a37';
  ctx.fillRect(4, 2, 1, 1);
  ctx.fillRect(11, 7, 1, 1);
  ctx.fillRect(6, 12, 1, 1);
  ctx.fillStyle = '#d0a36a';
  ctx.fillRect(5, 2, 1, 1);
  ctx.fillRect(12, 7, 1, 1);
}

function makeOre(ctx, random, accent, darkAccent) {
  makeStone(ctx, random);
  const clusters = 3 + Math.floor(random() * 2);
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (let cluster = 0; cluster < clusters; cluster += 1) {
    const centerX = 2 + Math.floor(random() * 12);
    const centerY = 2 + Math.floor(random() * 12);
    for (const [offsetX, offsetY] of offsets) {
      if (random() > 0.2) {
        ctx.fillStyle = random() > 0.35 ? accent : darkAccent;
        ctx.fillRect(centerX + offsetX, centerY + offsetY, 1, 1);
      }
    }
  }
}

function makeWater(ctx, random) {
  fillBase(ctx, '#5fb8ca');
  scatter(ctx, ['#4ba3b7', '#82d3de', '#68c3d1', '#a0e0e5'], random, 24, undefined, 2);
  for (let y = 3; y < 16; y += 6) {
    ctx.fillStyle = '#a9e5e8';
    ctx.fillRect(2 + Math.floor(random() * 3), y, 5 + Math.floor(random() * 5), 1);
  }
}

function makeBedrock(ctx, random) {
  fillBase(ctx, '#303735');
  scatter(ctx, ['#222a28', '#4b514e', '#69706a', '#3b423f'], random, 58, undefined, 3);
}

function makeCobblestone(ctx, random) {
  fillBase(ctx, '#777d78');
  for (let row = 0; row < 4; row += 1) {
    const offset = row % 2 ? 4 : 0;
    for (let column = -1; column < 4; column += 1) {
      const x = column * 6 + offset;
      const y = row * 4;
      ctx.fillStyle = random() > 0.5 ? '#656c68' : '#8f948d';
      ctx.fillRect(x + 1, y + 1, 4, 2);
      ctx.fillStyle = '#515955';
      ctx.fillRect(x, y, 1, 4);
      ctx.fillRect(x, y, 6, 1);
    }
  }
  scatter(ctx, ['#a1a49c', '#585f5b'], random, 15, undefined, 1);
}

function makeSandstone(ctx, random) {
  fillBase(ctx, '#c7b274');
  scatter(ctx, ['#b59f68', '#ded09b', '#d4c082'], random, 30, undefined, 2);
  for (const y of [4, 10]) {
    ctx.fillStyle = '#a9935f';
    ctx.fillRect(0, y, 16, 1);
    ctx.fillStyle = '#ead9a3';
    ctx.fillRect(0, y + 1, 16, 1);
  }
}

function makeCraftingTop(ctx, random) {
  fillBase(ctx, '#a77b4c');
  ctx.fillStyle = '#795633';
  ctx.fillRect(2, 2, 12, 12);
  ctx.fillStyle = '#c49a62';
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillStyle = '#835c37';
  ctx.fillRect(4, 4, 8, 1);
  ctx.fillRect(4, 11, 8, 1);
  ctx.fillRect(4, 5, 1, 6);
  ctx.fillRect(11, 5, 1, 6);
  ctx.fillStyle = '#d2ac72';
  ctx.fillRect(5, 6, 6, 4);
  scatter(ctx, ['#7c5938', '#d7b47b'], random, 12, undefined, 1);
}

function makeCraftingSide(ctx, random) {
  makePlanks(ctx, random);
  ctx.fillStyle = '#5f4c37';
  ctx.fillRect(2, 4, 2, 3);
  ctx.fillRect(6, 4, 2, 3);
  ctx.fillRect(10, 4, 2, 3);
  ctx.fillRect(4, 11, 2, 3);
  ctx.fillRect(8, 11, 2, 3);
}

function makeFurnaceTop(ctx, random) {
  makeStone(ctx, random);
  ctx.fillStyle = '#4c5350';
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillStyle = '#303634';
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = '#656c68';
  ctx.fillRect(4, 4, 8, 1);
}

function makeFurnaceSide(ctx, random) {
  makeStone(ctx, random);
  ctx.fillStyle = '#444a47';
  ctx.fillRect(3, 4, 10, 9);
  ctx.fillStyle = '#282d2b';
  ctx.fillRect(5, 6, 6, 6);
  ctx.fillStyle = '#727873';
  ctx.fillRect(4, 4, 8, 1);
}

function makeTorch(ctx, random) {
  fillBase(ctx, '#5d4630');
  ctx.fillStyle = '#9c6740';
  ctx.fillRect(6, 5, 4, 10);
  ctx.fillStyle = '#d38944';
  ctx.fillRect(6, 3, 4, 4);
  ctx.fillStyle = '#f5ca70';
  ctx.fillRect(7, 1, 2, 4);
  ctx.fillStyle = '#fff0ad';
  ctx.fillRect(7, 2, 1, 2);
  scatter(ctx, ['#e69b4e', '#ffc96b'], random, 7, { x: 5, y: 0, width: 6, height: 6 }, 1);
}

const TILE_DRAWERS = Object.freeze({
  grass_top: makeGrassTop,
  grass_side: makeGrassSide,
  dirt: makeDirt,
  stone: makeStone,
  sand: makeSand,
  oak_log_side: makeLogSide,
  oak_log_top: makeLogTop,
  oak_leaves: makeLeaves,
  planks: makePlanks,
  coal_ore: (ctx, random) => makeOre(ctx, random, '#343936', '#252a28'),
  iron_ore: (ctx, random) => makeOre(ctx, random, '#c58b61', '#8e6349'),
  diamond_ore: (ctx, random) => makeOre(ctx, random, '#58d1c2', '#328d8c'),
  water: makeWater,
  bedrock: makeBedrock,
  cobblestone: makeCobblestone,
  sandstone: makeSandstone,
  crafting_table_top: makeCraftingTop,
  crafting_table_side: makeCraftingSide,
  furnace_top: makeFurnaceTop,
  furnace_side: makeFurnaceSide,
  torch: makeTorch,
});

export function createTextureAtlas() {
  const rows = Math.ceil(TILE_NAMES.length / ATLAS_COLUMNS);
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLUMNS * TILE_SIZE;
  canvas.height = rows * TILE_SIZE;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 2D is not available; cannot generate block textures.');
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, canvas.width, canvas.height);

  const tiles = Object.create(null);
  TILE_NAMES.forEach((name, index) => {
    const x = (index % ATLAS_COLUMNS) * TILE_SIZE;
    const y = Math.floor(index / ATLAS_COLUMNS) * TILE_SIZE;
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = TILE_SIZE;
    tileCanvas.height = TILE_SIZE;
    const tileContext = tileCanvas.getContext('2d', { alpha: false });
    if (!tileContext) throw new Error(`Canvas 2D is not available while drawing the ${name} texture.`);
    tileContext.imageSmoothingEnabled = false;
    TILE_DRAWERS[name](tileContext, randomFor(0x51f15e + index * 7919));
    context.drawImage(tileCanvas, x, y);

    tiles[name] = Object.freeze({
      u0: (x + 0.5) / canvas.width,
      u1: (x + TILE_SIZE - 0.5) / canvas.width,
      vTop: 1 - (y + 0.5) / canvas.height,
      vBottom: 1 - (y + TILE_SIZE - 0.5) / canvas.height,
      x, y,
    });
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 1;
  texture.needsUpdate = true;

  return Object.freeze({
    texture,
    canvas,
    tiles: Object.freeze(tiles),
    tileSize: TILE_SIZE,
    columns: ATLAS_COLUMNS,
    rows,
    dispose() { texture.dispose(); },
  });
}
