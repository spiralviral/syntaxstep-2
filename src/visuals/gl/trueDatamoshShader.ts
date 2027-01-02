export const TRUE_DATAMOSH_FRAGMENT_SHADER = \`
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
vec3 descriptor(sampler2D image, vec2 uv, vec2 radius) {
  float center = luma(texture2D(image, uv).rgb);
  float horizontal = luma(texture2D(image, clamp(uv + vec2(radius.x, 0.0), vec2(0.001), vec2(0.999))).rgb) - center;
  float vertical = luma(texture2D(image, clamp(uv + vec2(0.0, radius.y), vec2(0.001), vec2(0.999))).rgb) - center;
  return vec3(center, horizontal, vertical);
}
float patchDistance(vec3 a, vec3 b) {
  return abs(a.x - b.x) * 0.56 + abs(a.y - b.y) * 0.22 + abs(a.z - b.z) * 0.22;
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 blockCount = vec2(16.0 + uComplexity * 10.0 + uDensity * 7.0,
    11.0 + uDensity * 13.0 + uComplexity * 3.0);
  vec2 blockId = floor(uv * blockCount);
  vec2 blockCenter = (blockId + 0.5) / blockCount;
  vec2 patchRadius = 0.18 / blockCount;
  vec2 search = (0.44 + uBass * 0.42 + uBuild * 0.24) / blockCount;
  vec3 currentPatch = descriptor(uSource, blockCenter, patchRadius);
  vec3 previousPatch = descriptor(uPreviousSource, blockCenter, patchRadius);
  float bestScore = patchDistance(currentPatch, previousPatch);
  vec2 bestMotion = vec2(0.0);

  // A 3x3 patch search compares local luminance and directional gradients.
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y)) * search;
      vec3 candidate = descriptor(uPreviousSource, clamp(blockCenter + offset, vec2(0.001), vec2(0.999)), patchRadius);
      float score = patchDistance(currentPatch, candidate);
      if (score < bestScore) {
        bestScore = score;
        bestMotion = offset;
      }
    }
  }

  float confidence = 1.0 - smoothstep(0.018, 0.19, bestScore);
  float novelty = smoothstep(0.012, 0.16, abs(currentPatch.x - previousPatch.x));
  float row = blockId.y;
  float column = blockId.x;
  float cellSeed = hash21(vec2(row + uSeed * 37.0, column + uEventSeed * 19.0));
  float direction = mod(row + column, 2.0) < 1.0 ? 1.0 : -1.0;
  float tear = step(0.78, cellSeed);
  float tearAmount = (cellSeed - 0.5) * (0.42 + uBass * 0.6 + uBuild * 0.9);
  vec2 shear = vec2(direction * tearAmount / blockCount.x,
    (hash21(vec2(column + 7.0, row + 13.0)) - 0.5) * (0.12 + uMid * 0.32) / blockCount.y);
  vec2 motion = bestMotion * (1.0 + confidence * 1.65) + shear;
  motion *= 1.0 + tear * (1.2 + uDrop * 1.5);
  float hold = step(0.64, hash21(vec2(column + uSeed, row - uSeed)));
  float drag = clamp(0.48 + confidence * 0.28 + novelty * 0.19
    + uKick * 0.08 + uSnare * 0.12 + uDrop * 0.18, 0.0, 0.98);

  vec2 oldUv = clamp(uv + motion * (2.0 + uDtScale * 0.18), 0.001, 0.999);
  vec2 echoUv = clamp(uv + motion * (3.6 + uBass * 1.8) + shear * 1.7, 0.001, 0.999);
  vec2 tearUv = clamp(uv + vec2(shear.x * 3.8, shear.y * 0.25), 0.001, 0.999);
  vec4 current = texture2D(uSource, uv);
  vec4 oldFrame = uReset > 0.5 ? current : texture2D(uPrevious, oldUv);
  vec4 echoFrame = uReset > 0.5 ? current : texture2D(uPrevious, echoUv);
  vec4 tornFrame = uReset > 0.5 ? current : texture2D(uPrevious, tearUv);
  float persistence = drag * mix(0.72, 1.0, hold);
  vec4 result = mix(current, oldFrame, persistence);
  result = mix(result, echoFrame, (0.12 + novelty * 0.28 + tear * 0.2) * (1.0 - uReset));
  result = mix(result, tornFrame, tear * (0.16 + uDrop * 0.28) * (1.0 - uReset));

  float scan = 0.985 + 0.015 * sin(uv.y * uResolution.y * 3.14159);
  result.rgb *= scan;
  gl_FragColor = vec4(result.rgb, 1.0);
}
\`;
