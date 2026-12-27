layout(location=0) in vec3 anchor;
layout(location=1) in vec3 major;
layout(location=2) in vec3 minor;
layout(location=3) in float kind;
uniform vec3 eye;
uniform vec2 size;
uniform mat4 vp;
uniform float focal,dimmer;
out vec2 uv;
flat out vec4 tint;
flat out float practical;
void main(){
 vec3 v=normalize(eye-anchor);
 vec3 n=normalize(cross(minor,major))*sign(anchor.y);
 bool pane=kind<.5;
 practical=float(!pane);
 float alignment=pane?dot(v,n):kind<1.5?.17-v.x:kind<2.5?-v.y:kind<3.5?v.y:v.x;
 float s=fract(52.9829189*fract(dot(floor(anchor.xz*vec2(1.672,2.412)),vec2(.06711056,.00583715))));
 vec3 p=anchor+(pane?.046*n:.197*v);
 vec4 q=vp*vec4(p,1.);
 if(q.w<.44||alignment<.005||(pane&&s<.139)){
  gl_Position=vec4(-2.,-2.,-.4,1.);
  tint=vec4(.0);uv=vec2(0.);return;
 }
 uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 float f=focal/q.w;
 float x=length(major)*f;
 float y=length(minor)*f;
 float area=x*y*(pane?max(.048,alignment):1.);
 float waist=sqrt(area+(pane?.484:1.43));
 float farField=1.-smoothstep(.0,1.52,min(x,y));
 // Project both aperture axes in clip space near the observer.
 vec3 b=major*uv.x+minor*uv.y;
 vec4 jump=vp*vec4(b,.0);
 vec2 exact=.5*size*(jump.xy-q.xy*(jump.w/q.w))/q.w;
 vec2 footprint=pane?mix(exact,uv*waist,farField):uv*waist;
 gl_Position=q;
 gl_Position.xy+=2.*footprint*q.w/size;
 if(pane)gl_Position.z+=jump.z*(1.-farField)-jump.w*(1.-farField);
 float covered=clamp(area/(waist*waist),.0,1.);
 float factor=(pane?1.118:3.147)*smoothstep(.002,.23,alignment)*exp(-.00076*q.w);
 vec3 gas=mix(vec3(1.,.41,.122),vec3(1.,.716,.337),s);
 vec3 lamp=kind<1.5?vec3(1.,.926,.812):kind<2.5?vec3(1.,.023,.008):kind<3.5?vec3(.078,1.,.352):vec3(1.,.829,.582);
 vec3 power=pane?(1.41+3.29*s)*gas*dimmer:lamp*(4.31+19.1*dimmer);
 tint=vec4(power,clamp(covered*factor,.0,1.));
}
