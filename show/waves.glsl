uniform float gust;
// Advect the ocean in hull space. Dispersion from deep water gravity waves in m/s.
float breadth(float x){
 if(x<61.){
  float s=max(0.,x-.231);
  float b=s<10.?.099+s*.315:s<20.?3.25+(s-10.)*.285:s<30.?6.1+(s-20.)*.245:s<40.?8.55+(s-30.)*.2:s<50.?10.55+(s-40.)*.16:12.15+(s-50.)*.11;
  return b*(1.-.169*(1.-smoothstep(0.,66.,s)));
 }
 float a=clamp((x-1.2)/79.,0.,1.);
 float b=clamp((x-190.)/74.,0.,1.);
 return 14.07*(1.-(1.-a)*(1.-a)-b*b*b*b)+.0821*(1.-smoothstep(61.,72.,x));
}
float bell(float t){return exp(-t*t);}
vec3 breaker(vec2 p){
 float x=p.x,y=abs(p.y),off=y-breadth(x);
 float contact=smoothstep(-.323,2.,x)*(1.-smoothstep(248.,271.,x));
 float shoulder=bell((off-.188)/3.416)*contact;
 float bow=(bell((off-.254)/(1.071+.031*abs(x)))+.695*bell((y-.364*x-.789)/(1.082+.036*abs(x))))*exp(-max(0.,x)*.052)*smoothstep(-1.364,.137,x);
 float washant=smoothstep(232.,261.,x)*exp(-max(0.,x-265.)*.0043);
 float stern=washant*bell((y-5.76)/(.058*abs(x-252.)+5.77));
 return vec3(shoulder,bow,stern);
}
vec3 swellAt(vec2 uv,float t,vec2 k,float h,float angle){
 float a=dot(uv,k)-sqrt(9.81*length(k))*t+angle;
 return h*vec3(k*cos(a),sin(a));
}
vec3 chop(vec2 uv,float t){
 vec3 m=swellAt(uv,t,vec2(.116,.089),.566,1.8);
 m+=swellAt(uv,t,vec2(-.174,.211),.301,.54);
 m+=swellAt(uv,t,vec2(.329,.407),.148,.22);
 m+=swellAt(uv,t,vec2(.39,-.321),.125,3.73);
 m+=swellAt(uv,t,vec2(.603,.281),.064,5.23);
 m+=swellAt(uv,t,vec2(-.643,.903),.041,4.13);
 m+=swellAt(uv,t,vec2(.914,.211),.046,3.41);
 m+=swellAt(uv,t,vec2(-.93,-1.172),.023,.66);
 // Short waves ride the long period swell. Compress the crest and
 // carry the derivative through the vertical displacement.
 m+=swellAt(uv,t,vec2(-.045,.051),.435,1.87);
 m+=swellAt(uv,t,vec2(.061,.026),.63,.829);
 m+=swellAt(uv,t,vec2(-.065,-.129),.223,2.18);
 float phase=clamp(m.z,-1.55,1.55);
 m.xy*=1.+.284*phase;
 m.z+=.142*phase*phase-.052;
 return m;
}
