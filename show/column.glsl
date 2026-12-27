// Single-scattering approximation in a slab centred on the hull.
// Integrate the visibility of the key light along the sight line. Its
// occluders are the moving shell, funnels and torn decks, from Eclipse.
// Everything travels with the water or light, never the screen.
float waterShadow(vec3 q){
 float d=max(abs(q.x-.5),max(abs(q.y-.5),abs(q.z-.5)));
 return mix(texture(poolMap,q),1.,smoothstep(.429,.494,d));
}
float curtain(vec3 focus,vec3 dir,float distanceToEye){
 if(!hasDepth)return 1.;
 vec3 center=(keyClip*vec4(focus,1.)).xyz*.5+.5;
 vec3 stepAlong=(keyClip*vec4(dir,0.)).xyz*.5*min(22.45,.082*distanceToEye);
 float v=0.;
 // Sample jitter is stationary. Dithering replaces coherent venetian
 // blinds at the edge of a shadow, with no sparkle under a static lens.
 float shift=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 for(int i=0;i<8;i++){
  float along=float(i)-3.5+shift;
  v+=waterShadow(center+stepAlong*along);
 }
 return .57+.43*v*.125;
}
vec3 column(vec3 ray,vec3 focus,float level,vec3 deep){
 // A sight line through the underside may reach the interface before
 // the subject plane. Truncate the illuminated slab smoothly in metres.
 // Projecting a plane with negative depth clamped to zero stretched every
 // wavelet above the waterline into an infinitely long stripe.
 float elev=max(.049,ray.z);
 float eye=max(0.,-cameraPosition.z);
 float surface=eye/elev;
 float span=length(cameraPosition-focus);
 float width=clamp(.182*span,7.6,94.);
 float h=max(0.,width-abs(surface-span))/width;
 float toWater=min(span,surface)-h*h*width*.25;
 float incidence=(1.-sectionPlane.y)*smoothstep(.049,.214,ray.z)*smoothstep(.6,22.,eye);
 float cutoff=incidence*(1.-smoothstep(-1.12,.41,(surface-span)/width));
 focus=mix(focus,cameraPosition+ray*max(1.,toWater-.052*span),incidence);
 float depth=-focus.z;
 float d=max(0.,mix(clamp(depth,plumb-132.,plumb+140.),-level,sectionPlane.y));
 float abyss=smoothstep(215.,552.,d);
 if(abyss>=.9999)return deep;
 float top=exp(-.0225*d);
 float green=exp(-.0164*d);
 float blue =exp(-.0113*d);
 // Trace a refracted path to the surface for a second, slowly moving
 // field. The width of the shafts broadens with distance from that surface.
 vec3 L=normalize(vec3(.271,-.584,.764));
 vec2 origin=focus.xy+d*(L.xy/L.z);
 vec2 q=vec2(dot(origin,vec2(.961,-.277)),dot(origin,vec2(.277,.961)));
 q*=vec2(.0339,.019);
 float broad=noise2(q*.52+vec2(.006,-.034)*tm);
 q.x+=.48*broad;
 float beam=noise2(q*2.13+vec2(-.036,.024)*tm);
 float streak=noise2(q*vec2(6.24,3.31)+vec2(.055,.02)*tm);
 float shafts=.55*beam+.28*streak+.17*broad;
 float patina=1.;
 if(cutoff>.0002){
  // Beyond Snell's window the sea surface returns dark water. Inside it,
  // the wind swell opens and closes small windows in the reflected field.
  vec2 hit=cameraPosition.xy+ray.xy*surface;
  vec2 tilt=slope(hit);
  vec3 lap=normalize(vec3(-tilt,1.));
  float angle=dot(lap,ray);
  float fresnel=smoothstep(.561,.761,angle);
  float frost=.62*noise2(hit*.266+tm*.08)+.38*noise2(hit*.632-tm*.13);
  float diffusion=exp(-.0059*surface);
  float below=.279+.295*frost+.204*noise2(hit*.049+tm*.044);
  float tide=mix(below,1.52+.394*frost,fresnel);
  patina=mix(1.,mix(.559+.62*smoothstep(.517,.797,ray.z),tide,diffusion),cutoff);
 }
 float alignment=pow(saturate(.27+.69*dot(ray,L)),2.714);
 float silver=(.044+.414*pow(shafts,2.62))*(.584+.714*broad);
 float direction=.593+.476*alignment;
 vec3 base=vec3(.0034*top,.045*green,.093*blue)*(.69+.72*broad);
 vec3 haze=vec3(.085*top,.258*green,.309*blue)*(.68*alignment+.116);
 vec3 near=vec3(.122*top,.388*green,.512*blue)*direction*silver;
 // A cool residual fill keeps the edge of a sinking section legible
 // without continuing the bright water-surface shafts into the abyss.
 vec3 veil=(base+haze+near)*curtain(focus,ray,sectionPlane.x);
 float facing=.227+.773*saturate(.52+.48*ray.z);
 vec3 floorLight=vec3(.00061,.0049,.0108)*facing;
 return mix(floorLight+veil*patina,deep,abyss);
}
