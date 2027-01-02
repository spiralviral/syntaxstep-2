import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { advanceGreebleState, createGreebleState, drawGreebleCore, getGreebleBoxVertices,
  getGreeblePartPose, projectGreeblePoint } from '../src/visuals/styles/greebleCore';

const state=createGreebleState(73),replay=createGreebleState(73);
assert.deepEqual(state,replay,'Assembly must be deterministic for a fixed seed.');
assert.ok(state.parts.length>=70,'Assembly must contain a substantial articulated part inventory.');
assert.equal(state.parts[0].role,'core');
const panel=state.parts.find(part=>part.role==='panel');
assert.ok(panel);
assert.notDeepEqual(getGreeblePartPose(panel,8),getGreeblePartPose(panel,0),'Panels must slide and hinge independently.');
for(let frame=0;frame<240;frame++){advanceGreebleState(state,1);advanceGreebleState(replay,1);}
assert.deepEqual(state,replay,'Assembly animation must be deterministic.');
assert.ok(state.elapsed>3.9&&state.elapsed<4.1);
const bassAssembly=createGreebleState(73),neutralAssembly=createGreebleState(73);advanceGreebleState(bassAssembly,60,false,1,0,0,0);advanceGreebleState(neutralAssembly,60);assert.notDeepEqual(bassAssembly.rotation,neutralAssembly.rotation,'Bass must alter assembly rotation.');
const highAssembly=createGreebleState(73);advanceGreebleState(highAssembly,60,false,0,0,1,0);assert.notDeepEqual(highAssembly.rotation,neutralAssembly.rotation,'Highs must independently alter articulation.');
const vertices=getGreebleBoxVertices(panel,state);
assert.equal(vertices.length,8);
for(const point of vertices)assert.ok(point.every(Number.isFinite));
const projected=projectGreeblePoint(vertices[0],1080,1920,500);
assert.ok(projected.every(Number.isFinite));
assert.ok(projected[0]>-1000&&projected[0]<2080&&projected[1]>-1000&&projected[1]<2920);

const calls=new Set<string>(),gradient={addColorStop:()=>undefined};
const context=new Proxy({},{
 get:(_target,key)=>{if(typeof key==='string')calls.add(key);if(key==='createLinearGradient')return()=>gradient;
  if(key==='globalAlpha')return 1;if(key==='shadowBlur')return 0;return()=>undefined;}
}) as CanvasRenderingContext2D;
let memoryValue:unknown;
const rc={ctx:context,mx:0,my:0,w:1080,h:1920,s:1,seedOffset:73,dtScale:1,reducedMotion:false,frame:{spectrum:new Uint8Array(256),subEnergy:.3,midEnergy:.25,highEnergy:.2,leftTime:new Float32Array(8),rightTime:new Float32Array(8)},motion:{phase:0,energy:0,movement:0,flux:0,bass:.2,mid:.3,high:.4,transient:0,low:0,air:0},beat:{phase:0,beatInBar:0,beatsPerBar:4,bar:0,isDrop:false,build:.3,newBeat:false,newBar:false,kick:false,snare:false,hat:false},composition:{profile:{layout:'portrait'}},
 pal:{bg:'#050505',fg:'#eeeeee',fgHigh:'#ffffff',accent:'#ff3030'},
 memory:<T,>(init:()=>T):T=>{if(memoryValue===undefined)memoryValue=init();return memoryValue as T;},
} as unknown as StyleRenderCtx;
drawGreebleCore(rc);
assert.ok(calls.has('createLinearGradient'),'Material shading must use continuous tones, not binary palette cuts.');
assert.ok(calls.has('fill')&&calls.has('stroke'),'Renderer must draw shaded face polygons and machined edges.');
assert.ok(calls.has('fillText')&&calls.has('ellipse'),'Renderer must draw the technical instrument composition.');
drawGreebleCore(rc);
assert.ok(memoryValue&&typeof memoryValue==='object');
console.log('Greeble Core tests passed: deterministic articulated 3D assembly, panel motion, perspective and continuous material shading.');
