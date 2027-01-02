export const FEEDBACK_TUNNEL_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset;
varying vec2 vUv;

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float angle = atan(p.y, p.x);
  float twist = (uKick * 0.7 + uSnare * 0.18) * sin(angle * 3.0 + uTime * 0.8);
  float c = cos(twist), s = sin(twist);
  p = mat2(c, -s, s, c) * p;
  float radius = length(p);
  float gateCount = 12.0 + uComplexity * 9.0 + uDensity * 4.0 + uBuild * 6.0;
  float nearest = 1.0;
  float redGate = 0.0;
  for (int i = 0; i < 28; i++) {
    float fi = float(i);
    if (fi < gateCount) {
      float z = fract(fi / gateCount + uTime * (0.18 + uBuild * 0.12) + uEventSeed * 0.0001 + uSeed * 0.01);
      float scale = z * z * (1.0 + uBass * 0.08);
      vec2 halfSize = vec2(max(0.002, aspect * scale * 0.5), max(0.002, scale * 0.5));
      float edge = min(abs(abs(p.x) - halfSize.x), abs(abs(p.y) - halfSize.y));
      if (edge < nearest) nearest = edge;
      if (mod(fi, 4.0) < 0.5 || z > 0.88) redGate = max(redGate, 1.0 - smoothstep(0.001, 0.008, edge));
    }
  }
  float rail = 1.0 - smoothstep(0.001, 0.009 + uHigh * 0.003, abs(sin(angle * (8.0 + uHigh * 5.0) + radius * 28.0)));
  float gate = 1.0 - smoothstep(0.0015, 0.009, nearest);
  vec2 warp = uv + vec2(cos(angle + uMid), sin(angle - uMid)) * (0.001 + uBuild * 0.002 + uKick * 0.002) * uDtScale;
  vec4 old = (uReset > 0.5 || uDrop > 0.5) ? vec4(0.0) : texture2D(uPrevious, clamp(warp, 0.002, 0.998));
  float trail = old.r * pow(0.94, uDtScale);
  float whiteSignal = max(gate * (0.62 + uBass * 0.2), rail * 0.24);
  float redSignal = max(redGate * (0.55 + uHigh * 0.4), old.g * pow(0.9, uDtScale));
  redSignal = max(redSignal, gate * uDrop * 0.95);
  gl_FragColor = vec4(clamp(max(whiteSignal, trail * 0.1), 0.0, 1.0), clamp(redSignal, 0.0, 1.0), 0.0, 1.0);
}
`;
