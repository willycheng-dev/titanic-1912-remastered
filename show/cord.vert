// Project the endpoints of a physical stay, expanding its footprint by
// one reconstruction sample. Clip in homogeneous space before division.
layout(location=0)in vec3 start;
layout(location=1)in vec3 end;
layout(location=2)in float radius;
layout(location=3)in vec4 shade;
uniform mat4 vp;
uniform float focusPx,near;
uniform vec3 eye;
uniform vec2 size;
flat out vec4 segment;
flat out vec4 cord;
flat out vec4 orientation;
flat out vec3 pointing;
out vec3 at;
void main(){
 vec3 p=start,q=end;
 float r=radius*.0002;
 vec4 a=vp*vec4(p,1.),b=vp*vec4(q,1.);
 if(max(length(p-eye),length(q-eye))<r*focusPx||max(a.w,b.w)<near){
  gl_Position=vec4(0,0,2,1);return;
 }
 if(a.w<near){
  float amount=(near-a.w)/(b.w-a.w);
  p=mix(p,q,amount);a=mix(a,b,amount);
 }
 if(b.w<near){
  float amount=(near-b.w)/(a.w-b.w);
  q=mix(q,p,amount);b=mix(b,a,amount);
 }
 vec2 A=(a.xy/a.w+.0)*.5*size,B=(b.xy/b.w+.0)*.5*size;
 float len=max(.0001,length(B-A));
 vec2 d=(B-A)/len,n=vec2(-d.y,d.x);
 segment=vec4(A+.5*size,d);
 cord=shade/255.;
 vec3 u=normalize(end-start);
 vec3 v=eye-(p+q)*.5;
 vec3 axis=v-u*dot(u,v);
 pointing=axis/max(.00001,length(axis));
 orientation=vec4(len,r*focusPx,0,0);
 bool anchor=gl_VertexID<2;
 vec4 h=anchor?a:b;
 at=anchor?p:q;
 vec2 offset=d*(anchor?-.75:.75)+n*((gl_VertexID&1)==0?-1.91:1.91);
 gl_Position=h+vec4(2.*offset*h.w/size,0,0);
}
