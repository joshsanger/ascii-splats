// A one-pixel replay of the animated splats, in their normal back-to-front
// order. Solid cores overwrite earlier hits; faint Gaussian tails don't pick
// through empty space. Keep the hit on the GPU, including on WebGL2 devices
// without floating-point render targets.
export function pulseTarget(gl) {
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.activeTexture(gl.TEXTURE5);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, 1, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.activeTexture(gl.TEXTURE0);
  return target;
}

export const pickFragment = `#version 300 es
precision highp float;
precision highp int;
uniform mat3 view;
uniform vec3 eye, pulse, route;
uniform float focal;
in vec2 local;
flat in float hitDepth, kind;
flat in vec4 tint;
out uvec4 hit;
void main(){
  float coverage=(1.096*exp(-.52*dot(local,local))-.096)*tint.a;
  if(coverage<.16)discard;
  vec3 origin=eye+transpose(view)*vec3(pulse.xy/focal,1.)*hitDepth;
  // Undo the tracking shot for masonry and scenery, but not the train.
  if(kind>=40.){
    vec2 centre=vec2(0.,route.z);
    origin.xz=mat2(route.x,route.y,-route.y,route.x)*(origin.xz-centre)+centre;
  }
  hit=uvec4(floatBitsToUint(origin),packHalf2x16(vec2(focal/hitDepth,kind)));
}`;

export const pulseVertex = `
#ifdef PICK
flat out float hitDepth;
#else
uniform highp usampler2D pulseHit;
#if defined(WORLD) && defined(STUDY)
// Material IDs and dimensions match cinema/express.js: water at -7.38,
// deck at -1.54, and the two rail heads at -1.319.
bool climbsBridge(float loKind,float loY,float hiKind,float hiY){
  bool fromWater=loKind==41. && loY< -7. && hiY>loY;
  bool fromWall=loKind==40. && loY< -1.54 && hiY>=-1.54;
  return (fromWater || fromWall) && (hiKind==40. || hiKind<=33.);
}
// Unfold the viaduct cross-section at the deck. A wave crossing this fold
// climbs the masonry, crosses the sleepers and reaches the train via a rail.
// Keep the longitudinal component separate so the wave can also run diagonally.
float bridgeDistance(vec3 low,vec3 high){
  vec2 centre=vec2(0.,route.z);
  float a=length(low.xz-centre)-route.z, b=length(high.xz-centre)-route.z;
  vec2 delta=low.xz-high.xz;
  float along2=max(0.,dot(delta,delta)-(a-b)*(a-b));
  float across=abs(a-b)+high.y-low.y;
  if(high.y>=-1.319){
    vec2 rails=vec2(-.516,.516);
    float rise=high.y+1.319;
    vec2 path=abs(a-rails)+sqrt((b-rails)*(b-rails)+rise*rise);
    across=min(path.x,path.y)-1.319-low.y;
  }
  return sqrt(along2+across*across);
}
#endif
float pulseRadius(vec3 point,vec2 nd,out vec2 offset){
  highp uvec4 hit=texelFetch(pulseHit,ivec2(0),0);
  vec2 info=unpackHalf2x16(hit.w);
  offset=nd*focal-pulse.xy;
  if(info.x==0.)return length(offset); // sky: preserve the original pulse
  vec3 origin=uintBitsToFloat(hit.xyz);
#if defined(WORLD) && defined(STUDY)
  if(info.y>=40.){
    vec2 centre=vec2(0.,route.z);
    origin.xz=mat2(route.x,-route.y,route.y,route.x)*(origin.xz-centre)+centre;
  }
#endif
  vec3 fromEye=view*(origin-eye);
  offset=(nd-fromEye.xy/max(.28,fromEye.z))*focal;
  float travel=distance(point,origin);
#if defined(WORLD) && defined(STUDY)
  if(climbsBridge(info.y,origin.y,kind,point.y))
    travel=bridgeDistance(origin,point);
  else if(climbsBridge(kind,point.y,info.y,origin.y))
    travel=bridgeDistance(point,origin);
#endif
  // Freeze the click's world-to-screen scale. At equal depth the old and new
  // radii agree, and orbiting or zooming can't restart or accelerate the wave.
  return travel*info.x;
}
#endif`;
