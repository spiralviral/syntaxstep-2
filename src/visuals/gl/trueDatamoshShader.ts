export const TRUE_DATAMOSH_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious, uPreviousSource, uSource;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset;
varying vec2 vUv;

float luma(vec3 color) { return dot(color, vec3(0.299, 0.587, 0.114)); }
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  vec2 blockCount = vec2(26.0 + uComplexity * 22.0, 18.0 + uDensity * 17.0);
  vec2 blockCenter = (floor(uv * blockCount) + 0.5) / blockCount;
  vec2 search = texel * (2.0 + uHigh * 5.0);
  float currentLuma = luma(texture2D(uSource, blockCenter).rgb);
  float previousCenter = luma(texture2D(uPreviousSource, blockCenter).rgb);
  float bestScore = abs(currentLuma - previousCenter);
  vec2 bestMotion = vec2(0.0);

  vec2 candidate = blockCenter + vec2(search.x, 0.0);
  float score = abs(currentLuma - luma(texture2D(uPreviousSource, candidate).rgb));
  if (score < bestScore) { bestScore = score; bestMotion = vec2(search.x, 0.0); }
  candidate = blockCenter - vec2(search.x, 0.0);
  score = abs(currentLuma - luma(texture2D(uPreviousSource, candidate).rgb));
  if (score < bestScore) { bestScore = score; bestMotion = vec2(-search.x, 0.0); }
  candidate = blockCenter + vec2(0.0, search.y);
  score = abs(currentLuma - luma(texture2D(uPreviousSource, candidate).rgb));
  if (score < bestScore) { bestScore = score; bestMotion = vec2(0.0, search.y); }
  candidate = blockCenter - vec2(0.0, search.y);
  score = abs(currentLuma - luma(texture2D(uPreviousSource, candidate).rgb));
  if (score < bestScore) { bestScore = score; bestMotion = vec2(0.0, -search.y); }

  float confidence = 1.0 - smoothstep(0.035, 0.24, bestScore);
  float novelty = smoothstep(0.018, 0.21, abs(currentLuma - previousCenter));
  float row = floor(uv.y * blockCount.y);
  float column = floor(uv.x * blockCount.x);
  float seed = hash21(vec2(row + uSeed, column + uEventSeed));
  float direction = mod(row + column, 2.0) < 1.0 ? 1.0 : -1.0;
  vec2 shear = vec2(direction * (seed - 0.5) * texel.x * (4.0 + uBass * 20.0 + uBuild * 18.0),
    (hash21(vec2(column, row + 13.0)) - 0.5) * texel.y * (2.0 + uMid * 10.0));
  vec2 motion = bestMotion * (0.55 + confidence * 0.9) + shear;
  float drag = clamp(0.24 + novelty * 0.58 + uKick * 0.12 + uSnare * 0.14 + uDrop * 0.34, 0.0, 0.96);
  vec2 oldUv = clamp(uv + motion * (0.8 + uDtScale * 0.12), vec2(0.001), vec2(0.999));
  vec2 echoUv = clamp(uv + motion * 1.7 + shear * 1.4, vec2(0.001), vec2(0.999));
  vec4 current = texture2D(uSource, uv);
  vec4 oldFrame = uReset > 0.5 ? current : texture2D(uPrevious, oldUv);
  vec4 echoFrame = uReset > 0.5 ? current : texture2D(uPrevious, echoUv);
  vec4 result = mix(current, oldFrame, drag * (0.45 + confidence * 0.55));
  result = mix(result, echoFrame, novelty * 0.19);
  float raster = 0.992 + 0.008 * sin(uv.y * uResolution.y * 3.14159);
  result.rgb *= raster;
  gl_FragColor = vec4(result.rgb, 1.0);
}
`;
