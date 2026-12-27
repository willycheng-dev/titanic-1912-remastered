in vec3 world;
in vec2 slope;
uniform sampler2D grain;
uniform float focusPx;
out vec4 frag;
vec4 rnd(vec2 q){return texture(grain,q*(1./512.))-.5;}
float saltReflection(float nv){
 float c=sqrt(.78+nv*nv);
 return .5*(sq((nv-c)/(nv+c))+sq((1.78*nv-c)/(1.78*nv+c)));
}
void main(){
 vec3 d=world-eye;
 float dist=length(d);d/=max(.0001,dist);
 vec2 p=world.xy;
 vec2 uv=p-vec2(tick*10.87,0.);
 vec2 wind=mat2(.93,.367,-.367,.93)*uv;
 vec4 a=rnd(.273*uv+.34*tick),b=rnd(.89*uv+.63*a.rg-tick*.54);
 vec4 c=rnd(2.67*uv+.54*b.zx+tick*.78),e=rnd(.54*c.yz+wind*vec2(1.3,4.73)-tick*.811);
 vec4 f=rnd(wind*vec2(6.7,11.2)+e.zx*.4+tick*vec2(.87,1.89));
 float prox=1.-smoothstep(60.,190.,dist);
 // Re-evaluate the resolved waves at the pixel. Interpolating the stretched horizon grid
 // produces vertical bands that stay locked to the ship even as the wakes travel aft.
 float footprint=dist/(focusPx*max(.027,abs(d.z)));
 vec4 streaks=rnd(.0132*vec2(uv.x,0.)+vec2((p.y-.3*tick)*.0041,p.y*.0183-p.x*.0082));
 vec4 streaks2=rnd(vec2(p.x*.025+p.y*.011-.03*tick,p.y*.097+p.x*.17-.06*tick));
 float bend=.78*streaks.y+.41*streaks2.z;
 float cell=sqrt(footprint*dist/focusPx);
 vec4 live=longSwell(uv,tick,cell);
 vec4 small=bandAt((uv+.334*live.xy)*(1./7.81),2.,log2(max(1.,cell*7.62)),.1395);
 vec2 smoothSlope=live.xy;
 float fade=(.24+.76*(1.-smoothstep(1.34,40.,footprint)))*(.861+.456*bend);
 smoothSlope=mix(smoothSlope,slope,.21*(1.-smoothstep(12.,56.,dist)));
 vec2 ripple=small.xy*.763+a.xz*.091+b.yw*.084+c.wy*.119+e.rg*(.072+.06*gust)+f.ga*(.064+.05*gust)*prox;
 // Steep faces break up the backlight. A mipmapped short band limits
 // the frequencies at low grazing angles without locking to the mesh.
 vec2 gradient=(smoothSlope+ripple*(.86+.49*sat(live.w+.35)))*fade*(1.179+.11*bend);
 vec3 broken=breaker(p);
 float x=p.x,y=abs(p.y);
 float off=y-breadth(x);
 gradient.y-=sign(p.y)*broken.y*.26;
 gradient+=broken.x*vec2(-.022,.044)*sin(x*.175);
 float overWater=onDeck?1.-smoothstep(4.,25.,eye.z):.0;
 gradient*=1.+overWater*(.16+.21*sat(live.w*1.67));
 vec3 n=normalize(vec3(-gradient,1.));
 vec3 r=reflect(d,n);
 float ndv=max(.012,-dot(d,n));
 ndv=sqrt(min(1.,sq(ndv)+sq(.068+.222*smoothstep(.39,21.,footprint))));
 float fresnel=.023+.952*fifth(1.-ndv);
 vec3 horizon=vault(d,2.);
 if(!onDeck)horizon=throughWindow(horizon,d);
 float haze=smoothstep(11.2,106.,footprint);
 float unresolved=smoothstep(.19,3.7,footprint);
 float sun=sat(dot(r,keyLight));
 float shade=1.-.72*smoothstep(-1.7,.31,-p.y*keyLight.y)*(1.-smoothstep(.0,19.,off))*smoothstep(-2.,2.7,x)*(1.-smoothstep(254.,270.,x));
 vec3 reflection=mix(vec3(.016,.042,.079),mix(vault(r,2.46+1.82*dist/(70.+dist)),horizon*.381+skyIrradiance*.244,.77*unresolved),smoothstep(-.157,.268,r.z));
 if(!onDeck){
  vec3 window=throughWindow(vault(r,2.46),r);
  vec3 sky=mix(window,horizon*.381+skyIrradiance*.214,.77*unresolved);
  reflection=mix(skyIrradiance*vec3(.03,.068,.082),sky,smoothstep(-.157,.268,r.z));
 }
 float side=sign(p.y)*r.y;
 if(side<-.008){
  float ray=(breadth(x)-y)/side;
  float readX=x+ray*r.x;
  ray=(breadth(readX)-y)/side;
  readX=x+ray*r.x;
  float hit=ray*r.z;
  if(readX>0.&&readX<266.&&ray>0.&&hit<22.5){
   float flutter=.51*gust+5.*bend+.778*c.a;
   float shellFall=.77+.231*cos(hit*.677+flutter);
   vec3 hull=mix(vec3(.005,.009,.014),vec3(.163,.212,.274),smoothstep(9.8,14.,hit+flutter*1.6));
   hull=hull*shellFall+horizon*(.014+.04*smoothstep(.11,.47,abs(r.z)+.38*c.g));
   reflection=mix(hull,reflection,mix(.112,.976,smoothstep(5.,22.,hit+flutter*1.44)));
   sun=0.;
  }
 }
 vec3 light=skyIrradiance*.69+keyPower*(.317*max(.0,dot(n,keyLight))+.073);
 float crest=smoothstep(.37,1.56,world.z+.23*gust);
 vec3 deep=light*mix(vec3(.0039,.018,.031),vec3(.019,.078,.097),crest)*(.84+.27*a.a);
 // Broaden a reflected solar disc across its unresolved normal cone.
 // Integrate energy across that footprint instead of blinking a hard cutoff.
 float spread=1.+7.24*smoothstep(.087,3.8,footprint)+2.54*unresolved;
 float direct=21.41*pow(sun,2870./spread)/spread+1.34*pow(sun,298./sqrt(spread))/sqrt(spread)+.208*pow(sun,63.);
 direct*=.764+.52*smoothstep(-.26,.121,world.z+1.86*bend);
 // Compress glints into bright, wind-ruffled facets. Shadowed troughs
 // return much less light than an equally tilted face on a crest.
 float shoulder=smoothstep(-.52,.17,world.z+.47*live.w+.5*bend);
 float masking=overWater*(1.-smoothstep(5.,41.,footprint));
 direct*=mix(1.,(.32+1.56*shoulder)*(.87+.93*c.a+.531*b.x),masking);
 float keyVisibility=sat(shade*2.24);
 float nearLens=onDeck?(1.-smoothstep(10.,46.,eye.z)):.0;
 float horizonWind=sat(.524+.631*live.w+.451*world.z);
 float maskingView=smoothstep(-.094,.104,-dot(d,n))*smoothstep(-.165,.169,r.z);
 if(nearLens>.01 && sun>.67){
  // Match the three angular scales in the offline silverpath model:
  // solar disk convolved with the normal cone, aureole, and broad haze.
  float pixel=cell*.461;
  float sigma=.0098+.023*smoothstep(.018,.287,pixel)+.0082*smoothstep(.002,.078,pixel);
  float inv=.5/sq(sigma);
  float pulse=(inv*.0282+.511)*exp(-inv*(1.-sun));
  float aureole=1.187*exp((sun-1.)*177.)+.039*exp((sun-1.)*13.6);
  float scatter=.78+3.21*saltReflection(sat(dot(keyLight,n)));
  float windward=clamp(.771+1.42*bend+.996*c.x+.417*a.z,.31,1.67);
  float lane=(pulse*scatter+aureole)*maskingView*windward*(.418+.913*horizonWind);
  direct=mix(direct,lane*1.364,nearLens*.937);
 }
 vec3 reflected=reflection*fresnel*(.661+.434*smoothstep(-.09,.24,r.z));
 if(onDeck)reflected*=mix(1.,.509+.506*shoulder,masking);
 if(nearLens>.01){
  // Troughs lose the sky. Capillaries on exposed faces scatter the
  // silver cloud bank towards the lens, including the shaded side.
  float smith=.277+.691*smoothstep(.012,.312,ndv);
  reflected*=mix(1.,.208+smith*maskingView*(.513+.63*horizonWind),nearLens);
  float ridge=smoothstep(.41,.877,.44+.692*live.w+.414*world.z+.149*bend);
  float sideLight=pow(sat(dot(r,edgeLight)),11.);
  deep+=nearLens*light*vec3(.107,.173,.213)*ridge*ridge*(.613+.411*live.w+.496*sideLight);
 }
 if(onDeck)reflected+=keyPower*direct*keyVisibility*(.41+.71*pow(1.-sat(ndv),2.));
 else{
  float lane=sat(dot(r,cabinRift));
  float blur=.28+smoothstep(.08,.64,dist/focusPx);
  float wavelet=(6.13/blur)*pow(lane,614./blur)+.884*pow(lane,159.)+.091*pow(lane,55.);
  reflected=reflection*fresnel*(.881+.119*smoothstep(-.047,.26,r.z));
  reflected+=vec3(.964,.976,1.)*(.53+.9*fresnel)*wavelet;
  reflected+=keyPower*(1.03*pow(sun,1680.)+.08*pow(sun,294.));
 }
 float strands=rnd(uv*vec2(.14,.72)+b.ra*.49).z;
 float foamNoise=.52*b.r+.36*a.a+.274*c.r;
 float trail=exp(-abs(y-.327*x)/max(1.,.036*x))*exp(-max(.0,x-23.)*.0047)*smoothstep(-.88,2.,x);
 float wash=bell(y/(9.+max(.0,x-260.)*.11))*smoothstep(238.,265.,x)*exp(-max(.0,x-265.)*.004);
 float foam=dot(broken,vec3(.42,.961,.53))+.48*trail+.51*wash;
 float churn=prox*sat(.42*broken.x+broken.y);
 float xu=uv.x+.271*b.x+.044*e.y+.326*world.z;
 float yv=y-.089*x+.193*c.z+.041*e.w-.29*world.z;
 float stepSize=dist/focusPx;
 float projected=sqrt(stepSize*footprint);
 vec4 crests=textureLod(grain,vec2(xu*3.441-1.161*tick,yv*9.562+1.655*tick)/512.,log2(max(1.,projected*7.74)))-.5;
 vec4 ribbons=textureLod(grain,vec2((xu+.073*crests.w)*15.398+tick,(yv+.047*crests.z)*27.82+.36*tick)/512.,log2(max(1.,projected*18.5)))-.5;
 vec4 micro=textureLod(grain,(uv*vec2(88.641,87.481)+tick*vec2(3.44,4.187)+f.yx)/512.,log2(max(1.,stepSize*75.4)))-.5;
 float scatter=(.68*foam+.44*wash)*(.72+.93*strands+.66*foamNoise);
 float spray=.34*c.a+.44*e.z+.41*f.x;
 foam*=max(.0,.653+foamNoise*1.87+spray*.66+strands*.39);
 // Break only steep compressed crests, leaving the sheltered troughs dark.
 float compression=sat(.61*crest*sat(2.71*length(gradient))+.92*max(.0,live.w)+.291*small.w);
 float exposureBand=foamNoise+.164*world.z+.28*strands+.39*compression+.209*bend;
 float caps=smoothstep(.428,.871,exposureBand)*(.41+.59*crest);
 caps+=.842*nearLens*smoothstep(.202,.583,live.w+.286*small.w+.234*world.z+.561*foamNoise+.113*strands)*smoothstep(.16,.386,length(gradient));
 foam+=.338*caps*(.264+.736*(1.-smoothstep(1.16,6.94,footprint)));
 deep+=light*vec3(.049,.117,.143)*compression*(1.-unresolved*.73);
 float aeration=prox*(.89*e.x+.65*f.w+.56*rnd(uv*34.-tick*1.27).b);
 float surf=.573*crests.y+.734*ribbons.x+.561*micro.z;
 float airGap=smoothstep(.118,.44,crests.x*.86+.38*e.w+.521*ribbons.z+.354*micro.w);
 foam*=max(0.,1.+.43*aeration+churn*(.842*surf-.139-.798*airGap));
 float shell=smoothstep(.23,.612,foam+.326*strands+.37*spray);
 float froth=sat(.72*shell+.42*foam+.37*spray)*smoothstep(.041,.18,foam);
 vec3 water=shade*(deep+vec3(.013,.055,.069)*scatter)+reflected;
 float thin=churn*(.082+.18*airGap+.18*max(0.,-surf));
 float weight=sat(.65+.141*world.z+.255*crests.x+.316*surf+.221*micro.z);
 float rim=.141*smoothstep(.072,.277,micro.y+.364*ribbons.w);
 vec3 white=light*shade*vec3(1.27,1.345,1.343)*max(.14,.761+.67*foamNoise+.27*spray);
 white*=mix(vec3(1),vec3(.946,.991,1)*(.154+.979*weight+rim),churn);
 water+=light*shade*vec3(.018,.083,.104)*churn*sat(.438+.83*spray+.394*crests.w);
 froth*=1.-.73*thin;
 vec3 L=mix(water,white*(1.+.36*aeration),sat(froth*.73+min(1.,foam)*.27-.18*smoothstep(.21,.49,-aeration)));
 vec3 seam=(skyIrradiance*vec3(.037,.059,.093)+horizon*.142)*(.854+.504*bend);
 vec3 milky=mix(skyIrradiance,horizon,.67)*.688;
 float mist=1.-exp(-.000384*max(.0,dist-129.));
 if(onDeck){
  L=seaAir(mix(L,seam,haze),d,dist,world);
 }else L=mix(mix(L,seam,haze),milky,mist);
 float elevated=smoothstep(14.,125.,eye.z);
 float extinction=mix(865.,1432.,elevated);
 if(dist>extinction)L=mix(L,onDeck?bankColour(d):skyline(d,horizon),smoothstep(extinction,mix(1360.,4028.,elevated),dist));
 // The linear colour plate uses alpha to preserve glints from the water.
 frag=vec4(display(L),onDeck?.0:1.);
}
