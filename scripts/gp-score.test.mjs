import {practiceLeader} from "./gp-fetch.mjs";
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

const qWinner={...qualifying,heats:[{state:"FINISHED",drivers:[
  driver("A",1,99),driver("D",2,99)
]}]};
const sweep={practice:{uuid:"A",time:97},rounds:[qWinner,final]};
assert.equal(scoreGP(sweep).rows[0].points,31);
assert.equal(scoreGP({...sweep,practice:null}).rows[0].points,30);
assert.equal(scoreGP({...sweep,practice:{uuid:"B",time:90}}).rows[0].points,30);
const split={...final,heats:[{state:"FINISHED",drivers:[driver("A",1,110),driver("B",2,101)]}]};
assert.equal(scoreGP({...sweep,rounds:[qWinner,split]}).rows[0].points,28);
const tiedSecond={...qWinner,heats:[{state:"FINISHED",drivers:[driver("D",1,99),driver("A",2,99)]}]};
assert.equal(scoreGP({...sweep,rounds:[tiedSecond,final]}).rows[0].points,30);
const lost={...final,heats:[{state:"FINISHED",drivers:[driver("B",1,100),driver("A",2,101)]}]};
assert.equal(scoreGP({...sweep,rounds:[qWinner,lost]}).rows.some(d=>d.perfect),false);

const fp={type:"PRACTICE",state:"FINISHED",heats:[{state:"FINISHED",driver_details:[
  {position:1,uuid:"A",laps:[{time:0},{time:103},{time:97}]}
]}]};
assert.deepEqual(practiceLeader([qWinner,fp,final]),sweep.practice);
assert.equal(practiceLeader([qWinner,final]),null);
assert.equal(practiceLeader([{...fp,state:"SETUP"}]),null);
