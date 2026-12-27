varying vec3 aim;
void main(){
 vec3 ray=normalize(aim);
 vec3 result=lowerOcean(ray,cameraPosition);
 // In the measurement view aim has unit camera-space Z. Its intersection
 // with the midplane therefore lies exactly at the ship's working range.
 float submerged=waterEye;
 vec3 through=cameraPosition+aim*sectionPlane.x;
 float level=through.z;
 if(submerged>.0001||sectionPlane.y>.0001){
  if(sectionPlane.y>.0001)level-=altitude(through.xy);
  result=column(ray,through,level,result);
 }
 if(sectionPlane.y>.0001){
  submerged=mix(submerged,1.-smoothstep(-.37,.29,level),sectionPlane.y);
  vec3 wash=vec3(.074,.181,.241)*exp(-.085*abs(level));
  result+=sectionPlane.y*(wash+vec3(.131,.231,.303)*exp(-.96*abs(level)));
 }
 if(submerged<.999){
  // The moon was below the 1912 horizon. The rim on the hull is
  // a soft photographic key, integrated into a diffuse silver sky.
  float sun=dot(ray,skyKey);
  vec2 milk=gauze(ray,tm);
  vec3 haze=mistline(ray);
  vec3 blue=wetCloud(ray,.38)*(.78+.243*milk.y);
  float silver=pow(saturate(dot(ray,breakDir)),21.);
  float x=ray.x-.361-.47*(ray.z-.21);
  float glint=noise2(vec2(47.*x-take*.009,ray.z*3.9))*.6+
             noise2(vec2(118.*x+take*.011,ray.z*3.74))*.4;
  blue+=vec3(.033,.053,.068)*silver*openingLight()*(glint-.4);
  blue=mix(haze,blue,smoothstep(-.024,.056,ray.z));
  if(sectionPlane.y>.0001){
   // Rays are not horizontal if the camera is submerged. Light the
   // above-water backdrop by elevation relative to the local surface.
   vec3 shore=horizon(sun)*vec3(.31,.352,.434);
   blue=mix(blue,max(blue,shore),sectionPlane.y*exp(-.027*abs(level)));
   blue+=vec3(.158,.285,.371)*exp(-1.27*abs(level))*sectionPlane.y;
  }
  result=mix(blue,result,submerged);
 }
 gl_FragColor=vec4(result,1.);
}
