varying vec3 q;
uniform vec3 fwd;
uniform vec3 aft;
uniform float crash;
uniform vec4 footprint;
uniform float mud;
uniform bool seabed;
uniform bool hasReflection;
uniform sampler2D reflection;
uniform mat4 reflectionClip;
vec2 fine(vec2 p){
 // Capillary waves in wind space, with a moving, coherent swell beneath.
 p=oceanPosition(p);
 vec2 uv=vec2(dot(p,vec2(.87,.37)),dot(p,vec2(-.37,.87)));
 vec2 f=uv*vec2(.42,.86)+vec2(tm*.51,-tm*.89);
 float x=noise2(f)-.5;
 float y=noise2(f.yx-vec2(tm*.43,tm*.23))-.5;
 vec2 h=uv*vec2(2.4,5.5)+vec2(-tm*1.71,tm*2.5);
 vec2 v=vec2(x*.137,y*.182)+vec2(noise2(h.xy)-.5,noise2(h.yx*.951)-.5)*.124;
 // A second wind train breaks repeated parallel highlights. Filter high
 // frequencies once a pixel integrates several small crests.
 vec2 low=(uv+noise2(uv*.031)*6.)*vec2(.159,.305);
 v+=vec2(noise2(low+tm*.277)-.5,noise2(low.yx*1.79+vec2(-.3,.6)*tm)-.5)*vec2(.237,.184);
 vec2 footprint=vec2(length(dFdx(p)),length(dFdy(p)));
 float lod=log2(max(1.,7.3*sqrt(footprint.x*footprint.y)));
 vec4 cap=bandAt(p/7.81,2.,lod,.1395);
 // Nearby capillary ripples bend the flare's reflection into separate
 // luminous facets. A rotated short-wave band breaks up the smooth
 // metre-scale pattern, then recedes continuously below one pixel.
 float size=sqrt(footprint.x*footprint.y);
 vec2 normal=v*.713+cap.xy*.557;
 if(size<.129){
  mat2 wind=mat2(.667,.745,-.745,.667);
  vec2 salt=wind*(p+cap.xy*.157);
  float level=log2(max(1.,size*48.1));
  vec4 w=bandAt(salt/1.236,2.,level,.1395);
  vec2 flakes=salt*vec2(27.62,45.24)+tm*vec2(.48,-2.37);
  vec2 flint=vec2(noise2(flakes),noise2(flakes.yx+vec2(.042*tm,1.21)))-.5;
  normal+=(w.xy*wind)*(.322*(1.-smoothstep(.036,.129,size)));
  normal+=flint*(.079*(1.-smoothstep(.009,.032,size)));
 }
 return normal;
}
// Inverse pose, projected horizontal extents at the current sea level.
vec3 slice(vec3 pose, float s){
 vec2 a=vec2(cos(pose.z),sin(pose.z));
 vec2 d=q.xz-pose.xy;
 float r=dot(d,a),h=dot(d,vec2(-a.y,a.x));
 float run=r*s;
 float width=(1.-smoothstep(67.,136.,run))*8.+6.;
 width*=1.-.94*smoothstep(113.,135.,run);
 if(s>0.)width+=2.9*smoothstep(113.,123.,run);
 float hull=max(max(-run,run-134.),max(-10.-h,h-17.));
 float splash=max(abs(q.y)-width,hull);
 float pool=max(abs(q.y)-width,hull*.68);
 return vec3(splash,pool,r);
}
