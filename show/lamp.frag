in vec2 uv;
flat in vec4 tint;
flat in float practical;
uniform float exposure;
uniform bool sceneLinear;
out vec4 frag;
void main(){
 float x=dot(uv,uv);
 if(x>1.)discard;
 float fall=1.-smoothstep(.48,1.,x);
 vec3 light=tint.rgb*exposure*mix(1.-.24*x,exp(-4.9*x),practical);
 if(!sceneLinear)light=pow(1.-exp(-light),vec3(.45454));
 float weight=tint.a*fall;
 frag=vec4(light*weight,weight);
}
