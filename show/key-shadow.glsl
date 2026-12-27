uniform highp sampler2DShadow poolMap;
uniform vec3 keyVector;
uniform bool hasDepth;
uniform mat4 keyClip;
uniform float keyStep;

// Receiver bias along the normal avoids resolving the horizon into
// self-shadowing stripes on shallow-angle planking. 4 bilinear PCF taps.
float shadowAt(vec3 p, vec3 n, float penumbra){
 if(!hasDepth)return 1.;
 float mu=dot(n,keyVector);
 vec3 delta=n*sign(mu)*(.18+.835*(1.-abs(mu)))*326.*keyStep;
 vec3 s=(keyClip*vec4(p+delta,1.)).xyz*.5+.5;
 if(max(abs(s.x-.5),abs(s.y-.5))>.496||abs(s.z-.5)>.5)return 1.;
 s.z-=keyStep*.417;
 float r=keyStep*penumbra;
 vec2 a=vec2(.39,.81)*r,b=vec2(-a.y,a.x);
 float vis=texture(poolMap,s+vec3(a,0.))+texture(poolMap,s-vec3(a,0.));
 vis+=texture(poolMap,s+vec3(b,0.))+texture(poolMap,s-vec3(b,0.));
 return vis*.25;
}
