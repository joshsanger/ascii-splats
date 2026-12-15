import manifest from '../package.json' with { type: 'json' };
import { fromMesh, fromSDF, fromFile } from '../app/engine/public/lab/convert.js';
import { createViewer } from '../app/engine/public/lab/viewer.js';
import { encode, decode } from '../app/engine/public/lab/codec.js';

export const Splats = { version: manifest.version, fromMesh, fromSDF, fromFile, createViewer, encode, decode };
