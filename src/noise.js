const GRADIENTS_2D = Object.freeze([
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.70710678, 0.70710678], [-0.70710678, 0.70710678],
  [0.70710678, -0.70710678], [-0.70710678, -0.70710678],
]);

const GRADIENTS_3D = Object.freeze([
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
]);

function fade(value) {
  return value * value * value * (value * (value * 6 - 15) + 10);
}

function lerp(a, b, amount) {
  return a + (b - a) * amount;
}

function hashSeed(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded gradient Perlin noise, returning smooth values approximately in [-1, 1]. */
export class PerlinNoise {
  constructor(seed = 1) {
    const random = hashSeed(seed);
    const values = Array.from({ length: 256 }, (_, index) => index);
    for (let index = values.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
    }
    this.permutation = new Uint16Array(512);
    for (let index = 0; index < 512; index += 1) this.permutation[index] = values[index & 255];
  }

  noise2(x, y) {
    const floorX = Math.floor(x);
    const floorY = Math.floor(y);
    const x0 = x - floorX;
    const y0 = y - floorY;
    const xi = floorX & 255;
    const yi = floorY & 255;
    const u = fade(x0);
    const v = fade(y0);
    const p = this.permutation;
    const aa = p[p[xi] + yi] & 7;
    const ab = p[p[xi] + yi + 1] & 7;
    const ba = p[p[xi + 1] + yi] & 7;
    const bb = p[p[xi + 1] + yi + 1] & 7;
    const dot = (gradient, dx, dy) => GRADIENTS_2D[gradient][0] * dx + GRADIENTS_2D[gradient][1] * dy;
    const lower = lerp(dot(aa, x0, y0), dot(ba, x0 - 1, y0), u);
    const upper = lerp(dot(ab, x0, y0 - 1), dot(bb, x0 - 1, y0 - 1), u);
    return Math.max(-1, Math.min(1, lerp(lower, upper, v) * 1.42));
  }

  noise3(x, y, z) {
    const floorX = Math.floor(x);
    const floorY = Math.floor(y);
    const floorZ = Math.floor(z);
    const x0 = x - floorX;
    const y0 = y - floorY;
    const z0 = z - floorZ;
    const xi = floorX & 255;
    const yi = floorY & 255;
    const zi = floorZ & 255;
    const u = fade(x0);
    const v = fade(y0);
    const w = fade(z0);
    const p = this.permutation;
    const hash = (dx, dy, dz) => p[p[p[xi + dx] + yi + dy] + zi + dz] % GRADIENTS_3D.length;
    const dot = (gradient, dx, dy, dz) => {
      const vector = GRADIENTS_3D[gradient];
      return vector[0] * dx + vector[1] * dy + vector[2] * dz;
    };
    const x00 = lerp(dot(hash(0, 0, 0), x0, y0, z0), dot(hash(1, 0, 0), x0 - 1, y0, z0), u);
    const x10 = lerp(dot(hash(0, 1, 0), x0, y0 - 1, z0), dot(hash(1, 1, 0), x0 - 1, y0 - 1, z0), u);
    const x01 = lerp(dot(hash(0, 0, 1), x0, y0, z0 - 1), dot(hash(1, 0, 1), x0 - 1, y0, z0 - 1), u);
    const x11 = lerp(dot(hash(0, 1, 1), x0, y0 - 1, z0 - 1), dot(hash(1, 1, 1), x0 - 1, y0 - 1, z0 - 1), u);
    const lower = lerp(x00, x10, v);
    const upper = lerp(x01, x11, v);
    return Math.max(-1, Math.min(1, lerp(lower, upper, w) * 0.94));
  }
}

export function coordinateHash(x, y, z, seed = 0) {
  let value = (Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495) ^ Math.imul(z | 0, 0x6c8e9cf5) ^ (seed | 0)) >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}
