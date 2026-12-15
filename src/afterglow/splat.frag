#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2DArray atlas,lettering;
flat in vec2 letterLOD;
uniform float typeMix;
in vec2 local;
flat in vec4 tint;
flat in float blur,kind,stretch,texelScale;
flat in int glyph;
out vec4 outColor;
void main(){
  float r2=dot(local,local);
  float gaussian=max(0.,1.096*exp(-.52*r2)-.096);
  // Glyphs live in each splat's own tangent frame, not a screen-space grid.
  vec2 uv=local*vec2(.424*stretch,.419)+.5;
  // Both atlases follow the same splat. Crossfade only at reading distance.
  float ink=0.;
  if(letterLOD.x<1.){
    vec2 offset=fract(uv*8.)-.5;
    vec2 pixel=uv+(clamp(offset*texelScale,-.5,.5)-offset)*.125;
    ink=smoothstep(.22,.71,textureLod(atlas,vec3(pixel,float(glyph)),0.).r);
  }
  if(letterLOD.x>0.){
    float coverage=textureLod(lettering,vec3(uv,float(glyph)),letterLOD.y).r;
    ink=mix(ink,coverage,letterLOD.x);
  }
  float detail=typeMix*(1.-blur);
  float alpha=mix(gaussian,gaussian*.52+ink*sqrt(gaussian),detail);
  vec3 rgb=tint.rgb*(1.+detail*(ink*1.75-.24));
  if(kind==1.){rgb=tint.rgb*(.91+ink*detail*.63);alpha=gaussian*(.55+.5*ink*detail);}
  if(kind==2. || kind==3.){rgb*=1.4;alpha=mix(gaussian,ink*.85+.15*gaussian,detail);}
  if(kind==13.){
    alpha=min(1.,gaussian*1.65+ink*detail*.38);
    rgb=tint.rgb*(.84+detail*(ink*1.2-.08));
  }
  if(kind==14.){
    alpha=gaussian*.72+ink*detail*.54;
    rgb=tint.rgb*(.89+detail*ink*.88);
  }
  outColor=vec4(rgb,clamp(alpha*tint.a,0.,1.));
}
