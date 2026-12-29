// Prologue: the general arrangement of yard number 401, drawn from the same
// hull the player sails. Twelve seconds, 24 fps, picture and sound.
// Technique adapted from recipe 526, Engineering blueprint, in
// petergpt/cpp-3d-styles (MIT): depth-tested edges stamped with a round pen,
// dashed hidden lines, chain-dotted centre lines and measured dimensions.
//
//   draw ship.bin labels.pgm first.ppm frames/ [from to]     picture
//   draw --sound score.wav                                    sound
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <memory>
#include <string>
#include <thread>
#include <vector>
using std::vector;
constexpr int W = 1920, H = 816, AA = 2, FPS = 24, FRAMES = 288;
constexpr float PI = 3.14159265f, FAR = 1e9f;

struct V { float x = 0, y = 0, z = 0; };
V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
V unit(V a) { float l = std::sqrt(dot(a, a)); return l > 0 ? a * (1 / l) : a; }
float sat(float x) { return std::clamp(x, 0.f, 1.f); }
float mix(float a, float b, float t) { return a + (b - a) * t; }
V mix(V a, V b, float t) { return a + (b - a) * t; }
float ease(float a, float b, float t) { t = sat((t - a) / (b - a)); return t * t * t * (10 + t * (6 * t - 15)); }
uint32_t hash(uint32_t q) { q ^= q >> 16; q *= 0x7feb352dU; q ^= q >> 15; q *= 0x846ca68bU; return q ^ q >> 16; }
float noise(uint32_t q) { return (hash(q) & 65535) / 65535.f; }

struct Rope { float a[3], b[3], r, c[4]; };
struct Ship { vector<V> p; vector<uint32_t> face; vector<Rope> ropes; V eye, at; float fov; };
struct Plate { int w = 0, h = 0, n = 0; vector<uint8_t> px; };

Ship load(const char *path) {
  std::ifstream f(path, std::ios::binary);
  if (!f) { std::fprintf(stderr, "Cannot read %s\n", path); std::exit(1); }
  uint32_t head[4]; float cam[7]; f.read((char *)head, 16); f.read((char *)cam, 28);
  vector<uint32_t> range(head[3] * 2); f.read((char *)range.data(), range.size() * 4);
  Ship s; s.p.resize(head[0]); f.read((char *)s.p.data(), head[0] * 12);
  vector<uint32_t> all(head[1]); f.read((char *)all.data(), all.size() * 4);
  s.ropes.resize(head[2]); f.read((char *)s.ropes.data(), head[2] * sizeof(Rope));
  if (!f) { std::fprintf(stderr, "Short ship file\n"); std::exit(1); }
  for (size_t i = 0; i < range.size(); i += 2)
    s.face.insert(s.face.end(), all.begin() + range[i], all.begin() + range[i] + range[i + 1]);
  s.eye = {cam[0], cam[1], cam[2]}; s.at = {cam[3], cam[4], cam[5]}; s.fov = cam[6];
  return s;
}
Plate image(const char *path) {
  std::ifstream f(path, std::ios::binary); std::string magic; int top; Plate p;
  f >> magic >> p.w >> p.h >> top; f.get();
  p.n = magic == "P6" ? 3 : 1; p.px.resize(size_t(p.w) * p.h * p.n); f.read((char *)p.px.data(), p.px.size());
  if (!f) { std::fprintf(stderr, "Cannot read %s\n", path); std::exit(1); }
  return p;
}

// Tilted like the film's camera, so the drawing lies exactly on its first
// picture. All coordinates come back in supersampled pixels.
struct Lens {
  V eye, right, up, ahead; float focal;
  Lens(V e, V at, float fov) : eye(e) {
    V d = at - e; float flat = std::hypot(d.x, d.y);
    ahead = d * (1 / std::sqrt(dot(d, d))); right = {d.y / flat, -d.x / flat, 0};
    up = {-ahead.z * d.x / flat, -ahead.z * d.y / flat, flat / std::sqrt(dot(d, d))};
    focal = H * AA * .5f / std::tan(fov * PI / 360);
  }
  V operator()(V p) const {
    V q = p - eye; float z = dot(q, ahead);
    return {W * AA * .5f + focal * dot(q, right) / z, H * AA * .5f - focal * dot(q, up) / z, z};
  }
  float scale(float z) const { return focal / z; }
};

struct Sheet {
  int w = W * AA, h = H * AA; vector<float> z, ink, faint; vector<V> n, at;
  Sheet() : z(w * h), ink(W * H), faint(W * H), n(w * h), at(w * h) {}
  void clear() {
    std::fill(z.begin(), z.end(), FAR); std::fill(ink.begin(), ink.end(), 0.f); std::fill(faint.begin(), faint.end(), 0.f);
  }
  void stamp(vector<float> &to, float x, float y, float r, float a) {
    int l = std::max(0, int(x - r - 1)), b = std::min(W - 1, int(x + r + 1));
    int t = std::max(0, int(y - r - 1)), v = std::min(H - 1, int(y + r + 1));
    for (int j = t; j <= v; j++) for (int i = l; i <= b; i++) {
      float d = sat(.5f + (r - std::hypot(x - i - .5f, y - j - .5f)) * .97f) * a;
      to[j * W + i] = std::max(to[j * W + i], d);
    }
  }
  void fill(const Ship &s, const Lens &lens) {
    static thread_local vector<V> q; q.resize(s.p.size());
    for (size_t i = 0; i < q.size(); i++) q[i] = lens(s.p[i]);
    for (size_t f = 0; f < s.face.size(); f += 3) {
      const uint32_t *k = &s.face[f]; V a = q[k[0]], b = q[k[1]], c = q[k[2]];
      if (std::min({a.z, b.z, c.z}) < 1) continue;
      int l = std::max(0, int(std::min({a.x, b.x, c.x}))), r = std::min(w - 1, int(std::max({a.x, b.x, c.x})) + 1);
      int t = std::max(0, int(std::min({a.y, b.y, c.y}))), v = std::min(h - 1, int(std::max({a.y, b.y, c.y})) + 1);
      float area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (l > r || t > v || std::fabs(area) < 1e-6f) continue;
      V A = s.p[k[0]], B = s.p[k[1]], C = s.p[k[2]], normal = unit(cross(B - A, C - A));
      if (dot(normal, lens.eye - A) < 0) normal = normal * -1;
      for (int y = t; y <= v; y++) for (int x = l; x <= r; x++) {
        float X = x + .5f, Y = y + .5f;
        float u = ((b.x - X) * (c.y - Y) - (b.y - Y) * (c.x - X)) / area;
        float o = ((c.x - X) * (a.y - Y) - (c.y - Y) * (a.x - X)) / area, m = 1 - u - o;
        if (u < 0 || o < 0 || m < 0) continue;
        float depth = 1 / (u / a.z + o / b.z + m / c.z); int i = y * w + x;
        if (depth >= z[i]) continue;
        z[i] = depth; n[i] = normal;
        at[i] = (A * (u / a.z) + B * (o / b.z) + C * (m / c.z)) * depth;
      }
    }
  }
};

// The pen travels from the stem to the stern. Higher decks follow the hull.
struct Pen {
  float t;
  float drawn(V p) const {
    float front = -12 + 330 * std::pow(sat((t - .35f) / 3.75f), 1.12f);
    return sat((front - p.x - std::max(0.f, p.z) * .75f) / 7);
  }
  float wet(V p) const { float d = drawn(p); return d * std::exp(-3.2f * d) * 1.9f * (t < 4.8f); }
};

struct Draft {
  const Ship &ship; const Plate &words; const Plate &first; Sheet s;
  Draft(const Ship &a, const Plate &b, const Plate &c) : ship(a), words(b), first(c) {}

  void trace(const Pen &pen, const Lens &lens, float lines) {
    int w = s.w, h = s.h;
    for (int y = 0; y < h - 1; y++) for (int x = 0; x < w - 1; x++) {
      int i = y * w + x;
      for (int axis = 0; axis < 2; axis++) {
        int j = i + (axis ? w : 1); float a = s.z[i], b = s.z[j];
        if (a == FAR && b == FAR) continue;
        int k = a < b ? i : j; V p = s.at[k]; float shown = pen.drawn(p);
        if (shown <= 0) continue;
        float foot = 1 / lens.scale(std::min(a, b)), r = 0, tone = 1; bool sunk = p.z < -.05f;
        if (a == FAR || b == FAR) r = 2.1f;
        else {
          V d = s.at[j] - s.at[i];
          float gap = std::max(std::fabs(dot(d, s.n[i])), std::fabs(dot(d, s.n[j])));
          if (gap > 3.4f * foot) r = 1.45f, tone = mix(1, .72f, sat(foot * 6));
          else if (dot(s.n[i], s.n[j]) < .8f) r = 1.05f, tone = .62f;
          else if (lines > 0 && p.z < 9.5f && std::fabs(s.n[k].z) < .97f) {
            // Frame stations and waterlines, the two families of a lines plan.
            V q = s.at[i], o = s.at[j];
            bool station = std::floor(q.x / 9.14f) != std::floor(o.x / 9.14f);
            bool level = std::floor((q.z + 10.6f) / 2.1f) != std::floor((o.z + 10.6f) / 2.1f);
            if (station || level) s.stamp(s.faint, (x + 1 - axis * .5f) / AA, (y + .5f + axis * .5f) / AA, .55f, .62f * shown * lines);
          }
        }
        if (r == 0) continue;
        float X = (x + 1 - axis * .5f) / AA, Y = (y + .5f + axis * .5f) / AA;
        if (sunk && std::fmod(X - Y * .6f + 4000, 17.f) > 11) continue;
        s.stamp(s.ink, X, Y, r * .5f, (sunk ? .8f : 1) * tone * shown);
      }
    }
  }
  void rule(const Lens &lens, V a, V b, float weight, float alpha, int dash = 0, bool hide = false, const Pen *pen = nullptr) {
    V p = lens(a), q = lens(b); if (p.z < 1 || q.z < 1) return;
    float len = std::hypot(q.x - p.x, q.y - p.y) / AA; int n = std::max(1, int(len * 2));
    for (int i = 0; i <= n; i++) {
      float t = i / float(n), d = t * len;
      if (dash == 1 && std::fmod(d, 15.f) > 9) continue;
      if (dash == 2) { float m = std::fmod(d, 40.f); if (m > 27 && (m < 32 || m > 35)) continue; }
      float x = mix(p.x, q.x, t), y = mix(p.y, q.y, t);
      if (x < 0 || y < 0 || x >= s.w || y >= s.h) continue;
      float z = 1 / mix(1 / p.z, 1 / q.z, t);
      if (hide && s.z[int(y) * s.w + int(x)] < z - .35f) continue;
      float ink = alpha * (pen ? pen->drawn(mix(a, b, t)) : 1);
      if (ink > 0) s.stamp(s.ink, x / AA, y / AA, weight * .5f, ink);
    }
  }
  // Rows of the label sheet are 64 pixels tall. Reveal letters left to right.
  void write(int row, float x, float y, float size, float shown, float align = 0) {
    if (shown <= 0) return;
    int width = 0;
    for (int j = 0; j < 64; j++) for (int i = words.w - 1; i > width; i--) if (words.px[(row * 64 + j) * words.w + i] > 40) width = i;
    float k = size / 64; x -= align * width * k;
    for (int j = 0; j < int(size); j++) for (int i = 0; i < int(width * k) + 1; i++) {
      float sum = 0; int X = int(x) + i, Y = int(y) + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      for (int v = 0; v < 3; v++) for (int u = 0; u < 3; u++) {
        int a = int((i + (u + .5f) / 3) / k), b = int((j + (v + .5f) / 3) / k);
        if (a < words.w && b < 64) sum += words.px[(row * 64 + b) * words.w + a] / 2295.f;
      }
      float at = i / (width * k + 1);
      s.ink[Y * W + X] = std::max(s.ink[Y * W + X], sum * sat((shown * 1.15f - at) * 9));
    }
  }
  void dimension(const Lens &lens, V a, V b, V off, int row, float grow, float alpha) {
    if (grow <= 0 || alpha <= 0) return;
    V p = a + off, q = b + off, m = (p + q) * .5f;
    rule(lens, a, a + off * 1.08f, 1, .6f * alpha * grow); rule(lens, b, b + off * 1.08f, 1, .6f * alpha * grow);
    for (V end : {p, q}) {
      V tip = mix(m, end, grow); V M = lens(m), T = lens(tip); float l = std::hypot(T.x - M.x, T.y - M.y); if (l < 1) continue;
      float ux = (T.x - M.x) / l, uy = (T.y - M.y) / l, gap = 150 * AA;
      if (l > gap) for (float d = gap; d < l; d += .8f) s.stamp(s.ink, (M.x + ux * d) / AA, (M.y + uy * d) / AA, .6f, .9f * alpha);
      if (grow > .98f) for (float d = 0; d < 15; d += .4f)
        for (float side : {-1.f, -.5f, 0.f, .5f, 1.f}) s.stamp(s.ink, T.x / AA - ux * d - uy * side * d * .2f, T.y / AA - uy * d + ux * side * d * .2f, .6f, alpha);
    }
    V c = lens(m); write(row, c.x / AA, c.y / AA - 17, 34, sat((grow - .3f) * 2) * alpha, .5f);
  }

  void frame(int f, uint8_t *out) {
    float t = f / float(FPS); Pen pen{t}; s.clear();
    // One move: a true side elevation opens into the first shot of the film.
    // The long lens keeps the elevation almost parallel before the dolly in.
    float turn = ease(4.1f, 9.f, t);
    V aim = mix(V{134, 0, 9}, ship.at, turn), dir = ship.eye - ship.at;
    float a0 = -PI / 2, a1 = std::atan2(dir.y, dir.x), angle = mix(a0, a1, turn);
    float flat = std::hypot(dir.x, dir.y), slope = dir.z / flat * turn;
    float want = std::tan(ship.fov * PI / 360) * std::sqrt(dot(dir, dir));
    float size = mix(66, want, turn), fov = std::exp(mix(std::log(3.f), std::log(ship.fov), turn));
    float reach = size / std::tan(fov * PI / 360) / std::sqrt(1 + slope * slope);
    V eye = turn >= 1 ? ship.eye : aim + V{std::cos(angle) * reach, std::sin(angle) * reach, slope * reach};
    Lens lens(eye, aim, fov); s.fill(ship, lens);
    float plan = ease(.7f, 2, t) * (1 - ease(8.2f, 9.7f, t)), notes = 1 - ease(4.2f, 5.f, t);
    trace(pen, lens, plan);
    for (const Rope &r : ship.ropes) rule(lens, {r.a[0], r.a[1], r.a[2]}, {r.b[0], r.b[1], r.b[2]}, .85f, .62f, 0, true, &pen);
    float base = ease(.1f, 1.1f, t);
    rule(lens, {-22, 0, 0}, {mix(-22, 292, base), 0, 0}, 1, .7f * notes, 2);
    rule(lens, {-22, 0, -10.6f}, {mix(-22, 292, base), 0, -10.6f}, 1, .5f * notes);
    dimension(lens, {0, 0, -10.6f}, {269.1f, 0, -10.6f}, {0, 0, -13}, 0, ease(2.7f, 3.8f, t), notes);
    float tail = 1 - ease(8.6f, 9.6f, t);
    write(1, 112, 690, 52, ease(.4f, 1.9f, t) * tail); write(2, 112, 748, 26, ease(1, 2.4f, t) * tail);
    write(3, W - 112, 708, 26, ease(1.5f, 2.7f, t) * tail, 1); write(4, W - 112, 748, 26, ease(1.8f, 3, t) * tail, 1);

    // The sea rises through the sheet and leaves the first frame of the film.
    float flood = ease(9.2f, 11.6f, t), grid = 1 - .5f * ease(8.5f, 10, t);
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      int i = y * W + x, j = (y * AA) * s.w + x * AA; bool solid = s.z[j] != FAR;
      float cx = 2.f * x / W - 1, cy = 2.f * y / H - 1, density = 1.03f - .085f * (cx * cx + cy * cy);
      float gx = std::fabs(std::fmod(x + 4.f, 24) - 12), gy = std::fabs(std::fmod(y + 12.f, 24) - 12);
      float bx = std::fabs(std::fmod(x + 40.f, 120) - 60), by = std::fabs(std::fmod(y + 36.f, 120) - 60);
      float line = (std::min(gx, gy) < .5f ? .1f : 0) + (std::min(bx, by) < .5f ? .11f : 0);
      float grain = (noise(i + f / 2 * 7919) - .5f) * 3.4f + (noise(i) - .5f) * 3;
      V c = V{14, 72, 145} * density + V{grain, grain, grain} + V{64, 127, 143} * (line * grid * (solid ? .4f : 1));
      if (solid) { float d = pen.drawn(s.at[j]); c = c + V{5, 13, 16} * (d * (.4f + .7f * std::fabs(s.n[j].y))) + V{70, 90, 80} * (pen.wet(s.at[j]) * .32f); }
      c = mix(c, V{204, 241, 255}, sat(s.faint[i]) * .5f); c = mix(c, V{247, 253, 249}, sat(s.ink[i]));
      if (flood > 0) {
        float edge = H * (1.16f - 1.4f * flood) + 13 * std::sin(x * .011f + t * 2.1f) + 7 * std::sin(x * .027f - t * 3.3f);
        float k = sat((y - edge) / 92); k = k * k * (3 - 2 * k);
        V film{float(first.px[i * 3]), float(first.px[i * 3 + 1]), float(first.px[i * 3 + 2])};
        float keep = s.ink[i] * (1 - ease(10.6f, 11.9f, t)) * .5f;
        c = mix(c, mix(film, V{214, 236, 242}, keep), k);
        c = mix(c, V{226, 238, 240}, .55f * std::exp(-std::pow((y - edge - 14) / 5, 2)) * (.35f + .65f * noise(i)) * (1 - flood));
      }
      float open = ease(0, .4f, t);
      for (int k = 0; k < 3; k++) out[i * 3 + k] = uint8_t(std::clamp((&c.x)[k] * open, 0.f, 255.f));
    }
  }
};

// A pencil on linen, a drawing-office clock, then water and one ship's whistle.
void sound(const char *path) {
  constexpr int R = 48000; int n = R * FRAMES / FPS; vector<int16_t> pcm(n * 2);
  float lp = 0, bp = 0, sea[2] = {}, deep[2] = {}, ring[4] = {};
  for (int i = 0; i < n; i++) {
    float t = i / float(R), white = noise(i) * 2 - 1;
    float stroke = std::fmod(t * 3.1f + .35f * std::sin(t * 2.3f), 1.f), hand = std::pow(std::sin(PI * stroke), .6f) * (noise(int(t * 3.1f) + 90) > .2f);
    float draw = hand * sat((t - .35f) * 4) * sat((4.5f - t) * 3) * .75f + hand * sat((t - 4.6f) * 2) * sat((8.8f - t)) * .16f;
    lp += (white - lp) * (.24f + .12f * hand); bp += (lp - bp) * .055f;
    float pencil = (lp - bp) * draw * .2f * (.7f + .5f * noise(i / 90));
    float beat = std::fmod(t + .12f, .75f), tick = std::exp(-beat * 260) * std::sin(beat * 2 * PI * 2350) * .055f * sat((8 - t) * .6f);
    float wash = ease(8.7f, 11.2f, t) * sat((12 - t) * 6);
    // Three chime notes of a steam whistle, slightly flat until the pressure builds.
    float blow = sat((t - 9.5f) * 2.4f) * sat((11.75f - t) * 1.5f), press = 1 - .022f * std::exp(-(t - 9.5f) * 3.2f), horn = 0;
    const float note[] = {98.f, 123.5f, 146.8f, 196.f};
    for (int k = 0; k < 4; k++) { ring[k] += note[k] * press / R; for (int h = 1; h < 6; h++) horn += std::sin(2 * PI * ring[k] * h) / (h * h * (k == 3 ? 3.f : 1.f)); }
    for (int c = 0; c < 2; c++) {
      float w = noise(i * 2 + c + 77777) * 2 - 1; sea[c] += (w - sea[c]) * (.035f + .03f * std::sin(t * 1.7f + c)); deep[c] += (sea[c] - deep[c]) * .02f;
      float air = sea[c] * wash * .85f + deep[c] * (.25f + wash);
      float v = pencil * (c ? .8f : 1.1f) + tick * (c ? 1.f : .5f) + air + horn * blow * .062f * (1 + .1f * white);
      pcm[i * 2 + c] = int16_t(std::tanh(v * 1.25f) * 30000 * sat(t * 30) * sat((12 - t) * 14));
    }
  }
  uint32_t bytes = pcm.size() * 2, riff = 36 + bytes, sixteen = 16, rate = R, per = R * 4; uint16_t one = 1, two = 2, four = 4, bits = 16;
  std::ofstream o(path, std::ios::binary);
  o.write("RIFF", 4).write((char *)&riff, 4).write("WAVEfmt ", 8).write((char *)&sixteen, 4).write((char *)&one, 2).write((char *)&two, 2);
  o.write((char *)&rate, 4).write((char *)&per, 4).write((char *)&four, 2).write((char *)&bits, 2).write("data", 4).write((char *)&bytes, 4).write((char *)pcm.data(), bytes);
}

int main(int argc, char **argv) {
  if (argc == 3 && !std::strcmp(argv[1], "--sound")) return sound(argv[2]), 0;
  if (argc < 5) { std::fprintf(stderr, "draw ship.bin labels.pgm first.ppm frames/ [from to]\n"); return 1; }
  Ship ship = load(argv[1]); Plate words = image(argv[2]), first = image(argv[3]);
  if (first.w != W || first.h != H || first.n != 3) { std::fprintf(stderr, "First frame must be %dx%d\n", W, H); return 1; }
  int from = argc > 6 ? std::atoi(argv[5]) : 0, to = argc > 6 ? std::atoi(argv[6]) : FRAMES, step = argc > 7 ? std::atoi(argv[7]) : 1;
  std::string dir = argv[4]; vector<std::thread> pool; int cores = std::max(1u, std::thread::hardware_concurrency());
  for (int c = 0; c < cores; c++) pool.emplace_back([&, c] {
    auto draft = std::make_unique<Draft>(ship, words, first); vector<uint8_t> px(W * H * 3);
    for (int f = from + c * step; f < to; f += cores * step) {
      draft->frame(f, px.data()); char name[32]; std::snprintf(name, 32, "/%04d.ppm", f);
      std::ofstream o(dir + name, std::ios::binary); o << "P6\n" << W << ' ' << H << "\n255\n"; o.write((char *)px.data(), px.size());
    }
  });
  for (auto &p : pool) p.join();
}
