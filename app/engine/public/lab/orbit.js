export function orbit(yaw, pitch, zoom, aspect) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch);
  const view = [a, -b * d, b * c, 0, c, d, -b, -a * d, a * c];
  const eye = [-10 * b * c, -10 * d, -10 * a * c];
  return { view, eye, focal: zoom * Math.min(1, aspect) };
}

// Translation and zoom don't change depth order. Reuse all scratch space and
// update just the 32-bit permutation when the forward vector changes.
export function depthBuckets(field, asset) {
  const animation = asset?.animation,
    bindings = asset?.bindings;
  const depths = animation ? new Float32Array(asset.positions.length / 3) : null;
  const count = field.length / 16;
  const keys = new Uint16Array(count),
    order = new Uint32Array(count);
  const offsets = new Uint32Array(2048);
  let x, y, z, lastCount, lastStep, lastTarget, lastMix;
  return (view, active = count, moved = false, step = 0, target = null, mix = 0) => {
    if (
      !moved &&
      active === lastCount &&
      step === lastStep &&
      mix === lastMix &&
      target === lastTarget &&
      x === view[2] &&
      y === view[5] &&
      z === view[8]
    )
      return null;
    lastStep = step;
    lastTarget = target;
    lastMix = mix;
    lastCount = active;
    x = view[2];
    y = view[5];
    z = view[8];
    offsets.fill(0);
    // Dot products commute with both time and barycentric interpolation.
    // Compute one depth per mesh corner, not XYZ + tangent + normal per splat.
    if (animation) {
      const { poses, frames } = animation;
      const stride = depths.length * 6,
        start = Math.floor(step),
        t = step - start;
      const a = start * stride,
        b = ((start + 1) % frames) * stride;
      for (let k = 0, j = 0; k < depths.length; k++, j += 3) {
        const p = poses[a + j] * x + poses[a + j + 1] * y + poses[a + j + 2] * z;
        const q = poses[b + j] * x + poses[b + j + 1] * y + poses[b + j + 2] * z;
        depths[k] = p + (q - p) * t;
      }
    }
    for (let i = 0, j = 0; i < active; i++, j += 16) {
      let depth;
      if (animation) {
        const h = i * 3,
          p = bindings[h] / 3,
          u = bindings[h + 1],
          v = bindings[h + 2];
        depth = depths[p] * u + depths[p + 1] * v + depths[p + 2] * (1 - u - v);
      } else depth = field[j] * x + field[j + 1] * y + field[j + 2] * z;
      if (mix > 0) depth += (target[j] * x + target[j + 1] * y + target[j + 2] * z - depth) * mix;
      // Rest surfaces fit [-4,4). Animated extremities can leave this range.
      const key = Math.max(0, Math.min(2047, Math.floor(1024 - depth * 256)));
      keys[i] = key;
      offsets[key]++;
    }
    let cursor = 0;
    for (let i = 0; i < offsets.length; i++) {
      const size = offsets[i];
      offsets[i] = cursor;
      cursor += size;
    }
    for (let i = 0; i < active; i++) order[offsets[keys[i]]++] = i;
    return active === count ? order : order.subarray(0, active);
  };
}
