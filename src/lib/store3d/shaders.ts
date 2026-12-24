/** The shop's shaders. Light is worked with in straight numbers all the way through and squeezed for the screen in FINAL, at the end. */

const COMMON = `
const float PI = 3.14159265;
float hash1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 grey(vec3 c){ return vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))); }
`;

/** What shiny things reflect: a picture of the sky, the water and the ring, taken once from the middle. */
const ENV = `
uniform samplerCube uEnv;
uniform float uEnvOn;
vec3 env(vec3 r, float lod){
  return uEnvOn < 0.5 ? mix(vec3(0.62, 0.78, 0.92), vec3(0.24, 0.5, 0.88), clamp(r.y, 0.0, 1.0)) : textureLod(uEnv, r, lod).rgb;
}
`;

/**
 * The sky. The blue and the sun are worked out here; the clouds are a picture
 * of the whole sky round (scripts/movies/clouds.ts), turned a little as time
 * goes by, the sun with it.
 */
const SKY = `
uniform sampler2D uClouds;
uniform float uCloudsOn;
uniform vec3 uSun;
uniform float uTurn;
const vec3 SUNLIGHT = vec3(1.0, 0.965, 0.89);
const vec3 HAZE = vec3(0.80, 0.905, 0.975);
vec3 blue(float up){
  vec3 c = mix(HAZE, vec3(0.20, 0.50, 0.93), smoothstep(-0.02, 0.27, up));
  return mix(c, vec3(0.035, 0.20, 0.66), smoothstep(0.16, 0.92, up));
}
vec3 skyAt(vec3 d, float disc){
  vec3 c = blue(d.y);
  float k = max(dot(d, uSun), 0.0);
  vec4 cl = vec4(0.0);
  if (uCloudsOn > 0.5) {
    float az = atan(d.x, -d.z) - uTurn;
    float up = degrees(asin(clamp(d.y, -1.0, 1.0)));
    float t = pow(clamp((up + 2.0) / 92.0, 0.0, 1.0), 0.6666667);
    cl = textureLod(uClouds, vec2(az / (2.0 * PI) + 0.5, 1.0 - t), 0.0);
  }
  // the sun itself, then its light in the air, which clouds hide and glow with in turn
  float open = 1.0 - cl.a;
  c += SUNLIGHT * (pow(k, 2600.0) * 60.0 * disc + pow(k, 260.0) * 1.3) * open * open;
  c += SUNLIGHT * (pow(k, 36.0) * 0.34 + pow(k, 6.0) * 0.12) * (0.35 + 0.65 * open);
  return mix(c, cl.rgb * 1.5, cl.a);
}
`;

/**
 * Daylight on the arches and what stands in them: sky from above, bright
 * water from below, and the sun wherever nothing of the arch is in its way.
 * l and n are in the arch's own frame, s is the way to the sun in it.
 */
const DAY = `
uniform vec4 uArch;   // half its width inside, where the curve starts, how deep it is, where the tapes' shelf ends
const vec3 SUN_ON = vec3(1.0, 0.95, 0.85) * 1.5;
vec3 around(vec3 n){
  vec3 side = vec3(0.90, 0.955, 1.0);
  return mix(side, n.y > 0.0 ? vec3(0.70, 0.86, 1.06) : vec3(0.80, 0.90, 0.96), abs(n.y));
}
float shaded(float at, float edge){ return smoothstep(edge - 0.03, edge + 0.03, at); }
float sunOn(vec3 l, vec3 n, vec3 s, float board){
  float k = max(dot(n, s), 0.0);
  if (k <= 0.0) return 0.0;
  bool inside = l.z < uArch.z - 0.02 && abs(l.x) < uArch.x + 0.002 && l.y < uArch.y + uArch.x;
  if (!inside) return k;
  if (s.z <= 0.0) return 0.0;
  float side = ((s.x > 0.0 ? uArch.x : -uArch.x) - l.x) / (abs(s.x) < 1e-3 ? 1e-3 : s.x);
  k *= shaded(l.z + side * s.z, uArch.z);
  if (board > l.y) k *= shaded(l.z + (board - l.y) / max(s.y, 0.05) * s.z, uArch.w);
  return k;
}
/** How near a point is to the neon tube that runs round the front of the arch. */
float toTube(vec3 l, float r){
  float flat_ = l.y < uArch.y ? abs(abs(l.x) - r) : abs(length(vec2(l.x, l.y - uArch.y)) - r);
  return length(vec2(flat_, l.z - uArch.z - 0.03));
}
`;

export const QUAD_FAR_VS = `
layout(location=0) in vec2 aP;
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uBack; uniform vec4 uLens; // half the width and height seen at one metre, and the picture's slide
out vec3 vD;
void main(){
  vec2 q = vec2((aP.x + uLens.z) * uLens.x, (aP.y + uLens.w) * uLens.y);
  vD = uRight * q.x + uUp * q.y - uBack;
  gl_Position = vec4(aP, 1.0, 1.0);
}
`;
export const SKY_FS = `${COMMON}
in vec3 vD;
uniform float uFlip;
${SKY}
out vec4 o;
void main(){
  vec3 d = normalize(vD);
  d.y *= uFlip;
  o = vec4(min(skyAt(d, 1.0), vec3(24.0)), 1.0);
}
`;

export const ARCH_VS = `
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec2 aT;
layout(location=3) in float aM;
layout(location=4) in vec4 iAt;    // where it stands on the plan, and the cosine and sine of its turn
layout(location=5) in vec3 iTone;  // the colour of its neon
uniform mat4 uVP;
uniform vec3 uSun;
out vec3 vP; out vec3 vN; out vec3 vL; out vec3 vLN; out vec2 vT; flat out vec3 vTone; flat out vec3 vS; flat out int vM;
void main(){
  vec3 U = vec3(iAt.z, 0.0, -iAt.w), W = vec3(iAt.w, 0.0, iAt.z);
  vL = aP; vLN = aN; vT = aT; vM = int(aM + 0.5); vTone = iTone;
  vP = vec3(iAt.x, 0.0, iAt.y) + U * aP.x + vec3(0.0, aP.y, 0.0) + W * aP.z;
  vN = U * aN.x + vec3(0.0, aN.y, 0.0) + W * aN.z;
  vS = vec3(dot(uSun, U), uSun.y, dot(uSun, W));
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
export const ARCH_FS = `${COMMON}
in vec3 vP; in vec3 vN; in vec3 vL; in vec3 vLN; in vec2 vT; flat in vec3 vTone; flat in vec3 vS; flat in int vM;
uniform vec3 uEye; uniform float uClipY; uniform float uTube; uniform float uTime;
${ENV}
${DAY}
out vec4 o;
void main(){
  if (vP.y < uClipY) discard;
  vec3 V = normalize(uEye - vP);
  vec3 N = normalize(vN);
  vec3 n = normalize(vLN);
  float nv = max(dot(N, V), 0.0);
  float fr = pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
  vec3 r = reflect(-V, N);
  float near = toTube(vL, uTube);
  vec3 c;
  if (vM == 3) {
    // the tube: its colour, lighter down the middle; in daylight it is the colour that tells, not the glare
    float hum = 0.97 + 0.03 * sin(uTime * 41.0 + vTone.r * 9.0) * sin(uTime * 2.7);
    c = (mix(vTone * 0.8, vTone * 1.5, smoothstep(0.2, 0.7, nv)) + vec3(0.42) * smoothstep(0.86, 1.0, nv)) * hum;
  } else if (vM == 2) {
    c = mix(vTone, vec3(1.0), 0.25) * 1.25;
  } else if (vM == 4) {
    // smoked glass
    float up = smoothstep(uArch.y - 0.1, uArch.y + 0.5, vL.y);
    c = vec3(0.012, 0.02, 0.018) * around(N) + env(r, 3.0) * (0.03 + 0.35 * fr);
    c += vTone * 0.02 / (0.12 + near) * 0.35;
  } else {
    // pearl: white, with a breath of colour that moves as you do
    vec3 alb = vM == 1 ? vec3(0.78, 0.83, 0.83) : vec3(0.84, 0.865, 0.875);
    float inside = vM == 1 || (abs(vL.x) < uArch.x + 0.002 && vL.y > 0.5 && vL.z < uArch.z - 0.02) ? 0.72 : 1.0;
    float low = 0.86 + 0.14 * smoothstep(0.0, 0.7, vL.y);
    // the foot stands down among the clouds, out of the full sun
    c = alb * (around(N) * inside * low + SUN_ON * sunOn(vL, n, vS, 0.0) * mix(0.26, 1.0, smoothstep(0.42, 0.95, vL.y)));
    vec3 play = 0.5 + 0.5 * cos(2.0 * PI * (nv * 0.9 + vL.y * 0.16 + vL.x * 0.1 + vec3(0.02, 0.36, 0.62)));
    c *= mix(vec3(1.0), 0.86 + 0.2 * play, 0.45);
    c += env(r, 2.2) * (0.05 + 0.5 * fr);
    // the neon's own light on it
    c *= mix(vec3(1.0), 0.4 + 0.6 * vTone, 0.42 * exp(-near * 26.0));
    c += alb * vTone * 0.30 / (1.0 + near * 9.0 + near * near * 70.0);
  }
  o = vec4(min(c, vec3(14.0)), 1.0);
}
`;

/** The neon names inside the arches, and the big sign in the sky: tubes on nothing. The shelves' own names below are lit the same way. */
export const NAME_VS = `
layout(location=0) in vec3 aP;
layout(location=1) in vec2 aT;
layout(location=4) in vec4 iAt;
layout(location=6) in vec4 iPic;   // its place on the picture of all the names
uniform mat4 uVP;
out vec2 vT; out vec3 vP;
void main(){
  vec3 U = vec3(iAt.z, 0.0, -iAt.w), W = vec3(iAt.w, 0.0, iAt.z);
  vT = iPic.xy + aT * iPic.zw;
  vP = vec3(iAt.x, 0.0, iAt.y) + U * aP.x + vec3(0.0, aP.y, 0.0) + W * aP.z;
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
/** The names on the shelves' edges: a small board on the front of each shelf. */
export const EDGE_VS = `
layout(location=0) in vec2 aP;
layout(location=4) in vec4 iAt;
layout(location=5) in vec4 iOn;    // how long and how tall it is, how high its middle, and how far out it stands
layout(location=6) in vec4 iPic;   // its place on the picture of all of them
uniform mat4 uVP;
out vec2 vT; out vec3 vP;
void main(){
  vec3 U = vec3(iAt.z, 0.0, -iAt.w), W = vec3(iAt.w, 0.0, iAt.z);
  vT = iPic.xy + vec2(aP.x * 0.5 + 0.5, 0.5 - aP.y * 0.5) * iPic.zw;
  vP = vec3(iAt.x, 0.0, iAt.y) + U * aP.x * iOn.x * 0.5 + vec3(0.0, iOn.z + aP.y * iOn.y * 0.5, 0.0) + W * iOn.w;
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
export const BIG_VS = `
layout(location=0) in vec2 aP;
uniform mat4 uVP; uniform vec3 uAt; uniform vec2 uSize;
out vec2 vT; out vec3 vP;
void main(){ vT = vec2(aP.x * 0.5 + 0.5, 0.5 - aP.y * 0.5); vP = uAt + vec3(aP * uSize * 0.5, 0.0); gl_Position = uVP * vec4(vP, 1.0); }
`;
export const NEON_FS = `${COMMON}
in vec2 vT; in vec3 vP;
uniform sampler2D uNeon; uniform float uTime; uniform float uClipY; uniform float uGlow;
out vec4 o;
void main(){
  if (vP.y < uClipY) discard;
  vec4 t = texture(uNeon, vT);
  // the bright parts are lit gas and add their light; the dark ones are the board the tube is fixed to, and hide what is behind
  float lum = max(t.r, max(t.g, t.b));
  float hum = 0.97 + 0.03 * sin(uTime * 47.0) * sin(uTime * 3.1);
  vec3 c = t.rgb * t.a * (0.55 + uGlow * lum * lum) * hum;
  o = vec4(c, t.a * (1.0 - 0.35 * smoothstep(0.35, 1.0, lum)));
}
`;

export const TAPES_VS = `
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec2 aT;
layout(location=3) in float aSide;
layout(location=4) in vec4 iAt;     // the middle of the back of its arch on the plan, and the cosine and sine of its turn
layout(location=5) in vec4 iIn;     // the middle of the tape in the arch, and the shelf above it
layout(location=6) in vec4 iLook;   // cover number, pulled out, glow
uniform mat4 uVP;
uniform vec3 uSun;
out vec3 vP; out vec3 vN; out vec3 vL; out vec3 vLN; out vec2 vT; flat out int vSide; flat out float vCover; flat out float vGlow; flat out vec3 vS; flat out float vBoard;
void main(){
  vec3 U = vec3(iAt.z, 0.0, -iAt.w), W = vec3(iAt.w, 0.0, iAt.z);
  vec3 l = iIn.xyz + aP + vec3(0.0, 0.0, iLook.y);
  vL = l; vLN = aN; vBoard = iIn.w;
  vP = vec3(iAt.x, 0.0, iAt.y) + U * l.x + vec3(0.0, l.y, 0.0) + W * l.z;
  vN = U * aN.x + vec3(0.0, aN.y, 0.0) + W * aN.z;
  vS = vec3(dot(uSun, U), uSun.y, dot(uSun, W));
  vT = aT; vSide = int(aSide + 0.5); vCover = iLook.x; vGlow = iLook.z;
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
export const TAPES_FS = `${COMMON}
in vec3 vP; in vec3 vN; in vec3 vL; in vec3 vLN; in vec2 vT; flat in int vSide; flat in float vCover; flat in float vGlow; flat in vec3 vS; flat in float vBoard;
uniform sampler2DArray uCovers;
uniform vec3 uEye;
uniform float uSplit;    // how much of a cover's picture is the front; the rest is the spine
uniform float uClipY;
${ENV}
${DAY}
out vec4 o;
void main(){
  if (vP.y < uClipY) discard;
  vec3 V = normalize(uEye - vP);
  vec3 N = normalize(vN);
  float nv = max(dot(N, V), 0.0);
  float fr = pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
  vec3 alb = vec3(0.022, 0.024, 0.023);
  float gloss = 0.5;
  if (vSide == 0) { alb = texture(uCovers, vec3(vT.x * uSplit, 1.0 - vT.y, vCover)).rgb; gloss = 1.0; }
  else if (vSide == 1) { alb = texture(uCovers, vec3(uSplit + vT.x * (1.0 - uSplit), 1.0 - vT.y, vCover)).rgb; gloss = 1.0; }
  // white light, so covers keep their own colours; a little less of it down by the shelf and up under the next one
  float deep = vSide == 0 ? 0.84 + 0.16 * smoothstep(0.0, 0.16, vT.y) : 0.5;
  vec3 c = alb * (grey(around(N)) * deep * 0.95 + vec3(1.0, 0.97, 0.92) * 0.75 * sunOn(vL, normalize(vLN), vS, vBoard));
  // the clear sleeve: a bright hair along each edge and a soft reflection of the sky
  vec2 e = min(vT, 1.0 - vT);
  float edge = vSide < 2 ? (1.0 - smoothstep(0.0, 0.02, min(e.x, e.y * 1.6))) : 0.0;
  c += env(reflect(-V, N), 2.6) * (0.028 + 0.5 * fr) * gloss;
  c += edge * 0.07;
  c += vec3(0.4, 1.0, 0.22) * vGlow * (0.05 + 0.75 * edge);
  o = vec4(min(c, vec3(14.0)), 1.0);
}
`;

/** Still water, as far as you can see: the sky and the ring upside down in it, broken a little by ripples, with the sun's glitter on top. */
export const WATER_VS = `
layout(location=0) in vec2 aP;
uniform mat4 uVP; uniform vec3 uEye;
out vec3 vP;
void main(){ vP = vec3(uEye.x + aP.x * 90.0, 0.0, uEye.z + aP.y * 90.0); gl_Position = uVP * vec4(vP, 1.0); }
`;
export const WATER_FS = `${COMMON}
in vec3 vP;
uniform sampler2D uMirror; uniform sampler2D uWaves; uniform vec2 uRes; uniform vec3 uEye; uniform float uMirrorOn; uniform float uTime;
${ENV}
${SKY}
out vec4 o;
void main(){
  vec3 to = uEye - vP;
  float far = length(to);
  vec3 V = to / far;
  vec2 p = vP.xz;
  vec2 a = texture(uWaves, p * 0.085 + uTime * vec2(0.011, 0.006)).xy * 2.0 - 1.0;
  vec2 b = texture(uWaves, p.yx * 0.23 - uTime * vec2(0.013, 0.017)).xy * 2.0 - 1.0;
  vec2 n = a * 0.62 + b * 0.38;
  vec3 N = normalize(vec3(n.x * 0.045, 1.0, n.y * 0.045));
  float nv = max(dot(N, V), 0.0);
  float fr = 0.02 + 0.98 * pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
  vec3 rf;
  if (uMirrorOn > 0.5) {
    // ripples slide the reflection about, more up and down than across, less the further off they are
    vec2 slide = vec2(n.x * 0.006, n.y * 0.02) * clamp(3.2 / far, 0.12, 1.3);
    vec2 uv = gl_FragCoord.xy / uRes + slide;
    rf = textureLod(uMirror, uv, 0.6).rgb * 0.6 + textureLod(uMirror, uv + vec2(0.0, 0.004), 2.0).rgb * 0.4;
  } else rf = env(reflect(-V, N), 1.0);
  // looking straight down there is light in it: pale, like cloud under glass
  vec3 deep = mix(vec3(0.34, 0.63, 0.90), vec3(0.80, 0.92, 0.99), 0.45 + 0.3 * a.y);
  vec3 c = mix(deep * 0.86, rf, mix(0.66, 1.0, fr));
  // the sun on the ripples
  vec3 G = normalize(vec3(n.x * 0.16, 1.0, n.y * 0.16));
  float g = max(dot(reflect(-V, G), uSun), 0.0);
  c += SUNLIGHT * (pow(g, 420.0) * 7.0 + pow(g, 40.0) * 0.14) * smoothstep(0.0, 2.0, far);
  c = mix(c, HAZE * 1.04, smoothstep(14.0, 58.0, far) * 0.9);
  o = vec4(min(c, vec3(14.0)), 1.0);
}
`;

/** The clouds near enough to drift past: painted ones, always turned to you. */
export const PUFF_VS = `
layout(location=0) in vec2 aP;
layout(location=4) in vec4 iAt;    // the middle, and how wide
layout(location=5) in vec4 iIs;    // how tall, which picture, turned round or not, how solid
uniform mat4 uVP; uniform vec3 uEye; uniform vec3 uSun;
out vec2 vT; out vec3 vP; flat out float vSolid; flat out float vLit;
void main(){
  vec3 to = uEye - iAt.xyz;
  vec2 f = normalize(to.xz + vec2(1e-4, 0.0));
  vec3 R = vec3(f.y, 0.0, -f.x);
  vP = iAt.xyz + R * aP.x * iAt.w * 0.5 + vec3(0.0, aP.y * iIs.x * 0.5, 0.0);
  // the pictures are lit from the left: turned round when the sun is on the right as you look
  float right = dot(uSun, R);
  float x = aP.x * 0.5 + 0.5;
  if (right > 0.0) x = 1.0 - x;
  float cell = iIs.y;
  vT = vec2((mod(cell, 2.0) + x) / 2.0, (floor(cell / 2.0) + 0.5 - aP.y * 0.5) / 3.0);
  vSolid = iIs.w * smoothstep(0.35, 1.5, length(to));
  vLit = dot(uSun.xz, -f);
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
export const PUFF_FS = `${COMMON}
in vec2 vT; in vec3 vP; flat in float vSolid; flat in float vLit;
uniform sampler2D uPuffs; uniform float uClipY; uniform vec3 uEye;
out vec4 o;
void main(){
  if (vP.y < uClipY) discard;
  vec4 t = texture(uPuffs, vT);
  float a = t.a * vSolid;
  if (a < 0.003) discard;
  vec3 c = t.rgb * 1.5;
  // towards the sun its thin edges light up; away from it it is evenly bright
  c = mix(c, vec3(1.0, 1.01, 1.02), 0.25 * max(-vLit, 0.0));
  c += vec3(0.5, 0.46, 0.38) * max(vLit, 0.0) * (1.0 - t.a) * 0.8;
  c = mix(c, vec3(0.84, 0.925, 0.985), smoothstep(10.0, 60.0, length(uEye - vP)) * 0.55);
  o = vec4(c * a, a);
}
`;

/** The shower under a small cloud: columns of green characters falling to the water. */
export const RAIN_VS = `
layout(location=0) in vec2 aQ;
layout(location=4) in vec4 iAt;   // under the cloud's middle, and how wide
uniform mat4 uVP; uniform vec3 uEye;
out vec2 vM; out vec2 vS; out float vY;
void main(){
  vec2 d = normalize(uEye.xz - iAt.xz);
  float u = aQ.x * iAt.w * 0.5;
  float y = iAt.y * (aQ.y * 0.5 + 0.5);
  vec3 p = vec3(iAt.x + d.y * u, y, iAt.z - d.x * u);
  vM = vec2(u + iAt.x * 3.0, y); vS = vec2(aQ.x, y / iAt.y); vY = y;
  gl_Position = uVP * vec4(p, 1.0);
}
`;
export const RAIN_FS = `${COMMON}
in vec2 vM; in vec2 vS; in float vY;
uniform sampler2D uGlyphs; uniform float uTime; uniform float uClipY;
out vec4 o;
void main(){
  if (vY < uClipY) discard;
  const float cell = 0.165;
  vec2 g = vM / vec2(cell * 0.8, cell);
  vec2 c = floor(g);
  vec2 f = fract(g);
  float h = hash1(c.x + 3.7);
  float len = mix(6.0, 15.0, hash1(c.x * 1.7 + 9.1));
  float span = len + 2.0 + 4.0 * hash1(c.x * 2.3 + 1.0);
  float head = mod(uTime * mix(2.2, 5.0, h) + h * 61.0, span);
  float d = mod(head + c.y + 400.0 * span, span);
  float lit = d < len ? min(1.0, 1.35 - 1.1 * d / len) : 0.0;
  float ch = floor(hash2(c + floor(uTime * mix(0.4, 1.8, hash2(c)))) * 64.0);
  float a = texture(uGlyphs, (vec2(mod(ch, 8.0), floor(ch / 8.0)) + vec2(f.x, 1.0 - f.y)) / 8.0).r;
  // out in the light it is ink, not a glow, except for the drop at the front
  vec3 col = mix(vec3(0.004, 0.27, 0.03), vec3(0.22, 1.0, 0.09), 1.0 - smoothstep(0.0, 1.3, d));
  a *= lit * (1.0 - smoothstep(0.72, 1.0, abs(vS.x))) * (1.0 - smoothstep(0.86, 1.0, vS.y)) * smoothstep(0.0, 0.05, vS.y);
  o = vec4(col * a, a);
}
`;

const HELD_LIGHT = `
uniform vec3 uKeyAt; uniform vec3 uKeyU; uniform vec3 uKeyV; uniform vec3 uKeyN;
uniform float uKey; uniform float uDim;
/** The sun over your shoulder, softened as if through thin cloud: how it falls on a surface, and its own shape in the sleeve's reflection. */
float softbox(vec3 p, vec3 r, float blur){
  float d = dot(r, uKeyN);
  if (d > -1e-3) return 0.0;
  float t = dot(uKeyAt - p, uKeyN) / d;
  if (t < 0.0) return 0.0;
  vec3 h = p + r * t - uKeyAt;
  vec2 q = vec2(dot(h, uKeyU) / dot(uKeyU, uKeyU), dot(h, uKeyV) / dot(uKeyV, uKeyV));
  vec2 k = 1.0 - smoothstep(vec2(1.0 - blur), vec2(1.0 + blur), abs(q));
  return k.x * k.y;
}
vec3 lightOn(vec3 p, vec3 n){
  vec3 l = uKeyAt - p;
  float d2 = dot(l, l);
  l /= sqrt(d2);
  float k = max(dot(n, l), 0.0) * max(dot(-l, uKeyN), 0.0) * uKey / max(d2, 0.05);
  // daylight from all round, kept white so a cover's colours stay its own
  vec3 amb = env(n, 6.0) * 0.5 + env(normalize(n + vec3(0.0, 0.8, 0.0)), 5.0) * 0.2;
  return vec3(k) * vec3(1.0, 0.992, 0.965) + mix(grey(amb), amb, 0.3);
}
`;

/** The number on the front of the case, on a foil sticker that shifts from lime to ice to pink as it turns. */
const HOLO = `
vec3 holo(vec2 p, vec3 n, vec3 v, float t){
  float a = dot(n, v);
  float k = p.x * 9.0 + p.y * 5.0 + a * 11.0 + t * 0.12;
  vec3 lime = vec3(0.45, 1.0, 0.25), ice = vec3(0.35, 0.86, 1.0), rose = vec3(1.0, 0.5, 0.74), silver = vec3(0.92, 0.98, 0.95);
  float s = fract(k * 0.25) * 4.0;
  vec3 c = s < 1.0 ? mix(lime, ice, s) : s < 2.0 ? mix(ice, silver, s - 1.0) : s < 3.0 ? mix(silver, rose, s - 2.0) : mix(rose, lime, s - 3.0);
  float grain = 0.82 + 0.18 * sin((p.x + p.y) * 900.0 + a * 60.0);
  return c * grain;
}
`;

export const HELD_VS = `
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec2 aT;
layout(location=3) in float aPart;
layout(location=4) in float aSurf;
uniform mat4 uVP;
uniform mat4 uPart[3];
out vec3 vP; out vec3 vN; out vec2 vT; out vec3 vO; flat out int vS; flat out int vPart;
void main(){
  int k = int(aPart + 0.5);
  mat4 M = uPart[k];
  vec4 p = M * vec4(aP, 1.0);
  vP = p.xyz; vN = mat3(M) * aN; vT = aT; vO = aP; vS = int(aSurf + 0.5); vPart = k;
  gl_Position = uVP * p;
}
`;

export const HELD_FS = `${COMMON}
in vec3 vP; in vec3 vN; in vec2 vT; in vec3 vO; flat in int vS; flat in int vPart;
uniform sampler2D uWrap; uniform sampler2D uBoard;
uniform vec3 uEye; uniform float uBare; uniform float uTime; uniform float uSweep; uniform vec4 uHolo;
uniform vec2 uSize;      // the television's front, across and high
uniform vec4 uPic;       // its picture: where the middle is, and half its size
uniform vec2 uOn;        // how far it has come on, and how much snow there is
uniform float uAlpha;
${ENV}
${HELD_LIGHT}
${HOLO}
out vec4 o;

void main(){
  vec3 V = normalize(uEye - vP);
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  float nv = max(dot(N, V), 0.0);
  float fr = pow(clamp(1.0 - nv, 0.0, 1.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 light = lightOn(vP, N);
  vec3 c;

  if (vS == 0) {
    vec3 art = texture(uWrap, vT).rgb;
    vec3 bare = vec3(0.016, 0.018, 0.017);
    vec3 alb = mix(art, bare, uBare);
    c = alb * light;
    // foil number sticker on the front
    vec2 q = (vT - uHolo.xy) * vec2(0.54 / 0.39, 1.0) / uHolo.z;
    float in_ = (1.0 - smoothstep(0.97, 1.0, length(q))) * (1.0 - uBare) * uHolo.w;
    if (in_ > 0.0) {
      vec3 foil = holo(vT, N, V, uTime) * (0.25 + 0.55 * light) + env(R, 1.6) * 0.5;
      float ink = 1.0 - smoothstep(0.05, 0.35, max(art.r, max(art.g, art.b)));
      c = mix(c, mix(foil, vec3(0.01), ink), in_);
    }
    // the clear sleeve over it: the shop, and the soft box of light, sliding across as it turns
    float cover = 0.05 + 0.75 * fr;
    c += env(R, 1.1) * cover * 0.8;
    c += softbox(vP, R, 0.16) * (0.055 + 0.6 * fr) * 1.6;
    // a gleam that crosses the cover once when it is new
    float g = vT.x * 0.9 + vT.y * 0.5 - uSweep * 2.2 + 0.4;
    c += vec3(0.75, 1.0, 0.8) * exp(-g * g * 160.0) * 0.55 * step(0.001, uSweep) * step(uSweep, 0.999);
  } else if (vS == 1) {
    vec3 alb = vec3(0.034, 0.038, 0.036);
    // out here the whole sky is bright: a black edge seen from the side must not turn white
    c = alb * light + env(R, 3.2) * (0.05 + 0.2 * fr) + softbox(vP, R, 0.5) * (0.07 + 0.16 * fr);
  } else {
    // the television: a metal front, and in its picture the snow before the film comes on
    vec3 art = texture(uBoard, vec2(vT.x / uSize.x + 0.5, 0.5 - vT.y / uSize.y)).rgb;
    vec3 front = art * min(light, vec3(1.15)) + env(R, 3.4) * (0.02 + 0.2 * fr) + softbox(vP, R, 0.6) * 0.05;
    vec2 q = (vT - uPic.xy) / uPic.zw;
    vec2 in_ = 1.0 - smoothstep(vec2(0.996), vec2(1.0), abs(q));
    vec2 grain = floor((q * 0.5 + 0.5) * vec2(256.0, 144.0));
    float beat = floor(uTime * 20.0);
    float snow = hash2(grain + vec2(mod(beat, 61.0) * 7.0, mod(beat, 47.0) * 5.0));
    // a paler band that rolls down it
    float roll = smoothstep(0.7, 1.0, sin(q.y * 2.2 + uTime * 3.4)) * uOn.y;
    vec3 film = art * (0.85 + 0.5 * roll);
    film = mix(film, vec3(0.5, 0.6, 0.54) * snow * snow * (0.55 + 0.9 * roll), 0.6 * uOn.y);
    film *= (0.86 + 0.14 * sin(q.y * 452.0)) * (1.0 - 0.22 * dot(q * q, q * q));
    // it comes on as an old one does: a bright line that opens into the picture
    float open = smoothstep(0.25, 1.0, uOn.x);
    float line = exp(-pow(q.y / (0.02 + open * 0.05), 2.0)) * (1.0 - open) * smoothstep(0.0, 0.2, uOn.x);
    film *= (1.0 - smoothstep(open * 1.04 - 0.02, open * 1.04 + 0.02, abs(q.y))) * step(0.001, open);
    film += vec3(0.8, 1.0, 0.86) * line * 1.4 * step(abs(q.x), smoothstep(0.0, 0.3, uOn.x));
    film += env(R, 1.4) * (0.012 + 0.45 * fr) + softbox(vP, R, 0.3) * 0.03;
    c = mix(front, film, in_.x * in_.y);
  }
  o = vec4(min(c * uDim, vec3(14.0)), uAlpha);
}
`;

/** The printed sheet: flat, then folded round the case. */
export const SHEET_VS = `
layout(location=0) in vec2 aP;   // along 0..1 (back, spine, front), up 0..1
uniform mat4 uVP; uniform mat4 uCase; uniform vec4 uSize; // case width, height, depth, stand-off
uniform vec2 uFold;              // how far each side has folded, 0..1 (back, front)
out vec2 vT; out vec3 vP; out vec3 vN;
void main(){
  float W = uSize.x, H = uSize.y, D = uSize.z, E = uSize.w;
  float total = W * 2.0 + D;
  float s = aP.x * total - (W + D * 0.5);
  float side = s < 0.0 ? -1.0 : 1.0;
  float t = max(abs(s) - D * 0.5, 0.0);
  float f = side < 0.0 ? uFold.x : uFold.y;
  float ang = f * 1.5707963;
  float r = mix(0.07, E, smoothstep(0.0, 1.0, f));
  float arc = r * ang;
  float a = t < arc ? t / max(r, 1e-5) : ang;
  float past = max(t - arc, 0.0);
  float x = -W * 0.5 - E + r * (1.0 - cos(a)) + past * sin(a);
  float z = (t > 0.0 ? D * 0.5 + r * sin(a) + past * cos(a) : abs(s)) * side;
  vec3 p = vec3(x, (aP.y - 0.5) * H, z);
  vec3 n = vec3(-cos(a), 0.0, sin(a) * side);
  vec4 q = uCase * vec4(p, 1.0);
  vP = q.xyz; vN = mat3(uCase) * n; vT = vec2(aP.x, 1.0 - aP.y);
  gl_Position = uVP * q;
}
`;
export const SHEET_FS = `${COMMON}
in vec2 vT; in vec3 vP; in vec3 vN;
uniform sampler2D uWrap; uniform vec3 uEye; uniform float uPrint; uniform float uTime; uniform float uAlpha;
${ENV}
${HELD_LIGHT}
out vec4 o;
void main(){
  vec3 V = normalize(uEye - vP);
  vec3 N = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) N = -N;
  vec3 light = lightOn(vP, N);
  vec3 paper = vec3(0.62, 0.66, 0.63);
  vec3 art = texture(uWrap, vT).rgb;
  float y = vT.y;
  float line = uPrint * 1.06;
  // the print head works down the sheet a band at a time, each band going across
  float band = floor(y * 44.0);
  float at = line * 44.0 - band;
  float across = mod(band, 2.0) < 0.5 ? vT.x : 1.0 - vT.x;
  float done = clamp((at - across) * 6.0, 0.0, 1.0);
  vec3 alb = back ? paper * 0.9 : mix(paper, art, done);
  vec3 R = reflect(-V, N);
  float fr = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
  vec3 c = alb * light + env(R, 2.2) * (0.02 + 0.4 * fr) + softbox(vP, R, 0.4) * (0.03 + 0.3 * fr);
  if (!back && uPrint > 0.0 && uPrint < 1.0) {
    float head = exp(-(at - across) * (at - across) * 25.0) * step(0.0, at) * step(at, 1.4);
    float bar = exp(-(y - line) * (y - line) * 3600.0);
    c += vec3(0.35, 1.0, 0.2) * (head * 2.6 + bar * 0.5);
  }
  o = vec4(min(c, vec3(14.0)), uAlpha);
}
`;

export const QUAD_VS = `
layout(location=0) in vec2 aP;
out vec2 vT;
void main(){ vT = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }
`;

/** Half the size, softly: the way glow and blur are made. The first step can keep only what is bright. */
export const DOWN_FS = `
in vec2 vT; uniform sampler2D uTex; uniform vec2 uPx; uniform float uBright; out vec4 o;
vec3 s(vec2 d){ return min(texture(uTex, vT + d * uPx).rgb, vec3(12.0)); }
void main(){
  vec3 c = s(vec2(0.0)) * 0.25;
  c += (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125;
  c += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625;
  if (uBright > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(uBright * 0.55, uBright * 1.6, m); }
  o = vec4(c, 1.0);
}
`;
export const UP_FS = `
in vec2 vT; uniform sampler2D uTex; uniform vec2 uPx; uniform float uGain; out vec4 o;
void main(){
  vec3 c = texture(uTex, vT).rgb * 4.0;
  c += (texture(uTex, vT + vec2(uPx.x, 0.0)).rgb + texture(uTex, vT - vec2(uPx.x, 0.0)).rgb + texture(uTex, vT + vec2(0.0, uPx.y)).rgb + texture(uTex, vT - vec2(0.0, uPx.y)).rgb) * 2.0;
  c += texture(uTex, vT + uPx).rgb + texture(uTex, vT - uPx).rgb + texture(uTex, vT + vec2(uPx.x, -uPx.y)).rgb + texture(uTex, vT + vec2(-uPx.x, uPx.y)).rgb;
  o = vec4(c / 16.0 * uGain, 1.0);
}
`;

/** Puts the shop back as the backdrop, out of focus and a little darker, while a tape is in your hand. */
export const BACK_FS = `
in vec2 vT; uniform sampler2D uTex; uniform sampler2D uSoft; uniform float uFocus; uniform float uShade; out vec4 o;
void main(){
  vec3 a = texture(uTex, vT).rgb;
  vec3 b = texture(uSoft, vT).rgb;
  float d = length((vT - 0.5) * vec2(1.0, 0.8));
  o = vec4(mix(a, b, uFocus) * (1.0 - uShade * (0.8 + 0.4 * d)), 1.0);
}
`;

/** Shafts of light: what is bright, smeared away from the sun, so clouds and arches cut lines into it. */
export const RAYS_FS = `
in vec2 vT; uniform sampler2D uTex; uniform vec2 uAt; uniform float uAspect; out vec4 o;
void main(){
  vec2 step_ = (uAt - vT) * (0.72 / 28.0);
  float off = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 p = vT + step_ * off;
  vec3 c = vec3(0.0);
  float w = 1.0;
  float all = 0.0;
  for (int i = 0; i < 28; i++) {
    c += min(texture(uTex, p).rgb, vec3(3.0)) * w;
    all += w;
    w *= 0.955;
    p += step_;
  }
  vec2 q = (vT - uAt) * vec2(uAspect, 1.0);
  o = vec4(c / all * exp(-dot(q, q) * 1.1), 1.0);
}
`;

export const FINAL_FS = `${COMMON}
in vec2 vT; uniform sampler2D uTex; uniform sampler2D uGlow; uniform sampler2D uRays; uniform float uRaysOn; uniform vec2 uRes; uniform float uTime; uniform float uExposure; uniform float uFade; uniform float uGrain; out vec4 o;
/** Keeps a cover's own colours up to four fifths of white, then rolls off (Khronos' neutral curve). */
vec3 neutral(vec3 c){
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float d = 0.24;
  float np = 1.0 - d * d / (peak + d - 0.76);
  c *= np / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
void main(){
  vec3 c = texture(uTex, vT).rgb + texture(uGlow, vT).rgb;
  if (uRaysOn > 0.0) c += texture(uRays, vT).rgb * uRaysOn;
  vec2 q = vT - 0.5;
  c *= 1.0 - dot(q, q) * 0.2;
  c = neutral(max(c * uExposure, 0.0));
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = hash2(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5;
  c += n * (0.006 + uGrain * 0.01);
  // it comes up out of white cloud, not out of the dark
  o = vec4(mix(vec3(0.86, 0.93, 0.985), c, uFade), 1.0);
}
`;
