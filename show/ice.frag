uniform bool mirrorPass;
varying vec3 v,n,raw;
varying float occlusion;
varying vec4 crust, transfer;
void main(){
 if(mirrorPass&&(underside>0.?v.z>.017:v.z<0.))discard;
 vec3 d=cameraPosition-v,V=normalize(d);
 float distanceToEye=length(d);
 float x=raw.x,y=raw.y,z=raw.z;
 // The blue-grey layers are advected by the solid, including when the
 // viewpoint is the reflected eye or the camera is under the waterline.
 vec3 chord=crust.rgb*2.-1.;
 vec3 baseN=normalize(n);
 vec3 ridge=normalize(chord+.012*baseN);
 if(dot(ridge,baseN)<0.)ridge=-ridge;
 float openSky=transfer.r, moon=transfer.g, bulk=transfer.b, shell=transfer.a;
 float rim=smoothstep(.38,.89,crust.a);
 float width=max(length(dFdx(raw)),length(dFdy(raw)));
 float fine=1.-smoothstep(.046,.258,width);
 float fadeLines=1.-smoothstep(.198,.71,width);
 float i=.47*x+.84*y+.073*z, j=.81*x-.53*y;
 float base=noise2(vec2(.205*i+.071*j,.14*j+.162*z));
 float drift=noise2(vec2(i*.178+.236*base,.183*z+.391*j));
 float band=z+.089*i-.357*y+.572*base+1.974*drift;
 float core=noise2(vec2(.439*i-.239*j,.349*band));
 float silt=noise2(vec2(.123*i,.831*band+.319*core));
 float frost=noise2(vec2(.297*j+.114*i,2.74*band+.752*core));
 float vein=.38+.36*base+.26*core;
 float seamFace=band*.72+.24*core+.182*(base-.5);
 float darkSeam=1.-smoothstep(.024,.066+.24*width,abs(fract(seamFace+.3)-.5));
 float snowline=smoothstep(.394,.78,noise2(vec2(i*.41,1.95*seamFace)));
 float bedding=(.49+.51*noise2(vec2(.651*j,1.087*seamFace)))*fadeLines;
 float etch=.5,stress=0.,crystal=0.,honey=.5;
 vec3 facets=mix(baseN,ridge,.405+.184*(1.-fadeLines));
 if(!mirrorPass){
  float coarse=noise2(vec2(i*1.72+j*.27,z*1.21));
  float flow=noise2(vec2((i*.873+y*.771)*.291+1.4*drift,z*.283+.158*j));
  float grit=noise2(vec2(i*3.71+2.38*j,z*6.91+j*.719));
  float shellMark=noise2(vec2(11.32*j-2.16*i,12.68*z+.571*i));
  etch=mix(.5,.69*grit+.31*shellMark,fine);
  float seam=flow+.104*(core-.5)+.087*(etch-.5);
  vec2 zone=vec2(j*7.44+band*.87,9.482*band+2.32*core);
  honey=mix(.5,.68*noise2(zone)+.32*noise2(zone*3.64+shellMark),fine);
  float ink=1.-smoothstep(.005,.027+width*.23,abs(seam-.309));
  float cut=1.-smoothstep(.003,.022+width*.38,abs(silt-.401));
  stress=(.611*ink+.347*cut)*fine;
  crystal=smoothstep(.62,.871,etch+.19*(frost-.5))*fine;
  facets+=vec3(.147*(coarse-.5)*fadeLines+.15*(etch-.5)+.21*(honey-.5),
       .113*(frost-.5)*fadeLines+.066*(shellMark-.5)*fine,
       .112*(etch-.5)+.087*(coarse-.5)*fadeLines-.149*(honey-.5));
 }
 vec3 normal=normalize(facets);
 if(dot(normal,V)<0.)normal=-normal;
 float facing=saturate(dot(V,normal));
 float beam=shadowAt(v,normal,1.27);
 // Warm spill comes from the moving promenade. The sky field uses the
 // occultation and length of rays traced from the stationary ice survey.
 float top=saturate(.072+.96*ridge.z+.39*(silt-.5)+.431*(core-.45));
 float snow=smoothstep(.21,.75,top)*smoothstep(.64,9.81,z+3.42*drift);
 float salt=saturate(.44*openSky+.41*occlusion+.38*base);
 float bright=smoothstep(.325,.592,silt+.142*(core-.5));
 float structure=.692+.366*silt+.243*(frost-.5)*fadeLines+.191*(core-.49)+.517*(etch-.5)+.365*(honey-.5);
 structure*=1.+.148*(bedding*snowline-.31)-.247*darkSeam*bedding;
 vec3 ice=mix(vec3(.05,.143,.197),vec3(.318,.461,.516),.086+.548*bright+.26*base);
 ice=mix(ice,vec3(.795,.836,.875),.63*snow);
 float high=saturate(dot(skyKey,normal));
 float direct=(.782*moon+.218*high)*(.62+.38*openSky);
 float sheen=saturate(dot(keyVector,normal));
 float soft=.028+.141*openSky+.069*square(salt);
 vec3 light=vec3(.746,.881,1.)*soft+vec3(.333,.481,.548)*direct;
 light+=vec3(.126,.137,.152)*sheen*(.093+.907*beam)*(.27+.73*openSky);
 ice*=light*structure*(.24+.83*salt);
 float edge=pow(1.-facing,2.43);
 float interior=bulk*(.68+.52*silt-.634*snow)*(.44+.71*salt);
 vec3 leak=vec3(.009,.103,.153)*(.34*interior+.143*shell*(.39+.66*drift));
 leak+=vec3(.196,.391,.474)*smoothstep(.13,.82,shell)*(.021+.48*edge+.078*rim)*(.4+.7*square(salt));
 ice+=leak+vec3(.036,.077,.105)*salt*(.021+.176*snow+.104*bright)*square(openSky+.316);
 ice*=1.-.631*stress;
 ice+=vec3(.038,.088,.12)*crystal*(.43+.61*rim)*smoothstep(.39,.88,honey);
 ice+=vec3(.138,.201,.248)*edge*(.16+.85*openSky)*(.83+.32*rim);
 vec3 R=reflect(-V,normal);
 float glint=saturate(dot(R,skyKey));
 float highlight=.047*pow(glint,12.)+.343*pow(glint,121.)+.566*pow(glint,416.);
 ice+=vec3(.433,.496,.521)*highlight*(.29+.87*moon)*(.61+crystal);
 ice+=vec3(.017,.064,.074)*crystal*saturate(normal.z+.46)*(.19+.81*direct);
 ice+=vec3(.033,.061,.091)*(.031+.42*edge)*saturate(.72+.85*R.z);
 ice*=.39+.61*smoothstep(-.88,2.86,z+.29*core);
 float stripe=.51+.49*square(sin((v.x+.39*z)*1.294));
 float wash=exp(-square((v.z-9.67)*.136))+.58*exp(-square((v.z-16.9)*.42));
 float ray=wash*(.15+.85*saturate(-normal.y))*(1.-smoothstep(12.,34.,v.y))*
           smoothstep(-148.,-130.,v.x)*(1.-smoothstep(95.,140.,v.x));
 ice+=vec3(1.,.548,.228)*ray*(.037+.104*salt)*stripe;
 float ocean=submerge(v);
 float lip=1.-smoothstep(.08,.88,abs(v.z-altitude(v.xy)));
 float flow=noise2(vec2(raw.x*.93+raw.y*.715,v.z*3.6+tm*.55));
 ice+=vec3(.05,.117,.157)*lip*(.43+.77*flow);
 if(sluice.w>.0){
  float span=saturate(1.-abs(v.x-sluice.x-15.)*.042);
  float channel=exp(-.119*abs(v.y-sluice.y-(v.x-sluice.x)*sluice.z));
  float jet=(.31+.31*base+.931*honey)*smoothstep(.19,.59,flow)*lip;
  ice+=vec3(.124,.274,.379)*span*channel*sluice.w*(jet+.083*edge);
 }
 vec3 below=ice*vec3(.24,.52,.72)*exp(.022*min(0.,v.z));
 below+=vec3(.016,.129,.168)*(.34+.49*frost+.17*vein)*(.82+.18*normal.z)
       *(1.-smoothstep(10.,46.,distanceToEye))*smoothstep(-9.,-.7,cameraPosition.z)
       *(1.-smoothstep(-.7,.1,cameraPosition.z));
 below=mix(below,lowerOcean(-V,v),smoothstep(14.,161.,distanceToEye));
 ice=mix(ice,below,ocean);
 ice=mix(ice,horizon(dot(-V,skyKey))*.65,smoothstep(180.,720.,distanceToEye));
 gl_FragColor=vec4(max(ice,vec3(0.)),1.);
}
