#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 screen;
uniform int palette,sceneId;
uniform float time,focal,mipBias;
uniform mat3 view;
uniform vec3 eye;
out vec4 outColor;

// Intersect the world-space sightline with a fixed depth behind the jellyfish.
// Each layer fans out from above the water. Only the brightness shimmers.
float shaftsAt(vec3 slope,float depth,float frequency,float phase,float strength){
  vec2 pos=(eye.xy+slope.xy*(depth-eye.z))/depth;
  float fan=(pos.x-.15)/max(.25,1.1-pos.y);
  float height=clamp(pos.y+.5,0.,1.12);
  return strength*(1.34+sin(frequency*fan+phase))*height*height*exp(-1.8*abs(pos.x));
}

void main(){
  vec2 uv=gl_FragCoord.xy/screen;
  vec4 pixel=textureLod(image,uv,0.);
  vec4 close=textureLod(image,uv,2.1+mipBias);
  vec4 bloom=textureLod(image,uv,4.4+mipBias);
  vec4 mist=textureLod(image,uv,6.3+mipBias);
  vec3 c=pixel.rgb;
  vec3 halo=close.rgb*close.rgb*.28+bloom.rgb*bloom.rgb*.34+mist.rgb*mist.rgb*.29;
  if(sceneId==1){
    // Combine exact coverage with two penumbra scales. This closes small gaps
    // between glyphs but preserves shafts in the water between tentacles.
    float mask=max(smoothstep(.01,.55,pixel.a),smoothstep(.15,.65,close.a));
    float openWater=(1.-mask)*(1.-smoothstep(.36,.72,bloom.a));
    vec2 p=(gl_FragCoord.xy-.5*screen)/screen.y;
    vec3 direction=transpose(view)*vec3(p,focal);
    vec3 slope=direction/max(.001,direction.z);
    float light=shaftsAt(slope,37.,24.,0.,.18+.018*sin(time*.22))
               +shaftsAt(slope,47.,56.,0.,.14-.015*sin(time*.19))
               +shaftsAt(slope,64.,85.,1.5708,.09+.012*sin(time*.31));
    c+=vec3(.01,.34,.41)*light*openWater;
    // The bloom of a dense bell shouldn't smear the inner amber filaments.
    halo*=mix(1.,.38,smoothstep(.31,.94,bloom.a));
  }
  c+=halo*(1.-c);
  float vignette=1.-.49*dot(uv-.5,uv-.5);
  vignette*=mix(.45,1.,smoothstep(0.,.22,uv.y));
  if(palette==1) c=vec3(c.r*.57+c.g*.19,c.r*.56+c.g*.63,c.b*.68+c.r*.63);
  if(palette==2) c=vec3(c.b*.6+c.r*.68,c.g*.78+c.r*.12,c.b*.52+c.g*.33);
  outColor=vec4(c*vignette,1.);
}
