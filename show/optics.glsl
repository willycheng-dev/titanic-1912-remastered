// All coefficients refer to scene-linear energy except the final film curve.
// The image itself stays full resolution at every setting. Only glow is reduced.
uniform sampler2D negativeTex;
uniform vec2 stepUV;
uniform float compressed;
float lum(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
vec3 source(vec2 v){
 vec3 a=max(texture(negativeTex,v).rgb,vec3(0.));
 #ifdef COLUMN
 a=exchange(a,v);
 #endif
 if(compressed<.5||compressed>1.5)return a;
 return a*(a*(.305306011*a+.682171111)+.012522878);
}
#ifdef EXTRACT
uniform float knee;
vec3 solar(vec2 v){
 vec3 x=source(v);
 float key=max(max(x.r,x.b),x.g);
 float threshold=knee;
 #ifdef DAYLIGHT
 // A phone without float attachments rounds all direct glints down
 // to display white before halation. In the foam and wave footprint
 // alone, roll the knee down to recover the shoulder of that light.
 if(compressed<1.5)threshold*=mix(.623,1.,texture(negativeTex,v).a);
 #endif
 float soft=smoothstep(threshold*.54,threshold*1.54,key);
 return min(x,vec3(7.))*soft*mix(.12,1.,smoothstep(threshold*.6,threshold*2.4,key));
}
vec3 lightbox(vec2 v){
 vec2 d=stepUV*.56;
 return .25*(solar(v+d)+solar(v-d)+solar(v+d*vec2(1.,-1.))+solar(v+d*vec2(-1.,1.)));
}
#elif defined(DIFFUSE)
vec3 scatter(vec2 v){
 vec2 d=stepUV;
 vec3 a=texture(negativeTex,v).rgb*4.;
 a+=texture(negativeTex,v+d*vec2(-1.,1.)).rgb;
 a+=texture(negativeTex,v+d).rgb;
 a+=texture(negativeTex,v-d*vec2(-1.,1.)).rgb;
 a+=texture(negativeTex,v-d).rgb;
 return a*.125;
}
#else
uniform sampler2D halo0,halo1,halo2;
uniform float stock,printTime;
uniform vec3 exposureBias;
uniform float interior;
#ifdef DAYLIGHT
uniform sampler2D hazeTex;
uniform float hasDepth;
uniform vec3 beamColour;
uniform vec2 shadeStep;
// A sun glitter is smaller than a pixel, yet it can outshine the paper.
// Integrate the distant layer through an aperture only on the guided shot.
// The camera exports focus/near, focus/far and the radius at infinity.
// Deep samples never cross in front of the protected focal plane.
uniform highp sampler2D horizonDepth;
uniform highp vec3 aperture;
highp float distanceWeight(highp vec2 at){
 highp float z=textureLod(horizonDepth,at,0.).r;
 return 1.-mix(aperture.x,aperture.y,z);
}
vec3 recede(vec2 at,vec3 initial,out float back){
 back=0.;
 if(aperture.z<.56)return initial;
 float power=distanceWeight(at);
 float r=power*aperture.z;
 // Preserve both leads and the type on the back of the letter, even on
 // the tallest screens. Only the sea, sky and far deck can seed this disc.
 back=smoothstep(.53,.82,power)*smoothstep(.6,1.52,r);
 if(back<=0.)return initial;
 vec2 z=vec2(.73819,.67459);
 vec3 total=initial;
 float area=1.;
 // One golden-angle sequence for each pixel. The sample pattern does not
 // change with the clock, so a rewind reproduces exactly the same glints.
 for(int i=0;i<18;i++){
  vec2 offset=z*r*sqrt((float(i)+.632)/18.);
  vec2 p=at+offset*stepUV;
  float k=smoothstep(.422,.8,distanceWeight(p));
  vec3 x=source(p);
  total+=x*k;
  area+=k;
  z=mat2(-.737369,.67549,-.67549,-.737369)*z;
 }
 return mix(initial,total/area,back);
}
vec3 softened(vec2 uv){
 vec4 centre=texture(hazeTex,uv);
 vec3 x=centre.xyz*2.1;
 float w=2.1;
 for(int i=0;i<4;i++){
  vec2 d=vec2(i%2==0?-1.:1.,i<2?-1.:1.);
  vec4 a=texture(hazeTex,uv+d*shadeStep*.947);
  float t=1.-smoothstep(.006,.043,abs(centre.a-a.a));
  x+=a.rgb*t;
  w+=t;
 }
 return x/w;
}
#endif
vec3 combine(vec2 v){
 // Integrate three point spread radii. Broad scatter has a warmer tint.
 vec3 core=texture(halo0,v).rgb;
 vec3 halo=texture(halo1,v).rgb;
 vec3 veil=texture(halo2,v).rgb;
 vec3 energy=core*.25+halo*.37+veil*vec3(.55,.417,.33);
 return energy;
}
float pattern(vec2 pixel){
 return fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))));
}
vec3 nightPrint(vec3 x){
 // Chromatic compression above the shoulder, protect the inky blue toe.
 x=max(x,vec3(0.));
 float hi=max(max(x.r,x.g),x.b);
 vec3 colour=x/(1.+.67*x);
 vec3 neutral=vec3(1.-exp(-lum(x)));
 return mix(colour,neutral,.47*smoothstep(.68,3.5,hi));
}
// Reconstruct partial coverage only at a stair step. Estimate which
// neighbouring pixel is across the boundary, and check both diagonals
// along that row for a corner. Aligned edges and narrow ridges stay sharp.
// This pass is inactive when multisample coverage is available.
uniform int edgePass;
float density(vec3 a){return sqrt(max(.0,lum(a)));}
vec3 contour(vec2 v,vec3 c,vec3 e,vec3 w,vec3 n,vec3 s){
 float l=density(c);
 vec4 side=vec4(density(e),density(w),density(n),density(s))-l;
 vec4 d=abs(side);
 float a=max(d.x,d.y),b=max(d.z,d.w);
 float stepHeight=max(a,b);
 if(stepHeight<.064||stepHeight>.917||l>1.028)return c;
 bool horizontal=a>b;
 bool first=horizontal?d.x>d.y:d.z>d.w;
 vec2 across=horizontal?vec2(stepUV.x,.0):vec2(.0,stepUV.y);
 across*=first?1.:-1.;
 vec2 tangent=horizontal?vec2(.0,stepUV.y):vec2(stepUV.x,.0);
 vec3 opposite=horizontal?(first?e:w):(first?n:s);
 float contrast=density(opposite)-l;
 float other=min(horizontal?d.x:d.z,horizontal?d.y:d.w);
 float ridge=1.-smoothstep(.41,.876,other/stepHeight);
 if(ridge<.02)return c;
 float polarity=sign(contrast)/stepHeight;
 vec2 corners=(vec2(density(source(v+across+tangent)),density(source(v+across-tangent)))-l)*polarity;
 float turn=1.-smoothstep(.17,.82,min(corners.x,corners.y));
 float continuous=smoothstep(.173,.852,max(corners.x,corners.y));
 float crossSide=max(.0,horizontal?max(side.z*polarity,side.w*polarity):max(side.x*polarity,side.y*polarity));
 float coverage=smoothstep(.066,.19,stepHeight)*ridge*continuous*
                (.108*turn+.176*smoothstep(.182,.866,crossSide));
 vec3 x=mix(sqrt(max(c,vec3(.0))),sqrt(max(opposite,vec3(.0))),coverage);
 return x*x;
}
vec3 develop(vec2 v) {
 vec3 c=source(v);
 vec3 bloom=combine(v);
 vec2 g=v-.5;
 float radius=dot(g,g*vec2(1.14,.84));
 float falloff=1.-.37*radius-.81*radius*radius;
 vec3 color;
 if(compressed<.5){
  if(edgePass!=0){
   vec2 dx=vec2(stepUV.x,.0),dy=vec2(.0,stepUV.y);
   c=contour(v,c,source(v+dx),source(v-dx),source(v+dy),source(v-dy));
  }
  vec3 z=c*exposureBias+bloom*stock;
  color=pow(max(vec3(0.),nightPrint(z*falloff)),vec3(.467));
  color=mix(color,vec3(lum(color)),.12);
 }else{
  vec3 east=source(v+vec2(stepUV.x,.0)),west=source(v-vec2(stepUV.x,.0));
  vec3 north=source(v+vec2(.0,stepUV.y)),south=source(v-vec2(.0,stepUV.y));
  vec3 near=east+west+north+south;
  float rear=0.;
  #ifdef DAYLIGHT
  c=recede(v,c,rear);
  #endif
  // A single uncovered subpixel can return the whole solar disc. Apply
  // a soft shoulder to isolated radiance only. Coherent lines, sun and
  // wave trains retain their contrast. The halo pass still sees all energy.
  float peak=max(max(lum(east),lum(west)),max(lum(north),lum(south)));
  float glitter=.0;
  #ifdef DAYLIGHT
  // A rim of luminous froth or a glint may be narrower than a pixel.
  // MSAA resolves water coverage alongside energy, including the hull edge.
  if(interior<.5)glitter=1.-texture(negativeTex,v).a;
  #endif
  if(edgePass!=0 && glitter<.488)c=contour(v,c,east,west,north,south);
  float limit=.043+1.32*peak;
  float excess=max(0.,lum(c)-limit);
  float reduce=excess*excess/(excess+.18);
  c*=1.-reduce*(.969-.969*interior)*(1.-.74*glitter)/max(.0001,lum(c));
  float value=lum(c);
  vec3 positive=clamp(c-near*.25,vec3(-.091),vec3(.095));
  c+=positive*mix(.072,.147,interior)*(1.-rear)*smoothstep(.005,.09,value);
  c*=exposureBias;
  #ifdef DAYLIGHT
  if(hasDepth>.5){
   vec3 mist=softened(v);
   c*=1.-mist.z*.682;
   c*=exp(-mist.y*.34);
   c+=beamColour*(mist.x+.095*mist.y)*(.94-.57*smoothstep(.07,.55,value));
  }
  #endif
  // Cyan skylight in shadow, warm shoulder for lamps and sunlit skin.
  vec3 shade=vec3(.78,.937,1.077)+vec3(.12,.035,-.024)*interior;
  vec3 pearl=vec3(1.109,1.028,.957);
  vec3 light=mix(shade,pearl,smoothstep(.022,.33,value));
  c*=light;
  c+=stock*bloom*(1.-.48*smoothstep(.5,1.,value));
  if(glitter>.001){
   // Conserve the central glint, scatter the brightest fraction over
   // the neighbouring facets, and leave the black troughs untouched.
   vec3 disk=textureLod(halo0,v,0.).rgb;
   float scatter=smoothstep(.054,.77,lum(disk));
   c+=glitter*scatter*(.113*disk+.141*bloom)*vec3(.963,.997,1.035);
   if(compressed<1.5){
    float rim=smoothstep(.012,.39,lum(disk));
    vec3 glare=.312*disk+.346*bloom;
    c+=glitter*rim*glare*vec3(.907,.997,1.051);
   }
  }
  c*=mix(falloff,1.,.17);
  c=max(vec3(0.),c);
  float y=lum(c);
  float shoulder=compressed>1.5?.492:.69;
  float a=max(0.,(y-shoulder)/(1.-shoulder));
  float outY=min(y,shoulder)+(1.-shoulder)*(compressed>1.5?a/(1.+a):1.-exp(-a));
  c*=outY/max(y,.00001);
  float high=max(max(c.r,c.b),c.g);
  c=mix(vec3(outY),c,min(1.,max(0.,(1.-outY)/max(.0001,high-outY))));
  color=pow(c,vec3(.454545));
  color+=.252*color*(1.-color)*(color*2.-1.);
  color=mix(vec3(lum(color)),color,mix(.883,.987,interior));
  color-=color*(1.-interior)*(.21-.122*smoothstep(.08,.36,value))*(1.-smoothstep(.025,.314,value));
  color+=vec3(.009,.013,.016)*(1.-smoothstep(.0,.25,value));
 }
 float grain=pattern(gl_FragCoord.xy+mod(floor(printTime*24.),67.)*vec2(11.,13.))-.5;
 color+=grain*(.0024+.005*smoothstep(.04,.32,lum(color)));
 return clamp(color,0.,1.);
}
#endif
