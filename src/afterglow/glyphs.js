// Afterglow's 5×6 lettering. Each row is a five-bit mask, read top to bottom.
// Keep the fine punctuation interspersed with the denser symbols when zoomed in.
const letters = [
  [0, 0, 0, 0, 4, 0], // .
  [0, 4, 0, 0, 4, 0], // :
  [0, 0, 14, 0, 0, 0], // -
  [4, 0, 12, 4, 4, 14], // i
  [0, 15, 0, 15, 0, 0], // =
  [0, 14, 16, 16, 14, 0], // c
  [0, 10, 4, 31, 4, 10], // *
  [17, 25, 21, 19, 17, 0], // N
  [12, 18, 12, 21, 18, 13], // &
  [4, 10, 17, 17, 10, 4],
  [0, 8, 31, 8, 4, 4],
  [25, 26, 4, 11, 19, 0],
  [17, 10, 4, 10, 17, 0],
  [4, 4, 31, 4, 4, 0],
  [14, 17, 19, 21, 25, 14],
  [10, 31, 10, 31, 10, 0],
  [14, 17, 6, 8, 17, 14],
  [14, 17, 2, 4, 0, 4],
  [31, 2, 4, 8, 16, 31],
  [4, 12, 4, 4, 4, 14],
  [17, 17, 31, 17, 17, 17],
  [14, 17, 19, 21, 18, 12],
  [31, 1, 2, 4, 8, 8],
  [17, 10, 4, 4, 4, 4],
  [4, 15, 20, 14, 5, 30],
  [0, 8, 21, 2, 0, 0],
  [16, 8, 4, 2, 1, 0],
];

export const letterCount = letters.length;

// One bottom-up 8×8 slice per character for both rendering paths. The blank
// border prevents CLAMP_TO_EDGE from smearing the ink beyond the splat.
export function splatAtlas() {
  const pixels = new Uint8Array((letterCount + 16) * 64);
  letters.forEach((rows, layer) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (row & (16 >> x)) pixels[layer * 64 + (6 - y) * 8 + x + 1] = 255;
      }
    });
  });
  // Eight compass directions in two widths. Stamp a line of five dots along
  // the dominant axis, adding a parallel stroke for the heavier marks.
  for (let bin = 0; bin < 8; bin++) {
    const angle = (bin * Math.PI) / 8;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const length = Math.max(Math.abs(dx), Math.abs(dy));
    for (let step = -2; step <= 2; step++) {
      const x = 3 + Math.round((step * dx) / length);
      const y = 3 + Math.round((step * dy) / length);
      const index = (letterCount + bin) * 64 + y * 8 + x;
      pixels[index] = pixels[index + 512] = 255;
      pixels[index + 512 + (Math.abs(dx) >= Math.abs(dy) ? 8 : 1)] = 255;
    }
  }
  return pixels;
}
