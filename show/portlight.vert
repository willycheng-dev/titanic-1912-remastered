attribute vec3 centre,major,minor;
varying vec3 localSpot,point,normalToSea;
varying vec2 pane;
flat varying vec2 address;
void main(){
 vec3 front=normalize(cross(minor,major))*sign(centre.y);
 pane=position.xy;
 localSpot=centre+position.x*major+position.y*minor+front*(position.z+.0105);
 point=(modelMatrix*vec4(localSpot,1.)).xyz;
 normalToSea=normalize(mat3(modelMatrix)*front);
 address=floor(centre.xz*vec2(1.672,2.412))+vec2(sign(centre.y)*31.,.0);
 gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}
