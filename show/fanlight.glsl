// Cross sections shared by surface illumination and volume integration.
// Compare with cut/fanlight.inc. Use ship metres throughout.
uniform bool fanlight;
const vec3 fanAxis=vec3(.678,.359,1.);
const vec3 sillAxis=vec3(.267,1.,.223);
float fd2(float k){return k*k;}
float ellipseLight(vec3 p){
 if(p.z>21.512||p.z<14.9||p.x<93.82||p.x>102.5||abs(p.y)>4.3)return 0.;
 const vec3 origin=vec3(97.456,0.,21.424673);
 float t=origin.z-p.z;
 const vec3 inv=vec3(.351962,.28149,.6557377);
 vec3 q=(p+fanAxis*t-origin)*inv;
 float square=dot(q,q);
 if(square>1.25)return 0.;
 vec3 u=fanAxis*inv;
 float k=dot(u,u),b=dot(u,q);
 vec2 cap=q.xy+u.xy*((sqrt(max(0.,b*b-k*(square-1.)))-b)/k);
 float blur=clamp(.038+.0121*t,.024,.113);
 float rr=dot(cap,cap),r=sqrt(rr);
 float gate=1.-smoothstep(1.-blur,1.+blur,square);
 float sector=(cap.x*cap.x-cap.y*cap.y)/max(.000001,rr);
 for(int i=0;i<3;i++)sector=2.*sector*sector-1.;
 float rib=exp(-min(9.,(.5-.5*sector)*rr/(6.14*blur*blur)));
 float vent=fract((p.y+fanAxis.y*(t+2.099)+4.047)/.8094+.5)-.5;
 float sky=1.-.461*exp(-fd2(.8094*vent/(1.902*blur)));
 float metal=1.-.41*exp(-fd2((r-.663)/blur))-.39*exp(-fd2((r-.446)/blur));
 return gate*(1.-.564*rib)*sky*metal*smoothstep(.008,.188,r)*(1.-smoothstep(21.08,21.51,p.z));
}
float sideLight(vec3 p){
 float d=13.673-p.y;
 if(d<-.012||d>10.8||p.z<15.||p.z>17.836)return 0.;
 float x=p.x+sillAxis.x*d;
 float m=abs(fract((x-97.8705)/1.35981+.5)-.5)*1.35981;
 float h=p.z+sillAxis.z*d-17.07367-3.1*(fd2(1.-x/130.)-fd2(1.-97.93/130.));
 float e=.038+.0441*d;
 float port=(1.-smoothstep(.398-e,.398+e,m))*(1.-smoothstep(.528-e,.528+e,abs(h)));
 return (.942*port+.058)*smoothstep(85.42,86.32,p.x)*(1.-smoothstep(118.2,119.25,p.x))*(1.-smoothstep(7.7,10.8,d));
}
