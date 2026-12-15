import { orbit } from '../lab/orbit.js';
import { worldView } from './world.js';
import motion from './motion.glsl?raw';
import sky from './sky.frag?raw';
import print from './print.frag?raw';

// Both the standalone studies and the gallery use exactly the same lenses.
// Keep the study-local sky IDs separate from the gallery's navigation IDs.
const study = { motion, sky, print };
export function studyView(train, aspect, yaw, pitch, zoom) {
  if (train) return { study, scene: 1, ...worldView(true, aspect, yaw, pitch, zoom) };
  const camera = orbit(yaw, pitch, 1, 1);
  const dist = 14;
  camera.eye = camera.eye.map((v) => (v * dist) / 10);
  camera.focal = (dist / 8) * zoom * Math.max(aspect / 2.04, Math.min(1, Math.max(0.35, aspect * 1.24)));
  return { study, camera, yaw, pitch, dolly: (zoom - 1) * 4, scene: 0 };
}
