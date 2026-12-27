flat in vec4 segment;
flat in vec4 cord;
flat in vec4 orientation;
flat in vec3 pointing;
in vec3 at;
out vec4 frag;
float weight(float x){return smoothstep(-.706,.706,x);}
void main(){
 vec2 p=gl_FragCoord.xy-segment.xy;
 float z=length(eye-at),radius=orientation.y/max(.0001,z);
 if(radius>1.)discard;
 float u=dot(p,segment.zw),v=dot(p,vec2(-segment.w,segment.z));
 float fill=(weight(v+radius)-weight(v-radius))*(weight(u)-weight(u-orientation.x));
 if(fill<.00001)discard;
 float ndl=dot(keyLight,pointing);
 vec3 albedo=lin(cord.rgb)*(.31+.69*cord.a);
 vec3 col=albedo*(skyIrradiance*.631+keyPower*(.227+.42*ndl+.219*ndl*ndl))+skyIrradiance*.011;
 col=mix(col,skyIrradiance*.714,1.-exp(-.000294*z));
 // The browser framebuffer is display-referred. Match the energy
 // of a coverage-weighted cable against sky in this colour space.
 float alpha=fill*(.703+.297*fill);
 frag=vec4(display(col)*alpha,alpha);
}
