import assert from "node:assert/strict";
import {scoreGP} from "./grand-prix.mjs";
const driver=(name,pos,time)=>({uuid:name,name,pos,grid:pos,laps:[[time]]});
const lap=(name,best_lap)=>({name,uuid:name,result:{best_lap}});
const final={type:"FINAL",state:"FINISHED",heats:[{state:"FINISHED",drivers:[
  driver("A",1,100),driver("B",2,102),driver("C",11,100)
]}]};
const qualifying={type:"QUALIFICATION",state:"FINISHED",results:[
  lap("A",99),lap("A",99),lap("B",101),lap("D",99),lap("C",0)
]};
const practice={type:"PRACTICE",state:"FINISHED",results:[lap("B",80)]};
const {rows,scorers}=scoreGP({rounds:[practice,qualifying,final]});
assert.deepEqual(rows.map(d=>d.points),[30,18,3]);
assert.equal(scorers.length,4);
assert.equal(scorers[3].qualOnly,true);
assert.equal(scorers[3].points,2);
assert.deepEqual(scoreGP({rounds:[practice,final]}).rows.map(d=>d.points),[28,18,3]);
