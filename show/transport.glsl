// Hemisphere lookup from the film's cloud volume. The texture stores optical
// transport, not colour. Angles run clockwise from +Y toward +X, horizon first.
// Sampling a direction in ship space keeps reflections fixed on a camera orbit.
vec4 throughCloud(sampler2D field,vec3 r,vec3 sun,vec3 wind,int hour,float mip,float change){
 float up=max(.0,r.z);
 vec3 t=normalize(r+wind*min(.89,up)*.86);
 vec2 uv=vec2(.159154943*atan(t.x,t.y+1.e-7),.63661977*asin(clamp(t.z,.0,.999999)));
 vec3 v=textureLod(field,uv,mip).rgb;
 float clear=v.r*v.r, forward=v.g*v.g, ambient=v.b;
 vec3 high,low,bank,rim,direct;
 if(hour==0){
  high=vec3(.039,.084,.127);low=vec3(.121,.194,.241);bank=vec3(.137,.196,.241);
  rim=vec3(.637,.816,.921);direct=.533*vec3(.847,.947,1.016);
 }else if(hour==1){
  high=vec3(.085,.111,.189);low=vec3(.564,.312,.211);bank=vec3(.262,.166,.159);
  rim=vec3(1.14,.574,.279);direct=1.01*vec3(1.,.664,.339);
 }else if(hour==2){
  high=vec3(.011,.023,.086);low=vec3(.056,.084,.173);bank=vec3(.039,.064,.124);
  rim=vec3(.179,.158,.227);direct=.28*vec3(.371,.244,.22);
 }else{
  high=vec3(.0043,.009,.018);low=vec3(.036,.065,.096);bank=vec3(.047,.072,.109);
  rim=vec3(.181,.244,.317);direct=.207*vec3(.548,.786,.978);
 }
 vec3 fill=normalize(vec3(-sun.xy,.47));
 float haze=exp(-up*(hour==1?5.73:3.36));
 float c=clamp(dot(r,sun),.0,1.);
 float s=clamp(dot(r,fill),.0,1.);
 float softness=(.28+.7*smoothstep(.12,.56,clear+forward))*(.586+.32*up);
 float corona=.159*pow(c,6.)+.522*pow(c,39.)+.713*pow(c,179.);
 if(hour==3)corona=(corona+.133*pow(c,7.)+.56*pow(c,34.)+.83*pow(c,137.))*(1.-.491*change);
 float secondary=.34*pow(s,15.)+.39*pow(s,57.);
 vec3 silver=rim*(forward*(.49+1.19*pow(c,12.)))+bank*(ambient*1.44+.079*(1.-clear));
 vec3 base=mix(high,low,haze)*(.945*clear)+mix(bank*1.091,silver,.704+.296*smoothstep(.011,.132,up));
 base+=direct*(corona*(.18+.47*softness+.57*clear));
 base+=bank*(secondary*(.79+.283*clear));
 return vec4(base,clamp(.41+.79*clear+.38*ambient,.0,1.));
}
