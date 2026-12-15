import { createField } from './field.js';
import { sculpture } from './variations.js';
import { alpine } from './alpine.js';
import { ember } from '../cinema/ember.js';
import { express } from '../cinema/express.js';

// Also used if the browser disallows module workers.
export function generate({ id, aspect, study, original }) {
  if (study === 'ember') return ember();
  if (study === 'train') return express();
  if (id === 0) return createField(aspect);
  return id === 4 && !original ? alpine() : sculpture(id, aspect);
}
