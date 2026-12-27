// Four ways to print the same live scene. Lines come from the depth of the
// real geometry, tone comes from the finished picture.
// Blueprint and engraving adapt recipes 526 and 221 of petergpt/cpp-3d-styles (MIT).
uniform sampler2D picture, depthMap;
uniform mat4 unproject;
uniform vec3 eyeAt;
uniform vec2 viewSize;
uniform float reel, dark;
uniform int style;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float mottle(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 shot(vec2 at) { return texture(picture, at).rgb; }
float raw(vec2 at) { return texture(depthMap, at).r; }
vec3 place(vec2 at, float z) {
  vec4 p = unproject * vec4(vec3(at, z) * 2. - 1., 1.);
  return p.xyz / p.w;
}

struct Surface { vec3 at, normal; float away, solid, outline, crease, sunk; };
Surface survey(vec2 at, float pen) {
  vec2 px = pen / viewSize;
  float z = raw(at);
  Surface s;
  s.solid = step(z, .9999999);
  s.at = place(at, z);
  s.away = distance(s.at, eyeAt);
  // Seen from the air, anything below the sea surface is a hidden edge.
  s.sunk = s.solid * step(s.at.z, -.05) * step(0., eyeAt.z);
  float l = raw(at - vec2(px.x, 0)), r = raw(at + vec2(px.x, 0));
  float d = raw(at - vec2(0, px.y)), u = raw(at + vec2(0, px.y));
  vec3 L = place(at - vec2(px.x, 0), l), R = place(at + vec2(px.x, 0), r);
  vec3 D = place(at - vec2(0, px.y), d), U = place(at + vec2(0, px.y), u);
  // One pixel measured on a plane that faces the lens at this distance.
  float foot = distance(place(at, z), place(at + vec2(px.x, 0), z)) + 1e-5;
  vec3 a = R - s.at, b = s.at - L, c = U - s.at, e = s.at - D;
  vec3 near = cross(dot(a, a) < dot(b, b) ? a : b, dot(c, c) < dot(e, e) ? c : e);
  s.normal = near / max(length(near), 1e-12);
  if (dot(s.normal, eyeAt - s.at) < 0.) s.normal = -s.normal;
  // Test each neighbour against the tangent plane, so curved plating stays clean.
  float gap = max(max(abs(dot(R - s.at, s.normal)), abs(dot(L - s.at, s.normal))),
                  max(abs(dot(U - s.at, s.normal)), abs(dot(D - s.at, s.normal))));
  float open = max(max(l, r), max(d, u));
  s.outline = max(smoothstep(2.6, 5.2, gap / foot) * s.solid, s.solid * step(.9999999, open));
  vec3 p = normalize(cross(a, c) + 1e-12), q = normalize(cross(b, e) + 1e-12);
  s.crease = s.solid * (1. - smoothstep(.55, .86, abs(dot(p, q))));
  return s;
}
// Stays, halyards and wave crests are drawn after depth. Find them by their tone.
float thread(vec2 at, float pen) {
  vec2 px = pen / viewSize;
  float c = luma(shot(at));
  float h = luma(shot(at + vec2(px.x, 0))) + luma(shot(at - vec2(px.x, 0)));
  float v = luma(shot(at + vec2(0, px.y))) + luma(shot(at - vec2(0, px.y)));
  return max(abs(h - 2. * c), abs(v - 2. * c));
}

vec3 blueprint(vec2 at, vec2 dot_, float unit) {
  Surface s = survey(at, max(1., unit));
  vec3 aim = normalize(place(at, .5) - eyeAt);
  float tone = luma(shot(at));
  vec2 g = abs(fract(dot_ / (20. * unit) + .5) - .5) * 20.;
  vec2 G = abs(fract(dot_ / (100. * unit) + .5) - .5) * 100.;
  float fine = clamp(.9 - min(g.x, g.y), 0., 1.), broad = clamp(1. - min(G.x, G.y), 0., 1.);
  vec2 lens = at * 2. - 1.;
  vec3 stock = vec3(.043, .233, .486) * (1.04 - .13 * dot(lens, lens));
  stock += (mottle(dot_ / (46. * unit)) - .5) * .028 + (hash(dot_) - .5) * .022;
  stock += vec3(.25, .5, .56) * (.12 * fine + .1 * broad) * mix(1., .3, s.solid);
  // A wash of tone keeps the lit ports and the bow wave readable.
  stock += vec3(.10, .17, .19) * smoothstep(.16, .95, tone) * mix(.4, 1., s.solid);
  float far = smoothstep(420., 60., s.away);
  float ink = max(s.outline * mix(.62, 1., far), s.crease * mix(.2, .62, far));
  // Hidden edges are dashed, the way a draughtsman shows a submerged hull.
  float dash = step(.36, fract((dot_.x - dot_.y * .6) / (13. * unit)));
  ink = mix(ink, s.outline * dash * .72, s.sunk);
  float loose = smoothstep(.035, .16, thread(at, unit)) * (1. - s.solid);
  ink = max(ink, loose * (aim.z > 0. ? .7 : .15));
  ink = max(ink, smoothstep(.72, .98, tone) * s.solid * dark);
  return mix(stock, vec3(.955, .985, .97), clamp(ink, 0., 1.));
}

// Distance to a family of cuts, in device pixels. Octaves hold the pitch as the
// lens moves, because the coordinate itself is fixed to the ship.
float cuts(float s, float along, float foot, float pitch, float weight) {
  float level = log2(foot * pitch), whole = floor(level), blend = level - whole;
  float line = 0.;
  for (int i = 0; i < 2; i++) {
    float gap = exp2(whole + float(i));
    float k = s / gap, row = floor(k + .5);
    // Every cut swells and tapers. Its neighbour starts .283 of a stroke later.
    float taper = .68 + .32 * sin(6.2832 * (along / (gap * 10.2) + row * .283));
    float width = weight * taper * pitch * .5;
    float away = abs(k - row) * gap / foot;
    line = max(line, clamp(width - away + .5, 0., 1.) * (i == 0 ? 1. - blend : 1.));
  }
  return line;
}
vec3 engraving(vec2 at, vec2 dot_, float unit) {
  Surface s = survey(at, max(1., unit));
  float tone = luma(shot(at));
  tone = mix(pow(tone, .86), clamp(pow(tone, .66) * 1.08, 0., 1.), dark);
  tone = clamp((tone - .06) * 1.12, 0., 1.);
  float shade = 1. - tone, pitch = 3.7 * unit, ink;
  if (s.solid > .5 && s.sunk < .5) {
    float facing = max(.22, abs(dot(s.normal, normalize(eyeAt - s.at))));
    float foot = length(place(at + vec2(1. / viewSize.x, 0), raw(at)) - s.at);
    bool deck = abs(s.normal.z) > .72;
    float a = deck ? s.at.y : s.at.z + .012 * s.at.x, b = deck ? s.at.x : s.at.x + s.at.y;
    ink = cuts(a, b, foot / (deck ? facing : 1.), pitch, .2 + .82 * shade);
    // A second family crosses only where the shade passes .47.
    ink = max(ink, cuts(b * .72 + a * .7, a, foot, pitch * 1.12, 1.05 * smoothstep(.47, .95, shade)));
    ink *= smoothstep(.03, .16, shade);
    ink = max(ink, max(s.outline, s.crease * .55 * smoothstep(300., 40., s.away)));
  } else {
    vec3 aim = normalize(place(at, .5) - eyeAt);
    bool sky = aim.z > 0.;
    float wave = sky ? .7 * sin(dot_.x / (97. * unit) + dot_.y / (61. * unit)) : 2.1 * (tone - .4);
    float y = dot_.y / unit + wave, width = (sky ? .1 + .88 * shade : .06 + 1.02 * shade) * 3.4;
    float near = abs(fract(y / 3.4) - .5) * 3.4;
    ink = clamp((width * .5 - near) * unit + .5, 0., 1.) * smoothstep(.05, .2, shade);
    ink = max(ink, smoothstep(.05, .2, thread(at, unit)) * (sky ? .9 : .35));
  }
  vec3 rag = vec3(1., .937, .808) * (.965 + .05 * mottle(dot_ / (31. * unit)) - .03 * hash(dot_));
  vec2 lens = at * 2. - 1.;
  rag *= 1. - .09 * dot(lens, lens);
  return mix(rag, vec3(.122, .067, .11), ink * .95);
}

vec3 silent(vec2 at, vec2 dot_, float unit) {
  // Hand cranked at sixteen frames a second, then projected a little unevenly.
  float turn = floor(reel * 16.);
  vec2 weave = (vec2(hash(vec2(turn, 3.)), hash(vec2(turn, 9.))) - .5) * vec2(1.5, 2.4) * unit / viewSize;
  vec2 p = at + weave;
  vec2 px = unit / viewSize;
  // Orthochromatic stock saw blue and green, and turned red nearly black.
  const vec3 ortho = vec3(.09, .43, .48);
  float c = dot(shot(p), ortho), halo = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854;
    halo += dot(shot(p + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 3.1 : 7.4)), ortho);
  }
  halo /= 8.;
  c = mix(c, halo, .2) + .38 * max(halo - .58, 0.);
  c = mix(pow(c, .9), pow(c, .66), dark);
  c = smoothstep(-.03, .93, c);
  c += (mottle(dot_ / (1.35 * unit) + turn * 17.3) - .5) * .17 * (1. - .5 * c);
  c *= .965 + .055 * hash(vec2(turn, 31.));
  vec2 lens = at * 2. - 1.;
  c *= 1. - .3 * smoothstep(.5, 1.75, dot(lens, lens));
  // A few scratches hold for several frames. Dust lands for one.
  for (int i = 0; i < 2; i++) {
    float hold = floor(turn / 9.) + float(i) * 71.;
    float x = hash(vec2(hold, 5.));
    float drift = x + .0011 * sin(at.y * 9. + hold);
    float on = step(.62, hash(vec2(hold, 8.)));
    c += on * .19 * clamp(1. - abs(at.x - drift) * viewSize.x / unit, 0., 1.) * mottle(vec2(hold, at.y * 21.));
  }
  vec2 cell = floor(dot_ / (64. * unit));
  vec2 seed = cell + turn * 1.7;
  float speck = step(.993, hash(seed));
  vec2 mid = (cell + .2 + .6 * vec2(hash(seed + 2.), hash(seed + 5.))) * 64. * unit;
  c = mix(c, .04, speck * .8 * smoothstep(2.6 * unit, .8 * unit, length((dot_ - mid) * vec2(1., .7))));
  // Release prints were bathed by scene: amber for rooms and day, blue for night.
  vec3 low = mix(vec3(.045, .028, .018), vec3(.012, .03, .072), dark);
  vec3 high = mix(vec3(1., .925, .78), vec3(.78, .9, 1.), dark);
  return mix(low, high, clamp(c, 0., 1.));
}

vec3 autochrome(vec2 at, vec2 dot_, float unit) {
  // Dyed potato starch, seven million grains to the square inch, seen enlarged.
  vec2 px = unit / viewSize;
  vec3 c = shot(at) * .4;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472;
    c += shot(at + vec2(cos(a), sin(a)) * px * 1.7) * .1;
  }
  c = mix(c, pow(c, vec3(.68)), .45 + .4 * dark);
  c = mix(vec3(luma(c)), c, 1.22);
  vec2 q = dot_ / (1.7 * unit), i = floor(q), f = fract(q);
  float best = 9., pick = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), k = i + o;
    vec2 d = o + vec2(hash(k), hash(k + 41.)) - f;
    float m = dot(d, d);
    if (m < best) { best = m; pick = hash(k + 87.); }
  }
  vec3 dye = pick < .33 ? vec3(1.62, .74, .5) : pick < .68 ? vec3(.72, 1.38, .58) : vec3(.72, .8, 1.74);
  c *= mix(vec3(1.), dye, .43);
  c = c * vec3(1.06, 1., .88) + vec3(.035, .026, .022);
  vec2 lens = at * 2. - 1.;
  c *= 1. - .34 * smoothstep(.3, 1.9, dot(lens, lens));
  c *= .95 + .1 * mottle(dot_ / (120. * unit) + 8.);
  return c;
}

vec3 develop(vec2 at) {
  vec2 dot_ = at * viewSize;
  float unit = max(1., viewSize.y / 900.);
  if (style == 1) return blueprint(at, dot_, unit);
  if (style == 2) return engraving(at, dot_, unit);
  if (style == 3) return silent(at, dot_, unit);
  return autochrome(at, dot_, unit);
}
