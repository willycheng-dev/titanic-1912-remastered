uniform vec3 polar;
uniform vec2 sectionPlane;
uniform float lens,tm,waterEye;
attribute vec3 visual;
varying vec3 flux;
varying float scale;
void main(){
 // Sidereal rotation around the real celestial pole for short real-time
 // exposures. Place the catalogue epoch at the start of the fracture.
 float theta=(29.-tm)*.000072921158;
 vec3 R=normalize(position+cross(polar,position)*theta);
 vec3 eye=mat3(viewMatrix)*R;
 vec4 clip=projectionMatrix*vec4(eye,1.);
 float alt=R.z;
 flux=vec3(0.);
 scale=1.;
 gl_PointSize=1.;
 gl_Position=vec4(2.,2.,2.,1.);
 if(eye.z>=0.||alt<.0001||abs(clip.x)>clip.w*1.01||abs(clip.y)>clip.w*1.01)return;
 gl_Position=vec4(clip.xy,.99992*clip.w,clip.w);
 // Extinction through the lower atmosphere. Photographic shoulder retains
 // colour in Arcturus and Vega. A planet shows much less scintillation.
 float air=1./max(.06,alt+.028);
 float mag=visual.x+.211*(air-1.);
 float vis=exp2(-.851*(mag-1.));
 float height=alt/(-eye.z)*sectionPlane.x+cameraPosition.z;
 float sky=mix(1.-waterEye,smoothstep(.46,1.32,height),sectionPlane.y);
 if(vis<.00025||sky<.001)return;
 float f=clamp(lens/1205.,.266,2.01);
 float diameter=clamp(5.87*f+1.7+.46*max(.0,2.75-mag),3.,18.);
 float intensity=clamp((.862+.134*f)*vis/(1.+.131*vis),.0,6.);
 scale=4./(.83+.12*f+.021*min(4.,max(0.,2.-mag)));
 float w=visual.y+.079*min(2.,(air-1.)*.13);
 vec3 tint=mix(vec3(.675,.789,1.2),vec3(1.,.978,.892),smoothstep(-.235,.594,w));
 tint=mix(tint,vec3(1.274,.702,.427),smoothstep(.62,1.86,w));
 float flutter=visual.z<0.?1.:1.+(.042+.097*min(1.,air*.26))*sin(visual.z*191.2+tm*(2.46+4.65*visual.z));
 float veil=gauze(R,tm).x;
 gl_PointSize=diameter;
 flux=tint*intensity*sky*flutter*(1.-.892*veil)*smoothstep(.007,.046,alt);
}
