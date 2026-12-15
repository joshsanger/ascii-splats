import { generate } from './generate.js';

self.onmessage = ({ data }) => {
  const field = generate(data);
  self.postMessage({ id: data.id, field }, [field.buffer]);
};
