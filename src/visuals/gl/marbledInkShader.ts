export const MARBLE_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uBuild;
uniform float uComplexity;
uniform float uDensity;
uniform float uSeed;
uniform float uDtScale;
uniform float uEventSeed;
uniform float uKick;
uniform float uSnare;
uniform float uDrop;
uniform float uReset;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 p = uv - 0.5;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  p.x *= aspect;
  float field = sin(p.x * (7.0 + uMid * 4.0) + uTime * 0.31 + uSeed * 9.0)
    + cos(p.y * (8.0 + uHigh * 3.0) - uTime * 0.23);
  float angle = field * 1.7 + uMid * 1.2;
  vec2 velocity = vec2(cos(angle), sin(angle))
    * (0.0011 + uBass * 0.0012 + uBuild * 0.0018);
  velocity += vec2(-p.y, p.x) * (0.001 + uBuild * 0.006);
  velocity += vec2(cos(uTime * 0.17), sin(uTime * 0.13)) * (uSnare * 0.009);
  vec2 backUv = clamp(uv - velocity * uDtScale, vec2(0.001), vec2(0.999));
  vec4 old = uReset > 0.5 ? vec4(0.0) : texture2D(uPrevious, backUv);
  vec2 texel = 1.0 / max(uResolution, vec2(1.0));
  float neighbours = texture2D(uPrevious, backUv + vec2(texel.x, 0.0)).r
    + texture2D(uPrevious, backUv - vec2(texel.x, 0.0)).r
    + texture2D(uPrevious, backUv + vec2(0.0, texel.y)).r
    + texture2D(uPrevious, backUv - vec2(0.0, texel.y)).r;
  float redNeighbours = texture2D(uPrevious, backUv + vec2(texel.x, 0.0)).g
    + texture2D(uPrevious, backUv - vec2(texel.x, 0.0)).g
    + texture2D(uPrevious, backUv + vec2(0.0, texel.y)).g
    + texture2D(uPrevious, backUv - vec2(0.0, texel.y)).g;
  float ink = mix(old.r, neighbours * 0.25, 0.08 + uMid * 0.08);
  float red = mix(old.g, redNeighbours * 0.25, 0.12);
  ink *= pow(0.9994, uDtScale);
  red *= pow(0.997, uDtScale);

  if (uReset > 0.5) {
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      vec2 center = vec2(hash21(vec2(fi + uSeed * 91.0, 1.7)),
        hash21(vec2(fi + uSeed * 37.0, 8.3)));
      center = mix(vec2(0.12), vec2(0.88), center);
      vec2 delta = (uv - center) * vec2(aspect, 1.0);
      float radius = 0.035 + hash21(vec2(fi, uSeed * 17.0)) * 0.055;
      float blob = 1.0 - smoothstep(radius * 0.72, radius, length(delta));
      ink = max(ink, blob * 0.96);
    }
  }

  vec2 kickCenter = vec2(hash21(vec2(uEventSeed + uSeed * 71.0, 2.1)),
    hash21(vec2(uEventSeed + uSeed * 31.0, 9.4)));
  vec2 kickDelta = (uv - kickCenter) * vec2(aspect, 1.0);
  float kickRadius = 0.035 + uBass * 0.045;
  float kickBlob = exp(-dot(kickDelta, kickDelta) / (kickRadius * kickRadius));
  ink = max(ink, kickBlob * uKick * 0.98);

  vec2 redCenter = vec2(hash21(vec2(uEventSeed + uSeed * 19.0, 4.2)),
    hash21(vec2(uEventSeed + uSeed * 53.0, 6.8)));
  vec2 redDelta = (uv - redCenter) * vec2(aspect, 1.0);
  float bloomRadius = 0.06 + uBuild * 0.05;
  float bloom = exp(-dot(redDelta, redDelta) / (bloomRadius * bloomRadius));
  red = max(red, bloom * uDrop);
  float marbling = sin((p.x * 18.0 + p.y * 13.0 + ink * 5.0 + field * 0.7)
    * (0.7 + uDensity * 0.5) + uTime * 0.08);
  float veins = 1.0 - smoothstep(0.015, 0.16, abs(marbling));
  ink = clamp(ink * (0.76 + veins * (0.18 + uComplexity * 0.08)), 0.0, 1.0);
  gl_FragColor = vec4(ink, clamp(red, 0.0, 1.0), 0.0, 1.0);
}
`;
