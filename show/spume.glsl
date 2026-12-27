// The coarse low mist moves with the air rather than the projected grid.
// Distances and layer heights are metres, as in the offline sea camera.
float cloudCell(vec2 p){
 vec2 a=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec4 x=a.x+vec4(.0,1.,.0,1.);
 vec4 y=a.y+vec4(.0,.0,1.,1.);
 vec4 v=fract(x*.1031+y*.13787);
 vec4 u=fract(y*.0973+x*.0673);
 v=fract((v+u)*(24.73+117.31*v+48.84*u));
 return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
vec3 bankColour(vec3 d){
 float l=sat(dot(d,keyLight));
 float back=sat(dot(d,edgeLight));
 vec3 tint=weather==0?vec3(.121,.194,.241):weather==1?vec3(.491,.302,.218):vec3(.096,.108,.173);
 return tint*(.812+.18*back+.301*l)+keyPower*(.358*pow(l,21.)+.577*pow(l,93.));
}
// Analytic integral of exp(-height / scale) on [eye, point].
// Taking the divided difference from the lower endpoint avoids overflow
// when the orbit rises up through several optical scale heights.
float verticalMean(float base,float delta,float invH){
 float a=delta*invH;
 return exp(-base*invH)*(a<.006?1.-.5*a:(1.-exp(-a))/max(.00001,a));
}
vec3 seaAir(vec3 L,vec3 d,float dist,vec3 p){
 float lo=max(.0,min(eye.z,p.z)),delta=max(eye.z,p.z)-lo;
 float layer=verticalMean(lo,delta,.0436);
 float spume=verticalMean(lo,delta,.317);
 float optical=.451+.37*verticalMean(lo,delta,.013)+.668*layer+.994*spume;
 vec2 advect=vec2(-1.483,1.83)*tick;
 vec2 x=mix(p.xy,eye.xy,.318)+advect;
 vec2 y=mix(p.xy,eye.xy,.684)+advect;
 float rain=.713*cloudCell(x*vec2(.0087,.0241))+.287*cloudCell(y*vec2(.0249,.0431));
 float depth=weather==0?.000613:weather==1?.000596:.000704;
 float alpha=1.-exp(-dist*depth*optical*(.733+.652*rain)*smoothstep(.0,28.,dist));
 float low=smoothstep(66.,558.,dist);
 float facing=sat(dot(keyLight,d));
 vec3 haze=bankColour(d)*(.078+.922*low);
 haze+=keyPower*(.944*pow(facing,66.)+.081*pow(facing,11.))*layer*(1.-low);
 haze*=mix(.714+.466*rain,1.,smoothstep(122.,847.,dist));
 return mix(L,haze,alpha);
}
