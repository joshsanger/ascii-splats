import { buildAtlas, densityIndex, strokeIndex } from './living-ascii/ascii.js';
import { CELL_W, CELL_H } from './living-ascii/font5x7.js';

const { glyphs, covers } = buildAtlas();
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// A risograph-like two-tone paper/ink solve instead of a luminous screen.
// Cache each glyph at all 128 tones so drawing a cell only involves copies.
const levels = 128;
const paper = [249, 248, 245];
function ramp(colors, t) {
  const p = clamp(t) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(p));
  return colors[i].map((v, j) => mix(v, colors[i + 1][j], p - i));
}
function pixel(color, amount) {
  const [r, g, b] = paper.map((c, i) => Math.round(mix(c, color[i], amount)));
  return (255 << 24) | (b << 16) | (g << 8) | r;
}
export function ink(colors, fill = 0.64) {
  return glyphs.map((glyph, index) => {
    const tiles = new Uint32Array(levels * CELL_W * CELL_H);
    const mask = [...glyph.join('')].map(char => char === '#');
    for (let v = 0; v < levels; v++) {
      const t = v / (levels - 1);
      const c = ramp(colors, t);
      const on = pixel(c, 1);
      const coverage = covers[index];
      const target = fill * (0.18 + 0.82 * t) + 0.26;
      const off = pixel(c, clamp((target - coverage) / (1 - coverage), 0, 0.92));
      const offset = v * mask.length;
      for (let bit = 0; bit < mask.length; bit++) tiles[offset + bit] = mask[bit] ? on : off;
    }
    return tiles;
  });
}

export class Print {
  constructor(canvas, cols, rows) {
    this.ctx = canvas.getContext('2d');
    this.cols = cols;
    this.rows = rows;
    canvas.width = this.width = cols * CELL_W;
    canvas.height = rows * CELL_H;
    this.frame = this.ctx.createImageData(canvas.width, canvas.height);
    this.pixels = new Uint32Array(this.frame.data.buffer);
  }

  clear() { this.pixels.fill(0); }
  show() { this.ctx.putImageData(this.frame, 0, 0); }

  mark(x, y, palette, tone, heading, direction = 0.5, strength = tone) {
    const seed = hash(x, y);
    const weight = clamp(strength + (seed - 0.5) * 0.27);
    const glyph = hash(y + 23, x) < direction
      ? strokeIndex(heading, weight)
      : densityIndex(clamp(0.25 + weight * 0.83));
    const tile = palette[glyph];
    let source = Math.round(clamp(tone) * (levels - 1)) * CELL_W * CELL_H;
    let dest = y * CELL_H * this.width + x * CELL_W;
    for (let row = 0; row < CELL_H; row++, dest += this.width) {
      for (let i = 0; i < CELL_W; i++) this.pixels[dest + i] = tile[source++];
    }
  }
}
