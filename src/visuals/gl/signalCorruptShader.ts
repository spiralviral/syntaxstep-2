export const SIGNAL_CORRUPT_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uSource;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float rows = 18.0 + uComplexity * 24.0 + uDensity * 12.0;
  float row = floor(uv.y * rows);
  float rowPhase = hash21(vec2(row, uSeed + uEventSeed));
  float transient = max(uKick, uSnare);
  float strength = clamp(0.08 + uBass * 0.18 + uMid * 0.12 + uHigh * 0.1 + transient * 0.42 + uDrop * 0.85, 0.0, 0.96);
  float direction = mod(row, 2.0) < 1.0 ? 1.0 : -1.0;
  float shift = (rowPhase - 0.5) * strength * (0.02 + uBuild * 0.03);
  shift += direction * sin(uTime * 1.7 + row * 0.21) * (uKick * 0.008 + uSnare * 0.012) * min(2.0, uDtScale);
  vec2 sourceUv = uv + vec2(shift, 0.0);
  float blockWidth = 0.06 + hash21(vec2(row, 9.0 + uSeed)) * 0.18;
  float block = floor(uv.x / blockWidth);
  float blockHash = hash21(vec2(row + block, uEventSeed + uSeed * 17.0));
  float blockShift = (blockHash - 0.5) * strength * 0.04;
  sourceUv.x += blockShift * step(0.58, blockHash);
  sourceUv.x = clamp(sourceUv.x, 0.001, 0.999);
  vec4 source = texture2D(uSource, sourceUv);
  float luma = dot(source.rgb, vec3(0.299, 0.587, 0.114));
  float sortMask = smoothstep(0.32, 0.78, luma) * strength;
  vec2 sortedUv = clamp(sourceUv + vec2(direction * sortMask * (0.008 + uHigh * 0.02), 0.0), 0.001, 0.999);
  vec4 sorted = texture2D(uSource, sortedUv);
  float scan = 0.985 + 0.015 * sin(uv.y * uResolution.y * 3.14159);
  vec4 result = mix(source, sorted, sortMask * 0.68) * scan;
  gl_FragColor = vec4(result.rgb, 1.0);
}
`;
