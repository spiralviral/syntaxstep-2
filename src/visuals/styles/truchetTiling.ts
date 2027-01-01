import { hash2 } from './types';

export interface TruchetPoint { x: number; y: number; }
export interface TruchetCell {
  col: number; row: number;
  corners: [TruchetPoint, TruchetPoint, TruchetPoint, TruchetPoint];
  controls: [TruchetPoint, TruchetPoint, TruchetPoint, TruchetPoint];
  edgeMids: [TruchetPoint, TruchetPoint, TruchetPoint, TruchetPoint];
  turn: boolean;
}
export interface TruchetGridOptions {
  x: number; y: number; width: number; height: number;
  tileWidth: number; tileHeight: number; skew: number; bend: number;
  phase: number; seed: number; epoch: number;
}
const midpoint=(a:TruchetPoint,b:TruchetPoint,c:TruchetPoint):TruchetPoint=>({
  x:(a.x+2*c.x+b.x)*0.25,y:(a.y+2*c.y+b.y)*0.25,
});
const edgeControl=(a:TruchetPoint,b:TruchetPoint,col:number,row:number,horizontal:boolean,o:TruchetGridOptions):TruchetPoint=>{
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.max(1,Math.hypot(dx,dy));
  const nx=-dy/length,ny=dx/length;
  const signed=hash2(col,row,o.seed+(horizontal?31:67))*2-1;
  const wave=Math.sin(o.phase*1.7+col*0.73+row*0.91);
  const displacement=o.bend*(signed*0.42+wave*0.58);
  return {x:(a.x+b.x)*0.5+nx*displacement,y:(a.y+b.y)*0.5+ny*displacement};
};
const node=(col:number,row:number,o:TruchetGridOptions):TruchetPoint=>({
  x:o.x+col*o.tileWidth+row*o.tileWidth*o.skew,y:o.y+row*o.tileHeight,
});

/** Shared canonical edges keep adjacent isohedral-inspired cells watertight. */
export function createTruchetCells(o:TruchetGridOptions):TruchetCell[]{
  const rows=Math.ceil(o.height/o.tileHeight)+3;
  const cols=Math.ceil(o.width/o.tileWidth)+3;
  const skewMargin=Math.ceil(Math.abs(o.skew)*rows)+2;
  const cells:TruchetCell[]=[];
  for(let row=-1;row<=rows;row++){
    for(let col=-skewMargin;col<=cols+skewMargin;col++){
      const a=node(col,row,o),b=node(col+1,row,o);
      const c=node(col+1,row+1,o),d=node(col,row+1,o);
      const top=edgeControl(a,b,col,row,true,o);
      const right=edgeControl(b,c,col+1,row,false,o);
      const bottom=edgeControl(d,c,col,row+1,true,o);
      const left=edgeControl(a,d,col,row,false,o);
      cells.push({
        col,row,corners:[a,b,c,d],controls:[top,right,bottom,left],
        edgeMids:[midpoint(a,b,top),midpoint(b,c,right),midpoint(c,d,bottom),midpoint(d,a,left)],
        turn:hash2(col,row,o.seed+o.epoch*97)>0.5,
      });
    }
  }
  return cells;
}
export function getTruchetBendStrength(mid:number,low:number,flux:number,build:number):number{
  const drive=Math.max(0,Math.min(1,mid*0.68+low*0.2+flux*0.12));
  return drive*(1-Math.max(0,Math.min(1,build))*0.94);
}
