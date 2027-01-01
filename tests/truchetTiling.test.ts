import assert from 'node:assert/strict';
import { createTruchetCells, getTruchetBendStrength } from '../src/visuals/styles/truchetTiling';

const options={x:0,y:0,width:900,height:600,tileWidth:100,tileHeight:96,skew:0.31,bend:8,phase:1.4,seed:42,epoch:0};
const cells=createTruchetCells(options);
const findCell=(col:number,row:number)=>{
  const cell=cells.find((candidate)=>candidate.col===col&&candidate.row===row);
  assert.ok(cell,`cell ${col},${row} should exist`);
  return cell;
};
const a=findCell(0,0),right=findCell(1,0),below=findCell(0,1);
const same=(p:{x:number;y:number},q:{x:number;y:number})=>assert.ok(Math.abs(p.x-q.x)<1e-9&&Math.abs(p.y-q.y)<1e-9);
same(a.corners[1],right.corners[0]);same(a.corners[2],right.corners[3]);
same(a.controls[1],right.controls[3]);same(a.edgeMids[1],right.edgeMids[3]);
same(a.corners[3],below.corners[0]);same(a.corners[2],below.corners[1]);
same(a.controls[2],below.controls[0]);same(a.edgeMids[2],below.edgeMids[0]);
const flat=createTruchetCells({...options,bend:0}).find((cell)=>cell.col===0&&cell.row===0);
assert.ok(flat);
assert.notDeepEqual(a.controls[0],flat.controls[0],'Mid-driven edge bending must alter the tile shape.');
const strong=getTruchetBendStrength(0.9,0.2,0.1,0);
const locked=getTruchetBendStrength(0.9,0.2,0.1,1);
const quiet=getTruchetBendStrength(0.1,0.1,0.1,0);
assert.ok(strong>quiet,'Mid-frequency energy should bend tile edges.');
assert.ok(locked<strong*0.1,'Build should lock tile edges.');
const square=createTruchetCells({...options,skew:0}).find((cell)=>cell.col===0&&cell.row===0);
const oblique=createTruchetCells({...options,skew:0.31}).find((cell)=>cell.col===0&&cell.row===0);
assert.ok(square&&oblique);
assert.notEqual(square.corners[3].x,oblique.corners[3].x,'Alternate tiling type changes lattice basis.');
console.log('Truchet tiling tests passed: watertight shared edges, spectral bend, build locking and drop topology.');
