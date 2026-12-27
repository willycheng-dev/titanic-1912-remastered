// The same looks for a finished frame, where no depth is available. Lines come
// from tone alone. Silent film and autochrome are shared with looks.glsl.
uniform int next;
uniform float seam, still;

float soft(vec2 at, float r) {
  vec2 p = r / viewSize;
  return (luma(shot(at)) * 2. + luma(shot(at + vec2(p.x, 0))) + luma(shot(at - vec2(p.x, 0))) +
          luma(shot(at + vec2(0, p.y))) + luma(shot(at - vec2(0, p.y)))) / 6.;
}
// Square root spreads the shadows, so a night hull still has an outline.
vec2 slope(vec2 at, float r) {
  vec2 p = r / viewSize;
  float s[8];
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    s[i] = sqrt(luma(shot(at + vec2(cos(a), sin(a)) * p)));
  }
  return vec2(s[0] - s[4], s[2] - s[6]) + .7071 * vec2(s[1] - s[3] - s[5] + s[7], s[1] + s[3] - s[5] - s[7]);
}
// A drawn edge continues along its own direction. Glitter on the sea does not.
float contour(vec2 at, float unit) {
  vec2 g = slope(at, 1.4 * unit);
  float strength = length(g);
  if (strength < .06) return 0.;
  // A large still holds its small details, so rigging and ports can stay.
  if (still > 0.) return strength;
  vec2 n = g / strength, along = vec2(-n.y, n.x) * unit / viewSize;
  float held = min(abs(dot(slope(at + along * 7., 1.7 * unit), n)), abs(dot(slope(at - along * 7., 1.7 * unit), n)));
  return min(strength, held * 1.5);
}
vec3 flatBlueprint(vec2 at, vec2 dot_, float unit) {
  float tone = soft(at, unit);
  vec2 g = abs(fract(dot_ / (20. * unit) + .5) - .5) * 20.;
  vec2 G = abs(fract(dot_ / (100. * unit) + .5) - .5) * 100.;
  float fine = clamp(.9 - min(g.x, g.y), 0., 1.), broad = clamp(1. - min(G.x, G.y), 0., 1.);
  vec2 lens = at * 2. - 1.;
  vec3 stock = vec3(.043, .233, .486) * (1.04 - .13 * dot(lens, lens));
  stock += (mottle(dot_ / (46. * unit)) - .5) * .028 + (hash(dot_) - .5) * .022;
  stock += vec3(.25, .5, .56) * (.12 * fine + .1 * broad);
  stock += vec3(.10, .17, .19) * smoothstep(.12, .95, tone);
  float edge = contour(at, unit), ink = smoothstep(.1, .34, edge) * .95;
  ink = max(ink, smoothstep(.05, .2, thread(at, unit)) * max(.7 * still, mix(.2, .7, smoothstep(.05, .2, edge))));
  ink = max(ink, smoothstep(.7, .98, tone) * dark);
  return mix(stock, vec3(.955, .985, .97), clamp(ink, 0., 1.));
}
float hatch(vec2 dot_, float angle, float pitch, float width) {
  vec2 d = vec2(cos(angle), sin(angle));
  float along = dot(dot_, d), across = dot(dot_, vec2(-d.y, d.x));
  across += sin(along / (pitch * 23.)) * pitch * .35;
  float near = abs(fract(across / pitch) - .5) * pitch;
  return clamp(width * pitch * .5 - near + .5, 0., 1.);
}
vec3 flatEngraving(vec2 at, vec2 dot_, float unit) {
  float tone = soft(at, unit * 1.4);
  tone = mix(pow(tone, .52), clamp(pow(tone, .5) * 1.08, 0., 1.), dark);
  float shade = 1. - clamp((tone - .06) * 1.12, 0., 1.), pitch = 3.9 * unit;
  float ink = hatch(dot_, .12, pitch, .1 + .84 * shade) * smoothstep(.05, .2, shade);
  ink = max(ink, hatch(dot_, .95, pitch * 1.08, 1.02 * smoothstep(.42, .95, shade)));
  ink = max(ink, hatch(dot_, -.72, pitch * 1.15, .9 * smoothstep(.7, 1., shade)));
  ink = max(ink, smoothstep(.12, .4, contour(at, unit)) * .95);
  vec3 rag = vec3(1., .937, .808) * (.965 + .05 * mottle(dot_ / (31. * unit)) - .03 * hash(dot_));
  vec2 lens = at * 2. - 1.;
  rag *= 1. - .09 * dot(lens, lens);
  return mix(rag, vec3(.122, .067, .11), ink * .95);
}
vec3 plateOf(int look, vec2 at) {
  vec2 dot_ = at * viewSize;
  float unit = max(1., viewSize.y / 900.);
  if (look == 1) return flatBlueprint(at, dot_, unit);
  if (look == 2) return flatEngraving(at, dot_, unit);
  if (look == 3) return silent(at, dot_, unit);
  if (look == 4) return autochrome(at, dot_, unit);
  return shot(at);
}
in vec2 uv;
out vec4 plate;
void main() {
  float px = 1. / viewSize.x, from = uv.x - seam;
  vec3 c = plateOf(from < 0. ? next : style, uv);
  // The seam itself is a bright rule while one look replaces another.
  float rule = step(.0001, seam) * step(seam, .9999) * smoothstep(2.4 * px, .6 * px, abs(from));
  plate = vec4(mix(c, vec3(1., .9, .68), rule), 1.);
}
