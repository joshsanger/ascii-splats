uniform highp sampler2D poses;
uniform int poseRows;
uniform float poseStep;
// One pair of texels per vertex. RGB are position and normal respectively.
void poseVertex(int index, out vec3 p, out vec3 n) {
  int x = (index & 1023)*2;
  int y = (index >> 10)*poseRows;
#ifdef LINEAR_POSE
  vec2 size=vec2(textureSize(poses,0));
  vec2 tc=vec2(float(x)+.5,float(y)+poseStep+.5);
  p=textureLod(poses,tc/size,0.).rgb;
  n=textureLod(poses,(tc+vec2(1.,0.))/size,0.).rgb;
#else
  // A step just below the loop seam can round up to the final row in float32.
  int row=min(int(poseStep),poseRows-2);
  ivec2 at=ivec2(x,y+row);
  float t=poseStep-float(row);
  p=mix(texelFetch(poses,at,0).rgb,texelFetchOffset(poses,at,0,ivec2(0,1)).rgb,t);
  n=mix(texelFetchOffset(poses,at,0,ivec2(1,0)).rgb,texelFetchOffset(poses,at,0,ivec2(1,1)).rgb,t);
#endif
}
