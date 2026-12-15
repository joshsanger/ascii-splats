import { fromFile, fromMesh } from './convert.js';
import { source } from './sources.js';
import { examples } from './examples.js';
import { pairFields } from './motion.js';
import { swimCycle } from './swim.js';

self.onmessage = async ({ data: { item, options, target } }) => {
  try {
    const example = examples[item];
    let asset;
    if (example?.file) {
      const response = await fetch(new URL(`./models/${example.file}`, import.meta.url));
      if (!response.ok) throw Error('Cannot read local example.');
      if (item === 'fish') options.cycle = swimCycle;
      asset = await fromFile(new File([await response.blob()], example.file), options);
      asset.credit = example.credit;
    } else if (example) asset = fromMesh(await source(item), options);
    else asset = await fromFile(item, options);
    if (target) asset = { field: pairFields(target, asset.field), credit: asset.credit };
    const arrays = [asset.positions, asset.normals, asset.field, asset.bindings, asset.animation?.poses];
    self.postMessage(
      asset,
      arrays.filter(Boolean).map((a) => a.buffer),
    );
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
