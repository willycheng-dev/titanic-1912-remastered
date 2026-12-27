varying vec3 localSpot,point,normalToSea;
varying vec2 pane;
flat varying vec2 address;
uniform bool mirrorPass;
uniform float part;
void main(){
 vec3 eye=normalize(cameraPosition-point);
 float facing=dot(eye,normalToSea);
 float r=length(pane),dx=clamp(fwidth(r),.015,1.34);
 if(facing<0.001||point.z<-.43||(localSpot.x-seam(localSpot))*part<0.)discard;
 if(mirrorPass&&(underside>0.?point.z>.017:point.z<0.))discard;
 float seed=dust(address+vec2(2.71,5.32));
 float top=smoothstep(.27,1.,pane.y);
 float cloth=smoothstep(.42,.98,seed)*(.19+.26*seed)*(1.-smoothstep(-.61,.35,pane.x));
 float fall=1.-.421*smoothstep(.42,.97,r);
 float bulb=service(address,localSpot.x+134.55)*smoothstep(-.32,1.29,point.z)*(1.-submerge(point));
 vec3 glass=vec3(.021,.051,.111)*(.074+.31*top+.39*square(1.-facing));
 vec3 wax=mix(vec3(1.,.411,.138),vec3(1.,.652,.356),seed);
 float source=(.943+.182*pane.y+.057*pane.x-cloth)*fall*bulb;
 vec3 inner=glass+wax*source*(3.9+3.1*seed)*(.56+.44*facing)*(1.-.443*(1.-smoothstep(8.,25.,length(cameraPosition-point))));
 // Steel seat catches cool sky at the top, a warm return at the sill.
 float lit=saturate(-pane.y-.43*pane.x);
 float hot=pow(saturate(.919*pane.y-.394*pane.x),9.);
 vec3 spec=vec3(.046,.084,.158)*(.53+2.67*hot)+wax*(.32+lit)*.38*bulb;
 vec3 seal=mix(vec3(.009,.014,.021),spec,smoothstep(.956,1.073,r));
 vec3 colour=mix(inner,seal,smoothstep(.885-dx*.57,.946+dx*.57,r));
 float fade=1.-smoothstep(29.84,30.38,tm);
 float coverage=smoothstep(.012,.36,facing)*(1.-smoothstep(1.091,1.245,r));
 gl_FragColor=vec4(colour,fade*coverage);
}
