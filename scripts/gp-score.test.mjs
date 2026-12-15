import {practiceLeader} from "./gp-fetch.mjs";
import assert from "node:assert/strict";
import {scoreGP,completion,career} from "./grand-prix.mjs";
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

const winner={count:27,rawTime:1285993};
assert.equal(completion({count:24,rawTime:1292116},winner),true);
assert.equal(completion({count:11,rawTime:572367},winner),false);
assert.equal(completion({count:2,rawTime:1797190734524},winner),null);
assert.equal(completion({count:2,lastPass:1797190734524},{...winner,lastPass:1797191012361}),false);
assert.equal(completion({count:27,dnf:true},winner),false);
const compact=career({starts:3,finishes:0,unknown:0});
assert.match(compact,/Starts: 3 · Finishes: 0/);
assert.doesNotMatch(compact,/<dl|<details/);
assert.match(career({starts:2,finishes:0,unknown:1}),/Finishes: —/);

import {splitCatalog,scopeCache,excludedRace} from "./track-scope.mjs";
const catalog=[{id:1,command_name:"EventCup",server:"master"},{id:2,command_name:"Speedway",server:"event"}];
const selection=splitCatalog(catalog);
const records=catalog.map(t=>({commandName:t.command_name,trackId:t.id}));
const sample={snapshot:{winners:records,performances:records},builders:{tracks:[{command:"EventCup"},{command:"Speedway"}],unmeasured:[{command:"Speedway"}]},trackFinishes:{EventCup:3,Speedway:8}};
scopeCache(sample,selection);
assert.deepEqual(sample.snapshot.winners,[records[0]]);
assert.deepEqual(sample.snapshot.performances,[records[0]]);
assert.deepEqual(sample.trackFinishes,{EventCup:3});
assert.deepEqual(sample.builders.tracks,[{command:"EventCup"}]);
assert.equal(sample.builders.unmeasured.length,0);
const skip=excludedRace(sample.trackScope);
assert(skip({trackId:2})&&skip({track:"speedway"})&&!skip({track:"EventCup"}));
assert.throws(()=>splitCatalog([{command_name:"Unknown"}]));
