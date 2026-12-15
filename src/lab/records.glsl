uniform highp usampler2D records, destination;
uniform vec2 extents;
uniform float morph;
vec3 octNormal(vec2 v){
  vec3 n=vec3(v,1.-abs(v.x)-abs(v.y));
  n.xy+=mix(vec2(1.),vec2(-1.),greaterThanEqual(n.xy,vec2(0.)))*max(-n.z,0.);
  return normalize(n);
}
vec3 contour(vec3 n,bool pole){return pole?vec3(0.,-n.z,n.y):vec3(n.z,0.,-n.x);}
vec3 unitNormal(vec3 n){return dot(n,n)<1e-12 ? vec3(0.,0.,-1.) : normalize(n);}

// Firefox's desktop GLSL translation can require an unsupported extension
// for unpackHalf2x16. Decode the low binary16 word without that builtin.
float recordRadius(uint bits){
  uint sign=(bits&0x8000u)<<16;
  uint exponent=(bits>>10)&31u;
  uint fraction=bits&1023u;
  if(exponent==0u)return uintBitsToFloat(sign|0x33800000u)*float(fraction); // 2^-24 per bit
  uint exponent32=exponent==31u?255u:exponent+112u;
  return uintBitsToFloat(sign|(exponent32<<23)|(fraction<<13));
}

void readRecord(highp usampler2D data,ivec2 base,float extent,bool moving,
                out vec4 mean,out vec4 axis,out vec4 albedo,out vec4 params){
  uvec2 a=texelFetch(data,base,0).xy;
  uvec2 b=texelFetchOffset(data,base,0,ivec2(1,0)).xy;
  uvec2 c=texelFetchOffset(data,base,0,ivec2(2,0)).xy;
  mean.w=uintBitsToFloat(b.y);
  albedo=vec4(vec3(uvec3(c.x,c.x>>10,c.x>>20)&1023u)*(2./1023.),float((c.y>>16)&255u)/255.);
  axis.w=recordRadius(c.y);
  float stretch=float(c.y>>24);
  params.w=stretch<=224.?1.+stretch/224.:2.*exp2((stretch-224.)*(5./31.));
  if(moving){
    vec3 p0,p1,p2,n0,n1,n2;
    int first=int(b.x);
    poseVertex(first,p0,n0); poseVertex(first+1,p1,n1); poseVertex(first+2,p2,n2);
    vec2 w=uintBitsToFloat(a);
    float last=1.-w.x-w.y;
    mean.xyz=p0*w.x+p1*w.y+p2*last;
    params.xyz=unitNormal(n0*w.x+n1*w.y+n2*last);
    axis.xyz=contour(params.xyz,abs(params.y)>.995);
  }else{
    mean.xyz=(vec3(uvec3(a.x,a.x>>16,a.y)&65535u)-32768.)*(extent/32767.);
    params.xyz=octNormal(vec2(uvec2(b.x,b.x>>16)&65535u)*(2./65535.)-1.);
    axis.xyz=(c.x&0x40000000u)!=0u ? contour(params.xyz,(c.x>>31)!=0u)
      : octNormal(vec2(uvec2(a.y>>16,a.y>>24)&255u)*(2./255.)-1.);
  }
}
void surfaceRecord(uint id,out vec4 mean,out vec4 axis,out vec4 albedo,out vec4 params){
  ivec2 base=ivec2((id&511u)*3u,id>>9);
  readRecord(records,base,extents.x,poseRows>0,mean,axis,albedo,params);
  if(morph>0.){
    vec4 m,a,c,p;
    readRecord(destination,base,extents.y,false,m,a,c,p);
    mean.xyz=mix(mean.xyz,m.xyz,morph);
    axis.w=mix(axis.w,a.w,morph);
    albedo=mix(albedo,c,morph);
    params=mix(params,p,morph);
    params.xyz=unitNormal(params.xyz);
    axis.xyz=contour(params.xyz,abs(params.y)>.995);
  }
}
