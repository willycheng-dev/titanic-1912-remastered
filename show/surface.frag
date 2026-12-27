uniform vec3 iceGuide;
uniform vec4 splash;
uniform vec4 sprayLine[5];
void main(){
 vec2 p=q.xy;
 vec3 view=normalize(cameraPosition-q);
 float range=length(cameraPosition-q);
 float fleck=noise2(p*.029);
 float ripple=noise2(p*vec2(.117,.146));
 if(seabed){
  // Resolve small current ripples on top of the physical relief. Dampen
  // each band with the pixel footprint rather than a fixed camera distance.
  vec2 dx=dFdx(p),dy=dFdy(p);
  float width=max(length(dx),length(dy));
  float a=1.-smoothstep(.26,1.77,width);
  float b=1.-smoothstep(.091,.425,width);
  float c=1.-smoothstep(.033,.21,width);
  float drift=.38*p.x+.84*p.y+ripple*2.6;
  float waves=square(.5+.5*cos(drift*1.41+.63*sin(fleck*7.+drift*.42)));
  float fineSlope=sin(1.35*p.x+6.11*p.y+fleck*5.86+1.24*sin(drift*1.3));
  float grit=mix(.5,noise2(p*1.92),b)*.08+mix(.5,noise2(p*.74),a)*.16;
  float shingle=smoothstep(.67,.87,noise2(p*4.71))*noise2(p*10.1)*c;
  float h=a*(.135*waves*(.37+.73*fleck)+.35*(grit-.12))+.035*b*fineSlope+.034*shingle;
  vec3 bedPoint=vec3(q.xy,q.z+3800.+h);
  vec3 n=cross(dFdx(bedPoint),dFdy(bedPoint));
  n*=inversesqrt(max(1.e-17,dot(n,n)))*sign(n.z);
  vec3 rake=normalize(vec3(-.34,-.76,.417));
  float occlusion=clamp(.7+dot(n,rake)*.83-.38*max(.0,-h),.45,1.53);
  float sand=.18+.26*fleck+.185*ripple+grit+.078*a*waves+.167*shingle;
  sand*=mix(1.,occlusion,.87-.21*smoothstep(201.,486.,range));
  float contact=0.,near=0.,eclipse=0.,distanceFromShip=140.;
  for(int i=0;i<2;i++){
   vec3 part=i==0?fwd:aft;
   float side=i==0?-1.:1.;
   vec2 a=vec2(cos(part.z),sin(part.z));
   float along=clamp((p.x-part.x)/max(.24,a.x)*side,0.,126.);
   float gap=max(0.,3800.+part.y+along*side*a.y-10.51*a.x);
   vec2 offset=p-vec2(part.x+along*side*a.x,0.);
   float len=length(offset/vec2(23.,15.));
   contact=max(contact,(1.-smoothstep(.36,.91+gap*.048,len))*exp(-gap*.041));
   near=max(near,(1.-smoothstep(.54,2.06+gap*.017,len))*exp(-gap*.079));
   // Project the two keels along the tracing light onto the bottom.
   // An area light softens a distant shadow; retain the exact depth
   // map at contact, including the rudder and the broken plate edge.
   vec3 ray=keyVector;
   vec3 axis=side*vec3(a.x,0.,a.y);
   vec3 base=vec3(part.x,0.,part.y)-q;
   float dotAxis=dot(axis,ray);
   float station=clamp(dot(axis,ray*dot(base,ray)-base)/max(.12,1.-dotAxis*dotAxis),0.,126.);
   vec3 delta=base+station*axis;
   float reach=max(.0,dot(ray,delta));
   float d=length(delta-reach*ray);
   float beam=14.68-(i==0?8.4:6.4)*smoothstep(78.,132.,station);
   float spread=2.4+.187*reach;
   float mask=1.-smoothstep(max(0.,beam-spread),beam+spread,d);
   eclipse=max(eclipse,mask*(1.-.66*smoothstep(46.,211.,reach)));
   distanceFromShip=min(distanceFromShip,length(delta));
  }
  // Asymmetric falloff underneath the two hanging halves.
  float cone=exp(-square(length((p-watch.xy)*vec2(.0037,.0096))));
  float lift=1.+.18*max(0.,q.z+3800.)+.23*noise2(p*.037);
  cone*=min(1.33,lift);
  vec3 ash=vec3(.012,.025,.039)*sand*(.18+cone*.78)*(.98-.73*contact-.218*near);
  // Particles in the deep scatter very little light. Fade into the exact
  // underwater sky on each camera ray to avoid a hard edge at the seabed.
  vec3 deep=lowerOcean(-view,cameraPosition);
  ash*=1.12+.6*noise2(p*.044);
  ash+=vec3(.0031,.005,.0057)*cone*exp(-abs(p.y)*.025)*(1.-contact)*grit;
  if(range<660.){
   float openKey=shadowAt(q,normalize(vec3(n.xy,.94)),3.05);
   float scattered=hasDepth?mix(.16,1.,smoothstep(21.,83.,distanceFromShip)):1.;
   float visibility=mix(openKey,1.-eclipse,scattered);
   ash*=.449+.69*visibility;
   // Blue return from suspended silt on either side of the shadow.
   float lift=smoothstep(3520.,3717.,plumb);
   ash+=vec3(.0018,.0041,.0053)*cone*lift*(1.-contact)*(.26+.81*visibility);
  }
  float haze=smoothstep(224.,611.,range);
  gl_FragColor=vec4(mix(ash,deep,haze),1.);return;
 }
 vec3 u=slice(fwd,-1.),w=slice(aft,1.);
 float border=min(u.x,w.x);
 float pool=min(u.y,w.y);
 float unrest=1.-smoothstep(0.,27.,abs(border));
 float wake=noise2(p*.226-tm*.313)+.56*noise2(p*.881+tm*.413)+.24*ripple;
 vec2 small=fine(p);
 vec2 pixel=vec2(length(dFdx(p)),length(dFdy(p)));
 float pitch=sqrt(pixel.x*pixel.y);
 float unfiltered=1.-smoothstep(.055,.79,pitch);
 float variance=smoothstep(252.,1140.,range);
 float opening=openingCone();
 vec2 longWave=slope(p);
 vec2 tilt=longWave+small*(1.18+unrest*.87)*(1.-variance*.66)*(1.-.313*opening*smoothstep(.082,.59,pitch));
 tilt*=1.-.42*variance;
 vec3 N=normalize(vec3(-tilt,1.));
 vec3 ray=reflect(-view,N);
 float ndv=saturate(dot(view,N));
 float F=.023+.92*pow(1.-ndv,4.72);
 float skyFace=smoothstep(-.154,.168,ray.z)*smoothstep(-.075,.11,dot(view,N));
 float facet=saturate(.513+.86*q.z+.84*small.x+.319*(ripple-.48));
 float horizon=.31+.732*smoothstep(.026,.291,ndv);
 float cover=skyFace*mix(.374+.711*facet,1.,.76*variance);
 float sparkle=unfiltered*(.489+1.061*facet);
 float reflectedLight=(.42+.58*cover)*(.838+.512*sparkle);
 float foot=smoothstep(82.,430.,range);
 float mood=saturate(dot(ray,skyKey));
 float silver=saturate(dot(ray,breakDir));
 float spread=1.+1.68*foot+3.32*variance;
 float warm=openingLight();
 float spec=.042*pow(mood,43.)+.163*pow(mood,284./sqrt(spread))/sqrt(spread)
           +.736*pow(mood,1581./spread)/spread;
 spec*=1.-.49*warm;
 float glimmer=warm*(.085*pow(silver,66.)+.248*pow(silver,286./sqrt(spread))/sqrt(spread)
                  +2.91*pow(silver,1620./spread)/spread);
 vec3 cloud=wetCloud(ray,2.1+1.2*foot);
 float crest=smoothstep(.14,.936,q.z+.34*fleck);
 vec3 sea=vec3(.00092,.0031,.0051)*(.58+.6*fleck)+crest*vec3(.0027,.0084,.0097);
 sea+=F*mix(vec3(.003,.006,.008),cloud*(.328+.772*horizon*cover),smoothstep(-.21,.244,ray.z));
 sea+=unfiltered*vec3(.006,.014,.021)*square(facet)*smoothstep(.091,.319,length(tilt));
 sea+=vec3(.671,.863,.9979)*reflectedLight*(spec+glimmer)*(.49+.51*F)*(1.-smoothstep(490.,1190.,range));
 // Pair a rolling reflection of the overcast with the sharper,
 // near-specular fragments reflected in the short gravity waves.
 if(opening>.001){
  vec3 bounce=reflect(-view,normalize(vec3(-longWave*.587,1.)));
  float ribbon=pow(saturate(dot(bounce,apertureDir)),89.);
  float swath=pow(saturate(dot(vec3(-view.xy,view.z),apertureDir)),36.);
  float halfLight=saturate(dot(ray,apertureDir));
  float splinters=(.117*pow(halfLight,143.)+
     .561*pow(halfLight,879./spread)/spread)*(1.-.66*variance);
  float local=.37+.63*saturate(.19+facet*1.07+.311*fleck);
  float scatter=.16+.77*saturate(.422+.42*cover+.26*fleck);
  float spill=.043*ribbon+.38*splinters+.023*swath;
  sea*=1.-opening*.22*(1.-swath)*smoothstep(.062,.52,pitch);
  sea+=vec3(.613,.827,1.)*spill*opening*local*scatter*(.32+1.53*F);
 }
 // Wave-broken reflection of the hull and the two rows of promenade lights.
 float shadow=1.-smoothstep(.7,14.,pool);
 float y=abs(p.y)-12.4;
 float signSide=sign(cameraPosition.y);
 float span=max(0.,p.y*signSide-11.);
 float glints=pow(saturate(.41+3.8*small.x+2.8*small.y),4.);
 float shine=1.-smoothstep(84.,128.,abs(p.x)+16.*(wake-1.));
 float power=1.-smoothstep(23.,29.46,tm);
 float torch=smoothstep(-1.,3.1,y)*shine*smoothstep(.0,1.,span)*exp(-span*.038)*power;
 sea*=1.-shadow*.78;
 if(fault.w>.0001){
  vec3 offset=fault.xyz-q;
  float pool=1./(1.+.006*dot(offset,offset));
  float ripple=pow(saturate(dot(ray,normalize(offset))),97.);
  sea+=vec3(.41,.73,1.)*fault.w*(.17*pool+1.18*ripple)*(.29+.71*fleck);
 }
 if(distress.w>.0001){
  vec3 direct=normalize(distress.xyz-q);
  float cone=.00034+.00148*smoothstep(.024,.37,pitch);
  float arc=saturate(dot(ray,direct))-1.;
  // Conserve flux while convolving the small burning head with the
  // sub-pixel slope distribution and the illuminated smoke around it.
  float fire=.00316/cone*exp(arc/cone)+.188*exp(arc*197.)+.019*exp(arc*27.);
  float glancing=smoothstep(-.041,.301,dot(N,direct));
  float openFace=.332+.668*glancing;
  float screen=reflectedLight*(.098+.835*cover)*openFace*(.64+.397*F);
  sea+=vec3(1.,.892,.739)*distress.w*fire*screen*(1.-shadow*.89);
 }
 vec3 dispersed=vec3(1.,.413,.105)*glints*torch*(.15+ripple+.43*fleck);
 if(hasReflection){
  vec4 mirror=reflectionClip*vec4(q.xy,0.,1.);
  vec2 at=mirror.xy/mirror.w*.5+.5;
  vec2 wobble=tilt*vec2(.191,.72)+small*vec2(.06,.37);
  float distortion=clamp((2.3+span*.28)/18.,.095,1.);
  vec2 uv=at+wobble*distortion;
  vec2 delta=vec2(.0011,.0023)+small*.081;
  vec4 ship=texture(reflection,uv)*.46+texture(reflection,uv+delta)*.27+texture(reflection,uv-delta)*.27;
  vec2 safeDistance=smoothstep(vec2(.001),vec2(.052),min(uv,1.-uv));
  float m=safeDistance.x*safeDistance.y*exp(-.012*span);
  sea*=1.-ship.a*m*.82;
  sea+=ship.rgb*vec3(.86,.83,.81)*m*(.053+.246*F+.16*glints);
  sea+=dispersed*.085;
 }else sea+=dispersed*.21;
 if(distance(q.xy,footprint.xy)<7.2){
  // The leading boat casts an oval shadow on its part of the swell.
  vec2 delta=q.xy-footprint.xy;
  vec2 hull=vec2(dot(delta,footprint.zw),dot(delta,vec2(-footprint.w,footprint.z)));
  float x=abs(hull.x)/4.41;
  float rim=abs(hull.y)-1.117*pow(max(.001,1.-pow(x,2.32)),.814);
  float crossline=max((x-1.)*4.41,rim);
  float streak=abs(crossline-.123*(noise2(delta*vec2(4.1,1.78)+tm*.74)-.5));
  sea*=.347+.653*smoothstep(-.086,.614,crossline);
  sea+=vec3(.013,.059,.114)*(1.-smoothstep(.03,.216,streak))*(.124+.877*fleck);
 }
 float ridge=(1.-smoothstep(1.,3.5,abs(border)+.7*ripple))*smoothstep(.32,.99,wake);
 float time=tm-29.;
 float u0=length(p-hinge.xy);
 float shock=(1.-smoothstep(0.,3.2,abs(u0-time*4.+fleck*5.+2.1*wake)))*crash*smoothstep(.29,1.24,wake+.34*ripple);
 float ring=exp(-abs(u0-time*3.64)*.21)*crash;
 sea+=vec3(.021,.062,.086)*ring*glints;
 float scum=noise2(p*.641+small*1.1+vec2(tm*.45,-tm*.32));
 float flake=noise2(p*1.714+scum*.94+small*.92);
 float tender=pow(saturate(1.-abs(border)*.04),3.)*smoothstep(.18,.671,wake);
 float streaks=smoothstep(.43,1.03,scum*.51+flake*.48+.22*wake);
 float whirl=1.-smoothstep(5.,39.,length((p-hinge.xy)*vec2(.7,1.)));
 float front=crash*whirl;
 sea+=vec3(.012,.058,.071)*(tender+front)*(.51+.52*flake);
 float backwash=exp(-.115*abs(border))*smoothstep(.75,1.35,wake);
 float froth=saturate((ridge+backwash+shock*.67)*(.39+unrest)*(.45+.63*streaks)
     +.581*tender*streaks+front*(.299*streaks+.256*scum)*(.4+unrest));
 froth*=.65+.52*flake+.204*streaks;
 if(tm>8.&&tm<58.&&pool<54.){
  // Fluid entrained at the descending stem and the falling stern bleaches
  // the wake. The sharp part stays close to the actual waterline.
  float contact=smoothstep(8.,22.,tm)*(1.-smoothstep(54.,58.,tm));
  float strike=smoothstep(28.71,30.1,tm)*(1.-smoothstep(33.46,38.,tm));
  float tail=smoothstep(40.,47.,tm)*(1.-smoothstep(52.,58.,tm));
  float pump=contact*(.33+.74*strike+.61*tail);
  vec2 foamUV=p+vec2(-1.255*tm+.34*wake,-sign(p.y)*tm*1.348);
  float eddies=noise2(foamUV*.377+1.85*small);
  float salt=noise2(foamUV*vec2(1.19,1.54)+1.27*small+1.248*eddies);
  float whitening=smoothstep(.21,.852,eddies*.48+.37*salt+.31*streaks);
  float rift=exp(-square((p.x-hinge.x+7.8)*.048)-square(abs(p.y)*.046));
  float band=abs(border+3.2*(eddies-.5)+1.42*(scum-.5));
  float skin=exp(-.32*band)*(.47+.69*whitening);
  float boil=exp(-.097*band)*whitening*(.318+.67*flake);
  float residue=exp(-.19*abs(12.-abs(p.y)))*rift*strike;
  float release=saturate(pump*(.61*skin+.48*boil)+residue*(.34+.76*salt));
  froth=saturate(froth+.71*release);
  sea+=vec3(.119,.266,.361)*release*(.62+.68*ridge+.64*streaks);
 }
 if(splash.w!=0.){
  // The same moving impact line drives the rising sheet and water foam.
  vec2 barrel=sprayLine[4].xy-sprayLine[0].xy;
  float at=clamp(dot(p-sprayLine[0].xy,barrel)/max(.01,dot(barrel,barrel)),0.,1.);
  int j=int(min(3.,floor(4.*at)));
  vec4 hit=mix(sprayLine[j],sprayLine[j+1],4.*at-float(j));
  float age=max(.0,splash.z-hit.z);
  float strength=smoothstep(.0,.17,age)*(1.-smoothstep(1.16,4.49,splash.z));
  float radius=max(.0,length(p-hit.xy)+2.18*(flake-.5)+3.14*(ripple-.5));
  float breaker=exp(-square((radius-2.45-5.13*age)/(1.6+age*.61)));
  float foam=(1.-smoothstep(1.5,5.31+age*5.32,radius))*(1.-smoothstep(.62,3.96,age));
  float churn=strength*(.92*breaker+.726*foam)*(.33+1.09*streaks+.53*flake);
  froth=saturate(froth+churn);
  sea+=vec3(.041,.123,.172)*churn;
 }
 float cascade=0., lace=.0;
 if(tm<0.){
  float t=tm+17.,x=p.x+134.55;
  float motion=1.-smoothstep(13.,17.,t);
  float hull=14.1*(1.-square(saturate(1.-x/84.)));
  float distanceAft=x-11.2*min(t,15.);
  float air=noise2(vec2(distanceAft*.51,p.y*2.14)+small)*.55
          +noise2(vec2(distanceAft*.219,p.y*1.15)+wake*.23)*.45;
  float race=abs(p.y)-hull;
  float breaker=abs(race-.34-1.18*(air-.5)-.38*sin(x*.92-3.8*t));
  float bow=smoothstep(-3.,3.,x)*(1.-smoothstep(19.,172.,x));
  float V=abs(p.y)-max(hull+.45,.41*x+.98);
  float spread=1.-smoothstep(.32,2.+max(x,0.)*.076,abs(V+air*1.933));
  float line=exp(-.37*breaker)*(.5+1.57*smoothstep(.39,.79,air));
  float grit=smoothstep(.21,.84,.52*air+.48*streaks);
  float spray=bow*(spread*.47+line)*(.36+.892*grit);
  float lead=(t-6.35)*11.2;
  vec2 ice=vec2(lead,iceGuide.x);
  float edge=abs(length((vec2(x,p.y)-ice)*vec2(.57,1.))-16.);
  float under=exp(-.442*edge)*(.18+.62*air);
  float collision=pow(max(0.,1.-abs(x-iceGuide.y)*.039),3.)*exp(-.21*abs(race))
     *smoothstep(5.49,5.76,t)*(1.-smoothstep(12.36,13.18,t))*(1.-smoothstep(.02,.71,iceGuide.z))*step(0.,p.y);
  froth=saturate(froth*(.64+.36*(1.-motion))+motion*(under+.938*spray+collision*(.31+.91*air)));
  sea+=vec3(.017,.042,.071)*motion*(spray+.63*under);
  if(sluice.w>.001&&p.y>.0&&abs(p.x-sluice.x)<51.){
   // Laminae of entrained air stretch aft much faster than they spread.
   vec2 ab=p-sluice.xy;
   ab.y-=ab.x*sluice.z;
   float strip=smoothstep(-14.,.61,ab.x)*(1.-smoothstep(13.,40.,ab.x));
   float wall=exp(-.351*abs(ab.y-.7-1.48*(air-.5)));
   float gorge=exp(-square((ab.y-.87-.148*ab.x)*.209));
   float scope=saturate(.46*wall+.88*gorge)*strip*sluice.w;
   vec2 drift=vec2(distanceAft+t*.518,p.y-.41*t);
   float medium=noise2(drift*vec2(1.61,1.82)+vec2(streaks*.41,air*1.4)+.29*small);
   float grain=noise2(drift*vec2(3.63,9.31)+1.91*medium+small*.34+vec2(t*.52,0.));
   float rime=noise2(drift*vec2(11.87,23.03)+medium+grain+.97*small);
   float clear=.63*medium+.37*grain+.13*(rime-.47)*unfiltered;
   lace=smoothstep(.35,.78,clear)*(.78+.42*rime*unfiltered);
   float glitter=smoothstep(.61,.82,rime)*unfiltered*smoothstep(.012,.121,sparkle);
   float facets=.34+.66*saturate(N.z*.37+dot(N,skyKey)*.57+.473*q.z);
   cascade=saturate(scope*(.34+.79*lace+.19*air+.231*max(0.,q.z)));
   froth=mix(froth,clamp(.043+.391*clear+.41*lace+.31*q.z,.0,.936),scope);
   sea+=vec3(.031,.059,.073)*scope*facets*(.77+1.47*glitter+lace);
  }
 }
 sea=mix(sea,vec3(.192,.348,.453)*(.314+.38*wake+.441*streaks),froth*.8);
 sea=mix(sea,vec3(.299,.526,.686)*(.24+.59*lace+.41*saturate(q.z*.9)),cascade*.89);
 if(range<710.&&pool<85.){
  float beam=shadowAt(q,vec3(0.,0.,1.),2.17);
  sea*=.811+.189*beam;
 }
 sea=mix(sea,mistline(-view),1.-exp(-.00087*max(.0,range-97.))*(1.-smoothstep(620.,2270.,range)));
 float alpha=.762+.21*F+.12*froth;
 // The interactive sectional view intentionally allows the submerged part
 // to remain visible. The opacity reduces further as we pass through the waves.
 float pathLength=saturate(view.z);
 float angleFade=smoothstep(.128,.573,pathLength);
 float transparency=(.113+.22*angleFade)*smoothstep(.6,23.,tm);
 transparency+=.168*angleFade*smoothstep(177.,180.,take)*(1.-smoothstep(186.72,190.,take));
 float above=mix(1.17,.959,smoothstep(.8,23.,tm));
 alpha*=mix(above-transparency,1.08,smoothstep(34.,192.,abs(p.x-hinge.x)+abs(p.y)*.47));
 alpha+=.21*saturate(range*.00067);
 // The disturbed water at the split breaks the edge of the submerged plate.
 alpha+=.116*unrest*(wake-.56)+.061*shock;
 alpha*=(1.-waterEye)*(1.-sectionPlane.y);
 // Ease the distant sea into the backlit haze before the finite edge.
 alpha*=1.-(1.-smoothstep(27.,39.,tm))*smoothstep(1280.,3930.,range);
 gl_FragColor=vec4(sea,clamp(alpha,0.,1.));
}
