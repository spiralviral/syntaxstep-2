import type { StyleRenderCtx } from './types';

type Vec3 = [number, number, number];
type Axis = 0 | 1 | 2;
type Role = 'chassis' | 'panel' | 'core' | 'fastener' | 'vent';

export interface GreeblePart {
  id: number; center: Vec3; size: Vec3; normal: Vec3; hingeAxis: Vec3;
  role: Role; phase: number; speed: number; slide: number; hinge: number;
}
export interface GreebleState { seed: number; elapsed: number; rotation: Vec3; parts: GreeblePart[]; }
interface Face { points: Vec3[]; normal: Vec3; depth: number; role: Role; id: number; index: number; }
interface ProjectedFace extends Omit<Face, 'points'> { points: Array<[number, number]>; }

const FACES: ReadonlyArray<readonly number[]> = [
  [4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3],
  [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4],
];
const LIGHT: Vec3 = normalize([0.43, 0.72, 0.88]);

function normalize(v: Vec3): Vec3 {
  const length = Math.max(0.00001, Math.hypot(...v));
  return [v[0] / length, v[1] / length, v[2] / length];
}
function dot(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function add(a: Vec3, b: Vec3): Vec3 { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(v: Vec3, amount: number): Vec3 { return [v[0] * amount, v[1] * amount, v[2] * amount]; }
function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo)); }
function hash(v: number): number { const n = Math.sin(v * 127.1 + 311.7) * 43758.5453123; return n - Math.floor(n); }
function rotateX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}
function rotateY(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
function rotateZ(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}
function rotateAxis(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const n = normalize(axis), c = Math.cos(angle), s = Math.sin(angle);
  return add(add(mul(v, c), mul(cross(n, v), s)), mul(n, dot(n, v) * (1 - c)));
}
function addPart(parts: GreeblePart[], id: number, center: Vec3, size: Vec3, normal: Vec3,
  hingeAxis: Vec3, role: Role, seed: number, slide: number, hinge: number): void {
  parts.push({
    id, center, size, normal, hingeAxis, role,
    phase: hash(seed * 0.13 + id * 7.91) * Math.PI * 2,
    speed: 0.13 + hash(seed + id * 2.17) * 0.19, slide, hinge,
  });
}
function faceAxes(axis: Axis): [Axis, Axis] {
  if (axis === 0) return [1, 2];
  if (axis === 1) return [0, 2];
  return [0, 1];
}
function facePart(parts: GreeblePart[], id: number, axis: Axis, sign: number,
  u: number, v: number, width: number, height: number, depth: number,
  role: Role, seed: number, slide: number, hinge: number): void {
  const [uAxis, vAxis] = faceAxes(axis);
  const center: Vec3 = [0, 0, 0], size: Vec3 = [0, 0, 0];
  const normal: Vec3 = [0, 0, 0], hingeAxis: Vec3 = [0, 0, 0];
  center[axis] = sign * (0.49 + depth * 0.43);
  center[uAxis] = u; center[vAxis] = v;
  size[axis] = depth; size[uAxis] = width; size[vAxis] = height;
  normal[axis] = sign; hingeAxis[uAxis] = 1;
  addPart(parts, id, center, size, normal, hingeAxis, role, seed, slide, hinge);
}

export function createGreebleState(seed: number): GreebleState {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const parts: GreeblePart[] = [];
  addPart(parts, 0, [0, 0, 0], [0.94, 0.94, 0.94], [0, 0, 0], [0, 1, 0], 'core', safeSeed, 0.008, 0.035);
  let id = 1;
  for (const axis of [0, 1, 2] as Axis[]) for (const sign of [-1, 1]) {
    facePart(parts, id++, axis, sign, 0, 0, 0.88, 0.88, 0.085, 'chassis', safeSeed, 0.012, 0.018);
    for (const u of [-0.225, 0.225]) for (const v of [-0.225, 0.225]) {
      facePart(parts, id++, axis, sign, u, v, 0.37, 0.37, 0.062, 'panel', safeSeed, 0.075, 0.115);
    }
    facePart(parts, id++, axis, sign, 0, 0, 0.235, 0.235, 0.13, 'core', safeSeed, 0.045, 0.19);
    for (const u of [-0.385, 0.385]) for (const v of [-0.385, 0.385]) {
      facePart(parts, id++, axis, sign, u, v, 0.055, 0.055, 0.048, 'fastener', safeSeed, 0.006, 0.012);
    }
    for (const v of [-0.105, 0.105]) {
      facePart(parts, id++, axis, sign, 0.225, v, 0.18, 0.035, 0.046, 'vent', safeSeed, 0.018, 0.024);
    }
  }
  return { seed: safeSeed, elapsed: 0, rotation: [0, 0, 0], parts };
}

export function advanceGreebleState(state: GreebleState, dtScale: number, reducedMotion = false, bass=0, mid=0, high=0, build=0): void {
  const dt = clamp(dtScale, 0, 8) * (reducedMotion ? 0.2 : 1) * (1+bass*.18+mid*.08) / 60;
  state.elapsed += dt;
  const t = state.elapsed;
  state.rotation = [0.22 + Math.sin(t * (0.17+high*.06)) * (0.12+mid*.035),
    t * (0.105+bass*.055) + Math.sin(t * 0.071) * (0.23-build*.09), Math.sin(t * 0.09) * (0.075+high*.025)];
}
export function getGreeblePartPose(part: GreeblePart, elapsed: number): { center: Vec3; hinge: number } {
  const wave = Math.sin(elapsed * part.speed + part.phase);
  return { center: add(part.center, mul(part.normal, part.slide * (0.5 + 0.5 * wave))),
    hinge: Math.sin(elapsed * part.speed * 0.73 + part.phase * 1.31) * part.hinge };
}
function transformPoint(point: Vec3, state: GreebleState, part: GreeblePart): Vec3 {
  const pose = getGreeblePartPose(part, state.elapsed);
  const local = add(rotateAxis(point, part.hingeAxis, pose.hinge), pose.center);
  return rotateZ(rotateX(rotateY(local, state.rotation[1]), state.rotation[0]), state.rotation[2]);
}
export function getGreebleBoxVertices(part: GreeblePart, state: GreebleState): Vec3[] {
  const [sx, sy, sz] = part.size;
  const corners: Vec3[] = [
    [-sx/2,-sy/2,-sz/2],[sx/2,-sy/2,-sz/2],[sx/2,sy/2,-sz/2],[-sx/2,sy/2,-sz/2],
    [-sx/2,-sy/2,sz/2],[sx/2,-sy/2,sz/2],[sx/2,sy/2,sz/2],[-sx/2,sy/2,sz/2],
  ];
  return corners.map(point => transformPoint(point, state, part));
}
function makeFaces(state: GreebleState): Face[] {
  const faces: Face[] = [];
  for (const part of state.parts) {
    const vertices = getGreebleBoxVertices(part, state);
    for (let index = 0; index < FACES.length; index++) {
      const points = FACES[index].map(vertex => vertices[vertex]);
      const normal = normalize(cross(
        [points[1][0]-points[0][0],points[1][1]-points[0][1],points[1][2]-points[0][2]],
        [points[2][0]-points[1][0],points[2][1]-points[1][1],points[2][2]-points[1][2]],
      ));
      if (normal[2] <= 0.012) continue;
      faces.push({ points, normal, depth: points.reduce((sum,p)=>sum+p[2],0)/4, role:part.role,id:part.id,index });
    }
  }
  return faces.sort((a,b)=>a.depth-b.depth);
}
export function projectGreeblePoint(point: Vec3, width: number, height: number, scale: number, camera = 3.7): [number, number] {
  const perspective = camera / Math.max(1.2, camera - point[2]);
  return [width/2 + point[0]*scale*perspective, height/2 - point[1]*scale*perspective];
}
function parseHex(value: string): [number,number,number] {
  const match = /^#?([\da-f]{6})$/i.exec(value);
  if (!match) return [0,0,0];
  const packed = Number.parseInt(match[1],16);
  return [(packed>>16)&255,(packed>>8)&255,packed&255];
}
function colorMix(a: string,b: string,amount: number): string {
  const ca=parseHex(a),cb=parseHex(b),t=clamp(amount,0,1);
  return `rgb(${ca.map((v,i)=>Math.round(v+(cb[i]-v)*t)).join(',')})`;
}
function faceTone(role: Role, normal: Vec3, depth: number, background: string, foreground: string, accent: string): [string,string] {
  const diffuse=Math.max(0,dot(normal,LIGHT));
  const level=clamp(0.16+diffuse*0.68+clamp((depth+0.9)*0.055,0,0.11),0.08,0.94);
  const accentAmount=role==='core'?0.32:role==='vent'?0.12:role==='fastener'?0.18:0.035;
  const start=colorMix(background,foreground,level*(role==='chassis'?0.72:0.86));
  return [start,colorMix(start,accent,accentAmount+(role==='core'?0.16:0)+diffuse*0.035)];
}
function drawFace(ctx: CanvasRenderingContext2D, face: ProjectedFace, background: string, foreground: string, accent: string, unit: number): void {
  const p=face.points,tone=faceTone(face.role,face.normal,face.depth,background,foreground,accent);
  const cx=p.reduce((sum,v)=>sum+v[0],0)/4,cy=p.reduce((sum,v)=>sum+v[1],0)/4;
  const gradient=ctx.createLinearGradient(cx-22*unit,cy-30*unit,cx+25*unit,cy+32*unit);
  gradient.addColorStop(0,colorMix(tone[0],foreground,0.16));
  gradient.addColorStop(0.48,tone[0]);
  gradient.addColorStop(1,colorMix(tone[1],background,0.17));
  ctx.beginPath(); ctx.moveTo(p[0][0],p[0][1]);
  for(let i=1;i<p.length;i++) ctx.lineTo(p[i][0],p[i][1]);
  ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
  ctx.strokeStyle=colorMix(tone[1],foreground,0.35);ctx.globalAlpha=0.72;
  ctx.lineWidth=Math.max(0.55*unit,0.45);ctx.stroke();
  if(face.role==='vent'||face.role==='core'){
    ctx.save();ctx.globalAlpha=face.role==='core'?0.72:0.46;
    ctx.strokeStyle=face.role==='core'?accent:foreground;ctx.lineWidth=0.9*unit;ctx.beginPath();
    const [a,b,c,d]=p,inset=0.22,count=face.role==='core'?2:3;
    for(let line=0;line<count;line++){
      const t=(line+1)/(count+1),x0=a[0]+(d[0]-a[0])*t,y0=a[1]+(d[1]-a[1])*t;
      const x1=b[0]+(c[0]-b[0])*t,y1=b[1]+(c[1]-b[1])*t;
      ctx.moveTo(x0*(1-inset)+x1*inset,y0*(1-inset)+y1*inset);
      ctx.lineTo(x0*inset+x1*(1-inset),y0*inset+y1*(1-inset));
    }
    ctx.stroke();ctx.restore();
  }
}
function drawInstrumentBackdrop(ctx: CanvasRenderingContext2D,cx:number,cy:number,radius:number,unit:number,foreground:string):void{
  ctx.save();ctx.strokeStyle=foreground;ctx.globalAlpha=0.12;ctx.lineWidth=0.7*unit;
  for(let ring=0;ring<4;ring++){ctx.beginPath();ctx.arc(cx,cy,radius*(0.66+ring*0.14),0,Math.PI*2);ctx.stroke();}
  ctx.globalAlpha=0.22;
  for(let tick=0;tick<64;tick++){const a=tick/64*Math.PI*2,inner=radius*(tick%4===0?1.23:1.27),outer=radius*(tick%4===0?1.31:1.29);
    ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*inner,cy+Math.sin(a)*inner);ctx.lineTo(cx+Math.cos(a)*outer,cy+Math.sin(a)*outer);ctx.stroke();}
  ctx.restore();
}
export function drawGreebleCore(rc: StyleRenderCtx): void {
  const {ctx,mx,my,w,h,pal}=rc;
  const slot=rc.memory<{seed:number;state:GreebleState}>(()=>({seed:rc.seedOffset,state:createGreebleState(rc.seedOffset)}));
  if(slot.seed!==rc.seedOffset){slot.seed=rc.seedOffset;slot.state=createGreebleState(rc.seedOffset);}
  advanceGreebleState(slot.state,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.motion.high*.65+rc.frame.highEnergy*.25+(rc.choreography?.high??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));
  const state=slot.state,unit=Math.max(0.55,Math.min(1.2,rc.s)),portrait=rc.composition?.profile.layout==='portrait';
  const scale=Math.min(w*(portrait?0.68:0.46),h*(portrait?0.42:0.62))*unit,cx=mx+w/2,cy=my+h*(portrait?0.49:0.5),radius=scale*0.72;
  ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();
  drawInstrumentBackdrop(ctx,cx,cy,radius,unit,pal.fg);
  ctx.save();ctx.translate(cx,cy);ctx.shadowColor=pal.accent;ctx.shadowBlur=20*unit;
  ctx.globalAlpha=0.16;ctx.fillStyle=pal.accent;ctx.beginPath();
  ctx.ellipse(0,scale*0.47,scale*0.48,scale*0.08,0,0,Math.PI*2);ctx.fill();ctx.restore();
  const faces=makeFaces(state);
  const projected:ProjectedFace[]=faces.map(face=>({...face,points:face.points.map(point=>projectGreeblePoint(point,w,h,scale))}));
  ctx.save();ctx.shadowColor=pal.accent;ctx.shadowBlur=3.5*unit;
  projected.forEach(face=>drawFace(ctx,face,pal.bg,pal.fgHigh,pal.accent,unit));ctx.restore();
  ctx.save();ctx.globalAlpha=0.72;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*unit}px monospace`;
  ctx.fillText('GRE / ASSEMBLY 01',mx+18*unit,my+23*unit);
  ctx.globalAlpha=0.42;ctx.font=`${8*unit}px monospace`;
  ctx.fillText('ARTICULATED HARD-SURFACE SYSTEM',mx+18*unit,my+37*unit);
  ctx.textAlign='right';ctx.fillText(`PARTS ${state.parts.length.toString().padStart(3,'0')} / LIVE`,mx+w-18*unit,my+24*unit);ctx.restore();
  ctx.save();ctx.strokeStyle=pal.accent;ctx.globalAlpha=0.5;ctx.lineWidth=0.8*unit;
  ctx.beginPath();ctx.moveTo(cx+scale*0.48,cy+scale*0.26);ctx.lineTo(cx+scale*0.64,cy+scale*0.39);
  ctx.lineTo(mx+w-20*unit,cy+scale*0.39);ctx.stroke();ctx.fillStyle=pal.accent;ctx.beginPath();
  ctx.arc(cx+scale*0.48,cy+scale*0.26,2.4*unit,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.save();ctx.globalAlpha=0.4;ctx.fillStyle=pal.fg;ctx.font=`${8*unit}px monospace`;
  ctx.fillText('PANEL ACTUATION / INTERNAL RECONFIGURATION',mx+18*unit,my+h-19*unit);
  ctx.textAlign='right';ctx.fillText('AUTONOMOUS / AUDIO INDEPENDENT',mx+w-18*unit,my+h-19*unit);ctx.restore();
  ctx.restore();
}
