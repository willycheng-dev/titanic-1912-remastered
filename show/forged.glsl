// Aged chain and steel seen at arm's length. Distinct low-frequency
// oil films, hammer scale, chips and individual drops. The light pool
// is integrated over the projected footprint, in ship metres.
float mottling(vec3 coord,out vec3 slope);
float ironSample(vec3 p){
 vec3 unused;
 return .5+mottling(p,unused);
}
vec3 dew(vec3 p,float width,float coverage,inout vec4 layer){
 vec3 cell=floor(p);
 vec3 n=fract(cell*vec3(.1031,.103,.0973));
 n+=dot(n,n.yxz+33.33);
 vec3 center=fract((n.xxy+n.yxx)*n.zyx);
 float r=.06+.12*sq(fract(dot(center,vec3(.133,.772,2.127))));
 vec3 v=fract(p)-(.241+.518*center);
 float u=length(v)/r;
 float w=min(1.,width/(r+.004));
 float cap=(1.-smoothstep(.77-w,1.+w,u))*coverage;
 layer.z+=cap;
 layer.w+=exp(-sq((u-.813)/(.122+w)))*coverage*.56;
 return v*cap*2.65;
}
vec4 ironWork(vec3 p,float dx,float foot,inout vec3 n,inout vec3 paint,inout float rough,inout float metal){
 float resolved=1.-smoothstep(.004,.032,foot);
 if(resolved<.01)return vec4(0.);
 vec3 q=mat3(.784,-.612,.016,.529,.699,.465,-.273,-.367,.871)*p;
 float cover=.667*ironSample(q*2.738)+.333*ironSample(q*7.126);
 float oxide=ironSample(q*15.617+cover);
 float tool=mix(.5,ironSample(q*61.37),1.-smoothstep(.006,.014,foot));
 float powder=1.-smoothstep(.00082,.0055,foot);
 float sand=powder>0.?ironSample(q*206.12+.412*oxide):.5;
 float grease=ironSample(q*vec3(7.913,6.733,5.52)+vec3(1.211+cover,.019*tool,oxide*.059));
 float moist=.569*grease+.27*cover+.161*tool;
 float wetness=smoothstep(.313,.733,moist)*resolved;
 float grain=.413*(tool-.5)+powder*.54*(sand-.5);
 float rust=smoothstep(.707,.963,oxide+.22*(cover-.5)+grain*.377);
 float chip=smoothstep(.774,.99,sand+.53*(oxide-.5))*powder;
 vec3 coat=paint*(.824+.116*(oxide-.5)+.289*grain+.22*(cover-.5)-.176*wetness);
 vec3 exposed=vec3(.224,.081,.031)*(.717+.56*sand);
 paint=mix(paint,mix(coat,exposed,rust*.193),resolved);
 metal=sat(metal+resolved*(.104*chip-.232*rust));
 rough=clamp(rough+resolved*(.123*grain+.268*rust+.117*(oxide-.5))-.082*wetness,.129,.734);
 vec3 scratch=vec3(grain,.369*(sand-.5)*powder+.707*(oxide-.5),tool-.5);
 n=normalize(n+scratch*(.134*resolved+rust*.127));
 vec4 layer=vec4(wetness,chip,0.,0.);
 if(dx<.0049){
  float fog=(1.-smoothstep(.00082,.0049,dx))*(.136+.721*wetness);
  vec3 drops=dew(q*109.,dx*68.,fog,layer);
  if(dx<.0016)drops+=dew(q*158.+vec3(.33,2.01,.746),dx*79.,fog*powder,layer);
  n=normalize(n+drops*.671);
  rough=mix(rough,.108,sat(layer.z));paint*=1.-.43*sat(layer.z);
 }
 return layer;
}
vec3 glistening(vec4 metal,vec3 q,float nv,float occ,float light){
 float fresnel=fifth(1.-sat(nv));
 float rim=pow(sat(dot(q,edgeLight)),36.);
 float spark=pow(sat(dot(q,keyLight)),314.)*light;
 float silver=pow(sat(dot(q,normalize(vec3(-.17,.51,.84)))),9.);
 float glitter=metal.x*(.097*rim+.38*spark+.062*silver+.086*fresnel);
 glitter+=metal.y*(.116+.12*metal.x)*(.19+.81*sq(sat(q.z)));
 glitter+=metal.z*(.009+.421*sq(sq(sat(q.z)))+.79*rim+2.13*spark);
 glitter+=metal.w*(.05+.393*fresnel);
 return vec3(.61,.80,1.)*glitter*occ;
}

// Once a lap seam covers less than a pixel its small upturned edge
// can swap between sky and full sun every frame. Filter its microfacet
// towards the parent surface, not towards the adjacent triangle. These
// ellipses were measured on the four rings in the YARD mesh.
float funnelEnamel(vec3 p,vec3 v,int kind,float span,inout vec3 N){
 if(p.z<=22.41||abs(p.y)>3.424||span<.029||
    (kind!=kBuff && kind!=kBlack && kind!=kLap))return .0;
 vec2 station=p.x<97.?vec2(80.5,.190556):p.x<133.?vec2(116.5,.186795)
              :p.x<168.?vec2(152.,.186382):vec2(187.,.187855);
 vec2 q=vec2(p.x-station.x-(p.z-42.5)*station.y,p.y)/vec2(3.687,2.86);
 float mask=(1.-smoothstep(.148,.223,abs(length(q)-1.)))*smoothstep(.029,.142,span);
 if(mask<=.001)return .0;
 vec3 axis=normalize(vec3(q.x,q.y*1.2891,-q.x*station.y));
 axis*=dot(axis,v)<.0?-1.:1.;
 // The rolled edge can be perpendicular to the ellipse. Keep the
 // drilled rivets, guy wires, hardware and inner smokebox separate.
 float support=kind==kLap?1.:smoothstep(.29,.88,dot(axis,N));
 float blend=(kind==kLap?.967:.815)*mask*support;
 N=normalize(mix(N,axis,blend));
 return blend;
}

// The forebody was lofted on straight stations. In grazing light the
// velocity of the highlight would jump at a station long before the
// geometry was visibly faceted. Fair the azimuth of paint only, using
// side derivatives sampled from the actual shell in ops/fit-shell.py.
vec3 platedNormal(vec3 p,vec3 N){
 if(p.z>10.4||abs(N.y)<.782||p.x<1.66||p.x>257.)return N;
 float u=sat((p.x-4.)/76.);
 float xi=mix(-.286,.0,smoothstep(.0,1.,u)*(.481+.519*u));
 float aft=.011*smoothstep(176.,194.,p.x)+.028*smoothstep(200.,214.,p.x)
     +.093*smoothstep(214.,228.,p.x)+.033*smoothstep(234.,247.,p.x)
     +.088*smoothstep(246.,255.,p.x);
 float want=xi+aft;
 float w=(1.-smoothstep(.049,.131,abs(N.x/abs(N.y)-want)))*(1.-smoothstep(.082,.226,abs(N.z)));
 w*=smoothstep(1.66,5.2,p.x)*(1.-smoothstep(249.,257.,p.x));
 return normalize(vec3(mix(N.x,abs(N.y)*want,w*.928),N.yz));
}
