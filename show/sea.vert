layout(location=0) in vec2 pos;
uniform mat4 vp;
uniform vec3 eye;
uniform float tick;
uniform vec2 centre,spacing;
out vec3 world;
out vec2 slope;
void main(){
 vec2 a=pos*pos,b=a*a,c=b*b;
 vec2 p=centre+pos*(spacing+b*vec2(258.,142.)+c*c*5734.);
 vec2 uv=p-vec2(tick*10.87,0.);
 float dist=distance(eye.xy,p);
 vec3 swell=longSwell(uv,tick,.5).xyz;
 vec3 wake=breaker(p);
 float edge=smoothstep(16.,140.,dist);
 float n=.684+.156*gust+.127*cos(uv.x*1.32-.489*tick)+.083*sin(p.y*1.508+.88*tick);
 float foam=0.;
 if(wake.y>.0031){
  float r=uv.x*1.17+p.y*.583-tick*.491;
  foam=.065*sin(r*4.+tick*2.43)+.032*sin(uv.x*1.93-p.y*5.11-tick*3.951)
       +.018*sin(r*7.4+p.y*10.1+tick*4.881)+.009*cos(uv.x*21.61-p.y*12.53+3.1*tick);
 }
 float v=dot(wake,vec3(.174+.108*cos(p.x*.19),.834*n+foam,.364*n));
 float bowStem=exp(-max(.0,p.x)*.093)*smoothstep(-3.,3.,p.x);
 float heave=smoothstep(.0,13.,abs(p.y)-breadth(p.x));
 float hull=(1.-heave)*smoothstep(-18.,2.,p.x)*(1.-smoothstep(249.,285.,p.x));
 float h=swell.z*(1.-smoothstep(275.,1154.,dist))*(.94-.48*hull)+v*(1.09+bowStem*.23);
 // A denser, steeper train traverses the close-up. At water level
 // fade it under the camera so the near plane cannot enter a crest.
 float factor=smoothstep(.0,5.,dist);
 float trough=1.-smoothstep(6.,29.,eye.z);
 float punch=1.+.32*trough*(1.-hull);
 h*=mix(1.,punch*mix(.23,1.,factor),trough);
 slope=swell.xy*punch;
 world=vec3(p-(.88+.493*trough)*swell.xy*(1.-edge),h);
 gl_Position=vp*vec4(world,1.);
 gl_Position.z=min(gl_Position.w,gl_Position.z);
}
