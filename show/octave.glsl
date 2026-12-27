uniform highp sampler2DArray bands;
uniform float tween;
vec4 bandAt(vec2 p, float layer, float mip, float peak) {
 vec2 q=p+vec2(.5/64.);
 vec4 a=textureLod(bands,vec3(q,layer),mip);
 vec4 b=textureLod(bands,vec3(q,layer+3.),mip);
 return (mix(a,b,tween)-128./255.)*(255./127.)*vec4(vec2(1./2.05),peak,1./1.51);
}
