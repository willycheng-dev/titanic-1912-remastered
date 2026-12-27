varying vec3 tint;
varying float cover,seed,age,kind;
float per(vec2 p){
 vec3 x=fract(p.xyx*vec3(.1031,.1030,.0973));
 x+=dot(x,x.yzx+33.33);
 return fract((x.x+x.y)*x.z);
}
float cell(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(per(i),per(i+vec2(1.,0.)),u.x),mix(per(i+vec2(0.,1.)),per(i+1.),u.x),u.y);
}
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float r=dot(p,p);
 if(r>=1.)discard;
 float mask=(1.-r)*(1.-r);
 if(kind>.5){
  vec2 axis=vec2(.71,.53)*age;
  float large=cell(p*2.92+seed+axis);
  float fine=cell((p+large*.39)*6.31+seed*7.19-axis);
  float v=smoothstep(.16,.87,.64*large+.36*fine);
  mask*=(.19+1.53*v*v);
 } else {
  float bright=1.-smoothstep(.0,.41,dot(p+vec2(.16,.23),p+vec2(.16,.23)));
  mask=.61*mask+.41*(1.-smoothstep(.23,.86,r))+.47*bright;
 }
 gl_FragColor=vec4(tint,min(.91,mask*cover));
}
