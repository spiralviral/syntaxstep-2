export const FIELDPLAY_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * 0.23 + uSeed * 19.0 + uEventSeed * 6.2831;
  vec2 curl = vec2(
    sin(p.y * (8.0 + uMid * 5.0) + t) - cos(p.x * 5.0 - t * 0.7),
    cos(p.x * (7.0 + uHigh * 4.0) - t * 0.8) + sin(p.y * 4.0 + t)
  );
  vec2 poleA = p - vec2(-0.22, 0.08);
  vec2 poleB = p - vec2(0.24, -0.12);
  float da = max(0.018, dot(poleA, poleA));
  float db = max(0.018, dot(poleB, poleB));
  vec2 dipole = poleA / da - poleB / db;
  vec2 field = normalize(curl + dipole * (0.12 + uBass * 0.42) + vec2(0.001));
  vec2 alternate = normalize(vec2(-field.y, field.x) + dipole * 0.12);
  field = normalize(mix(field, alternate, clamp(uDrop, 0.0, 1.0)));
  field += normalize(vec2(-p.y, p.x) + vec2(0.001)) * (uBuild * 0.35 + uSnare * 0.2);

  float count = 24.0 + uDensity * 22.0 + uBuild * 34.0 + uComplexity * 8.0;
  vec2 cell = fract(uv * count) - 0.5;
  vec2 drift = field * (0.12 + uBass * 0.12);
  vec2 local = cell - drift;
  float radius = 0.045 + uHigh * 0.012;
  float particle = 1.0 - smoothstep(radius * 0.55, radius, length(local));
  float streak = 1.0 - smoothstep(0.012, 0.07, abs(dot(local, vec2(-field.y, field.x))));
  streak *= 1.0 - smoothstep(0.035, 0.28, abs(dot(local, field)));
  particle = max(particle, streak * (0.16 + uMid * 0.2));

  vec2 backUv = clamp(uv - field * (0.0012 + uBass * 0.002 + uBuild * 0.003) * uDtScale, vec2(0.002), vec2(0.998));
  float trail = uReset > 0.5 ? 0.0 : texture2D(uPrevious, backUv).r;
  trail *= pow(0.965, uDtScale);
  float kickWake = exp(-dot(p, p) * (24.0 + uBass * 30.0)) * uKick;
  float deposit = max(particle, kickWake);
  float whiteInk = max(trail, deposit * (0.76 + uBass * 0.22));
  float redInk = max(texture2D(uPrevious, backUv).g * pow(0.92, uDtScale),
    deposit * (uDrop * 0.92 + (uHigh > 0.82 ? 0.24 : 0.0)));
  gl_FragColor = vec4(clamp(whiteInk, 0.0, 1.0), clamp(redInk, 0.0, 1.0), 0.0, 1.0);
}
`;
