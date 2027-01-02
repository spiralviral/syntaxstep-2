import { test, expect } from '@playwright/test';
import { TRUE_DATAMOSH_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshShader';
import { TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshMotionShader';

test('True Datamosh compiles and changes actual GPU pixels across frames', async ({ page }) => {
  test.setTimeout(45000);
  await page.goto('/');
  const result = await page.evaluate(({ compositeSource, motionSource }: { compositeSource: string; motionSource: string }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = 64;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    if (!gl) return { supported: false, reason: 'WebGL unavailable', changedPixels: 0, totalPixels: 96*64 };

    const vertexSource = `
      attribute vec2 aPosition;
      varying vec2 vUv;
      void main() { vUv = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }
    `;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || 'Shader compile failed');
      }
      return shader;
    };
    const program = (fragment: string) => {
      const p = gl.createProgram()!;
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vertexSource));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'Program link failed');
      return p;
    };
    const motionProgram = program(motionSource);
    const compositeProgram = program(compositeSource);
    const quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

    const texture = (width: number, height: number, data?: Uint8Array) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
      return t;
    };
    const makeFrame = (offset: number) => {
      const data = new Uint8Array(96 * 64 * 4);
      for (let y=0;y<64;y++) for(let x=0;x<96;x++) {
        const inside = x>=20+offset && x<43+offset && y>=17 && y<47;
        const stripe = ((x+y)%11)<3;
        const i=(y*96+x)*4;
        const v=inside ? (stripe?245:255) : ((x*3+y*5)%31);
        data[i]=v; data[i+1]=v; data[i+2]=v; data[i+3]=255;
      }
      return data;
    };
    const source = texture(96,64,makeFrame(0));
    const previousSource = texture(96,64,makeFrame(0));
    const previousOutput = texture(96,64,makeFrame(0));
    const motion = texture(24,16);
    const motionFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER,motionFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,motion,0);
    const output = texture(96,64);
    const outputFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER,outputFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output,0);

    const bindQuad = (p: WebGLProgram) => {
      gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER,quad);
      const loc=gl.getAttribLocation(p,'aPosition');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    };
    const set1 = (p: WebGLProgram,n:string,v:number) => gl.uniform1f(gl.getUniformLocation(p,n),v);
    const set2 = (p: WebGLProgram,n:string,x:number,y:number) => gl.uniform2f(gl.getUniformLocation(p,n),x,y);
    const bindTex = (p: WebGLProgram,n:string,t:WebGLTexture,unit:number) => {
      gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t);
      gl.uniform1i(gl.getUniformLocation(p,n),unit);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER,motionFb); gl.viewport(0,0,24,16);
    bindQuad(motionProgram);
    bindTex(motionProgram,'uSource',source,0);
    bindTex(motionProgram,'uPreviousSource',previousSource,1);
    set2(motionProgram,'uBlockCount',24,16);
    set1(motionProgram,'uBass',0.6); set1(motionProgram,'uBuild',0.7);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);

    gl.bindFramebuffer(gl.FRAMEBUFFER,outputFb); gl.viewport(0,0,96,64);
    bindQuad(compositeProgram);
    bindTex(compositeProgram,'uPrevious',previousOutput,0);
    bindTex(compositeProgram,'uSource',source,1);
    bindTex(compositeProgram,'uMotion',motion,2);
    set2(compositeProgram,'uResolution',96,64); set2(compositeProgram,'uBlockCount',24,16);
    for (const [name,value] of Object.entries({
      uTime:1.7,uBass:.6,uMid:.55,uHigh:.5,uBuild:.7,uComplexity:1.0,uDensity:.9,
      uSeed:.17,uDtScale:1,uEventSeed:.2,uKick:0,uSnare:0,uDrop:0,uReset:0,
    })) set1(compositeProgram,name,value);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);

    // Frame two: translate the source patch and feed frame one's actual GPU output back.
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,source);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,96,64,gl.RGBA,gl.UNSIGNED_BYTE,makeFrame(4));
    gl.bindFramebuffer(gl.FRAMEBUFFER,motionFb); gl.viewport(0,0,24,16);
    bindQuad(motionProgram);
    bindTex(motionProgram,'uSource',source,0);
    bindTex(motionProgram,'uPreviousSource',previousSource,1);
    set2(motionProgram,'uBlockCount',24,16);
    set1(motionProgram,'uBass',0.6); set1(motionProgram,'uBuild',0.7);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);

    const output2 = texture(96,64);
    const outputFb2 = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER,outputFb2);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output2,0);
    gl.viewport(0,0,96,64);
    bindQuad(compositeProgram);
    bindTex(compositeProgram,'uPrevious',output,0);
    bindTex(compositeProgram,'uSource',source,1);
    bindTex(compositeProgram,'uMotion',motion,2);
    set2(compositeProgram,'uResolution',96,64); set2(compositeProgram,'uBlockCount',24,16);
    for (const [name,value] of Object.entries({
      uTime:1.74,uBass:.6,uMid:.55,uHigh:.5,uBuild:.7,uComplexity:1.0,uDensity:.9,
      uSeed:.17,uDtScale:1,uEventSeed:.21,uKick:0,uSnare:0,uDrop:0,uReset:0,
    })) set1(compositeProgram,name,value);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    const pixels=new Uint8Array(96*64*4);
    gl.readPixels(0,0,96,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let changed=0;
    const original=makeFrame(4);
    for(let i=0;i<pixels.length;i+=4) {
      if(Math.abs(pixels[i]-original[i])>18 || Math.abs(pixels[i+1]-original[i+1])>18) changed++;
    }
    return {supported:true,changedPixels:changed,totalPixels:96*64};
  }, { compositeSource: TRUE_DATAMOSH_FRAGMENT_SHADER, motionSource: TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER });

  test.skip(!result.supported, 'Browser does not expose WebGL');
  expect(result.changedPixels).toBeGreaterThan(result.totalPixels * 0.12);
});
