uniform float tm,lens;
attribute vec4 launchPoint,initialFlow,grit;
varying vec2 uv0;
varying vec4 phase;
varying vec3 glow;

void main(){
 float dt=tm+17.-launchPoint.w;
 gl_Position=vec4(-2.,0.,0.,1.);
 if(dt<=0.||dt>=3.14||grit.z<=.006)return;
 bool fog=initialFlow.w<.5;
 bool loose=initialFlow.w<1.5;
 float drag=fog?1.71:loose?.46:.112;
 float damp=exp(-dt*drag);
 float tau=(1.-damp)/drag;
 float g=fog?1.39:4.905;
 vec3 p=launchPoint.xyz;
 p.x+=11.2*dt+(initialFlow.x-11.2)*tau;
 p.y+=initialFlow.y*tau+(fog?.29:.09)*dt*sin(4.*dt+grit.y*6.283);
 p.z+=initialFlow.z*tau-g*dt*dt;
 if(p.z<-.12)return;
 vec4 eye=viewMatrix*vec4(p,1.);
 float d=-eye.z;
 if(d<.24||d>425.)return;
 float fade=smoothstep(-.12,.44,p.z)*smoothstep(.014,.109,dt)*
     (1.-smoothstep(1.43,3.14,dt))*(1.-smoothstep(314.,425.,d));
 float a=grit.y*6.283+dt*(grit.w-.5);
 vec2 axis=vec2(cos(a),sin(a));
 float radius=grit.x*(fog?.48+1.24*dt:loose?.69+.45*dt:1.);
 float span=radius;
 float opacity=fog?.132:loose?.277:.83;
 if(fog||loose){
  span*=fog?1.21:1.32;
  fade*=1.-smoothstep(fog?.13:.065,fog?.37:.147,radius/d);
 }else{
  vec3 velocity=vec3(11.2+(initialFlow.x-11.2)*damp,initialFlow.y*damp,initialFlow.z*damp-2.*g*dt);
  vec2 track=(mat3(viewMatrix)*velocity).xy;
  float speed=length(track);
  if(speed>.001)axis=track/speed;
  span+=min(.062,speed*.00521);
 }
 float pixel=d/lens;
 float w=max(radius,pixel*.821);
 float r=max(span,pixel*.93);
 float alpha=(radius*span)/(w*r)*grit.z*fade*opacity;
 if(alpha<.0027)return;
 uv0=position.xy;
 eye.xy+=axis*(uv0.y*r)+vec2(axis.y,-axis.x)*(uv0.x*w);
 gl_Position=projectionMatrix*eye;
 float sky=.298+.921*clamp(.258*p.z+.74*grit.w,0.,1.);
 float white=grit.w>.81&&!loose?1.34:.0;
 glow=vec3(.52,.812,1.061)*(sky+white)*(.94+.072*initialFlow.w);
 glow+=vec3(.36,.176,.081)*clamp(3.18-.83*p.y+.13*(p.x+132.),0.,1.);
 phase=vec4(alpha,initialFlow.w,382.*grit.y+7.7*grit.w,dt);
}
