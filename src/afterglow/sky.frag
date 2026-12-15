#version 300 es
precision highp float;
uniform vec2 screen;
uniform vec3 sun,eye;
uniform mat3 view;
uniform float focal,time;
uniform int sceneId;
uniform bool surround;
out vec4 outColor;
void main(){
  vec2 uv=gl_FragCoord.xy/screen;
  vec2 p=(gl_FragCoord.xy-.5*screen)/screen.y;
  if(sceneId==5){
    outColor=vec4(vec3(.024,.033,.065)+vec3(.034,.066,.10)*exp(-4.*length(p)),0.);
    return;
  }
  vec3 v=view*(sun-eye);
  vec2 q=(p-v.xy*focal/v.z)/focal;
  float radius=length(q);
  float haze=exp(-3.3*abs(q.y+.145));
  vec3 col=vec3(.014,.023,.065)+vec3(.17,.122,.28)*haze;
  col+=vec3(.24,.088,.134)*exp(-3.8*radius);
  col+=vec3(.88,.28,.105)*exp(-13.*max(0.,radius-.109));
  col+=vec3(.21,.085,.041)*exp(-3.*abs(q.x)-15.*abs(q.y+.125));
  if(sceneId!=0){
    vec3 target=view*(vec3(0.,0.,17.)-eye);
    vec2 f=p/focal-target.xy/target.z;
    float r=length(f);
    if(sceneId==1){
      // Keep the water dark behind the transparent bell. The compositing
      // pass adds the shafts only where the moving silhouette lets them through.
      col=vec3(.001,.018,.066)+vec3(0.,.063,.09)*exp(-6.*length(f-vec2(-.05,.12)));
    }else if(sceneId==4){
      vec3 dir=transpose(view)*vec3(p,focal);
      vec2 sky=(eye.xy+dir.xy*((65.-eye.z)/max(.001,dir.z)))/65.;
      if(surround)sky=vec2(normalize(dir).x,normalize(dir).y);
      col=vec3(.006,.012,.064)+vec3(.12,.31,.38)*exp(-6.5*abs(sky.y+.05));
      col+=vec3(.055,.046,.17)*exp(-4.*length(sky-vec2(.36,.21)));
    }else if(sceneId==3){
      // Distant, softly lit gaps in the canopy.
      vec3 dir=transpose(view)*vec3(p,focal);
      vec2 grove=(eye.xy+dir.xy*((48.-eye.z)/max(.001,dir.z)))/48.;
      float x=grove.x+.19*grove.y;
      float canopy=.52+.18*cos(19.*x)+.18*sin(37.*x+.2)+.12*cos(71.*x);
      col=vec3(.002,.024,.054)+vec3(.035,.28,.185)*exp(-3.7*r);
      col+=vec3(.14,.26,.13)*canopy*exp(-3.*length(grove-vec2(-.22,.45)));
    }else{
      // Soft curtains of violet haze, on a slower plane than the flower.
      vec2 q=mix(f,p,.48);
      float drift=time*.085;
      float fold=q.y+.15*sin(5.*q.x+drift)+.06*sin(11.*q.x-1.2*drift);
      float veil=.5+.5*sin(11.*fold+2.*cos(4.*q.x+drift)+drift);
      float a=exp(-3.9*abs(fold+.05));
      float b=exp(-6.5*abs(fold-.14+.12*cos(q.x*7.+drift)));
      col=vec3(.021,.005,.063)+vec3(.37,.024,.132)*exp(-4.6*r);
      col+=vec3(.11,.032,.24)*a*(.26+.74*veil)+vec3(.24,.04,.11)*b*(.75-.45*veil);
    }
  }
  col*=mix(.24,1.,smoothstep(.12,.5,uv.y));
  col*=1.-.33*dot(uv-.5,uv-.5);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  outColor=vec4(col+(grain-.5)*.026,0.);
}
