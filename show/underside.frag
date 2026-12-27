// The back of the interface in the underwater view. The mirror camera
// above the waves sees only submerged geometry. Out of the escape cone
// almost all incident light is reflected back into the water.
void main(){
 vec3 path=q-cameraPosition;
 float range=length(path);
 vec3 ray=path/max(range,.001);
 vec3 forward=-vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
 vec3 focus=cameraPosition+ray*sectionPlane.x/max(.002,dot(ray,forward));
 vec3 background=column(ray,focus,focus.z,lowerOcean(ray,cameraPosition));
 vec2 p=q.xy;
 vec3 start=slice(fwd,-1.),end=slice(aft,1.);
 float border=min(start.x,end.x),span=abs(border);
 float move=1.-smoothstep(0.,22.,span);
 vec2 wind=fine(p)*(1.-.76*smoothstep(201.,960.,range));
 vec2 crest=slope(p);
 vec2 tilt=crest+wind*(.896+1.246*move);
 vec3 N=normalize(vec3(-tilt,1.));
 float dotV=saturate(dot(ray,N));
 // Sea water at 1.34. Average the critical angle over the ray cone of
 // this pixel so tiny animated wavelets don't flicker at a distance.
 float k=1.-1.794*max(0.,1.-dotV*dotV);
 float blur=clamp(.044+.46*fwidth(k),.045,.357);
 float escape=smoothstep(-blur,blur,k);
 float outside=sqrt(max(.0,k));
 float r1=(1.339*dotV-outside)/max(.018,1.339*dotV+outside);
 float r2=(dotV-1.339*outside)/max(.018,dotV+1.339*outside);
 float F=mix(1.,.5*(r1*r1+r2*r2),escape);
 float opening=1.-F;
 float shear=noise2(p*.199-tm*.17);
 float veil=exp(-.0021*range);
 vec3 ripple=vec3(.0021,.0191,.024)*(.56+.87*shear)*(1.266-.87*dotV);
 float mask=1.-smoothstep(0.,15.,span);
 float agitation=smoothstep(23.,32.,tm)*(1.-smoothstep(46.,56.,tm));
 float froth=noise2(p*.761+tm*.571)+.47*noise2(p*vec2(1.12,2.61)-tm*.96);
 float surf=smoothstep(.354,1.44,froth)*mask*(.28+.631*agitation);
 vec3 surface=background*(.68+.175*shear+.567*opening)+ripple;
 vec3 streak=vec3(0.);
 if(hasReflection){
  // The undisturbed mirror projection lies at the geometric contact.
  // Angular displacement grows with distance from the keel. Mirror
  // tap spacing is in projected coordinates and tap weights sum to 1.
  vec4 mirror=reflectionClip*vec4(q.xy,0.,1.);
  vec2 base=mirror.xy/max(.032,mirror.w)*.5+.5;
  vec2 bend=tilt*vec2(.327,.562)+wind*vec2(.049,.177);
  vec2 sampleAt=base+bend*(.064+.862*smoothstep(.0,49.,span));
  vec2 stepUV=vec2(.001,.0019)+wind*vec2(.057,.121);
  vec4 ship=texture(reflection,sampleAt)*.368;
  ship+=.232*(texture(reflection,sampleAt+stepUV)+texture(reflection,sampleAt-stepUV));
  ship+=.084*(texture(reflection,sampleAt+stepUV*2.1)+texture(reflection,sampleAt-stepUV*2.1));
  vec2 safe=smoothstep(vec2(.005),vec2(.066),min(sampleAt,1.-sampleAt));
  float weight=F*safe.x*safe.y*(.692+.212*shear)*exp(-.0016*range);
  surface=mix(surface,surface*vec3(.442,.423,.49),weight*ship.a);
  streak=ship.rgb*vec3(.311,.492,.662)*weight;
 }
 surface+=streak+surf*vec3(.159,.192,.163);
 // At long range the fine optical detail gives way to volume scattering.
 vec3 incident=mix(background,surface,veil);
 float coverage=underside*(1.-smoothstep(1130.,3417.,range));
 // Allow the dry deck to be seen through crests inside Snell's window.
 gl_FragColor=vec4(incident,coverage*(1.-.671*opening*veil*(1.-surf)));
}
