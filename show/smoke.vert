layout(location=0)in vec4 centre;
layout(location=1)in vec4 state;
layout(location=2)in vec2 s;
uniform mat4 vp;
uniform vec3 right,up;
out vec3 line;
flat out vec4 body,parcel;
void main(){
 body=centre;parcel=state;
 float zoom=clamp(state.w/max(state.w-centre.w*1.8,.01),1.,2.2);
 line=centre.xyz+(s.x*right+s.y*up)*centre.w*zoom*1.52;
 gl_Position=vp*vec4(line,1.);
}
