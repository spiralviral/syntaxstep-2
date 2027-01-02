export const TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uSource, uPreviousSource;
uniform vec2 uBlockCount;
uniform float uBass, uBuild;
varying vec2 vUv;

float luma(vec3 color) { return dot(color, vec3(0.299, 0.587, 0.114)); }
vec3 descriptor(sampler2D tex, vec2 uv, vec2 radius) {
  float center = luma(texture2D(tex, uv).rgb);
  float horizontal = luma(texture2D(tex, clamp(uv + vec2(radius.x, 0.0), vec2(0.001), vec2(0.999))).rgb) - center;
  float vertical = luma(texture2D(tex, clamp(uv + vec2(0.0, radius.y), vec2(0.001), vec2(0.999))).rgb) - center;
  return vec3(center, horizontal, vertical);
}
float patchDistance(vec3 a, vec3 b) {
  return abs(a.x - b.x) * 0.56 + abs(a.y - b.y) * 0.22 + abs(a.z - b.z) * 0.22;
}

void main() {
  vec2 blockId = floor(gl_FragCoord.xy);
  vec2 blockCenter = (blockId + 0.5) / uBlockCount;
  vec2 patchRadius = 0.18 / uBlockCount;
  vec2 search = (0.44 + uBass * 0.42 + uBuild * 0.24) / uBlockCount;
  vec3 currentPatch = descriptor(uSource, blockCenter, patchRadius);
  vec3 previousPatch = descriptor(uPreviousSource, blockCenter, patchRadius);
  float bestScore = patchDistance(currentPatch, previousPatch);
  vec2 bestMotion = vec2(0.0);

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
  // The shared regl motion target is RGBA8. Encode signed block offsets around 0.5
  // so sub-pixel UV vectors survive quantization and negative values are not clamped.
  vec2 encodedMotion = vec2(0.5) + bestMotion * uBlockCount / 2.4;
  gl_FragColor = vec4(clamp(encodedMotion, vec2(0.0), vec2(1.0)), confidence, novelty);
}
`;
