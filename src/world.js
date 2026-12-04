import * as THREE from 'three';
import { BLOCK_BY_ID, BlockId, getBlockDefinition } from './blocks.js';

export const CHUNK_SIZE = Object.freeze({ x: 16, y: 64, z: 16 });

const FACE_UVS = Object.freeze([[0, 0], [1, 0], [1, 1], [0, 1]]);
const FACES = Object.freeze([
  Object.freeze({ normal: [1, 0, 0], layer: 'side', corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }),
  Object.freeze({ normal: [-1, 0, 0], layer: 'side', corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] }),
  Object.freeze({ normal: [0, 1, 0], layer: 'top', corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] }),
  Object.freeze({ normal: [0, -1, 0], layer: 'bottom', corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] }),
  Object.freeze({ normal: [0, 0, 1], layer: 'side', corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }),
  Object.freeze({ normal: [0, 0, -1], layer: 'side', corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }),
]);

function chunkKey(cx, cy, cz) {
  return `${cx},${cy},${cz}`;
}

function blockKey(x, y, z) {
  return `${x},${y},${z}`;
}

function floorDivision(value, size) {
  return Math.floor(value / size);
}

class VoxelChunk {
  constructor(cx, cy, cz) {
    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.key = chunkKey(cx, cy, cz);
    this.blocks = new Uint8Array(CHUNK_SIZE.x * CHUNK_SIZE.y * CHUNK_SIZE.z);
    this.blockCount = 0;
    this.faceCount = 0;
    this.mesh = null;
  }

  index(x, y, z) {
    return x + CHUNK_SIZE.x * (z + CHUNK_SIZE.z * y);
  }

  get(x, y, z) {
    return this.blocks[this.index(x, y, z)];
  }

  set(x, y, z, blockId) {
    const index = this.index(x, y, z);
    const previous = this.blocks[index];
    if (previous === blockId) return false;
    if (previous === BlockId.AIR && blockId !== BlockId.AIR) this.blockCount += 1;
    if (previous !== BlockId.AIR && blockId === BlockId.AIR) this.blockCount -= 1;
    this.blocks[index] = blockId;
    return true;
  }
}

/** One optimized BufferGeometry per non-empty 16×64×16 chunk. */
export class ChunkWorld {
  constructor(scene, materials, textureAtlas) {
    if (!scene || !materials || !textureAtlas?.tiles) {
      throw new TypeError('ChunkWorld needs a Three.js scene, materials and a texture atlas.');
    }
    this.scene = scene;
    this.materials = Array.isArray(materials) ? materials : [materials];
    this.textureAtlas = textureAtlas;
    this.chunks = new Map();
    this.edits = new Map();
    this._dirtyChunkKeys = new Set();
    this._batchDepth = 0;
  }

  beginBatch() {
    this._batchDepth += 1;
    return this;
  }

  endBatch() {
    if (this._batchDepth === 0) throw new Error('endBatch() was called without a matching beginBatch().');
    this._batchDepth -= 1;
    if (this._batchDepth === 0) this._rebuildDirtyChunks();
    return this;
  }

  batch(callback) {
    if (typeof callback !== 'function') throw new TypeError('batch() expects a callback.');
    this.beginBatch();
    try {
      return callback(this);
    } finally {
      this.endBatch();
    }
  }

  getBlock(x, y, z) {
    if (![x, y, z].every(Number.isFinite)) return BlockId.AIR;
    const blockX = Math.floor(x);
    const blockY = Math.floor(y);
    const blockZ = Math.floor(z);
    const cx = floorDivision(blockX, CHUNK_SIZE.x);
    const cy = floorDivision(blockY, CHUNK_SIZE.y);
    const cz = floorDivision(blockZ, CHUNK_SIZE.z);
    const chunk = this.chunks.get(chunkKey(cx, cy, cz));
    if (!chunk) return BlockId.AIR;
    return chunk.get(blockX - cx * CHUNK_SIZE.x, blockY - cy * CHUNK_SIZE.y, blockZ - cz * CHUNK_SIZE.z);
  }

  setBlock(x, y, z, blockId, { record = true } = {}) {
    if (![x, y, z].every(Number.isInteger)) throw new TypeError('Block coordinates must be finite integers.');
    if (!Number.isInteger(blockId) || (blockId !== BlockId.AIR && !BLOCK_BY_ID.has(blockId))) {
      throw new RangeError(`Unknown block ID: ${blockId}`);
    }

    const cx = floorDivision(x, CHUNK_SIZE.x);
    const cy = floorDivision(y, CHUNK_SIZE.y);
    const cz = floorDivision(z, CHUNK_SIZE.z);
    const key = chunkKey(cx, cy, cz);
    let chunk = this.chunks.get(key);
    if (!chunk && blockId === BlockId.AIR) {
      if (record) this.edits.set(blockKey(x, y, z), BlockId.AIR);
      return false;
    }
    if (!chunk) {
      chunk = new VoxelChunk(cx, cy, cz);
      this.chunks.set(key, chunk);
    }

    const localX = x - cx * CHUNK_SIZE.x;
    const localY = y - cy * CHUNK_SIZE.y;
    const localZ = z - cz * CHUNK_SIZE.z;
    const changed = chunk.set(localX, localY, localZ, blockId);
    if (!changed) {
      if (record) this.edits.set(blockKey(x, y, z), blockId);
      return false;
    }

    if (record) this.edits.set(blockKey(x, y, z), blockId);
    this._markChunkAndExistingNeighbors(chunk, localX, localY, localZ);
    if (this._batchDepth === 0) this._rebuildDirtyChunks();
    return true;
  }

  removeBlock(x, y, z, options = {}) {
    return this.setBlock(x, y, z, BlockId.AIR, options);
  }

  importEdits(edits) {
    this.edits.clear();
    for (const entry of edits ?? []) {
      if (!Array.isArray(entry) || entry.length !== 4) continue;
      const [x, y, z, id] = entry;
      if (![x, y, z].every(Number.isInteger) || Math.abs(x) > 1_000_000 || Math.abs(z) > 1_000_000 || y < -64 || y > 1_024 ||
          !Number.isInteger(id) || (id !== BlockId.AIR && !BLOCK_BY_ID.has(id))) continue;
      this.edits.set(blockKey(x, y, z), id);
    }
  }

  applyEditsForChunk(cx, cz) {
    for (const [key, id] of this.edits) {
      const [x, y, z] = key.split(',').map(Number);
      if (floorDivision(x, CHUNK_SIZE.x) === cx && floorDivision(z, CHUNK_SIZE.z) === cz) {
        this.setBlock(x, y, z, id, { record: false });
      }
    }
  }

  exportEdits() {
    return [...this.edits].map(([key, id]) => [...key.split(',').map(Number), id]);
  }

  unloadOutside(centerChunkX, centerChunkZ, radius = 3) {
    const removed = [];
    for (const chunk of this.chunks.values()) {
      if (Math.abs(chunk.cx - centerChunkX) > radius || Math.abs(chunk.cz - centerChunkZ) > radius) removed.push(chunk);
    }
    if (removed.length === 0) return;

    for (const chunk of removed) {
      this._removeChunkMesh(chunk);
      this.chunks.delete(chunk.key);
      const neighbors = [
        [chunk.cx - 1, chunk.cy, chunk.cz], [chunk.cx + 1, chunk.cy, chunk.cz],
        [chunk.cx, chunk.cy - 1, chunk.cz], [chunk.cx, chunk.cy + 1, chunk.cz],
        [chunk.cx, chunk.cy, chunk.cz - 1], [chunk.cx, chunk.cy, chunk.cz + 1],
      ];
      for (const [cx, cy, cz] of neighbors) {
        const neighbor = this.chunks.get(chunkKey(cx, cy, cz));
        if (neighbor) this._dirtyChunkKeys.add(neighbor.key);
      }
    }
    if (this._batchDepth === 0) this._rebuildDirtyChunks();
  }

  getStats() {
    let chunks = 0;
    let blocks = 0;
    let exposedFaces = 0;
    for (const chunk of this.chunks.values()) {
      if (chunk.blockCount === 0) continue;
      chunks += 1;
      blocks += chunk.blockCount;
      exposedFaces += chunk.faceCount;
    }
    return Object.freeze({
      chunks,
      blocks,
      exposedFaces,
      culledFaces: Math.max(0, blocks * FACES.length - exposedFaces),
    });
  }

  dispose() {
    for (const chunk of this.chunks.values()) this._removeChunkMesh(chunk);
    this.chunks.clear();
    this._dirtyChunkKeys.clear();
  }

  _markChunkAndExistingNeighbors(chunk, x, y, z) {
    this._dirtyChunkKeys.add(chunk.key);
    const neighbors = [];
    if (x === 0) neighbors.push([chunk.cx - 1, chunk.cy, chunk.cz]);
    if (x === CHUNK_SIZE.x - 1) neighbors.push([chunk.cx + 1, chunk.cy, chunk.cz]);
    if (y === 0) neighbors.push([chunk.cx, chunk.cy - 1, chunk.cz]);
    if (y === CHUNK_SIZE.y - 1) neighbors.push([chunk.cx, chunk.cy + 1, chunk.cz]);
    if (z === 0) neighbors.push([chunk.cx, chunk.cy, chunk.cz - 1]);
    if (z === CHUNK_SIZE.z - 1) neighbors.push([chunk.cx, chunk.cy, chunk.cz + 1]);
    for (const [cx, cy, cz] of neighbors) {
      const adjacent = this.chunks.get(chunkKey(cx, cy, cz));
      if (adjacent) this._dirtyChunkKeys.add(adjacent.key);
    }
  }

  _rebuildDirtyChunks() {
    if (!this._dirtyChunkKeys.size) return;
    const dirtyKeys = [...this._dirtyChunkKeys];
    this._dirtyChunkKeys.clear();
    for (const key of dirtyKeys) {
      const chunk = this.chunks.get(key);
      if (chunk) this._buildChunkMesh(chunk);
    }
  }

  _removeChunkMesh(chunk) {
    if (!chunk.mesh) return;
    this.scene.remove(chunk.mesh);
    chunk.mesh.geometry.dispose();
    chunk.mesh = null;
  }

  _buildChunkMesh(chunk) {
    this._removeChunkMesh(chunk);
    chunk.faceCount = 0;
    if (!chunk.blockCount) return;

    const positions = [];
    const uvs = [];
    const opaqueIndices = [];
    const transparentIndices = [];
    let vertexCount = 0;

    const emitFace = (block, localX, localY, localZ, face, indices, bounds = null) => {
      const tile = this.textureAtlas.tiles[block.faces[face.layer]];
      if (!tile) throw new Error(`Texture atlas is missing the "${block.faces[face.layer]}" tile.`);
      for (let cornerIndex = 0; cornerIndex < 4; cornerIndex += 1) {
        const corner = face.corners[cornerIndex];
        const uv = FACE_UVS[cornerIndex];
        const x = bounds ? bounds.minX + corner[0] * (bounds.maxX - bounds.minX) : corner[0];
        const y = bounds ? bounds.minY + corner[1] * (bounds.maxY - bounds.minY) : corner[1];
        const z = bounds ? bounds.minZ + corner[2] * (bounds.maxZ - bounds.minZ) : corner[2];
        positions.push(localX + x, localY + y, localZ + z);
        uvs.push(
          tile.u0 + (tile.u1 - tile.u0) * uv[0],
          tile.vBottom + (tile.vTop - tile.vBottom) * uv[1],
        );
      }
      indices.push(vertexCount, vertexCount + 1, vertexCount + 2, vertexCount, vertexCount + 2, vertexCount + 3);
      vertexCount += 4;
      chunk.faceCount += 1;
    };

    for (let localY = 0; localY < CHUNK_SIZE.y; localY += 1) {
      for (let localZ = 0; localZ < CHUNK_SIZE.z; localZ += 1) {
        for (let localX = 0; localX < CHUNK_SIZE.x; localX += 1) {
          const blockId = chunk.get(localX, localY, localZ);
          if (blockId === BlockId.AIR) continue;
          const block = getBlockDefinition(blockId);
          const worldX = chunk.cx * CHUNK_SIZE.x + localX;
          const worldY = chunk.cy * CHUNK_SIZE.y + localY;
          const worldZ = chunk.cz * CHUNK_SIZE.z + localZ;
          const targetIndices = block.transparent ? transparentIndices : opaqueIndices;

          if (block.shape === 'torch') {
            const bounds = { minX: 0.43, maxX: 0.57, minY: 0, maxY: 0.72, minZ: 0.43, maxZ: 0.57 };
            for (const face of FACES) emitFace(block, localX, localY, localZ, face, targetIndices, bounds);
            continue;
          }

          for (const face of FACES) {
            const neighborId = this.getBlock(
              worldX + face.normal[0],
              worldY + face.normal[1],
              worldZ + face.normal[2],
            );
            const neighbor = getBlockDefinition(neighborId);
            if (neighbor?.occludesFaces || neighborId === blockId) continue;
            emitFace(block, localX, localY, localZ, face, targetIndices);
          }
        }
      }
    }

    const indices = opaqueIndices.concat(transparentIndices);
    if (!indices.length) return;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    if (opaqueIndices.length) geometry.addGroup(0, opaqueIndices.length, 0);
    if (transparentIndices.length) geometry.addGroup(opaqueIndices.length, transparentIndices.length, Math.min(1, this.materials.length - 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const mesh = new THREE.Mesh(geometry, this.materials);
    mesh.position.set(chunk.cx * CHUNK_SIZE.x, chunk.cy * CHUNK_SIZE.y, chunk.cz * CHUNK_SIZE.z);
    mesh.name = `chunk-${chunk.cx}-${chunk.cy}-${chunk.cz}`;
    mesh.frustumCulled = true;
    mesh.userData.chunk = { x: chunk.cx, y: chunk.cy, z: chunk.cz };
    this.scene.add(mesh);
    chunk.mesh = mesh;
  }
}
