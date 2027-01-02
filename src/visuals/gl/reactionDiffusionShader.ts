export const REACTION_DIFFUSION_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset, uHat;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec2 p = uv - 0.5;
  vec2 state = uReset > 0.5 ? vec2(1.0, 0.0) : texture2D(uPrevious, uv).rg;
  vec2 left = texture2D(uPrevious, uv - vec2(texel.x, 0.0)).rg;
  vec2 right = texture2D(uPrevious, uv + vec2(texel.x, 0.0)).rg;
  vec2 up = texture2D(uPrevious, uv - vec2(0.0, texel.y)).rg;
  vec2 down = texture2D(uPrevious, uv + vec2(0.0, texel.y)).rg;
  vec2 lap = uReset > 0.5 ? vec2(0.0) : left + right + up + down - 4.0 * state;
  float a = state.r, b = state.g;
  if (uReset > 0.5) {
    float seed = 0.0;
    float seedRadius = 0.006 + uDensity * 0.004 + uComplexity * 0.001;
    for (int i = 0; i < 14; i++) {
      vec2 center = vec2(hash21(vec2(float(i), uSeed * 31.0)), hash21(vec2(float(i), uSeed * 71.0)));
      seed = max(seed, 1.0 - smoothstep(seedRadius, seedRadius * 2.2, length((uv - center) * vec2(uResolution.x / uResolution.y, 1.0))));
    }
    b = seed * 0.92;
    a = 1.0 - b * 0.5;
  }
  float feed = clamp(0.034 + uBass * 0.006 + uMid * 0.002 + uBuild * 0.003 + uKick * 0.002, 0.026, 0.052);
  float kill = clamp(0.061 + uHigh * 0.006 + uSnare * 0.002 + uComplexity * 0.001, 0.048, 0.074);
  float reaction = a * b * b;
  float dt = min(2.0, uDtScale) * 0.72;
  float nextA = a + (1.0 * lap.r - reaction + feed * (1.0 - a)) * dt;
  float nextB = b + (0.5 * lap.g + reaction - (kill + feed) * b) * dt;
  float hatSeed = exp(-pow(length((uv - vec2(hash21(vec2(uEventSeed + uSeed, uTime)), hash21(vec2(uEventSeed + 3.7, uSeed)))) * vec2(uResolution.x / uResolution.y, 1.0)) * 44.0, 2.0)) * uHat;
  float dropRing = exp(-pow((length(p) - (0.18 + uBuild * 0.06)) * 48.0, 2.0)) * uDrop;
  nextB = max(nextB, max(hatSeed * 0.9, dropRing * 0.55));
  nextA = min(nextA, 1.0 - hatSeed * 0.45);
  float edgeFade = smoothstep(0.0, 0.025, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
  gl_FragColor = vec4(clamp(nextA, 0.0, 1.0), clamp(nextB * edgeFade, 0.0, 1.0), 0.0, 1.0);
}
`;
