import { encode } from './codec.js';

self.onmessage = async ({ data: { field, credit, options } }) => {
  try {
    const blob = await encode(field, credit, options);
    self.postMessage({ blob });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
