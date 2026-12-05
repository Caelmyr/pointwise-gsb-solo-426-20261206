import assert from 'node:assert/strict';
import {test} from 'node:test';
import {q,add,cmp,text} from '../src/measure.mjs';
import {
  RODS,stage,advance,simulate,previewRod,chooseRod,judge,namedArrivals,defaultRatings,energy
} from '../src/recovery.mjs';
import {
  RECOVERY_SCHEMA,saveRecovery,openRecovery,recoveryCsv,recoveryJson,benchTicket,recoveryRecord,replay
} from '../src/recovery-session.mjs';

const bands=(l=[3,4],lh=[5,2],rl=[7,2],rh=[8])=>({
  left:{lo:q(l[0],l[1]),hi:q(lh[0],lh[1])},
  right:{lo:q(rl[0],rl[1]),hi:q(rh[0],rh[1])}});
const full5=()=>simulate(5);
const full6=()=>simulate(6);

test('recovery | staging keeps light C, unlocked AB, original rulers and the two strut sizes',()=>{
  const w=stage(5);
  assert.deepEqual(w.carts.map(c=>[c.tag,c.mass,text(c.x),text(c.v)]),[['A',1,'0','4'],['B',1,'4','0'],['C',2,'10','0']]);
  assert.equal(w.lock,false);
  assert.deepEqual(RODS,[5,6]);
  assert.throws(()=>stage(7),/5 or 6 unit/);
});

test('recovery | the five-unit strut closes B and C only at 5/4 with a positive push impulse',()=>{
  const w=full5();
  const collisions=w.events.filter(e=>e.kind==='collision');
  assert.deepEqual(collisions.map(e=>[text(e.time),e.tag]),[['1','A|B'],['5/4','B|C'],['2','A|B']]);
  const push=collisions[1];
  assert.equal(push.joints.length,1);
  assert.equal(push.joints[0].rod,true);
  assert.deepEqual(push.joints[0].impulse,q(16,3));
  assert.equal(cmp(push.joints[0].impulse,q(0))>0,true);
  assert.deepEqual(push.pre,{B:q(4),C:q(0)});
  assert.deepEqual(push.post,{B:q(-4,3),C:q(8,3)});
  assert.deepEqual(push.joints[0].separation,push.joints[0].closing);
});

test('recovery | the six-unit strut drives the whole A-B-C string at one shared instant',()=>{
  const w=full6();
  const first=w.events.find(e=>e.kind==='collision');
  assert.deepEqual(first.time,q(1));
  assert.deepEqual(first.carts,['A','B','C']);
  assert.deepEqual(first.pre,{A:q(4),B:q(0),C:q(0)});
  assert.deepEqual(first.post,{A:q(-2),B:q(2),C:q(2)});
  assert.deepEqual(first.joints.map(j=>j.pair),['A|B','B|C']);
  assert.deepEqual(first.joints.map(j=>j.impulse),[q(6),q(4)]);
  assert.equal(first.joints.every(j=>cmp(j.impulse,q(0))>=0),true);
  assert.equal(first.joints.every(j=>cmp(j.separation,j.closing)===0),true);
  assert.equal(first.joints[1].rod,true);
  // The already-touching B|C strut joint shares the instant with zero closing speed yet
  // still receives a real non-negative compression impulse through the whole string.
  assert.deepEqual(first.joints[1].closing,q(0));
  assert.deepEqual(first.joints[1].impulse,q(4));
  // Whole string conserves momentum.
  const masses={A:1,B:1,C:2};
  const before=Object.keys(first.pre).reduce((s,k)=>add(s,q(masses[k]*first.pre[k][0],first.pre[k][1])),q(0));
  const after=Object.keys(first.post).reduce((s,k)=>add(s,q(masses[k]*first.post[k][0],first.post[k][1])),q(0));
  assert.equal(cmp(before,after),0);
  // The strut never merges B and C into one cart.
  assert.deepEqual(w.carts.map(c=>c.tag),['A','B','C']);
});

test('recovery | both runs reach their named stations with exact incoming speeds and energies',()=>{
  for (const rod of RODS) {
    const w=simulate(rod);
    const {left,right}=namedArrivals(w);
    assert.equal(left.tag,'A');assert.equal(right.tag,'C');
    if (rod===5) {
      assert.deepEqual(left.time,q(8));assert.deepEqual(left.v,q(-4,3));assert.deepEqual(left.energy,q(8,9));
      assert.deepEqual(right.time,q(5));assert.deepEqual(right.v,q(8,3));assert.deepEqual(right.energy,q(64,9));
    } else {
      assert.deepEqual(left.time,q(5));assert.deepEqual(left.v,q(-2));assert.deepEqual(left.energy,q(2));
      assert.deepEqual(right.time,q(6));assert.deepEqual(right.v,q(2));assert.deepEqual(right.energy,q(4));
    }
    assert.equal(cmp(left.energy,energy(1,left.v)),0);
    assert.equal(cmp(right.energy,energy(2,right.v)),0);
  }
});

test('recovery | stepping one unit at a time reproduces the full fractional ledger',()=>{
  let w=stage(5);
  for (let t=1;t<=14;t++) w=advance(w,q(t));
  assert.deepEqual(w,full5());
  let s=stage(6);
  for (let t=1;t<=14;t++) s=advance(s,q(t));
  assert.deepEqual(s,full6());
});

test('recovery | a save immediately after the first impact reopens and continues the same rod',()=>{
  let w=stage(6);
  w=advance(w,q(1));
  assert.equal(w.events.filter(e=>e.kind==='collision').length,1);
  const reopened=openRecovery(saveRecovery(w,[])).current;
  assert.deepEqual(reopened,w);
  assert.deepEqual(advance(reopened,q(14)),full6());
  const five=advance(stage(5),q(1));
  assert.deepEqual(openRecovery(saveRecovery(five,[])).current,five);
});

test('recovery | previews are pure projections and never enter the real ledger',()=>{
  const w=stage(5);
  const preview=previewRod(6);
  assert.equal(preview.projected,true);
  assert.deepEqual(w.events,[]);
  assert.deepEqual(w.carts.map(c=>text(c.v)),['4','0','0']);
});

test('recovery | default work order qualifies both rods and adopts the five-unit strut',()=>{
  const choice=chooseRod();
  assert.equal(choice.rod,5);
  assert.equal(choice.options.every(o=>o.deliverable),true);
  assert.deepEqual(choice.options.map(o=>[o.rod,text(o.total)]),[[5,'8'],[6,'6']]);
  assert.match(choice.reasons.join(' '),/采用 5 格杆/);
  assert.match(choice.reasons.join(' '),/互不占优/);
});

test('recovery | lowering the right receiver ceiling to five isolates five and selects six',()=>{
  const ratings=bands([3,4],[5,2],[7,2],[5,1]);
  const choice=chooseRod(ratings);
  assert.equal(choice.rod,6);
  const five=previewRod(5,ratings);
  assert.equal(five.deliverable,false);
  assert.equal(five.checks.right,'above');
  assert.equal(previewRod(6,ratings).deliverable,true);
});

test('recovery | no doubly qualified strut leaves the bench waiting for adjustment',()=>{
  const ratings=bands([100,1],[200,1],[100,1],[200,1]);
  const choice=chooseRod(ratings);
  assert.equal(choice.rod,null);
  assert.equal(choice.code,'none-qualified');
});

test('recovery | Pareto rule leaves the choice between two non-dominated physical rods',()=>{
  // With these fixed runs five (8/9,64/9) and six (2,4) both qualify; neither dominates
  // the other because each wins one receiver, so both survive the Pareto filter.
  const choice=chooseRod();
  assert.deepEqual(choice.options.map(o=>o.rod),[5,6]);
  assert.equal(choice.options.filter(o=>o.deliverable).length,2);
  assert.equal(choice.code,'tie-total');
});

test('recovery | bench replays a real ticket then judges it against current receiver bands',()=>{
  const ticket=recoveryRecord(full6(),{real:true});
  const good=benchTicket(structuredClone(ticket),defaultRatings());
  assert.equal(good.verdict.verdict,'deliverable');
  const tight=benchTicket(structuredClone(ticket),bands([3,4],[3,2],[7,2],[8]));
  assert.equal(tight.verdict.verdict,'isolated');
  assert.equal(tight.verdict.checks.left,'above');
});

test('recovery | the six-unit ticket is deliverable on the field and isolated once left ceiling is 3/2',()=>{
  const ticket=recoveryRecord(full6(),{real:true});
  assert.equal(benchTicket(ticket,defaultRatings()).verdict.verdict,'deliverable');
  const rechecked=benchTicket(ticket,bands([3,4],[3,2],[7,2],[8]));
  assert.equal(rechecked.verdict.verdict,'isolated');
  assert.deepEqual(rechecked.verdict.sides.find(s=>s.side==='left').energy,q(2));
});

test('recovery | projected-only slips, missing arrivals and missing ratings cannot be deliverable',()=>{
  const projected=recoveryRecord(stage(6));
  assert.equal(judge(projected,defaultRatings()).verdict,'pending');
  const half=recoveryRecord(advance(stage(6),q(1)),{real:true});
  assert.equal(judge(half,defaultRatings()).code,'missing-arrival');
  assert.equal(judge(recoveryRecord(full6(),{real:true}),null).verdict,'pending');
});

test('recovery | a tampered impulse is refused while carts and history stay untouched',()=>{
  const ticket=recoveryRecord(full6(),{real:true});
  const before=JSON.stringify(ticket);
  ticket.events[0].joints[0].impulse=q(99);
  assert.throws(()=>replay(ticket),/differ/);
  assert.equal(JSON.stringify(ticket)!==before,true);
  const clean=recoveryRecord(full6(),{real:true});
  assert.equal(benchTicket(clean,defaultRatings()).verdict.verdict,'deliverable');
});

test('recovery | CSV lists exact fractional instants and every joint impulse',()=>{
  const csv5=recoveryCsv(full5());
  assert.match(csv5,/5\/4,collision,B\|C,yes/);
  assert.match(csv5,/8,left,,,A,-4,,,,-4\/3,8\/9/);
  assert.match(csv5,/5,right,,,C,20,,,,8\/3,64\/9/);
  const csv6=recoveryCsv(full6());
  assert.match(csv6,/1,collision,A\|B,no/);
  assert.match(csv6,/1,collision,B\|C,yes/);
});

test('recovery | JSON carries simultaneous collisions and both real dock arrivals',()=>{
  const slip=JSON.parse(recoveryJson(full6()));
  assert.equal(slip.schema,RECOVERY_SCHEMA);
  assert.deepEqual(slip.fitting.rod_gap,[0,1]);
  assert.deepEqual(slip.collisions[0].simultaneous_carts,['A','B','C']);
  assert.deepEqual(slip.collisions[0].joints.map(j=>j.impulse),[[6,1],[4,1]]);
  assert.deepEqual(slip.arrivals.left.incoming_velocity,[-2,1]);
  assert.deepEqual(slip.arrivals.right.recoverable_energy,[4,1]);
  assert.equal(slip.real,true);
  assert.deepEqual(JSON.parse(recoveryJson(stage(5))).real,false);
});
