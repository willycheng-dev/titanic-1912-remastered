layout(location=0)in vec3 vP;
layout(location=10)in float cavity;
layout(location=1)in vec2 oct;
layout(location=2)in vec4 color;
layout(location=3)in vec4 surface;
uniform mat4 vp,objectSpace;
out vec3 p;
out vec3 normal;
out vec4 pigment;
out vec2 blade,meridian;
flat out vec4 mtl;
void main(){
 pigment=color;
 if(peened){
  mat3 S=spinning();
  normal=S*tip;p=stud(S,vP);pigment.w*=cavity;
 }else{
  normal=mat3(objectSpace)*deckRotate(unOct(oct));
  p=(objectSpace*vec4(deckPosition(vP),1.)).xyz;
 }
 blade=surface.yz/255.;meridian=vec2(0.);
 // Tea sample coordinates relative to the moving yaw and sheer of each
 // instanced cup. Interpolate this short vector to avoid cancellation.
 if(surface.w==195.)blade=(mat3(objectSpace)*deckRotate(vec3(vP.x-97.93,vP.y,0.))).xy;
 if((surface.x==33.&&surface.w>=231.&&surface.w<=232.)||
    (surface.x==48.&&surface.w>=234.&&surface.w<=236.))
 {
  meridian=(mat3(objectSpace)*deckRotate(vec3(vP.x-97.93,vP.y,0.))).xy*1000.;
  blade=vec2(length(meridian),(vP.z-15.488673)*1000.);
 }
 mtl=surface*vec4(1.,1./255.,1./255.,1.);
 // Packed damask. 46 is kVelvet. Decode per vertex before interpolation.
 if(surface.x==46. && surface.w>=128. && surface.w<192.){
  int bits=int(surface.w);
  blade=.001*(surface.yz*8.+vec2((bits>>3)&7,bits&7)-1024.);
  mtl.yzw=vec3(.734,0.,216.);
 }
 gl_Position=vp*vec4(p,1.);
}
