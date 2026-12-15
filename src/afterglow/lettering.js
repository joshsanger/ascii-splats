import { letterCount } from './glyphs.js';

// Outlines for the same characters in glyphs.js, on the same eight-unit
// em square. Smooth curves replace the pixel staircases at reading distance.
const paths = [
  'M3.5 5.4v.2',
  'M3.5 2.5v.2 M3.5 5.4v.2',
  'M2 4h3',
  'M3.5 1.4v.1 M2.6 3h1v3.3 M2.3 6.3h2.6',
  'M2 3h3.4 M2 5h3.4',
  'M5.2 2.8C1 1.1 1 7.2 5.2 5.6',
  'M3.5 2v4 M1.75 3l3.5 2 M1.75 5l3.5-2',
  'M1.8 6.25v-4.5l3.7 4.5v-4.5',
  'M5.8 6.4C2.3 3 .95 1.6 3.4 1.6C6.3 1.6 .2 5 2.4 6.1Q4.6 7.3 5.7 3.8',
  'M3.6 1.35L5.7 4 3.6 6.65 1.5 4Z',
  'M1.7 3.5h4 M2.6 2q0 3.9 2.3 4.2',
  'M1.8 6.1l3.9-4.2 M2 2.2a.55 .55 0 1 1 0 .01 M5.3 5.4a.55 .55 0 1 1 0 .01',
  'M1.8 1.9l3.7 4.2 M5.5 1.9L1.8 6.1',
  'M1.6 4h4 M3.6 2v4',
  'M3.6 1.5C6.4 1.5 6.4 6.5 3.6 6.5S.8 1.5 3.6 1.5Z M2.2 5.8L5 2.2',
  'M1.6 3.1H6 M1.3 4.9h4.4 M3.3 1.8l-1 4.4 M5.1 1.8l-1 4.4',
  'M5.3 2.1C1.5 .1 .6 3.8 3.6 4S5.8 7.7 1.8 5.9',
  'M1.9 2.6C2.2 .8 5.4 1 5.4 2.6C5.4 4 3.6 3.6 3.6 4.7 M3.6 6.25v.1',
  'M1.8 1.8h3.7L1.8 6.2h3.7',
  'M2.3 2.6l1.4-1v4.8 M2.2 6.4h3.1',
  'M1.8 1.6v4.8 M5.5 1.6v4.8 M1.8 4h3.7',
  'M5 5.8C1.5 8.3 0 2.1 3.4 1.7C6.7 1.3 6.6 5.6 4.6 5.2V3.4C2.2 2.5 2.2 6 4.6 4.8',
  'M1.8 1.7h3.9L3 6.4',
  'M1.6 1.7l2 2.5 2-2.5 M3.6 4.2v2.1',
  'M5.2 2.4C1.6 1 1 3.7 3.6 4S5.7 6.8 2 5.7 M3.6 1.2v5.6',
  'M1.6 4.3C3 1.6 4.4 6.4 5.8 3.7',
  'M1.8 1.8l3.8 4.4',
];

export const em = 64;
export function smoothAtlas() {
  if (paths.length !== letterCount) throw Error('Mismatched splat lettering');
  const sheet = document.createElement('canvas');
  sheet.width = em;
  sheet.height = em * (letterCount + 16);
  const ctx = sheet.getContext('2d');
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 0; i < letterCount + 16; i++) {
    // Bottom-up layers match the texture coordinates of the distant glyphs.
    ctx.setTransform(em / 8, 0, 0, -em / 8, 0, (i + 1) * em);
    ctx.lineWidth = 0.82;
    if (i < letterCount) ctx.stroke(new Path2D(paths[i]));
    else {
      ctx.translate(3.6, 4);
      ctx.rotate((-((i - letterCount) % 8) * Math.PI) / 8);
      ctx.lineWidth = i >= letterCount + 8 ? 1.23 : 0.75;
      ctx.stroke(new Path2D('M-2 0H2'));
    }
  }
  const rgba = ctx.getImageData(0, 0, sheet.width, sheet.height).data;
  const mask = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3];
  return mask;
}
