#version 300 es
precision highp float;
uniform vec2 screen;
uniform sampler2D image;
uniform int sceneId,palette;
uniform float mipBias;
out vec4 outColor;
void main(){
  vec2 uv=gl_FragCoord.xy/screen;
  vec3 c=textureLod(image,uv,0.).rgb;
  vec3 near=textureLod(image,uv,2.+mipBias).rgb;
  vec3 glow=textureLod(image,uv,4.4+mipBias).rgb;
  vec3 far=textureLod(image,uv,6.8+mipBias).rgb;
  vec3 bloom=.23*near*near+.39*glow*glow+.42*far*far;
  if(sceneId==0){
    bloom*=.49;
    bloom+=vec3(.74,.078,.004)*max(0.,glow.r-glow.g*1.78);
    c*=vec3(1.01,1.,.98);
  }else bloom*=.54;
  c+=bloom*(1.-c);
  if(palette==1) c=vec3(c.r*.57+c.g*.19,c.r*.56+c.g*.63,c.b*.68+c.r*.63);
  if(palette==2) c=vec3(c.b*.6+c.r*.68,c.g*.78+c.r*.12,c.b*.52+c.g*.33);
  c*=1.-.76*dot(uv-.5,uv-.5);
  outColor=vec4(c,1.);
}
