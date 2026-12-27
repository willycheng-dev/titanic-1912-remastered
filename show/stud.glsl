// The same spun profile in both colour and actor-scale depth passes.
// The other scene VAOs send their normal vertex attributes through unchanged.
uniform bool peened;
layout(location=6)in vec3 anchor;
layout(location=7)in vec2 axis;
layout(location=8)in float radius;
layout(location=9)in vec3 tip;
uniform vec3 rivetEye;
vec3 unOct(vec2 code){
 vec3 n=vec3(code,1.-abs(code.x)-abs(code.y));
 n.xy+=mix(vec2(1.),vec2(-1.),step(vec2(0.),n.xy))*clamp(-n.z,0.,1.);
 return normalize(n);
}
mat3 spinning(){
 vec3 n=unOct(axis);
 vec3 across=normalize(cross(vec3(0.,0.,1.),n));
 return mat3(across,cross(n,across),n);
}
vec3 stud(mat3 S,vec3 x){
 float scale=1.-smoothstep(10.,18.,distance(anchor,rivetEye));
 return anchor+S*(x*vec3(1.,1.,scale)*radius*(1./151.)-vec3(0.,0.,.003*(1.-scale)));
}

// Fixed furniture uses the same placements in the depth and colour
// passes. Disabled attributes default to (0,0,0,1), hence identity.
layout(location=11)in vec4 deckPlace;
// yaw sine, pitch sine, pitch cosine minus one. All zeros mean flat.
layout(location=12)in vec3 inclinations;
vec3 deckRotate(vec3 p){
 vec2 u=vec2(deckPlace.w*p.x-inclinations.x*p.y,deckPlace.w*p.y+inclinations.x*p.x);
 float c=inclinations.z+1.,s=inclinations.y;
 return vec3(u.x*c+p.z*s,u.y,p.z*c-u.x*s);
}
vec3 deckPosition(vec3 p){return deckPlace.xyz+deckRotate(p);}
