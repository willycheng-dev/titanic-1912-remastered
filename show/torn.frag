varying vec3 v,n,raw;
varying vec4 c;
flat varying float alloy;
uniform float part,span;
uniform vec3 aft,fwd;
uniform float lens;
uniform bool ribs,mirrorPass;
float seamEdge(float x){ return abs(fract(x+.5)-.5); }
// In ship space one horizontal plate wraps across a pair of strakes.
// Integrate the two fine rows of rivet heads over a pixel's footprint.
void afterPlates(inout vec3 N, inout vec3 pigment, float d, inout vec2 patina){
 float fadeIn=smoothstep(129.65,132.69,raw.x)*smoothstep(6.37,8.61,raw.z)
             *(1.-smoothstep(13.71,14.07,raw.z))*(1.-smoothstep(46.,95.,d));
 vec3 line=vec3(cos(aft.z),0.,sin(aft.z)),up=vec3(-line.z,0.,line.x);
 if(abs(dot(N,line))<.33 || fadeIn<=0.)return;
 float y=raw.y, z=raw.z;
 vec3 shellN=normalize(line+vec3(0.,y*(.204+.00536*y*y),0.)+up*min(.0,(z-9.27)*.209));
 vec3 side=normalize(cross(up,shellN));
 float arc=y*(1.+.0128*y*y),ledge=z+.024*y*y;
 float l=(ledge-.067)*.764,h=arc*.143+.287*floor(l);
 float ex=max(.0061,.51*d/max(lens,1.));
 float joint=exp(-square(min(seamEdge(h)*6.99,seamEdge(l)*1.309)/ex))*min(1.,.015/ex);
 float stud=exp(-square(length(vec2(seamEdge(l-.057)*1.31,seamEdge(arc*6.75)*.148))/ex))*min(1.,.012/ex);
 float crown=exp(-square(length(vec2(seamEdge(l+.064)*1.31,seamEdge(arc*6.75+.5)*.148))/ex))*min(1.,.012/ex);
 float salt=.36*noise2(vec2(2.27*arc,.66*ledge))+.24*noise2(vec2(arc*7.91,ledge*12.53))
            +.4*noise2(vec2(arc*23.1,ledge*.59));
 float time=take-201.;
 float flow=noise2(vec2(arc*1.21-time*.9,ledge*2.5));
 float wet=noise2(vec2(arc*1.92-time*1.78,ledge*27.61+.62*time+flow*2.27));
 float rain=(smoothstep(.62,.915,wet)*.42+max(0.,flow-.52)*.43)*(1.-smoothstep(.016,.052,ex));
 shellN=normalize(shellN+up*(.032*(salt-.5)+.081*(wet-.41)+joint*.209+stud*.35-crown*.28)
                 +side*(.057*(flow-.5)-.21*rain+.18*(stud+crown)));
 N=normalize(mix(N,shellN,fadeIn));
 pigment*=1.+fadeIn*(.57*(salt-.47)-.59*joint+.49*stud+.24*crown-.25*rain);
 patina=vec2(fadeIn,fadeIn*(.041*rain+.009*(stud+crown)));
}
void main(){
 if(mirrorPass&&(underside>0.?v.z>.017:v.z<0.))discard;
 float side=raw.x-seam(raw);
 if(!ribs&&side*part<0.)discard;
 vec3 N=normalize(n),V=normalize(cameraPosition-v);
 vec3 D=keyVector;
 int t=int(alloy+.5);
 float depth=max(0.,-v.z),d=length(cameraPosition-v);
 float footprint=d/max(lens,1.);
 float distant=smoothstep(.062,.69,footprint);
 vec3 iron=vec3(1.,0.,.0);
 if((t==1||t==4)&&!ribs) {
  float a=part<0.?fwd.z:aft.z;
  float along=dot(N.xz,vec2(cos(a),sin(a)));
  float front=saturate(abs(dot(N,V)));
  iron=plateOptics(raw,along,footprint*mix(2.81,1.,sqrt(front)));
 }
 float w=submerge(v);
 float ao=clamp(c.a,.08,1.);
 vec3 base=pow(max(c.rgb,vec3(.001)),vec3(2.12));
 vec2 patina=vec2(0.);
 if(raw.x>129.65&&raw.z>6.37&&raw.z<14.07&&d<95.){
  if(raw.x>134.51&&abs(raw.y)<.211&&raw.z>10.958&&raw.z<11.156)t=5;
  if(t==5&&abs(raw.z-11.057)<.28)base=vec3(.721,.398,.039);
  if(t==1)base+=vec3(.005,.008,.013);
  if(t==1||t==2||t==5)afterPlates(N,base,d,patina);
 }
 float keyLight=shadowAt(v,N,1.19);
 float rim=pow(saturate(1.-abs(dot(V,N))),3.);
 float nh=saturate(dot(N,normalize(skyKey+V)));
 float hit=saturate(dot(N,D));
 float glow=saturate(dot(skyKey,N));
 float rolloff=1.-smoothstep(215.,585.,d);
 float waterDist=v.z-altitude(v.xy);
 float waterline=1.-smoothstep(.016,1.2,abs(waterDist));
 float shell=1.-smoothstep(12.,22.,raw.z);
 float wave=noise2(v.xy*.65+tm*.84);
 // Low sky key, cool skylight, bounced ocean, and warm light from cabins.
 vec3 lamp=vec3(1.,.476,.142);
 vec3 daylight=vec3(.079,.147,.22)*(.79+.43*N.z)+vec3(.59,.64,.73)*hit*.55*(.23+.77*keyLight)
               +vec3(.60,.769,1.)*(.21+.88*glow)*glow;
 vec3 colour=base*daylight*(.31+.69*ao)*ao*(.81+.19*keyLight);
 colour+=vec3(.086,.172,.252)*rim*ao*(.29+.88*glow);
 float wet=saturate(.5-v.z*.076);
 float mirror=(t==19||t==21)?1.:.13+.28*wet;
 colour+=vec3(.52,.73,1.)*(rim+.15)*mirror*(pow(nh,31.)*1.31+pow(nh,132.)*4.8)*ao;
 float proximity=smoothstep(-.3,1.8,v.z);
 float power=proximity*(1.-smoothstep(180.83,181.63,take));
 if(t==1||t==4||t==2){
  vec2 steel=raw.xz*vec2(.132,.576);
  steel.x-=smoothstep(128.,133.7,raw.x)*abs(raw.y)*.115;
  steel.x+=floor(steel.y)*.49;
  vec2 f=abs(fract(steel+.5)-.5);
  float join=1.-smoothstep(.001,.027+fwidth(f.y),min(f.x*2.8,f.y));
  colour*=1.-rolloff*(1.-patina.x)*((.082-dust(floor(steel))*.151)+join*.24);
 }
 colour+=vec3(.51,.76,1.)*patina.y*ao;
 if((t==1||t==4)&&!ribs){
  colour*=mix(1.,iron.x,.63);
  colour+=vec3(.013,.027,.042)*iron.y*(.14+.86*hit)*ao;
 }
 // A close pass along the waterline sees both the proud iron rivets and
 // the cold reflected opening between the ice and the dark plating.
 if((t==1||t==4)&&!ribs&&d<54.&&raw.z<11.9&&v.z>-.67&&take<180.83){
  float fade=(1.-smoothstep(27.,54.,d))*smoothstep(.105,.63,abs(N.y))*
             smoothstep(-.64,.361,v.z)*(1.-smoothstep(10.45,11.9,raw.z));
  float exposure=footprint*mix(2.56,1.,sqrt(saturate(abs(dot(V,N)))));
  float turn=raw.x+134.55-.082*raw.y;
  float course=raw.z-.55*square(saturate((81.-turn)/81.));
  float band=course*.727;
  vec2 plate=vec2((turn+floor(band)*2.67)*.13,band);
  float width=max(.008,.62*exposure);
  vec2 ledge=(fract(plate+.5)-.5)*vec2(7.692,1.376);
  float lap=min(abs(ledge.x),abs(ledge.y));
  vec2 cap=vec2(seamEdge(band-.059)*1.376,seamEdge(turn*6.15)*.1626);
  vec2 bolt=vec2(seamEdge(band+.049)*1.376,seamEdge(turn*6.15+.49)*.1626);
  float stud=exp(-min(dot(cap,cap),dot(bolt,bolt))/square(width*1.46))*min(1.,.015/width);
  float seamLight=exp(-square((lap-.023)/(width*1.32)))*min(1.,.014/width);
  float gutter=exp(-square(lap/width))*min(1.,.018/width);
  float scour=noise2(vec2(turn*3.77,raw.z*.72))*.52+noise2(vec2(turn*14.63,course*3.39))*.48;
  float stipple=noise2(vec2(turn*31.15,course*76.04))-.5;
  float film=(1.-smoothstep(.014,.058,exposure));
  float streak=noise2(vec2(turn*23.99,course*.35+tm*.215));
  float fineWear=noise2(vec2(turn*12.9+scour*.64,course*41.76-.81*stipple));
  float pock=(.41*stipple+.146*(streak-.52)+.25*(fineWear-.55))*film;
  float wash=noise2(vec2(turn*1.64-tm*1.78,6.92*course+1.22*scour+.284*tm));
  float wetGlass=smoothstep(.49,.86,wash*.327+.267*streak+.31*fineWear+.19*scour);
  float facing=saturate(abs(dot(V,N)));
  float edge=pow(1.-facing,2.38);
  float side=.39+.48*scour+.39*pock;
  float drift=smoothstep(149.9,152.,take)*(1.-smoothstep(158.,161.5,take));
  float back=drift*smoothstep(.1,.87,N.y)*(1.-smoothstep(51.,90.,abs(v.x-sluice.x)));
  vec3 plateTone=colour*(.823+.39*(scour-.5)+pock-.51*gutter-.19*stud+.156*iron.z);
  vec3 shine=vec3(.098,.161,.212)*(.33+.67*side);
  plateTone+=shine*((.16+.27*side)*stud+.14*seamLight+(.051+.072*back)*(wetGlass*film)+
     back*(.287+.238*edge)*(.204+.62*side)*(.217+.436*wetGlass));
  plateTone+=vec3(.013,.027,.038)*back*max(0.,1.-abs(waterDist-.44)*.578)*(.52+.48*scour);
  colour=mix(colour,max(vec3(.00028),plateTone),fade);
 }
 // The name and port of registry are individual relief meshes. Give
 // them a burnished response even after the power has failed.
 if(t==8&&raw.x>133.&&raw.z<10.65){
  float leaf=noise2(raw.yz*vec2(7.2,12.4));
  colour*=.78+.61*leaf;
  colour+=vec3(1.,.78,.35)*(.133+.065*leaf+.27*pow(nh,17.))*ao;
 }else if(t==29){
  colour+=vec3(.31,.39,.48)*(.02+base)*(.64+.36*abs(dot(V,N)));
 }
 // Use the shipwright's actual port positions for the lower body.
 // Side openings are not a second grid painted over the plating.
 float station=raw.x+span;
 float sheer=3.1*square(max(0.,(130.-station)/130.))+1.8*square(max(0.,(station-140.)/129.));
 bool casement=station>51.&&station<194.7&&abs(raw.y)>11.5&&abs(raw.z-sheer-10.69)<.46;
 if((t==21||t==19||t==51)&&!casement&&(raw.z>9.82||abs(raw.y)<1.65)){
  vec2 addr=floor(raw.xz*vec2(.668,.35)+vec2(0.,.1));
  float bulb=service(addr,station)*proximity;
  float room=dust(addr+vec2(31.7,4.4));
  colour+=mix(lamp,vec3(1.,.689,.385),room)*(t==19?1.79:3.65)*bulb*(.19+.94*ao);
 }else if(t==1&&raw.z>.32&&!ribs&&power>.0){
  float warm=smoothstep(.94,4.32,raw.z)*(1.-smoothstep(8.4,11.7,raw.z));
  float staff=noise2(raw.xz*vec2(.133,1.3));
  colour+=lamp*power*warm*(.004+.022*staff*staff)*saturate(abs(N.y)*1.23);
 }
 float deckPool=exp(-square((raw.z-16.)*.19));
 colour+=base*lamp*power*(.22+.58*deckPool)*(.19+.62*noise2(raw.xy*vec2(.21,.075)))*ao;
 if(t==3&&power>.0){
  // Twin deck floodlights illuminate the charcoal-stained buff
  // plating from below. The four elliptical shells rake aft.
  float root=station<96.?76.:station<131.?112.:station<166.?147.5:182.5;
  float dx=station-root-4.5+(42.5-raw.z)*.187;
  float high=raw.z+dx*.18;
  vec3 buff=pow(base,vec3(.82))*vec3(.883,.493,.197);
  vec3 face=normalize(vec3(dx*.642,abs(raw.y),.341));
  vec3 pos=vec3(dx,abs(raw.y),high-20.5);
  vec3 left=vec3(-6.1,10.29,0.)-pos;
  vec3 right=vec3(7.98,9.6,0.)-pos;
  float l=saturate(dot(face,normalize(left)));
  float r=saturate(dot(face,normalize(right)));
  float light=l*1.78/(.65+.0028*dot(left,left))+r*1.01/(.79+.0037*dot(right,right));
  float grime=noise2(vec2(dx+.27*raw.y,high*.13)*5.46);
  float soot=smoothstep(30.1,37.5,high+.979*grime);
  float falloff=1.-.43*soot-.107*grime;
  float taper=1.-smoothstep(30.3,44.9,high);
  float throat=abs(fract((high-23.55)/1.814+.5)-.5);
  float ring=1.-smoothstep(.003,.024+.4*fwidth(throat),throat);
  float lap=1.-smoothstep(.003,.022+.35*fwidth(throat),abs(throat-.017));
  float skin=(.21+.83*light)*(.48+.52*ao)*falloff*taper;
  colour+=buff*power*skin*(1.-ring*.28+lap*.17);
  colour+=vec3(.069,.125,.161)*power*glow*keyLight*rim;
 }
 if(ribs){
  colour*=.49+.52*ao;
  float lip=(t==11?.39:.11)*(.65*max(0.,dot(N,normalize(vec3(.28,.66,.78))))+.9*rim);
  colour+=vec3(.12,.32,.51)*lip*ao;
 }
 // Wind strips water from the newly exposed underwater paint.
 // The flow falls in world Z as the keel rolls up through vertical.
 // Keep it independent of the dry plate texture in the ship frame.
 if((t==1||t==4)&&v.z>-.5&&raw.z<12.){
  float emerge=smoothstep(-.5,1.62,v.z)*(1.-smoothstep(5.,12.,raw.z));
  float line=abs(N.y)>abs(N.x)?v.x:v.y;
  float screen=1.-smoothstep(.19,.59,d/max(1.,lens));
  float fold=noise2(vec2(1.47*line,.262*v.z+.59*take));
  float run=noise2(vec2(5.13*line+.41*fold,1.37*v.z+5.43*take));
  float film=screen*smoothstep(.35,.873,fold*.6+run*.64)*(.54+.46*wave);
  if(t==4) colour*=mix(vec3(1.),vec3(.496,.689,.817),.64+.33*emerge);
  vec3 rime=vec3(.369,.591,.79);
  float strip=pow(saturate(dot(N,normalize(V+vec3(.36349,-.90517,.2244)))),26.);
  colour+=emerge*rime*(.006+.048*rim+.036*film+.069*strip)*(.16+.84*ao);
 }
 float breakage=smoothstep(29.,30.3,tm);
 float split=1.-smoothstep(.08,2.8,abs(side));
 colour=mix(colour,colour*vec3(.38,.42,.44),split*breakage);
 colour+=vec3(.097,.131,.157)*split*breakage*pow(nh,15.);
 colour=mix(colour,horizon(dot(skyKey,-V))*.55,1.-exp(-d*.00034));
 // An attenuated shaft in the shallows gives way to a grazing rim at depth.
 float shaft=.54+.46*sin(.032*raw.x+tm*.32+v.y*.037);
 vec3 shallow=(colour*vec3(.162,.454,.773)+vec3(.0016,.017,.036))*(1.1+.41*shaft);
 if(tm<0. && raw.y>.4 && raw.z<0. && raw.x<-18. && d<48.){
  float scour=noise2(raw.xz*vec2(.48,13.7)+vec2(0.,.17*sin(raw.x*.77)));
  float seam=seamEdge(.94*raw.z);
  float wear=1.-.43*(1.-smoothstep(.008,.041,seam))+.27*(scour-.5);
  float grain=noise2(raw.xz*vec2(4.28,3.19));
  wear+=.21*(grain-.5)-.21*(1.-smoothstep(.0009,.0041,seamEdge(raw.x*.142+floor(raw.z*.94)*.31)));
  float grazing=(1.-smoothstep(17.,48.,d))*smoothstep(-10.,-2.,raw.z)
               *(1.-smoothstep(-46.,-18.,raw.x))*(1.-smoothstep(-.41,0.,raw.z));
  shallow+=vec3(.036,.017,.020)*wear*grazing;
  shallow*=1.+.36*grazing*(wear-1.);
  shallow=mix(shallow,vec3(.06,.28,.34),.62*smoothstep(6.,26.,d)*grazing);
 }
 if(depth<119.){
  // Crossed bands projected from the waves, softened by extinction
  // and by the actual width of a receptor on the shell.
  vec2 film=vec2(v.x+.39*v.y-.43*v.z,v.z+.22*v.y);
  vec2 slow=film*vec2(.145,.24)+vec2(tm*.26,-tm*.27);
  float filmGrain=noise2(slow+tm*.075);
  vec2 turn=mat2(.739,-.674,.674,.739)*slow;
  float bands=noise2(turn*2.61+filmGrain*.971)+.27*noise2(slow*5.28-tm*.28);
  float front=1.-smoothstep(.014,.136,abs(bands-.655));
  float bent=1.-smoothstep(.009,.092,abs(filmGrain+.214*bands-.64));
  float caustic=(.64*front+.49*bent+1.22*front*bent)*(.29+.71*filmGrain);
  float attenuation=exp(-depth*.038)*(1.-smoothstep(81.,119.,depth))*(1.-smoothstep(160.,493.,d));
  shallow+=vec3(.006,.025,.042)*caustic*attenuation*ao*(N.z*.36+.64)*(.13+.87*keyLight);
 }
 // Backscattered steel stays cool and desaturated. The narrowed
 // grazing light leaves one bright lip on deck fittings as they pass.
 vec3 flash=vec3(.044,.28,.49);
 float prowl=exp(-square((raw.x+83.*cos(.116*tm))*.013));
 float graz=pow(saturate(dot(N,keyVector)),1.27);
 float spill=exp(-square((raw.x-49.*sin(.094*tm)+12.*N.z)*.034));
 vec3 spot=vec3(.014,.061,.114)*(.102+graz*.79+.74*prowl)*(.234+1.19*pow(base,vec3(.63)))*(.25+.75*ao);
 spot+=flash*rim*(.061+.214*glow+.173*prowl)*ao;
 spot+=vec3(.002,.031,.061)*spill*ao*graz*(.45+.8*base);
 spot*=.79+.27*shaft+.032*(1.-distant)*sin(raw.x*2.43+.6*raw.y);
 spot+=vec3(.00071,.0063,.0112)*(pow(nh,11.)+glow*.32);
 vec2 rel=vec2(raw.x+.39*raw.z,raw.y);
 float focus=.55*sin(tm*.104)-.36*cos(tm*.173);
 float glowLine=exp(-square((rel.x-125.*focus)*.021));
 float across=exp(-square((rel.y+7.*sin(tm*.161))*.053));
 float brush=.32+.88*glowLine*across+.16*shaft;
 float key=saturate(dot(N,normalize(keyVector+V)));
 float facing=saturate(dot(N,keyVector));
 float flashMetal=t==19||t==21||t==11?1.3:.73;
 float sheen=flashMetal*(pow(key,31.-8.*distant)*.41+pow(key,132.-56.*distant)*1.83)*(1.-.57*distant);
 vec3 reflected=vec3(.047,.272,.441)*(sheen+rim*pow(facing,.57)*1.09);
 vec3 direct=(.067+.857*pow(base,vec3(.67)))*vec3(.076,.211,.288);
 float grazing=pow(1.-abs(dot(V,N)),4.);
 vec3 extinction=mix(vec3(1),vec3(.56,.88,1.04),smoothstep(104.,434.,d));
 spot*=.314+.429*keyLight;
 spot+=brush*keyLight*ao*(reflected+.918*direct*facing);
 spot+=flash*grazing*(.024+.16*max(.0,-dot(N,keyVector)))*ao;
 spot*=extinction*mix(1.,.62,split*breakage);
 // Attenuated blue return from the broad facets of wet painted steel.
 // The hull tone and final shadow are both textured, including the red
 // antifouling band. Rolled seams catch grazing light below the water.
 if((t==1||t==4)&&!ribs){
  spot*=iron.x;
  spot+=vec3(.034,.091,.122)*ao*keyLight*(iron.y*(.125+.59*graz)+.08*iron.z*graz);
  spot=mix(spot,spot*vec3(1.26,.984,.893),.73*(1.-smoothstep(-1.6,0.,raw.z)));
 }
 if(t==5||t==7||t==8){
  spot+=vec3(.058,.065,.047)*ao*(.21+.73*graz)*(.18+.82*keyLight);
 }
 // High-frequency fittings subtend less than a pixel in the long
 // tracking views. Roll off isolated mirror peaks in scene-linear space.
 float powerBlue=max(spot.z,max(spot.y,spot.x));
 spot/=1.+(1.43+4.35*distant)*max(0.,powerBlue-.073);
 float luma=dot(spot,vec3(.21,.71,.08));
 spot=mix(spot,vec3(luma)*vec3(.788,1.01,1.22),.21);
 spot*=1.146;
 float distanceCue=smoothstep(320.,1520.,d);
 vec3 bottom=spot*(1.-.47*distanceCue)*(1.-.37*smoothstep(3681.,3800.,depth)*(1.-smoothstep(-10.,1.,raw.z)));
 vec3 under=mix(shallow,bottom,smoothstep(39.,405.,depth));
 under=mix(under,lowerOcean(-V,v),.058+.29*distanceCue);
 if(take>=182.016&&take<182.79&&w<1.){
  float arcLight=copper()*exp(-square(length(v-vec3(0.,0.,9.))*.019));
  colour+=vec3(.93,.21,.047)*arcLight*(base+.12)*(.22+saturate(N.x));
 }
 if(fault.w>.0001&&w<1.){
  vec3 delta=fault.xyz-v;
  vec3 ray=normalize(delta);
  float hot=pow(max(.0,dot(ray,reflect(-V,N))),34.);
  float light=.13+max(.0,dot(ray,N));
  colour+=vec3(.63,.79,1.)*(1.42*base*light+.079*light+.52*hot)*ao*fault.w/(1.+dot(delta,delta)*.0047);
 }
 if(distress.w>.0001&&w<1.){
  vec3 delta=distress.xyz-v;
  vec3 light=normalize(delta);
  float hot=pow(max(.0,dot(light,reflect(-V,N))),42.);
  float gain=distress.w/(1.+dot(delta,delta)*.000081);
  colour+=vec3(1.,.85,.61)*gain*ao*(base*(.19+1.12*max(.0,dot(N,light)))+.22*hot);
 }
 // From the open air the apparent path through moving water grows
 // quickly at a grazing angle. Keep the side-section useful for navigation.
 if(waterEye<.999 && w>.001 && sectionPlane.y<.999){
  float path=max(-waterDist,0.)/max(.54,sqrt(.442+.558*V.z*V.z));
  float breakView=smoothstep(177.,183.,take)*(1.-smoothstep(185.,190.,take));
  float strength=breakView*smoothstep(.14,.42,V.z);
  float transfer=1.-exp(-path*(.024-.005*breakView-.003*strength));
  under*=1.+vec3(.382,.546,.594)*strength;
  vec3 haze=vec3(.0027,.0074,.014)+.36*lowerOcean(-V,v)*.078;
  under=mix(under,haze,transfer*(1.-.39*sectionPlane.y)*(1.-waterEye));
 }
 colour=mix(colour,under,w);
 // Short reflected crests cling to the wet plating. The broad
 // turbulence only develops while the liner is actually going under.
 float broad=1.-smoothstep(21.,37.2,tm);
 if(waterline>.0&&broad>.0){
  vec2 rush=vec2(v.x*.92+v.y*.57-tm*.447,v.z*5.13+.4*tm);
  float stipple=noise2(rush*2.69+wave*1.8);
  float rib=noise2(rush+stipple*.65);
  float broken=smoothstep(.265,.875,rib*.53+stipple*.28+wave*.32);
  float front=1.-smoothstep(.036,.137+.459*broken,abs(waterDist-.104*rib));
  float trickle=exp(-2.94*abs(waterDist))*(.061+.204*broken);
  colour+=broad*shell*waterline*(vec3(.021,.052,.069)*stipple+vec3(.052,.094,.146)*trickle);
  waterline=mix(waterline,front*(.11+.76*broken),broad);
 }
 colour=mix(colour,vec3(.19,.388,.54)*(.4+wave),waterline*(.43+.46*wave)*shell);
 gl_FragColor=vec4(max(colour,vec3(0.)),1.);
}
