import { fromMesh, fromSDF, fromFile } from './lab/convert.js';
import { createViewer } from './lab/viewer.js';
import { encode, decode } from './lab/codec.js';

export const Splats = { fromMesh, fromSDF, fromFile, createViewer, encode, decode };
