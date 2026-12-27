// Reconstruction of the small fan of current marks at the foot of the
// wreck. Match the high and low frequency ranges in src/fan.hpp, on an
// adaptive mesh. The chart origin and all horizontal lengths are in metres.
float mudElevation(vec2 p){
 float edge=smoothstep(23.,130.,abs(p.y));
 float apron=smoothstep(12.,57.,abs(p.y));
 float plain=noise2(p*vec2(.016,.024));
 float bank=noise2(mat2(.027,-.007,.029,.043)*p);
 float fine=noise2(p*vec2(.076,.11));
 float low=noise2(p*vec2(.125,.051));
 float run=dot(p,vec2(.091,.32))+.77*sin(.12*p.x+3.*bank)+2.7*low+1.36*bank;
 float ridge=square(square(.5+.5*cos(run)));
 float lane=(.16+.38*apron)*(.35+1.13*fine)*(ridge-.24);
 float relief=(.35+1.75*edge)*(plain-.56)+(.5+.74*edge)*(.51*fine+.49*low-.49);
 relief+=apron*(.82+1.95*edge)*(bank-.5)+lane;
 // Keep the tracked keels in contact with the nominal chart depth.
 float along=smoothstep(11.,23.,abs(p.y));
 return clamp(relief,-1.91,2.02)*mix(.061,1.,along);
}
varying vec3 q;
void main(){
 q=(modelMatrix*vec4(position,1.)).xyz;
 q.z+=mudElevation(q.xy);
 gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}
