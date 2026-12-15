import { fromMesh, fromSDF, fromFile } from '../app/engine/public/lab/convert.js';
import { createViewer } from '../app/engine/public/lab/viewer.js';
import { encode, decode } from '../app/engine/public/lab/codec.js';

export const Splats = { fromMesh, fromSDF, fromFile, createViewer, encode, decode };
