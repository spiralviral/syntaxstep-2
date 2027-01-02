export const VERTEX_SHADER = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const SCENE_FRAGMENT_SHADER = `
precision highp float;
uniform vec2 uResolution;
uniform float uTime, uBass, uMid, uHigh, uBuild, uComplexity, uDensity, uSeed;
varying vec2 vUv;
void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 p = uv - 0.5;
  p.x *= uResolution.x / max(1.0, uResolution.y);
  float drift = sin(p.y * (6.0 + uMid * 3.0) + uTime * 0.72 + uSeed * 6.2831)
    + cos(p.x * (5.0 + uHigh * 2.0) - uTime * 0.51);
  float angle = drift * 1.22 + uMid * 1.7;
  float density = 15.0 + uDensity * 12.0 + uComplexity * 4.0 + uBuild * 7.0 + uBass * 5.0;
  vec2 direction = vec2(cos(angle), sin(angle));
  float coordinate = dot(p, direction) * density;
  float ridge = 1.0 - smoothstep(0.025 + uHigh * 0.012, 0.095 + uHigh * 0.018,
    abs(sin(coordinate + sin(p.y * 8.0 + uTime * 0.2) * (0.2 + uBuild * 0.3))));
  float crossCoordinate = p.y * (9.0 + uMid * 5.0)
    + sin(p.x * 7.0 - uTime * 0.33 + uBass) * (0.8 + uBuild * 0.35);
  float crossRidge = 1.0 - smoothstep(0.02, 0.12, abs(sin(crossCoordinate)));
  float fine = 1.0 - smoothstep(0.02, 0.16,
    abs(sin((p.x * 31.0 + p.y * 17.0) * (0.45 + uHigh * 0.8) + uTime * 0.24)));
  float whiteSignal = max(max(ridge, crossRidge * (0.18 + uMid * 0.18)), fine * uHigh * 0.32);
  float redSignal = smoothstep(0.72, 1.08, ridge + uBass * 0.22 + uBuild * 0.26);
  gl_FragColor = vec4(clamp(max(whiteSignal * 0.62, redSignal * 0.96), 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

export const PALETTE_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uScene;
uniform vec3 uBackground, uForeground, uAccent;
uniform float uMode;
varying vec2 vUv;
void main() {
  vec4 signal = texture2D(uScene, vUv);
  vec3 color = uBackground;
  if (uMode > 1.5) {
    color = signal.rgb;
  } else if (uMode > 0.5) {
    float bodyTone = smoothstep(0.025, 0.92, signal.g);
    float accentTone = smoothstep(0.34, 0.94, signal.g) * 0.68;
    color = mix(uBackground, uForeground, bodyTone);
    color = mix(color, uAccent, accentTone);
  } else {
    float whiteTone = smoothstep(0.018, 0.94, signal.r);
    float redTone = smoothstep(0.055, 0.91, signal.g) * 0.82;
    color = mix(uBackground, uForeground, whiteTone);
    color = mix(color, uAccent, redTone);
  }
  gl_FragColor = vec4(color, 1.0);
}
`;
