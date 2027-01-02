export const PHYSARUM_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform vec4 uFoodPeaks;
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
  float t = uTime * 0.18 + uSeed * 13.0 + uEventSeed * 6.2831;
  vec2 f0 = vec2(uFoodPeaks.x, 0.18);
  vec2 f1 = vec2(uFoodPeaks.y, 0.40);
  vec2 f2 = vec2(uFoodPeaks.z, 0.62);
  vec2 f3 = vec2(uFoodPeaks.w, 0.84);
  f0.x = (f0.x - 0.5) * aspect;
  f1.x = (f1.x - 0.5) * aspect;
  f2.x = (f2.x - 0.5) * aspect;
  f3.x = (f3.x - 0.5) * aspect;
  vec2 food = (f0 - p) * (0.25 + uBass * 0.65)
    + (f1 - p) * (0.2 + uMid * 0.55)
    + (f2 - p) * (0.18 + uHigh * 0.5)
    + (f3 - p) * (0.12 + uBuild * 0.45);
  float angle = atan(food.y, food.x) + sin(t + p.y * 9.0) * (0.35 + uMid * 0.8 + uComplexity * 0.08) + uSnare * 0.36;
  angle += (hash21(floor(uv * 90.0) + uSeed) - 0.5) * 0.45;
  vec2 direction = vec2(cos(angle), sin(angle));
  vec2 sensorL = uv + vec2(cos(angle - 0.42 - uMid * 0.3), sin(angle - 0.42 - uMid * 0.3)) * 0.012;
  vec2 sensorR = uv + vec2(cos(angle + 0.42 + uMid * 0.3), sin(angle + 0.42 + uMid * 0.3)) * 0.012;
  float trailL = texture2D(uPrevious, clamp(sensorL, 0.002, 0.998)).r;
  float trailC = uReset > 0.5 ? 0.0 : texture2D(uPrevious, uv).r;
  float trailR = texture2D(uPrevious, clamp(sensorR, 0.002, 0.998)).r;
  float steer = trailL > trailR ? -1.0 : 1.0;
  direction = vec2(cos(angle + steer * (0.18 + uMid * 0.52)), sin(angle + steer * (0.18 + uMid * 0.52)));
  vec2 backUv = clamp(uv - direction * (0.001 + uBass * 0.0015 + uBuild * 0.0018) * uDtScale, vec2(0.002), vec2(0.998));
  vec4 old = uReset > 0.5 ? vec4(0.0) : texture2D(uPrevious, backUv);
  float foodGlow = exp(-dot(food, food) * 2.4) * (0.15 + uBass * 0.25 + uMid * 0.2 + uHigh * 0.15);
  float agentFrequency = 0.09 + uDensity * 0.025 + uComplexity * 0.01;
  float agents = 1.0 - smoothstep(0.002, 0.009, abs(sin((uv.x * 170.0 + uv.y * 93.0 + t) * agentFrequency + angle)));
  agents *= 1.0 - smoothstep(0.015, 0.09, abs(sin(uv.y * 110.0 - uv.x * 80.0 + t * 0.7)));
  float ring = exp(-pow((length(p) - (0.18 + uBuild * 0.08)) * 38.0, 2.0)) * uDrop;
  float trail = max(old.r, max(foodGlow * agents, ring));
  trail *= pow(0.988, uDtScale);
  float redTrail = max(old.g * pow(0.982, uDtScale), foodGlow * agents * (uHigh * 0.5 + uDrop));
  redTrail = max(redTrail, ring * 0.95);
  gl_FragColor = vec4(clamp(trail + trailC * 0.04 + uKick * 0.08, 0.0, 1.0), clamp(redTrail, 0.0, 1.0), 0.0, 1.0);
}
`;
