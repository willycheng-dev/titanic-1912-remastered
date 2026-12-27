in vec2 offset;
flat in vec4 ink;
flat in float vein;
flat in vec2 chord;
uniform highp sampler2D oceanStop;
uniform vec3 rangeGate;
out vec4 frag;
void main(){
 float r=dot(offset,offset);
 if(r>1.)discard;
 float a=sat(ink.w*sq(1.-r));
 if(rangeGate.x>.0){
  // Integrate the visible chord of a sphere with a quadratic density
  // falloff up to the hull or the displaced sea. The normalized integral
  // of 1-u^2 on [-1, x] is 1/2 + 3x/4 - x^3/4.
  highp float z=texelFetch(oceanStop,ivec2(gl_FragCoord.xy),0).r;
  highp float opaque=rangeGate.x/((1.-z)+rangeGate.y*z);
  float x=clamp((opaque-chord.x)/(chord.y*sqrt(max(.001,1.-r))),-1.,1.);
  // MSAA resolves one depth per pixel. If that sample is in
  // front of the entire volume, the only samples that can survive
  // early depth testing are on the far side of the silhouette.
  if(rangeGate.z>.5 && opaque<chord.x-chord.y)x=1.;
  a*=.5+x*(.75-.25*x*x);
  if(a<.00015)discard;
 }
 float fold=cos(offset.y*13.8+.6*cos(offset.x*14.1))*cos(offset.x*8.89);
 a*=1.-.27*vein*(1.-fold);
 // On 8-bit plates the premultiplied components are already encoded.
 // Convert coverage towards optical depth in that domain.
 if(linearPlate==0) a=a*(1.+.727*(1.-a));
 frag=vec4(a*display(ink.xyz*(1.+.154*vein*fold)),a);
}
