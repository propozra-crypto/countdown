import { BlockId } from './blocks.js';
import { coordinateHash, PerlinNoise } from './noise.js';
import { CHUNK_SIZE } from './world.js';

export const SEA_LEVEL = 14;
const MAX_TERRAIN_HEIGHT = 46;

function chunkKey(x, z) {
  return `${x},${z}`;
}

export class TerrainGenerator {
  constructor(world, seed = 0x51f15e, { seaLevel = SEA_LEVEL } = {}) {
    this.world = world;
    this.seed = seed >>> 0;
    this.seaLevel = seaLevel;
    this.generatedChunks = new Set();
    this.continentalNoise = new PerlinNoise(this.seed ^ 0x231f);
    this.temperatureNoise = new PerlinNoise(this.seed ^ 0x55aa);
    this.moistureNoise = new PerlinNoise(this.seed ^ 0x8271);
    this.hillNoise = new PerlinNoise(this.seed ^ 0xa3d9);
    this.ridgeNoise = new PerlinNoise(this.seed ^ 0xc0de);
    this.caveNoiseA = new PerlinNoise(this.seed ^ 0x1badb002);
    this.caveNoiseB = new PerlinNoise(this.seed ^ 0x5eed1234);
    this.coalNoise = new PerlinNoise(this.seed ^ 0x0ca11);
    this.ironNoise = new PerlinNoise(this.seed ^ 0x1a0f);
    this.diamondNoise = new PerlinNoise(this.seed ^ 0xd1a0d);
  }

  getColumn(x, z) {
    const temperature = this.temperatureNoise.noise2(x * 0.008 + 41.7, z * 0.008 - 87.4);
    const moisture = this.moistureNoise.noise2(x * 0.012 - 19.2, z * 0.012 + 61.9);
    const continental = this.continentalNoise.noise2(x * 0.019 + 143.2, z * 0.019 - 32.8);
    const hills = this.hillNoise.noise2(x * 0.055, z * 0.055);
    const ridges = 1 - Math.abs(this.ridgeNoise.noise2(x * 0.028 + 71.3, z * 0.028 - 54.9));

    let biome = 'plains';
    if (temperature > 0.03 && moisture < -0.08 && continental > -0.25) biome = 'desert';
    else if (continental < -0.14 || (ridges > 0.78 && continental > 0.12)) biome = 'mountains';

    let height;
    if (biome === 'mountains') {
      height = 18 + Math.round(ridges * 19 + hills * 3 + continental * 3);
    } else if (biome === 'desert') {
      height = this.seaLevel + 1 + Math.round(hills * 2.2 + continental * 1.5);
    } else {
      height = this.seaLevel - 1 + Math.round(hills * 3 + continental * 2);
    }
    height = Math.max(4, Math.min(MAX_TERRAIN_HEIGHT, height));
    return Object.freeze({ biome, temperature, moisture, height });
  }

  getBiome(x, z) {
    return this.getColumn(Math.floor(x), Math.floor(z)).biome;
  }

  findSpawn() {
    let best = null;
    for (let radius = 0; radius <= 28; radius += 1) {
      for (let z = -radius; z <= radius; z += 1) {
        for (let x = -radius; x <= radius; x += 1) {
          if (Math.max(Math.abs(x), Math.abs(z)) !== radius) continue;
          const column = this.getColumn(x, z);
          const score = Math.abs(column.height - this.seaLevel) + (column.biome === 'plains' ? 0 : 5);
          if (!best || score < best.score) best = { x, z, ...column, score };
          if (column.biome === 'plains' && column.height >= this.seaLevel - 1) {
            return { x: x + 0.5, z: z + 0.5, y: column.height + 1.01, biome: column.biome };
          }
        }
      }
    }
    return { x: best.x + 0.5, z: best.z + 0.5, y: best.height + 1.01, biome: best.biome };
  }

  ensureAround(worldX, worldZ, radius = 2) {
    const centerX = Math.floor(worldX / CHUNK_SIZE.x);
    const centerZ = Math.floor(worldZ / CHUNK_SIZE.z);
    const missing = [];
    for (let z = centerZ - radius; z <= centerZ + radius; z += 1) {
      for (let x = centerX - radius; x <= centerX + radius; x += 1) {
        const key = chunkKey(x, z);
        if (!this.generatedChunks.has(key)) missing.push([x, z, key]);
      }
    }

    if (missing.length) {
      this.world.batch(() => {
        for (const [cx, cz, key] of missing) {
          this._generateChunk(cx, cz);
          this.world.applyEditsForChunk(cx, cz);
          this.generatedChunks.add(key);
        }
      });
    }

    const keepRadius = radius + 1;
    for (const key of [...this.generatedChunks]) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - centerX) > keepRadius || Math.abs(cz - centerZ) > keepRadius) {
        this.generatedChunks.delete(key);
      }
    }
    this.world.unloadOutside(centerX, centerZ, keepRadius);
  }

  _generateChunk(cx, cz) {
    const minX = cx * CHUNK_SIZE.x;
    const minZ = cz * CHUNK_SIZE.z;
    const maxX = minX + CHUNK_SIZE.x;
    const maxZ = minZ + CHUNK_SIZE.z;
    const columns = new Map();

    for (let z = minZ; z < maxZ; z += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const column = this.getColumn(x, z);
        columns.set(`${x},${z}`, column);
        this.world.setBlock(x, 0, z, BlockId.BEDROCK, { record: false });

        for (let y = 1; y <= column.height; y += 1) {
          const depth = column.height - y;
          if (y > 2 && depth > 3 && this._isCave(x, y, z)) continue;
          const blockId = this._chooseTerrainBlock(x, y, z, depth, column);
          this.world.setBlock(x, y, z, blockId, { record: false });
        }

        for (let y = column.height + 1; y <= this.seaLevel; y += 1) {
          this.world.setBlock(x, y, z, BlockId.WATER, { record: false });
        }
      }
    }

    this._generateTrees(minX, minZ, maxX, maxZ, columns);
  }

  _chooseTerrainBlock(x, y, z, depth, column) {
    if (column.biome === 'desert') {
      if (depth < 4) return BlockId.SAND;
      if (depth < 7) return BlockId.SANDSTONE;
    } else if (column.biome === 'mountains') {
      if (depth === 0 && column.height < 29) return BlockId.GRASS;
      if (depth < 3 && column.height < 29) return BlockId.DIRT;
    } else {
      if (depth === 0) return BlockId.GRASS;
      if (depth < 4) return BlockId.DIRT;
    }

    if (depth > 3 && this._isOre(x, y, z)) return this._oreAt(x, y, z);
    return BlockId.STONE;
  }

  _isCave(x, y, z) {
    const broad = this.caveNoiseA.noise3(x * 0.055, y * 0.075, z * 0.055);
    const detail = this.caveNoiseB.noise3(x * 0.12 + 41, y * 0.14, z * 0.12 - 17);
    return broad > 0.38 && detail > -0.1;
  }

  _isOre(x, y, z) {
    if (y <= 24 && this.coalNoise.noise3(x * 0.18, y * 0.21, z * 0.18) > 0.47) return true;
    if (y <= 17 && this.ironNoise.noise3(x * 0.22 + 70, y * 0.23, z * 0.22 - 30) > 0.58) return true;
    return y <= 10 && this.diamondNoise.noise3(x * 0.26 - 20, y * 0.25 + 40, z * 0.26) > 0.69;
  }

  _oreAt(x, y, z) {
    if (y <= 10 && this.diamondNoise.noise3(x * 0.26 - 20, y * 0.25 + 40, z * 0.26) > 0.69) return BlockId.DIAMOND_ORE;
    if (y <= 17 && this.ironNoise.noise3(x * 0.22 + 70, y * 0.23, z * 0.22 - 30) > 0.58) return BlockId.IRON_ORE;
    if (y <= 24 && this.coalNoise.noise3(x * 0.18, y * 0.21, z * 0.18) > 0.47) return BlockId.COAL_ORE;
    return BlockId.STONE;
  }

  _generateTrees(minX, minZ, maxX, maxZ, columns) {
    const gridSize = 9;
    const minGridX = Math.floor(minX / gridSize) - 1;
    const maxGridX = Math.floor((maxX - 1) / gridSize) + 1;
    const minGridZ = Math.floor(minZ / gridSize) - 1;
    const maxGridZ = Math.floor((maxZ - 1) / gridSize) + 1;

    for (let gridZ = minGridZ; gridZ <= maxGridZ; gridZ += 1) {
      for (let gridX = minGridX; gridX <= maxGridX; gridX += 1) {
        if (coordinateHash(gridX, 17, gridZ, this.seed) < 0.56) continue;
        const x = gridX * gridSize + Math.floor(coordinateHash(gridX, 31, gridZ, this.seed) * gridSize);
        const z = gridZ * gridSize + Math.floor(coordinateHash(gridX, 47, gridZ, this.seed) * gridSize);
        // Keep the full canopy inside its owning chunk; avoids partially generated tree-only chunks at the streaming edge.
        if (x < minX + 2 || x >= maxX - 2 || z < minZ + 2 || z >= maxZ - 2) continue;
        const column = columns.get(`${x},${z}`);
        if (!column || column.biome !== 'plains' || column.height > 27 || column.height < this.seaLevel - 1) continue;
        this._placeTree(x, column.height + 1, z);
      }
    }
  }

  _placeTree(x, baseY, z) {
    const treeHeight = 4 + Math.floor(coordinateHash(x, 71, z, this.seed) * 2);
    for (let y = 0; y < treeHeight; y += 1) {
      this.world.setBlock(x, baseY + y, z, BlockId.OAK_LOG, { record: false });
    }
    for (let dy = 2; dy <= 5; dy += 1) {
      const radius = dy === 5 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (Math.abs(dx) + Math.abs(dz) > radius * 2 - (dy === 5 ? 0 : 1)) continue;
          const tx = x + dx;
          const ty = baseY + treeHeight - 2 + (dy - 2);
          const tz = z + dz;
          if (this.world.getBlock(tx, ty, tz) === BlockId.AIR) {
            this.world.setBlock(tx, ty, tz, BlockId.OAK_LEAVES, { record: false });
          }
        }
      }
    }
  }
}
