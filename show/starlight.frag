varying vec3 flux;
varying float scale;
void main(){
 vec2 r=(gl_PointCoord-.5)*scale;
 float d=dot(r,r);
 float point=exp(-5.71*d)+.065*exp(-1.764*d)+.011*exp(-.722*d);
 gl_FragColor=vec4(flux*point,1.);
}
