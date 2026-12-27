// Thin atmospheric veil. The same optical thickness attenuates both the
// broad sky light and pinpoints in the star catalogue.
float gauzeSeed(vec2 q){
 vec3 p=fract(q.xyx*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float cotton(vec2 p){
 vec2 v=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(gauzeSeed(v),gauzeSeed(v+vec2(1.,0.)),f.x),
            mix(gauzeSeed(v+vec2(0.,1.)),gauzeSeed(v+vec2(1.)),f.x),f.y);
}
vec2 gauze(vec3 dir,float t){
 vec2 p=dir.xy*(1.186/(.113+max(0.,dir.z)))+vec2(.0016,-.00105)*t;
 mat2 turn=mat2(1.613,1.324,-1.324,1.613);
 float a=cotton(p);p=turn*p+vec2(.113,17.);
 float b=cotton(p);p=turn*p+vec2(18.2,3.14);
 float c=cotton(p);p=turn*p+vec2(2.7,1.21);
 float d=cotton(p);p=turn*p;
 float e=cotton(p);
 float cloud=.434*a+.249*b+.172*c+.097*d+.048*e;
 float gauze=smoothstep(.442,.796,cloud)*(.952-.808*smoothstep(.01,.31,dir.z));
 return vec2(gauze,.52*c+.31*d+.17*e);
}
