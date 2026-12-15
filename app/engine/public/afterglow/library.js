// IDs are shared with the original geometry, shader and score tables. The
// third column selects a tracking study instead of a frustum-authored field.
export const scenes = [
  ['Solar Tide', 'A sun setting over rolling waves of type'],
  ['Pelagia', 'A flotilla of bioluminescent jellyfish'],
  ['Nightbloom', 'A flower unfolding among winding streams of glowing pollen'],
  ['Luna', 'A jade luna moth hovering in a forest of fireflies'],
  ['Borealis', 'Northern lights over a snowbound mountain pass'],
  ['Slow Burn', 'The glowing edge of a fire moving through split timber', 'ember'],
  ['Night Express', 'A steam train crossing a mountain viaduct at dusk', 'train'],
];
export const sceneOrder = [2, 0, 1, 3, 4, 5, 6];
export const sceneKeys = scenes.map(([name]) => name.toLowerCase().replaceAll(' ', '-'));

// Only the active field is on the GPU. Warm the original frustum fields as
// before, but build the larger, aspect-independent studies only on demand.
export function library(onReady, { original = false } = {}) {
  let aspect,
    worker,
    active,
    pending,
    failed = false;
  const cache = new Map();
  const fixed = (id) => !!scenes[id][2] || (id === 4 && !original);
  function stop() {
    worker?.terminate();
    worker = null;
  }
  function request(id) {
    const job = (pending = { id, aspect, study: scenes[id][2], original });
    function fallback() {
      if (job !== pending) return;
      stop();
      failed = true;
      import('./generate.js').then(({ generate }) => {
        if (job === pending) receive(job, generate(job));
      });
    }
    if (failed) return fallback();
    try {
      worker ??= new Worker('/workers/app/engine/public/afterglow/fields.worker.js', { type: 'module' });
      worker.onerror = fallback;
      worker.onmessage = ({ data }) => receive(job, data.field);
      worker.postMessage(job);
    } catch {
      fallback();
    }
  }
  function receive(job, field) {
    if (job !== pending) return;
    pending = null;
    cache.set(job.id, field);
    if (job.id === active) onReady(job.id, field);
    if (!cache.has(active)) return request(active);
    const next = sceneOrder.find((id) => !fixed(id) && !cache.has(id));
    if (!failed && !fixed(active) && next !== undefined) request(next);
    else stop();
  }
  return function select(id, ratio) {
    if (aspect === undefined || Math.abs(ratio - aspect) > 0.05) {
      aspect = ratio;
      for (const key of cache.keys()) if (!fixed(key)) cache.delete(key);
      if (pending && !fixed(pending.id)) {
        stop();
        pending = null;
      }
    }
    active = id;
    if (cache.has(id)) onReady(id, cache.get(id));
    else if (!pending) request(id);
  };
}
