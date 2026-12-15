// Two independent sets of immutable instances. Geometry and ink evolve in
// world space before the shared perspective/covariance/glyph projection.
float loop(float x,float span){return mod(x+.5*span,span)-.5*span;}
float bell(float x){return exp(-x*x);}
void burn(inout vec3 p,inout vec3 tangent,inout vec4 c){
  float age=params.x, variant=params.y, seed=params.z;
  // A cold edge kindles along the existing seam on direct entry only.
  float kindle=smoothstep(0.,.62,opening-.14*clamp(p.y+1.,0.,2.));
  if(kind==20.){
    // Track a slowly advancing front. Wrap fibres only outside the shot.
    float u=dot(p.xy-vec2(0.,.19),vec2(.970137,.242556));
    float x=loop(u-time*.125,24.);
    p.xy+=vec2(.970137,.242556)*(x-u);
    float d=x+variant+.16+.12*sin(p.y*3.+time*.86);
    float coal=1.-smoothstep(-.06,.12,d);
    float glow=bell((d+.37)*1.25)+.21*bell((d+1.65)*.63);
    float heat=(.92+.24*sin(time*3.8+p.y*4.+p.x*3.)+.18*sin(time*6.7+p.x*9.+p.y*7.)+.12*sin(seed*52.+time*11.))*glow;
    float crack=max(0.,-age);
    float recess=(.12+.06*seed-.25*max(0.,age)+.058*crack)*coal;
    p.yz+=vec2(-.65,.76)*recess;
    vec3 ash=vec3(.75,.81,.93)*max(.027,age);
    vec3 charred=mix(ash,c.rgb,smoothstep(-.02,.42,d));
    float fire=kindle*heat*(crack*1.52+.59*bell((d+.054)*13.));
    vec3 lava=vec3(2.85*fire,1.16*fire*fire,.27*fire*fire*fire);
    c.rgb=charred*(1.-.46*bell(d*2.8))+lava+vec3(.128,.012,.002)*heat*kindle;
  }else if(kind==21.){
    float a=fract(time*(.166+.01*age)+variant);
    float roll=time*1.35-6.5*a+age*3.;
    float spread=.13+.69*a;
    vec2 origin=vec2((age-3.)*-.55-.41,(age-3.)*.407+.49);
    vec2 strand=vec2(.34*sin(roll)+.27*sin(roll*.67),.2*cos(roll*1.31))*sqrt(a);
    p.xy=origin+strand+vec2(-1.35*a*a+.2*sin(a*13.+age)*a,4.94*a)+p.xy*spread;
    c.a*=smoothstep(0.,.16,a)*(1.-a)*(1.-a)*(.5+.5*sin(age*8.+a*9.+time));
    c.rgb+=vec3(.51,.07,-.26)*bell(a*6.);
  }else if(kind==22.){
    float a=fract(time*(.36+.39*age)+variant);
    p.xy+=vec2(.29*sin(7.*a+seed*73.)*a-.78*a*a,a*(2.6+3.5*seed));
    c.a*=kindle*smoothstep(0.,.055,a)*(1.-smoothstep(.17,.93,a))*(.56+.44*sin(time*9.+63.*seed));
    c.g+=.43*(1.-a);
  }else{
    p.y=loop(p.y+time*(.14+.32*age),10.);
    p.x+=.51*sin(time*.41+variant*44.);
    c.a*=.42+.39*sin(44.*seed+time*1.5);
  }
}

uniform vec3 route; // cos, sin, radius of the track
void journey(inout vec3 p,inout vec3 tangent,inout vec4 c){
  float seed=params.z, a=params.x, b=params.y;
  float speed=2.86;
  float travel=time*speed;
  float drift=0.;
  float crank=-travel/.47;
  float bounce=.018*sin(2.*crank);
  if(kind<=33.){
    // Rotate each axle in its carriage's own longitudinal frame.
    if(kind==31.){
      float center=a< -10.25?-12.835:a< -5.18?-7.715:a< -2.56?-3.835:0.;
      vec2 along=vec2(cos(center/route.z),sin(center/route.z));
      vec2 arm=vec2(dot(p.xz-vec2(0.,route.z),along)-(a-center),p.y+1.31-b);
      float t=-travel/b;
      mat2 spin=mat2(cos(t),sin(t),-sin(t),cos(t));
      vec2 delta=spin*arm-arm;
      p.xz+=delta.x*along;
      p.y+=delta.y;
      vec2 axis2=spin*vec2(dot(tangent.xz,along),tangent.y);
      tangent=vec3(axis2.x*along.x,axis2.y,axis2.x*along.y);
    }else if(kind==32.)p.xy+=.252*vec2(cos(crank),sin(crank));
    else if(p.y>-.48)p.y+=bounce*.45;
    if(kind==33.)c.rgb*=1.+.066*sin(time*11.+seed);
  }else if(kind==34.){
    float age=mod(time+.292*a+.063*b,4.38);
    float size=.118+.69*sqrt(age)+.048*sin(age*6.);
    float angle=.85*age+1.16*sin(2.*age+a*7.);
    vec2 cloud=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xy;
    vec2 origin=vec2(1.61-speed*age,1.34+1.12*(1.-exp(-age*1.9))+.21*age);
    p.z=p.z*size+.5*(speed*age)*(speed*age)/route.z;
    p.xy=origin+size*cloud+vec2(.093*sin(a*4.),.23*sin(a*7.)*min(age,1.));
    c.a*=smoothstep(0.,.094,age)*(1.-smoothstep(1.84,4.36,age));
    c.rgb+=vec3(.113,.084,.048)*cloud.y;
  }else if(kind==35.){
    float age=fract(time*1.25+a);
    p.xy=vec2(1.5-2.945*age,-.86+.26*age+.11*sin(6.*age+time*4.))+vec2(.35*p.x,p.y*(.21+.94*age));
    c.a*=.43*(1.-age)*(.64+.35*sin(2.*crank+age*8.));
  }else if(kind==36.){
    float age=fract(time*(.37+b*.16)+a);
    p.xy=vec2(1.62-6.1*age,1.41+age*3.62)+p.xy*vec2(.95,1.64)*age;
    c.a*=(1.-age)*(.57+.4*sin(seed*92.+time*8.));
  }else if(kind==37.){
    float age=fract(time*2.1+a);
    p.z*=.31+age*.44;
    p.xy=vec2(1.61-.91*age,1.38+.77*age)+p.xy*(.31+age*.44);
    c.a*=1.-age;
  }else{
    mat2 turn=mat2(route.x,-route.y,route.y,route.x);
    p.xz=turn*(p.xz-vec2(0.,route.z))+vec2(0.,route.z);
    tangent.xz=turn*tangent.xz;
    if(kind==43.)c.a*=.93+.07*sin(seed*73.+time*2.2);
  }
}
float materialBlur(){
  // Keep distant material quieter than the sharply focused engine.
  return kind==41. || kind==34. ? .48 : 0.;
}
void animate(inout vec3 p,inout vec3 tangent,inout vec4 c){
  if(kind<30.)burn(p,tangent,c);
  else journey(p,tangent,c);
}
