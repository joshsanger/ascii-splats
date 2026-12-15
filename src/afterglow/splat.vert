#version 300 es
precision highp float;
#ifdef WORLD
layout(location=0) in uint recordId;
uniform highp sampler2D worldRecords;
vec4 mean,axis,albedo,params;
#elif defined(INDEXED)
layout(location=0) in uint recordId;
// @surface-records
#else
layout(location=0) in vec4 mean;
layout(location=1) in vec4 axis;
layout(location=2) in vec4 albedo;
layout(location=3) in vec4 params;
#endif
uniform mat3 view;
uniform vec3 eye;
uniform vec2 screen;
uniform float time, focal, radius, focus, opening, sunDrop;
uniform int letterCount;
uniform bool enhanced;
uniform vec3 pulse; // screen coordinate in height units, age in seconds
out vec2 local;
flat out float stretch, texelScale;
flat out vec2 letterLOD;
flat out vec4 tint;
flat out float blur, kind;
flat out int glyph;
const float PI=3.14159265;
// @study
void main(){
#ifdef WORLD
  ivec2 base=ivec2(int(recordId%512u)*4,int(recordId/512u));
  mean=texelFetch(worldRecords,base,0);
  axis=texelFetchOffset(worldRecords,base,0,ivec2(1,0));
  albedo=texelFetchOffset(worldRecords,base,0,ivec2(2,0));
  params=texelFetchOffset(worldRecords,base,0,ivec2(3,0));
#endif
#ifdef INDEXED
  vec4 mean,axis,albedo,params;
  surfaceRecord(recordId,mean,axis,albedo,params);
  vec3 point=mean.xyz, tangent=axis.xyz;
  float seed=mean.w, reveal=1.;
  kind=6.;
#elif defined(STUDY)
  vec3 point=mean.xyz, tangent=axis.xyz;
  vec4 paint=albedo;
  float seed=params.z, reveal=1.;
  kind=mean.w;
  animate(point,tangent,paint);
#else
  vec3 point=mean.xyz;
  kind=mean.w;
  float t=params.x, layer=params.y, seed=params.z;
#ifdef WORLD
  float phase=point.x*.61+point.z*.47+layer*2.3+t*5.;
#else
  float phase=point.x/point.z*8.+layer*2.3+t*5.;
#endif
  float wave=sin(phase+time*.55)+.46*sin(phase*2.27-time*.38);
  float shimmer=sin(seed*76.5+time+phase);
  vec3 tangent=axis.xyz;
  float reveal=1.;
  if(opening<1.){
    if(kind==1.){
      point.y-=sunDrop;
    }else if(kind==0. || kind==2.){
      // Successive crests lift from the horizon toward the viewer.
      point.y-=point.z*.064*(1.-smoothstep(.05*layer,.69+.05*layer,opening));
    }else if(kind==4. || kind==5.){
      // Each bell swims up first, with a little drag on the trailing arms.
      float delay=.035*layer+(kind==5.?.15*t:0.);
      float rise=smoothstep(delay,.68+delay,opening);
      point.y-=point.z*(.18+.044*cos(layer))*(1.-rise);
      reveal=smoothstep(delay,delay+.43,opening);
    }else if(kind==14.){
      // A wave of light sweeps along the hem, then up each ray.
      float across=clamp(.5+point.x*screen.y/(max(.1,point.z)*screen.x),0.,1.);
      float delay=.13+.35*across+.18*t;
      reveal=smoothstep(delay,delay+.34,opening);
      point.y-=length(point.xz)*.085*t*(1.-reveal);
    }else if(kind==8. || kind==9.){
      // The moth rises into the clearing as its wings spread.
      point.y-=point.z*.095*(1.-smoothstep(0.,.86,opening));
      reveal=smoothstep(0.,.4,opening);
    }
  }
  if(kind==0. || kind==2.){
    point.y+=point.z*(.015*wave+.009*cos(time*.35+layer*2.+t*7.));
    point.x+=point.z*.021*sin(time*.36+layer+t*4.+phase*.26);
    tangent.y+=.12*cos(phase+time*.55)+.12*cos(phase*2.27-time*.38);
  }
  if(kind==2. || kind==3.){
    point.xy+=point.z*vec2(.012*cos(phase+time*.32+seed*13.),.013*sin(phase+time*.42+seed*23.));
  }else if(kind==19.){
    // The chimney is the fixed emitter. Deform along the plume rather than
    // translating the whole shape off its base.
    point.xz+=t*vec2(.27*sin(t*7.-time*1.42)+.11*sin(t*16.-time*2.),.19*cos(t*9.-time*1.53));
  }else if(kind==24.){
    point.y=mod(point.y-time*(.34+.36*t),9.);
    point.x+=.39*sin(time*.43+layer*31.)+.12*sin(phase+time*.84);
  }else if(kind==14.){
    float wind=layer*7.+time*.29;
    if(enhanced){
      float curl=sin(11.*layer-time*.49+1.55*sin(layer*4.+time*.22));
      vec2 side=vec2(point.z,-point.x);
      point.xz+=side*(.012*curl+.017*t*t*sin(wind)+.029*sin(wind));
      point.y+=length(side)*(.024*curl+.040*t*sin(wind*1.38)+.026*sin(1.4*wind)+.012*cos(layer*16.-time*.33));
      tangent.xz+=normalize(side)*.16*t*curl;
    }else point.xy+=point.z*vec2(.029*sin(wind),.026*sin(1.4*wind)+.012*cos(layer*16.-time*.33));
  }else if(kind==4. || kind==5.){
    float swim=time*1.15+layer;
    point.y+=point.z*(.028*sin(swim)+.009*sin(.53*time+layer));
    point.x+=point.z*(.023*sin(time*.61+layer)+.007*sin(swim+point.y));
    if(enhanced){
      // The bell squeezes on the upstroke; the trailing filaments lag behind.
      float beat=sin(2.*swim-1.3*t);
      if(kind==4.)point.xy+=vec2(-.014*axis.x,.007)*point.z*t*t*beat;
      else point.x+=point.z*.021*t*t*sin(10.*t-2.45*swim);
    }
    if(kind==5.)point.x+=point.z*.041*t*sin(t*7.-1.8*swim+seed*.21);
    else point.y+=point.z*.012*(1.-t)*sin(swim*2.);
  }else if(kind==8. || kind==9.){
    if(kind==8.){
      // Hinge each wing about the thorax. The hind pair and tails lag behind.
      float beat=time*2.65-.24*layer-.17*t;
      float fold=.045+(.5-.5*cos(beat))*(.48+.18*sin(time*1.14));
      // Open from a folded pose, letting the hindwings follow the forewings.
      if(opening<1.){
        float delay=.055*min(layer,1.);
        fold=mix(1.4,fold,smoothstep(delay,.88+delay,opening));
      }
      float side=sign(point.x);
      point.z+=abs(point.x)*sin(fold);
      point.x*=cos(fold);
      tangent.z=side*tangent.x*sin(fold);
      tangent.x*=cos(fold);
      if(layer==2.){
        point.x+=side*t*t*.44*sin(beat-3.*t);
        if(enhanced)point.z+=.69*t*t*sin(beat-4.*t);
      }
    }
    float roll=.062*sin(time*.81);
    mat2 bank=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
    point.xy=bank*point.xy+vec2(.22*sin(time*.64),.33*sin(time*1.28));
    tangent.xy=bank*tangent.xy;
  }else if(kind==10.){
    point.xy+=point.z*.048*vec2(sin(time*.33+layer),cos(time*.44+t*24.));
    if(enhanced)point.y+=point.z*.059*sin(time*.54+t*27.+layer);
  }else if(kind==11. || kind==12.){
    // The pollen rides a much slower current behind the flower.
    float p=layer*.93+time*.18+t*4.;
    point.xy+=point.z*vec2(.024*cos(p),.031*sin(p*1.37));
    if(kind==12.)point.xy+=point.z*.04*vec2(sin(time*.24+seed*30.),cos(time*.31+seed*18.));
  }else if(kind==7.){
    float a=.064*sin(.65*time)+.078*t*sin(time*.7+layer);
    if(opening<1.){
      // Centre first, then unfurl each petal from root to tip.
      float delay=.28*t+.055*(1.-cos(layer))*t;
      float unfurl=smoothstep(delay,.62+delay,opening);
      point.xy*=mix(.32,1.,unfurl);
      a-=.38*(1.-unfurl)*t;
      reveal=smoothstep(delay,delay+.32,opening);
    }
    mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
    point.xy=rot*point.xy*(1.+.063*t*sin(.85*time+layer*.14));
    tangent.xy=rot*tangent.xy;
  }
#endif
  vec3 c=view*(point-eye);
  if(c.z<.28){gl_Position=vec4(2.,2.,2.,1.);return;}
#ifdef WORLD
  // Reject in camera space BEFORE dividing by depth. A distant point at
  // grazing incidence can project a huge covariance across the whole view.
  vec2 clipSlope=.5*screen/(screen.y*focal);
  float margin=axis.w*radius*params.w*3.;
  if(any(greaterThan(abs(c.xy),c.z*(clipSlope+.17)+margin*(1.+clipSlope)))){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  reveal*=smoothstep(.5,1.85,c.z/max(.45,margin));
#endif
  float f=screen.y*focal/c.z;
  vec2 nd=c.xy/c.z;
  float ring=0.;
  if (pulse.z>=0. && pulse.z<2.4) {
    vec2 offset=nd*focal-pulse.xy;
    float r=length(offset);
    float w=(r-pulse.z*.52)*17.;
    ring=exp(-w*w-pulse.z*1.48)*smoothstep(0.,.12,pulse.z);
    nd+=ring*(offset/max(.01,r)*.054+vec2(seed-.5,seed*.8)*.115)/focal;
  }
  // Bounding the two rows of J by 1+|nd| covers every orientation,
  // including the full quad diagonal. Avoid projecting invisible ellipses.
  float sigma=axis.w*radius*f;
  float coc=.42+max(0.,(.24/c.z-.069)*screen.y*.037)*focus;
  vec2 bound=2.68*(sigma*params.w*(1.+abs(nd))+coc);
  if(any(greaterThan(abs(nd)*(screen.y*focal),screen*.5+bound))){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  // 3D covariance = s²(I + (stretch² - 1) uuᵀ). Project into the
  // camera's tangent plane with the Jacobian of perspective, J C Jᵀ.
  vec3 u=view*normalize(tangent);
  vec2 ju=u.xy-nd*u.z;
  float k=params.w*params.w-1.;
  float a=1.+nd.x*nd.x+k*ju.x*ju.x;
  float b=nd.x*nd.y+k*ju.x*ju.y;
  float d=1.+nd.y*nd.y+k*ju.y*ju.y;
  float mid=.5*(a+d);
  float diff=length(vec2(.5*(a-d),b));
  vec2 variances=vec2(mid+diff,mid-diff)*sigma*sigma;
  vec2 major=normalize(vec2(diff+.5*(a-d)+1e-6,b));
  vec2 minor=vec2(-major.y,major.x);
  vec2 radii=sqrt(variances+coc*coc);
  blur=clamp((coc-.43)*.21+1.-smoothstep(.55,1.63,radii.y),0.,1.);
#ifdef STUDY
  blur=max(blur,materialBlur());
#endif
  stretch=radii.x/radii.y;
  texelScale=clamp(radii.y*.245,1.,5.5);
  letterLOD=vec2(smoothstep(2.5,6.,radii.y)*smoothstep(1.,1.095,focal),max(0.,log2(27./radii.y)));
  local=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*1.89;
  vec2 pos=nd*screen.y*focal+mat2(major,minor)*(radii*local);
  gl_Position=vec4(2.*pos/screen,0.,1.);
  glyph=int(fract(seed*354.3)*float(letterCount));
  if(seed<.15){
#ifdef INDEXED
    // In a pose or morph, preserve identity even when the projected axis flips.
    glyph=letterCount+min(15,int(seed*(16./.15)));
#else
    float facing=atan(major.y,major.x);
    int bin=int(mod(floor(facing*8./PI+.5),8.));
    int weight=albedo.b*1.28+seed*.4>=1.06?1:0;
    glyph=letterCount+8*weight+bin;
#endif
  }
  float energy=sqrt(variances.x*variances.y)/(radii.x*radii.y);
#ifdef STUDY
  tint=paint;
#else
  tint=albedo;
#endif
  tint.rgb+=ring*vec3(.65,.42,.25);
  tint.a*=reveal*energy*smoothstep(.28,1.6,c.z);
#ifdef INDEXED
  vec3 n=view*params.xyz;
  float key=max(0.,dot(n,normalize(vec3(-.55,.85,-.6))));
  float rim=pow(1.-abs(clamp(dot(n,normalize(c)),-1.,1.)),3.);
  tint.rgb*=.24+.87*key;
  tint.rgb+=vec3(.18,.45,.62)*rim;
  tint.rgb+=vec3(.45,.34,.16)*pow(max(0.,dot(n,normalize(vec3(-.35,.56,-.85)))),18.);
#elif !defined(STUDY)
  if(kind==0.){
    tint.rgb*=1.+.08*wave+.06*shimmer;
    // The low sun shines through the more distant sheets.
    vec2 sky=point.xy/point.z-vec2(0.,.145);
    float haze=exp(-5.5*length(sky))*smoothstep(3.,26.,point.z);
    tint.rgb+=vec3(1.,.38,.17)*haze;
    // Move a narrow reflection across the existing crests, keeping the
    // original resting texture, glyph sizes and close-up strokes intact.
    if(enhanced){
      float glint=pow(.5+.5*cos(phase*2.2-time*1.17+layer),8.);
      float path=sky.x+.08*sin(time*.65+layer+9.*t);
      tint.rgb+=vec3(.66,.36,.14)*exp(-16.*path*path-8.*t)*glint*smoothstep(0.,1.7,time);
    }
  }
  if(enhanced && (kind==13. || kind==16. || kind==17.)){
    // A travelling green/violet reflection, strongest on snow-facing slopes
    // and on the horizontal streaks on the ice.
    float x=mean.x*.095+mean.z*.039;
    float ripple=kind==17.? .92*(layer-.5)+t*2.2 : 0.;
    float veil=.5+.5*sin(9.*x+sin(x*6.+time*.39)-time*.68+ripple);
    vec3 light=mix(vec3(.73,.64,1.32),vec3(.44,1.32,1.14),veil);
    if(kind==17.){
      tint.rgb*=light*(.9+.38*veil);
      float streak=pow(.5+.5*sin(x*24.+.73*sin(time*.59+6.*x)+ripple*1.26),3.);
      float shimmerIce=(.5+1.5*layer*layer)*smoothstep(.0,.089,t)*(1.-smoothstep(.15,.51,t));
      tint.rgb+=mix(vec3(.19,.101,.429),vec3(.037,.647,.53),veil)*shimmerIce*(.16+.84*streak);
    }else tint.rgb*=mix(vec3(1.),light,kind==13.?.51:.72);
  }
  if(kind==26.){
    // Fade a whole tree together as the orbit crosses its crown.
    vec3 trunk=view*(vec3(t,1.3,layer)-eye);
    vec3 rel=trunk-view*(vec3(0.,.8,0.)-eye);
    float nearTree=smoothstep(-.72,.47,rel.z);
    tint.a*=max(nearTree,smoothstep(1.34,2.86,abs(rel.x)));
    tint.rgb*=1.28;
  }
  if(kind==25.){
    blur=1.;
    tint.a*=.9+.1*sin(time*2.+mean.x);
  }
  if(kind==18. && albedo.r>1.)tint.rgb*=.94+.06*sin(time*2.3+mean.x)+.04*sin(time*4.3);
  if(kind==19.)tint.a*=.67+.33*sin(21.*t-time*2.4);
  if(kind==24.)tint.a*=.72+.28*shimmer;
  if(kind==13. && opening<1.){
    // Keep the rock opaque so the stars never shine through its silhouette.
    float delay=.12*clamp(.5+point.x*screen.y/(max(.1,point.z)*screen.x),0.,1.)+.21*clamp(t*4.,0.,1.);
    tint.rgb*=mix(.14,1.,smoothstep(delay,delay+.4,opening));
  }
  if(kind==14.){
    float stream=.5+.5*sin(layer*27.-time*.86+sin(layer*13.+time*.35));
    tint.rgb*=.72+.47*stream+.09*sin(layer*238.+time*2.);
    tint.a*=.84+.16*cos(layer*51.+time*.72);
    if(enhanced){
      float hem=exp(-42.*t*t)*(.44+.56*stream);
      float drape=.5+.5*cos(layer*17.-time*.63+1.45*sin(time*.42+layer*5.));
      tint.rgb*=vec3(.76+.41*drape,.86+.24*stream,.96+.19*drape);
      tint.rgb+=vec3(.34,.48,.39)*hem+vec3(.14,.055,.29)*t*drape;
      tint.a*=.78+.38*drape;
    }
  }
  if(kind==15.) tint.a*=.8+.2*shimmer;
  if(kind==2. || kind==3.)tint.a*=.75+.25*shimmer;
  if(kind==4. || kind==5.)tint.rgb*=.94+.23*sin(time*1.8+layer-t*7.)+.12*shimmer;
  if(enhanced && (kind==4. || kind==5.)){
    // The flash reaches the skirt before it runs down the tendrils.
    float arc=kind==4.? t : 1.+1.55*t;
    float flash=pow(.5+.5*cos(2.3*time+2.*layer-arc*3.4),9.);
    float cool=smoothstep(.03,.47,albedo.b-albedo.r);
    tint.rgb+=flash*mix(vec3(.38,.146,.021),vec3(.064,.51,.63),cool)*albedo.g;
    tint.a*=1.+.32*flash;
  }
  if(kind==4. && layer==0.){
    // Sink the translucent panels between the bright radial ribs. Keep the
    // warm organs visible instead of veiling them in a uniform cyan wash.
    float panel=1.-smoothstep(.43,.9,albedo.g);
    tint.rgb*=1.-panel*.37;
    tint.a*=1.-panel*.27;
  }
  if(kind==7.)tint.rgb*=.96+.24*sin(time+layer-t*8.)+.09*shimmer;
  if(enhanced && kind==7.){
    // Each whorl carries a wave of gold from the stamens out to the lip.
    float flare=pow(.5+.5*cos(6.1*t-1.47*time+.79*sin(layer)),7.);
    if(t>0.){
      tint.rgb*=mix(vec3(.77,.59,1.13),vec3(1.08,.94,.77),t);
      tint.rgb+=vec3(.31,.21,.066)*flare*albedo.r;
    }else{
      float pollen=.5+.5*sin(length(mean.xy)*49.-time*2.+layer*3.);
      tint.rgb*=vec3(.78,.56,.47)+vec3(.45,.72,.6)*pollen;
    }
  }
  if(kind==8.){
    float sheen=pow(.5+.5*cos(t*8.-time*2.25+layer*.6+view[0].z*5.),5.);
    tint.rgb*=.88+.14*shimmer+vec3(.31,.48,.78)*sheen;
    if(enhanced){
      float scaleLight=.5+.5*cos(t*9.+mean.y*.57-time*1.13+view[0].z*sign(mean.x)*6.);
      float jade=smoothstep(.01,.5,albedo.g-albedo.r);
      tint.rgb*=mix(vec3(1.),mix(vec3(.68,.67,1.31),vec3(1.21,1.14,.71),scaleLight),jade);
      tint.rgb+=vec3(.49,.43,.24)*pow(scaleLight,12.)*albedo.r;
    }
  }
  if(kind==10.){
    tint.a*=.23+.77*pow(.5+.5*sin(layer+time*(1.+t)),3.);
    blur=max(blur,.84);
  }
  if(kind==11. || kind==12.){
    float lantern=pow(.5+.5*cos(t*17.-time*.85+layer),6.);
    tint.a*=.78+.22*shimmer;
    tint.rgb*=.84+1.12*lantern+2.2*ring;
    if(kind==12.)blur=max(blur,.74);
  }
#endif
}
