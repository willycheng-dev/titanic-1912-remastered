varying vec2 streak;
varying float weight,colour,rnd;
uniform int type;
uniform vec3 primary;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 if(dot(streak,streak)>.000001){
  float along=clamp(dot(p,streak)/max(.00001,dot(streak,streak)),-1.,1.);
  p=(p-along*streak)/(1.-length(streak));
 }
 float r=dot(p,p);if(r>1.)discard;
 float mask=(1.-r)*(1.-r);
 if(type==0){
  float pearl=1.-smoothstep(.001,.33,dot(p-vec2(.24,-.23),p-vec2(.24,-.23)));
  mask=.57*mask+.36*(1.-smoothstep(.41,.81,r))*smoothstep(.01,.31,r)+.62*pearl;
 }
 if(type>1){
  float fog=noise2(p*2.3+8.*rnd)+.62*noise2(p*4.3+colour*31.);
  mask*=smoothstep(.11,1.27,fog);
 }
 vec3 tint=primary*(.59+colour*.78);
 if(type==7){
  if(colour<.48)tint+=vec3(.37,.11,.029)*copper()+vec3(.37,.53,.73)*fault.w;
 }
 gl_FragColor=vec4(tint,mask*weight);
}
