// Shared night lighting. Metres; Z points out of the water. Scene linear.
uniform float tm;
uniform float take;
uniform float plumb;
uniform float black;
uniform float waterEye;
uniform float underside;
uniform vec2 sectionPlane;
uniform vec3 watch;
uniform vec4 sluice; // ship's longitudinal station, girth, gradient, impact weight
uniform vec3 skyKey;
uniform vec3 hinge;
uniform vec4 distress;
uniform vec4 fault;
float saturate(float x){return clamp(x,0.,1.);}
float square(float x){return x*x;}
// The brief copper afterglow is local to the torn decks.
float copper(){
 return smoothstep(182.016,182.08,take)*(1.-smoothstep(182.16,182.79,take));
}
float dust(vec2 s){
 vec3 x=fract(s.xyx*vec3(.1031,.1030,.0973));
 x+=dot(x,x.yzx+33.33);
 return fract((x.x+x.y)*x.z);
}
float noise2(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(dust(i),dust(i+vec2(1.,0.)),u.x),mix(dust(i+vec2(0.,1.)),dust(i+1.),u.x),u.y);
}
// Analytic height and first derivatives of the long wind swell and
// the front travelling away from the crack. The interface, hull cutoff
// and normals share one clock and one displacement field.
vec3 swell(vec2 p,vec2 k,float A,float w){
 float theta=dot(k,p)+tm*w;
 return A*vec3(k*cos(theta),sin(theta));
}
vec2 oceanPosition(vec2 p){
 // A four-second deceleration leaves the ocean phase continuous at
 // the cut to the sinking. Use the same mapping above and below water.
 float u=clamp(tm+4.,0.,4.);
 p.x-=11.2*(min(tm+17.,13.)+u-u*u*.125);
 return p;
}
// A narrow crest is squeezed upwards at the sliding line of contact.
// The derivative travels with the crest. Every material (including the
// wet edge of the berg) uses this height, not a separate waterline.
vec3 pressureWake(vec2 p){
 vec2 a=p-sluice.xy;
 a.y-=.88+(.125+sluice.z)*a.x;
 if(abs(a.y)>14.||abs(a.x)>52.||p.y<0.)return vec3(0.);
 vec2 b=vec2(.0068,.081);
 float weight=exp(-dot(a*a,b))*sluice.w;
 float rise=exp(-.055*a.x*a.x);
 vec3 fold=swell(a,vec2(1.387,-.981),.331,-4.61)
          +swell(a,vec2(-1.996,-1.82),.163,6.15)
          +swell(a,vec2(3.486,1.12),.103,-7.71);
 float eta=.62+.85*rise+fold.z;
 vec2 grad=fold.xy-2.*b*a*eta-vec2(.0935*rise*a.x,0.);
 grad.x-=(.125+sluice.z)*grad.y;
 return vec3(grad,eta)*weight;
}
vec3 displacement(vec2 p){
 // On the approach we move with the ship. A single world-space swell
 // must drift aft under the bows at the same speed as the floating ice.
 vec2 hullSpace=p;
 p=oceanPosition(p);
 vec3 v=swell(p,vec2(.053,.102),.268,.931)
       +swell(p,vec2(-.178,.156),.169,-1.485)
       +swell(p,vec2(.352,.803),.068,2.83)
       +swell(p,vec2(-.124,.362),.099,1.79)
       +swell(p,vec2(.542,-.16),.067,-2.33)
       +swell(p,vec2(.633,.26),.037,2.43);
 v+=swell(p,vec2(-.087,.073),.237,-1.056)
   +swell(p,vec2(.074,-.061),.23,.95)
   +swell(p,vec2(.396,.45),.069,2.417);
 // Compress the leeward face of the longer waves. The same map is
 // evaluated by the shadow pass, ice lip and overturned hull fragments.
 v.xy*=1.+.346*v.z;
 v.z+=.173*v.z*v.z-.027;
 if(plumb<520.){
  vec4 low=bandAt(p/187.,.0,.0,2.016);
  vec4 chop=bandAt((p+.73*low.xy)/41.5,1.,.0,.801);
  v=.684*v+.584*low.xyz+.427*chop.xyz;
 }
 if(sluice.w>.0001)v+=pressureWake(hullSpace);
 if(tm>29.&&tm<55.){
  float t=tm-29.;
  vec2 offset=(hullSpace-hinge.xy)*vec2(.808,1.);
  float r=max(.003,length(offset));
  vec2 n=vec2(.808,1.)*offset/r;
  float u=r-t*4.39-4.6;
  float envelope=exp(-.009*u*u)*smoothstep(.1,2.89,t)*(1.-smoothstep(6.,26.,t));
  float a=u*.365,d=.051*r;
  float y=cos(a)*.562+cos(d)*.174;
  v+=vec3(n*(-.205*sin(a)-.00887*sin(d)-.018*u*y),y)*envelope;
 }
 return v;
}
float altitude(vec2 p){return displacement(p).z;}
vec2 slope(vec2 p){return displacement(p).xy;}
vec3 horizon(float az){
 return mix(vec3(.008,.021,.050),vec3(.118,.225,.313),pow(saturate(az*.5+.5),3.));
}
float service(vec2 addr,float station){
 // Staggered circuit loss along the centreline, in the same order as the film.
 float pane=dust(addr);
 float circuit=dust(floor(addr/vec2(11.,2.)));
 float end=180.61+station*.00324+circuit*.127;
 float drop=1.-.57*smoothstep(end-.18,end,take)-.43*smoothstep(end+.046,end+.155,take);
 return drop*smoothstep(.102,.15,pane)*(.64+.53*pane);
}
vec3 upperOcean(vec3 ray){
 float c=saturate(dot(ray,skyKey));
 float f=exp(-max(0.,ray.z)*7.);
 vec3 colour=mix(vec3(.001,.004,.013),horizon(dot(ray,skyKey)),f);
 return colour+vec3(.184,.275,.35)*pow(c,32.)+vec3(.23,.36,.49)*pow(c,310.);
}
vec3 lowerOcean(vec3 ray,vec3 p){
 float attenuation=exp(-max(0.,plumb-69.)*.0095);
 float back=saturate(dot(ray,normalize(vec3(.56,-.82,.42))));
 vec3 azur=mix(vec3(.0009,.0044,.0102),vec3(.041,.177,.276),pow(saturate(.51+.52*ray.z),2.55));
 vec2 field=ray.xy/(max(.11,ray.z+.33));
 float grain=noise2((field+vec2(.5,.0))*vec2(6.,2.4)+tm*.019);
 float streak=noise2(field*vec2(25.,7.)+vec2(tm*.042,.0));
 azur*=.79+.58*grain+.12*streak;
 azur+=vec3(.08,.252,.367)*pow(back,5.)*(.36+.56*grain+.17*streak);
 // Shafts converge on a refracted source above the camera. Moving water
 // modulates their widths, with exponential attenuation under the thermocline.
 vec3 refracted=normalize(vec3(.272,-.576,.749));
 vec3 along=normalize(cross(refracted,vec3(0.,0.,1.)));
 vec2 q=vec2(dot(ray,along),dot(ray,cross(along,refracted)));
 float angle=atan(q.x,q.y);
 vec2 projected=vec2(cos(angle),sin(angle));
 float shafts=noise2(projected*12.2+tm*.018)*.57
       +noise2(projected*36.9+tm*.027)*.28
       +noise2(projected*81.3-tm*.046)*.15;
 float cone=pow(saturate(dot(ray,refracted)),2.7);
 azur+=vec3(.133,.41,.59)*cone*(.12+1.61*pow(shafts,3.4));
 azur*=.75+shafts*.34;
 vec3 voidColour=vec3(.00017,.00058,.0018);
 vec3 abyss=voidColour+vec3(.0006,.0036,.0071)*(.4+.55*grain)*pow(back,3.6)+vec3(.00023,.0014,.0029)*cone*(.52*grain+.061*shafts);
 return mix(abyss,azur,attenuation);
}
float submerge(vec3 p){return 1.-smoothstep(-.86,.62,p.z-altitude(p.xy));}
