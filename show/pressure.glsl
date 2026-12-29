// Local metres, x aft of midships. The hull, seams, refraction, key
// shadow and ice all evaluate this same advancing pressure front.
uniform vec3 bearingLoad; // body x, contact weight, roll
float depression(vec3 p) {
 if(p.x< -127. || p.x> -36. || p.z< -9.35 || p.z>3.9 || p.y<.12)return 0.;
 float x=p.x,z=p.z;
 float start=smoothstep(-127.,-121.,x)*(1.-smoothstep(-42.,-36.,x));
 float on=smoothstep(0.,5.,bearingLoad.x-x+1.5);
 float low=(z+5.2+1.1*sin(x*.11))/1.9;
 float high=(z-1.1-.7*sin(x*.16))/1.15;
 float shield=smoothstep(-127.,-120.,x)*(1.-smoothstep(-84.,-72.,x));
 float buckle=.74+.26*cos(2.3271*x+1.3*sin(.73*x+.2*z))*cos(2.0944*(z-.25));
 float w=exp(-low*low)+.62*shield*exp(-high*high);
 float ends=smoothstep(-9.35,-8.38,z)*(1.-smoothstep(2.81,3.9,z));
 return min(.49*p.y,1.03*on*start*ends*w*buckle*(.87+.13*sin(.64*x+.55*z)));
}
vec3 collapsePlate(vec3 p) {
 p.y-=depression(p);
 return p;
}
