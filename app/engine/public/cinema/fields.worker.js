import { ember } from './ember.js';
import { express } from './express.js';

self.onmessage = ({ data }) => {
  const records = data === 'ember' ? ember() : express();
  self.postMessage(records, [records.buffer]);
};
