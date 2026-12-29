uniform highp sampler2D beamTable;
uniform vec3 fwd;
float measuredBeam(vec2 xz) {
 vec2 uv=clamp((xz+vec2(129.,10.))*4.,vec2(0.),vec2(383.999,55.999));
 ivec2 cell=ivec2(uv);
 vec2 f=fract(uv);
 float lo=mix(texelFetch(beamTable,cell,0).x,texelFetch(beamTable,cell+ivec2(1,0),0).x,f.x);
 float hi=mix(texelFetch(beamTable,cell+ivec2(0,1),0).x,texelFetch(beamTable,cell+ivec2(1,1),0).x,f.x);
 return mix(lo,hi,f.y);
}
vec3 bearOnShell(vec3 world) {
 if(bearingLoad.x< -138. || world.z< -14. || world.z>9. || world.y>20.)return world;
 // Inverse YXZ hull transform, with pitch and heel during the scrape.
 float ca=cos(fwd.z),sa=sin(fwd.z),cb=cos(bearingLoad.z),sb=sin(bearingLoad.z);
 vec2 q=world.xz-fwd.xy;
 float h=q.y*ca-q.x*sa;
 vec3 p=vec3(dot(q,vec2(ca,sa)),world.y*cb+h*sb,h*cb-world.y*sb);
 if(p.x< -129.||p.x> -33.||p.z< -10.||p.z>4.)return world;
 float b=measuredBeam(p.xz);
 float shell=b-depression(vec3(p.x,b,p.z));
 float span=1.-smoothstep(2.4,5.7,abs(p.x-bearingLoad.x+1.65));
 float age=span*bearingLoad.y*smoothstep(-8.6,-7.7,p.z)*(1.-smoothstep(2.25,3.1,p.z));
 float press=age*(1.-smoothstep(1.23,3.43,p.y-shell));
 float margin=smoothstep(-129.,-127.5,p.x)*(1.-smoothstep(-34.6,-33.,p.x));
 margin*=smoothstep(-10.,-9.,p.z)*(1.-smoothstep(3.,4.,p.z));
 float target=mix(max(p.y,shell+.008),shell-.0015,press);
 return world+vec3(-sa*sb,cb,ca*sb)*(target-p.y)*margin;
}
