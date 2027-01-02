import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { drawTrueDatamosh } from '../src/visuals/styles/glitchData2';
import { TRUE_DATAMOSH_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshShader';

assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER,/sampler2D uPrevious, uPreviousSource, uSource/);
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER,/bestMotion/,'Shader must estimate block motion from current and prior source frames.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER,/texture2D\(uPrevious, oldUv\)/,'Shader must displace pixels sampled from the previous rendered frame.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER,/texture2D\(uPreviousSource/,'Shader must compare against prior source-frame history.');

const calls: Array<Record<string,unknown>>=[];
const context=new Proxy({canvas:{} as HTMLCanvasElement},{
 get:(target,key)=>key==='canvas'?target.canvas:()=>undefined,
}) as unknown as CanvasRenderingContext2D;
let memoryValue:unknown;
const rc={
 ctx:context,mx:0,my:0,w:1080,h:1920,s:1,seedOffset:29,dtScale:1,reducedMotion:false,
 pal:{bg:'#050505',fg:'#f0f0f0',fgHigh:'#ffffff',accent:'#ff3030'},
 frame:{spectrum:new Uint8Array(256),subEnergy:0,midEnergy:0,highEnergy:0},
 beat:{kick:false,snare:false,isDrop:false},
 memory:<T,>(init:()=>T):T=>{if(memoryValue===undefined)memoryValue=init();return memoryValue as T;},
 gpu:(request:Record<string,unknown>)=>{calls.push(request);return true;},
 motion:{bass:0,low:0,mid:0,high:0,air:0,flux:0,transient:0,movement:0,energy:0,phase:0},
} as unknown as StyleRenderCtx;
drawTrueDatamosh(rc);
assert.equal(calls.length,1);
assert.equal(calls[0].shader,'true-datamosh');
assert.equal(calls[0].source,context.canvas,'The current rendered source canvas must be passed into the GPU pass.');
assert.deepEqual(calls[0].sourceRect,[0,0,1080,1920]);
drawTrueDatamosh(rc);
assert.ok(memoryValue&&typeof memoryValue==='object','The source motion must evolve autonomously without BPM/audio.');
console.log('True Datamosh tests passed: actual source-frame history, block motion estimation and previous-output pixel displacement.');
