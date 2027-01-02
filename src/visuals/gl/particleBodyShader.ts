export const PARTICLE_BODY_FRAGMENT_SHADER = `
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
  float t = uTime * 0.37 + uSeed * 8.0 + uEventSeed * 0.41;
  float burst = uDrop * 0.38 + uKick * 0.12;
  float radius = 0.22 + uBass * 0.06 + burst;
  float z = sin(p.x * (8.0 + uMid * 5.0) + t) * cos(p.y * (7.0 + uHigh * 4.0) - t * 0.73);
  float twist = atan(p.y, p.x) * (2.0 + uComplexity * 1.4) + z * (1.2 + uBuild * 1.8);
  vec2 curl = vec2(
    cos(twist + p.y * 4.0) - sin(p.x * 3.0 - t),
    sin(twist - p.x * 4.0) + cos(p.y * 3.0 + t)
  );
  float turbulence = 0.012 + uBass * 0.018 + uMid * 0.01 + uBuild * 0.02 + uDrop * 0.045 + uSnare * 0.008;
  vec3 body = vec3(p + curl * turbulence, z * 0.32);
  float shell = abs(length(body) - radius);
  float filaments = 1.0 - smoothstep(0.006, 0.035 + uHigh * 0.012, shell);
  float inner = 1.0 - smoothstep(radius * 0.25, radius * 0.9, length(body.xy));
  float depthLight = clamp(0.35 + body.z * 0.9 + uHigh * 0.18, 0.12, 1.0);
  float grains = 1.0 - smoothstep(0.004, 0.018, abs(sin((p.x * (150.0 + uDensity * 30.0) + p.y * 107.0 + z * 34.0 + t) * 0.07)));
  float whiteBody = max(filaments * depthLight, inner * grains * 0.22);
  vec2 backUv = clamp(uv - normalize(curl + vec2(0.001)) * (0.001 + uBuild * 0.002) * uDtScale, vec2(0.002), vec2(0.998));
  vec4 old = uReset > 0.5 ? vec4(0.0) : texture2D(uPrevious, backUv);
  float trail = old.r * pow(0.94, uDtScale);
  float cometAngle = t * (0.8 + uMid * 0.4);
  vec2 comet = vec2(cos(cometAngle), sin(cometAngle)) * (radius + 0.06);
  float redHead = exp(-dot(p - comet, p - comet) * (180.0 + uHigh * 100.0));
  float redTrail = max(old.g * pow(0.91, uDtScale), redHead * (0.55 + uHigh * 0.4));
  float redBurst = exp(-pow((length(p) - radius) * 34.0, 2.0)) * uDrop;
  gl_FragColor = vec4(clamp(max(whiteBody, trail), 0.0, 1.0), clamp(max(redTrail, redBurst), 0.0, 1.0), 0.0, 1.0);
}
`;
