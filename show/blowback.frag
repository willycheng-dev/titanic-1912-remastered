varying vec2 uv0;
varying vec4 phase;
varying vec3 glow;
float cells(vec2 x){
 vec3 p=fract(vec3(x.xyx)*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float cloud(vec2 uv){
 vec2 k=floor(uv),r=fract(uv);
 r=r*r*(3.-2.*r);
 return mix(mix(cells(k),cells(k+vec2(1,0)),r.x),
     mix(cells(k+vec2(0,1)),cells(k+1.),r.x),r.y);
}
void main(){
 float r=dot(uv0,uv0);
 if(r>=1.)discard;
 float fall=1.-r;
 float a=phase.x;
 if(phase.y<1.5){
  vec2 drift=uv0*3.274+phase.z+vec2(.483*phase.w,.72*phase.w);
  float n=cloud(drift);
  n+=.53*cloud(drift*2.17+.64*n);
  n+=.25*cloud(drift*4.3+vec2(n,.13*phase.w));
  float airy=phase.y<.5?.49:.21;
  a*=fall*fall*mix(airy,1.52,smoothstep(.23,1.38,n));
 }else{
  a*=fall*(.83+.37*fall);
 }
 gl_FragColor=vec4(glow,a);
}
