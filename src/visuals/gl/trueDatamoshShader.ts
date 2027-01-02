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
  vec2 cell = blockId / max(uBlockCount, vec2(1.0));
  vec4 motionData = texture2D(uMotion, (blockId + 0.5) / uBlockCount);
  // Decode the RGBA8 midpoint encoding written by the motion-estimation pass.
  vec2 matchedMotion = (motionData.xy - vec2(0.5)) * 2.4 / uBlockCount;
  float confidence = motionData.z;
  float novelty = motionData.w;

  // A moving, coherent vector field keeps the codec corruption alive even
  // when optical matching finds no displacement in a slowly moving source.
  float t = uTime * 0.72;
  float phaseA = sin(cell.y * 13.0 + t + sin(cell.x * 7.0 - t * 0.43));
  float phaseB = cos(cell.x * 9.0 - t * 0.81 + cell.y * 4.0);
  vec2 autonomous = vec2(
    phaseA * 0.72 + sin(cell.y * 5.0 + t * 0.31) * 0.38,
    phaseB * 0.52 + cos(cell.x * 6.0 - t * 0.37) * 0.34
  );
  autonomous *= (0.42 + uBass * 0.25 + uBuild * 0.2) / uBlockCount;

  float eventCell = floor(uTime * (1.25 + uHigh * 1.8));
  float cellSeed = hash21(blockId + vec2(uSeed * 37.0, uEventSeed * 19.0 + eventCell));
  float fineSeed = hash21(vec2(blockId.x * 7.1 + eventCell, blockId.y * 13.7 + uSeed));
  float direction = mod(blockId.x + blockId.y, 2.0) < 1.0 ? 1.0 : -1.0;
  float fineThreshold = 0.78 - uComplexity * 0.08 - uDensity * 0.04 - uHigh * 0.12;
  float fineTear = step(fineThreshold, fineSeed);
  float macroTear = step(0.68 - uDrop * 0.12, cellSeed);
  float tear = max(macroTear, fineTear * (0.42 + uHigh * 0.58));

  vec2 shear = vec2(
    direction * (cellSeed - 0.5) * (0.72 + uBass * 0.75 + uBuild * 0.85),
    (phaseA - phaseB) * (0.24 + uMid * 0.48)
  ) / uBlockCount;
  vec2 motion = matchedMotion * (1.0 + confidence * 1.8) + autonomous + shear;
  motion *= 1.0 + tear * (2.1 + uDrop * 2.1);
  motion = clamp(motion, vec2(-0.075), vec2(0.075));

  float hold = step(0.38, hash21(blockId + vec2(uSeed, eventCell * 0.13)));
  float drag = clamp(0.72 + confidence * 0.14 + novelty * 0.1
    + uKick * 0.06 + uSnare * 0.1 + uDrop * 0.1, 0.0, 0.97);

  vec2 oldUv = clamp(uv + motion * (3.4 + uDtScale * 0.3), vec2(0.001), vec2(0.999));
  vec2 echoUv = clamp(uv + motion * (5.2 + uBass * 2.6) + shear * 2.1, vec2(0.001), vec2(0.999));
  vec2 tearUv = clamp(uv + vec2(shear.x * 6.2, shear.y * 0.6), vec2(0.001), vec2(0.999));
  vec4 current = texture2D(uSource, uv);
  vec4 oldFrame = uReset > 0.5 ? current : texture2D(uPrevious, oldUv);
  vec4 echoFrame = uReset > 0.5 ? current : texture2D(uPrevious, echoUv);
  vec4 tornFrame = uReset > 0.5 ? current : texture2D(uPrevious, tearUv);
  float persistence = drag * mix(0.78, 1.0, hold);
  vec4 result = mix(current, oldFrame, persistence);
  result = mix(result, echoFrame, (0.18 + novelty * 0.24 + tear * 0.28) * (1.0 - uReset));
  result = mix(result, tornFrame, tear * (0.24 + uDrop * 0.32) * (1.0 - uReset));

  float scan = 0.975 + 0.025 * sin(uv.y * uResolution.y * 3.14159 + uTime * 1.7);
  result.rgb *= scan;
  gl_FragColor = vec4(result.rgb, 1.0);
}
`;
