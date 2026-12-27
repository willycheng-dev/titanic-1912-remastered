// Perspective through a flat air/brine interface (1.338) in metre units.
// Solve for the distance u from the eye's nadir to the point of entry.
// The tangent ratio h/D gives the apparent vertical distance. Preserve
// true positions and normals for extinction, fracture and shadow tests.
#define REFRACT_KEEL
uniform float take;
uniform vec2 sectionPlane;
uniform bool mirrorPass;
vec3 apparent(vec3 p){
 float h=cameraPosition.z;
 if(mirrorPass||h<9.||p.z>=0.||take<=175.||take>=193.)return p;
 float visible=smoothstep(9.,48.,h)*smoothstep(175.,179.2,take)
      *(1.-smoothstep(186.72,193.,take))*(1.-sectionPlane.y);
 float R=length(cameraPosition.xy-p.xy);
 float a=1.79*h*h;
 // f is concave. Start below the root so Newton iterates remain
 // on the incident ray even at a distant, almost tangential view.
 float u=max(R+p.z*inversesqrt(.79),R/(1.-p.z*inversesqrt(a)));
 for(int i=0;i<4;i++){
  float inv=inversesqrt(a+.79*u*u);
  u-=(u*(1.-p.z*inv)-R)/(1.-p.z*a*inv*inv*inv);
 }
 p.z*=mix(1.,h*inversesqrt(a+.79*u*u),visible);
 return p;
}
