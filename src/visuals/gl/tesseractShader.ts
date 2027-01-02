export const TESSERACT_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
uniform float uDtScale, uEventSeed, uKick, uSnare, uDrop, uReset;
varying vec2 vUv;

float bitAt(float n, float bit) { return mod(floor(n / exp2(bit)), 2.0); }
vec4 vertex4(float i) {
  return vec4(bitAt(i, 0.0), bitAt(i, 1.0), bitAt(i, 2.0), bitAt(i, 3.0)) * 2.0 - 1.0;
}
vec3 project4(vec4 v, float t) {
  float c1 = cos(t * 0.45), s1 = sin(t * 0.45);
  float x = v.x * c1 - v.w * s1;
  float w1 = v.x * s1 + v.w * c1;
  float c2 = cos(t * 0.32), s2 = sin(t * 0.32);
  float z = v.z * c2 - w1 * s2;
  float w2 = v.z * s2 + w1 * c2;
  float p4 = 2.2 / max(0.5, 2.2 - w2 * 0.55);
  vec3 q = vec3(x, v.y, z) * p4 * 0.6;
  float cx = cos(0.38 + uSnare * 0.08), sx = sin(0.38 + uSnare * 0.08);
  float y2 = q.y * cx - q.z * sx;
  float z2 = q.y * sx + q.z * cx;
  float perspective = 3.2 / max(0.4, 3.2 + z2);
  return vec3(q.x, y2, z2) * perspective;
}
float segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 d = b - a;
  float h = clamp(dot(p - a, d) / max(0.00001, dot(d, d)), 0.0, 1.0);
  return length(p - a - d * h);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * (0.45 + uBuild * 0.3) + uSeed * 4.0 + uEventSeed * 0.2 + uKick * 0.18 + uMid * 0.15 + uComplexity * 0.12;
  float nearest = 1.0;
  float nearestDepth = 0.0;
  float redEdge = 0.0;
  for (int i = 0; i < 16; i++) {
    for (int bit = 0; bit < 4; bit++) {
      float mask = exp2(float(bit));
      if (bitAt(float(i), float(bit)) < 0.5) {
        vec3 a = project4(vertex4(float(i)), t);
        vec3 b = project4(vertex4(float(i) + mask), t);
        float d = segmentDistance(p, a.xy * (0.34 + uBass * 0.025), b.xy * (0.34 + uBass * 0.025));
        if (d < nearest) { nearest = d; nearestDepth = (a.z + b.z) * 0.5; }
        if (bit == 3) redEdge = max(redEdge, 1.0 - smoothstep(0.0015, 0.008, d));
      }
    }
  }
  float line = 1.0 - smoothstep(0.0012, 0.006 + uDensity * 0.001, nearest);
  float depth = clamp(0.62 + nearestDepth * 0.42 + uHigh * 0.12, 0.08, 1.0);
  vec4 old = uReset > 0.5 ? vec4(0.0) : texture2D(uPrevious, uv);
  float whiteSignal = max(line * depth, old.r * pow(0.94, uDtScale) * 0.08);
  float redSignal = max(redEdge * (0.45 + uHigh * 0.5), old.g * pow(0.9, uDtScale) * 0.12);
  redSignal = max(redSignal, line * uDrop * 0.75);
  gl_FragColor = vec4(clamp(whiteSignal, 0.0, 1.0), clamp(redSignal, 0.0, 1.0), 0.0, 1.0);
}
`;
