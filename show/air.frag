in vec2 uv;
out vec4 frag;
uniform mat4 ivp;
uniform bool wet;
float fibreHash(vec2 p){
 vec3 t=fract(p.xyx*vec3(.1031,.1030,.0973));
 t+=dot(t,t.yzx+33.33);
 return fract((t.x+t.y)*t.z);
}
float feather(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u*=u*(3.-2.*u);
 return mix(mix(fibreHash(i),fibreHash(i+vec2(1.,0.)),u.x),
            mix(fibreHash(i+vec2(0.,1.)),fibreHash(i+1.),u.x),u.y);
}
float cirrus(vec3 d){
 vec2 p=vec2(d.x+2.19*d.y-.148*d.z,d.z+.218*d.x-.201*d.y)+skyDrift.xy*.04;
 p*=vec2(2.814,5.12);
 float bend=.59*feather(p*vec2(1.09,2.61))+.41*feather(p*vec2(2.21,4.7));
 vec2 q=p*vec2(1.982,2.881)+bend*vec2(1.1,1.71);
 mat2 M=mat2(1.871,1.019,-1.019,1.871);
 float a=.52*feather(q);q=M*q+vec2(11.,.23);
 a+=.272*feather(q);q=M*q+vec2(1.4,3.31);
 a+=.149*feather(q);q=M*q+vec2(.714,9.42);
 return a+.059*feather(q)-.47;
}
void main(){
 vec4 a=ivp*vec4(uv*2.-1.,.81,1.);
 vec3 d=normalize(a.xyz/a.w-eye);
 vec3 L=mix(vec3(.012,.024,.049),vec3(.33,.46,.563),smoothstep(-.9,.54,d.z));
 if(wet){
  L=vault(d,.31);
  float alignSun=clamp(dot(keyLight,d),0.,1.);
  float cloud=exp(-max(.0,d.z)*11.);
  float thin=cirrus(d);
  float rays=feather(vec2((dot(d.xy,vec2(-keyLight.y,keyLight.x))-.341*d.z)*84.+.079*skyDrift.x,d.z*3.18));
  L*=1.+(.296+.33*alignSun)*thin;
  vec3 steam=mix(mix(skyIrradiance*.52,L,.48),L,smoothstep(.01,.135,d.z));
  L=mix(L,steam,cloud*(.55+.32*thin));
  float disc=smoothstep(.999934,.999993,alignSun);
  if(!onDeck)L=throughWindow(L,d);
  else if(weather<2)L+=keyPower*(21.64*disc+1.32*pow(alignSun,6103.)+.47*pow(alignSun,890.)+.114*pow(alignSun,11.)*(rays-.41)*cloud*max(.0,.8*thin+.47));
  if(onDeck){
   float boundary=exp(-max(.0,d.z)*(weather==1?10.81:16.1));
   L=mix(L,bankColour(d),boundary);
  }else if(d.z<.009)L=skyline(d,L);
 }
 frag=vec4(display(L),1.);
}
