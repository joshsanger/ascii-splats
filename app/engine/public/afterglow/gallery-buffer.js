import { distanceAt, trackRadius } from '../cinema/world.js';

// One instance per texture row instead of one per glyph. Each group of four
// vertices shares its record; the two triangles match the original strip.
const batch = 512;
export function galleryBuffer(gl) {
  const corners = new Uint16Array(batch * 6);
  for (let i = 0; i < batch; i++) {
    const v = i * 4;
    corners.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);

  function texture(unit, format, width, stride, channels, type) {
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0);
    let capacity = 0;
    return (data) => {
      gl.activeTexture(unit);
      const rows = Math.ceil(data.length / stride);
      if (rows > capacity) {
        gl.texImage2D(gl.TEXTURE_2D, 0, format, width, rows, 0, channels, type, null);
        capacity = rows;
      }
      const full = Math.floor(data.length / stride);
      if (full) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, full, channels, type, data);
      if (rows > full) {
        const remainder = ((data.length % stride) * width) / stride;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, full, remainder, 1, channels, type, data, full * stride);
      }
      gl.activeTexture(gl.TEXTURE0);
    };
  }
  const records = texture(gl.TEXTURE2, gl.RGBA32F, batch * 4, batch * 16, gl.RGBA, gl.FLOAT);
  const order = texture(gl.TEXTURE3, gl.R32UI, batch, batch, gl.RED_INTEGER, gl.UNSIGNED_INT);
  let last;
  return {
    upload(data) {
      records(data);
      last = null;
    },
    draw(u, count, ids, time) {
      gl.uniform1i(u.worldRecords, 2);
      if (ids) {
        if (ids !== last) order(ids);
        last = ids;
        gl.uniform1i(u.drawOrder, 3);
        count = ids.length;
        if (u.route) {
          const angle = distanceAt(time) / trackRadius;
          gl.uniform3f(u.route, Math.cos(angle), Math.sin(angle), trackRadius);
        }
      }
      gl.uniform1i(u.total, count);
      gl.drawElementsInstanced(gl.TRIANGLES, batch * 6, gl.UNSIGNED_SHORT, 0, Math.ceil(count / batch));
    },
  };
}
