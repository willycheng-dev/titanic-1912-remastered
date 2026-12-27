uniform highp sampler2D steamField;
uniform highp sampler2D linearZ;
uniform vec3 limits;
// The visible colour comes from two incident spectra. Keep transmittance
// separate so a dark foreground object can still silhouette the plume.
vec3 exchange(vec3 base,vec2 at){
 if(limits.z<.5)return base;
 vec4 bean=texture(steamField,at);
 if(bean.x<.001)return base;
 #ifndef EXTRACT
 float z=texture(linearZ,at).r;
 float surface=limits.x/(1.-z*(1.-limits.x/limits.y));
 float wall=min(.999,log2(1.+surface)*.101);
 if(abs(wall-bean.w)>.00195){
  // Gather only neighbours at this depth, avoiding light leaks along
  // the silhouette of rigging and the remaining stacks.
  ivec2 size=textureSize(steamField,0);
  vec2 uv=vec2(size)*at-.5;
  ivec2 origin=ivec2(floor(uv));
  vec2 f=fract(uv);
  vec3 sum=vec3(.0);
  float weights=.0;
  for(int i=0;i<4;i++){
   ivec2 m=ivec2(i%2,i/2);
   vec2 b=mix(1.-f,f,vec2(m));
   vec4 x=texelFetch(steamField,clamp(origin+m,ivec2(0),size-1),0);
   float span=1.-smoothstep(.003,.012,abs(x.w-wall));
   float w=b.x*b.y*span;
   sum+=x.xyz*w;
   weights+=w;
  }
  if(weights>.006)bean.xyz=sum/weights;
  else if(wall<bean.w)bean.xyz=vec3(.0);
 }
 #endif
 vec3 cold=vec3(.527,.782,1.)*(bean.y/2.54);
 vec3 amber=vec3(1.,.34,.09)*bean.z;
 return base*(1.-bean.x)+cold+amber;
}
