export const PARTICLE_LIFE_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset;
varying vec2 vUv;

vec2 safeDirection(vec2 v) { return v / max(0.0001, length(v)); }

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * (0.24 + uBuild * 0.3) + uSeed * 11.0 + uEventSeed * 0.17;
  vec2 whiteSpecies = vec2(sin(t * 0.73), cos(t * 0.51)) * 0.19;
  vec2 redSpecies = vec2(cos(t * 0.43 + 2.1), sin(t * 0.61 - 0.7)) * 0.23;
  vec2 whiteDelta = whiteSpecies - p;
  vec2 redDelta = redSpecies - p;
  float whiteDistance = max(0.025, length(whiteDelta));
  float redDistance = max(0.025, length(redDelta));
  vec2 attraction = safeDirection(whiteDelta) * (0.28 + uBass * 0.65)
    - safeDirection(redDelta) * (0.22 + uHigh * 0.58);
  attraction += safeDirection(p) * (uKick * 0.22);
  float angle = atan(attraction.y, attraction.x) + uSnare * 0.35 + sin(t + p.x * 8.0) * uMid * 0.32;
  vec2 field = vec2(cos(angle), sin(angle));
  float shapeAngle = atan(p.y, p.x);
  float targetRadius = 0.2 + 0.035 * sin(shapeAngle * (5.0 + uComplexity * 2.0) + t);
  vec2 targetShape = safeDirection(p) * targetRadius;
  field = safeDirection(field + (targetShape - p) * uDrop * 2.4);
  float count = 32.0 + uDensity * 20.0 + uHigh * 16.0 + uComplexity * 8.0;
  vec2 cell = fract(uv * count) - 0.5;
  vec2 whiteLocal = cell - field * (0.12 + uBass * 0.1);
  vec2 redLocal = cell - vec2(-field.y, field.x) * (0.1 + uMid * 0.12) + vec2(0.16, -0.08);
  float whiteParticle = 1.0 - smoothstep(0.035, 0.09, length(whiteLocal));
  float redParticle = 1.0 - smoothstep(0.028, 0.075, length(redLocal));
  float separation = smoothstep(0.02, 0.2, abs(whiteDistance - redDistance));
  whiteParticle *= 0.45 + separation * 0.55;
  redParticle *= 0.4 + (1.0 - separation) * 0.6;
  vec2 backUv = clamp(uv - field * (0.001 + uBuild * 0.002 + uBass * 0.001) * uDtScale, vec2(0.002), vec2(0.998));
  vec4 old = uReset > 0.5 ? vec4(0.0) : texture2D(uPrevious, backUv);
  float whiteTrail = max(whiteParticle, old.r * pow(0.955, uDtScale));
  float redTrail = max(redParticle * (0.62 + uHigh * 0.3 + uDrop * 0.08), old.g * pow(0.94, uDtScale));
  gl_FragColor = vec4(clamp(whiteTrail, 0.0, 1.0), clamp(redTrail, 0.0, 1.0), 0.0, 1.0);
}
`;
