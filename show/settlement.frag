varying float age,grain,weight,phase;
varying vec3 tint;
float hashDust(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1021,.1053,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float clay(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hashDust(i),hashDust(i+vec2(1.,0.)),u.x),mix(hashDust(i+vec2(0.,1.)),hashDust(i+1.),u.x),u.y);
}
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float rr=dot(p,p);
 if(rr>=1.)discard;
 float cover=(1.-rr)*(1.-rr);
 float curdle=1.;
 if(grain<.5){
  vec2 turn=age*vec2(.17,.31);
  float coarse=clay(p*2.57+turn+phase*4.);
  float fine=clay((p+coarse*.35)*7.45-turn+phase);
  curdle=.36+1.34*smoothstep(.21,.91,.53*coarse+.47*fine);
 }
 gl_FragColor=vec4(tint*(.41+.59*curdle),min(.85,cover*weight*curdle));
}
