export const TRUE_DATAMOSH_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious, uSource, uMotion;
uniform vec2 uResolution, uBlockCount;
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
  vec2 blockId = floor(uv * uBlockCount);
  vec4 motionData = texture2D(uMotion, (blockId + 0.5) / uBlockCount);
  vec2 bestMotion = motionData.xy;
  float confidence = motionData.z;
  float novelty = motionData.w;
  float cellSeed = hash21(vec2(blockId.y + uSeed * 37.0, blockId.x + uEventSeed * 19.0));
  float direction = mod(blockId.x + blockId.y, 2.0) < 1.0 ? 1.0 : -1.0;
  float fineSeed = hash21(vec2(blockId.x * 7.1 + uEventSeed, blockId.y * 13.7 + uSeed));
  float fineThreshold = 0.74 - uComplexity * 0.05 - uDensity * 0.03;
  float fineTear = step(fineThreshold, fineSeed) * uHigh;
  float tear = max(step(0.78, cellSeed), fineTear * 0.72);
  float tearAmount = (cellSeed - 0.5) * (0.42 + uBass * 0.6 + uBuild * 0.9);
  vec2 shear = vec2(direction * tearAmount / uBlockCount.x,
    (hash21(vec2(blockId.x + 7.0, blockId.y + 13.0)) - 0.5) * (0.12 + uMid * 0.32) / uBlockCount.y);
  shear += vec2((fineSeed - 0.5) * fineTear * 0.34 / uBlockCount.x,
    (hash21(vec2(blockId.y + 31.0, blockId.x + 17.0)) - 0.5) * fineTear * 0.12 / uBlockCount.y);
  vec2 motion = bestMotion * (1.0 + confidence * 1.65) + shear;
  motion *= 1.0 + tear * (1.2 + uDrop * 1.5);
  float hold = step(0.64, hash21(vec2(blockId.x + uSeed, blockId.y - uSeed)));
  float drag = clamp(0.48 + confidence * 0.28 + novelty * 0.19
    + uKick * 0.08 + uSnare * 0.12 + uDrop * 0.18, 0.0, 0.98);

  vec2 oldUv = clamp(uv + motion * (2.0 + uDtScale * 0.18), vec2(0.001), vec2(0.999));
  vec2 echoUv = clamp(uv + motion * (3.6 + uBass * 1.8) + shear * 1.7, vec2(0.001), vec2(0.999));
  vec2 tearUv = clamp(uv + vec2(shear.x * 3.8, shear.y * 0.25), vec2(0.001), vec2(0.999));
  vec4 current = texture2D(uSource, uv);
  vec4 oldFrame = uReset > 0.5 ? current : texture2D(uPrevious, oldUv);
  vec4 echoFrame = uReset > 0.5 ? current : texture2D(uPrevious, echoUv);
  vec4 tornFrame = uReset > 0.5 ? current : texture2D(uPrevious, tearUv);
  float persistence = drag * mix(0.72, 1.0, hold);
  vec4 result = mix(current, oldFrame, persistence);
  result = mix(result, echoFrame, (0.12 + novelty * 0.28 + tear * 0.2) * (1.0 - uReset));
  result = mix(result, tornFrame, tear * (0.16 + uDrop * 0.28) * (1.0 - uReset));

  float scan = 0.985 + 0.015 * sin(uv.y * uResolution.y * 3.14159 + uTime * 0.8);
  result.rgb *= scan;
  gl_FragColor = vec4(result.rgb, 1.0);
}
`;
