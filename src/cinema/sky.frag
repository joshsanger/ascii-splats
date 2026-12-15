#version 300 es
precision highp float;
uniform vec2 screen;
uniform float time,focal;
uniform int sceneId;
uniform mat3 view;
out vec4 outColor;
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*screen)/screen.y;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  vec3 col;
  if(sceneId==0){
    vec2 q=uv*1.6/focal;
    col=vec3(.014,.017,.029)+vec3(.05,.075,.112)*exp(-3.*length(q+vec2(.43,-.4)));
    col+=vec3(.28,.049,.005)*exp(-4.7*length(q+vec2(.08,.16)));
  }else{
    vec3 ray=normalize(transpose(view)*vec3(uv,focal));
    float h=ray.y*1.78+.206;
    col=mix(vec3(1.,.51,.28),vec3(.86,.285,.343),smoothstep(.01,.22,h));
    col=mix(col,vec3(.206,.15,.364),smoothstep(.105,.47,h));
    col=mix(col,vec3(.036,.066,.161),smoothstep(.3,.64,h));
    float angle=time*2.86*6.2831853/160.;
    vec3 sun=normalize(vec3(3.*cos(angle)+89.*sin(angle),9.,25.465+89.*cos(angle)-3.*sin(angle)));
    col+=vec3(.31,.36,.13)*exp(-5.*length(ray-sun));
    col=mix(col,vec3(.044,.058,.142),smoothstep(.06,.32,-h));
    col=mix(col,vec3(.017,.022,.048),smoothstep(.37,.58,-h));
  }
  outColor=vec4(col+grain*.024,0.);
}
