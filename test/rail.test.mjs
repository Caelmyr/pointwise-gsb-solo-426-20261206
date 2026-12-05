import assert from 'node:assert/strict';
import {test} from 'node:test';
import {begin,limits} from '../src/stock.mjs';
import {q,add,sub,mul,div,cmp,text,encounter,moveAll} from '../src/measure.mjs';
import {collide,together} from '../src/impact.mjs';
import {advance} from '../src/rail.mjs';
import {currentReceipt,observations,verifyGates} from '../src/station.mjs';
import {csv,open,record,save,verify} from '../src/session.mjs';

const at=(t,lock=false,mass=2,speed=4)=>advance(begin(mass,speed,lock),q(t));
const atEnd=(lock=false,mass=2)=>at(14,lock,mass);
const original21=()=>begin().carts;

test('stock | original cars preserve real masses and positions',()=>assert.deepEqual(begin().carts.map(a=>[a.tag,a.mass,text(a.x)]),[['A',1,'0'],['B',1,'4'],['C',2,'10']]));
test('stock | heavier original changes only the C mass at staging',()=>assert.deepEqual(begin(3).carts.map(cart=>cart.mass),[1,1,3]));
test('stock | only A receives the initial speed',()=>assert.deepEqual(begin(2,3).carts.map(cart=>text(cart.v)),['3','0','0']));
test('stock | illegal original settings are rejected',()=>{assert.throws(()=>begin(0),/real demonstration/);assert.throws(()=>begin(2,4,'true'),/real demonstration/);});
test('stock | physical stops are spaced around the carts',()=>assert.deepEqual(limits,{left:-4,right:20,last:14}));

test('measure | first contact derives from the current gap and approach speed',()=>assert.deepEqual(encounter(...original21()),q(1)));
test('measure | a stationary or receding pair has no contact',()=>assert.equal(encounter(...original21().slice(1)),null));
test('measure | exact negative and fractional movement is reduced',()=>{const car={x:q(1),v:q(-4,3)};assert.deepEqual(moveAll([car],q(1,2))[0].x,q(1,3));});
test('measure | invalid rational inputs cannot change the clock',()=>assert.throws(()=>q(1,0),/exact rail/));
test('measure | rational equality and division keep original signs',()=>{assert.equal(cmp(add(q(1,3),q(2,3)),q(1)),0);assert.deepEqual(div(sub(q(1),q(2)),mul(q(3),q(2))),q(-1,6));});

test('impact | unequal real masses produce fractional impact and reflected B',()=>{const w=at(3);assert.deepEqual(w.events[1].impulse,q(16,3));assert.deepEqual(w.carts[1].v,q(-4,3));assert.deepEqual(w.carts[2].v,q(8,3));});
test('impact | equal originals elastic exchange, retaining both identities',()=>{const out=collide(...original21().slice(0,2),false);assert.deepEqual(out.carts.map(a=>[a.tag,text(a.v)]),[['A','0'],['B','4']]);});
test('impact | actual AB lock merges mass and keeps resulting momentum',()=>{const w=at(1,true);assert.deepEqual(w.carts[0],{tag:'AB',mass:2,x:q(4),v:q(2),dock:null});assert.equal(w.events[0].kind,'couple');});
test('impact | AB coupling cannot merge other originals',()=>{const [,a,b]=original21();assert.equal(collide({...a,v:q(4)},b,true).carts.length,2);});
test('impact | reflected pair keeps its exact center velocity',()=>{const [,a,b]=original21();const before={...a,v:q(4)};const hit=collide(before,b,false);assert.deepEqual(together(before,b),together(...hit.carts));});

test('rail | reflected B recontacts A and sends A to the left dock',()=>{const w=atEnd();assert.deepEqual(w.events.slice(-2).map(e=>[text(e.time),e.kind,e.tag]),[['7','impact','A|B'],['13','left','A']]);});
test('rail | the real first event is not dropped at the step boundary',()=>assert.deepEqual(at(1).events.map(e=>[e.kind,e.tag,text(e.time)]),[['impact','A|B','1']]));
test('rail | heavy C changes actual locked arrival beyond ten',()=>assert.deepEqual(currentReceipt(atEnd(true,3)).arrival.time,q(41,4)));
test('rail | a stopped C still carries its genuine incoming velocity',()=>{const w=atEnd();assert.deepEqual(w.carts[2].v,q(0));assert.deepEqual(currentReceipt(w).arrival.v,q(8,3));});
test('rail | one-step and all-at-once advances yield identical state',()=>{let work=begin();for(let t=1;t<=14;t++) work=advance(work,q(t));assert.deepEqual(work,atEnd());});

test('station | a false original in one of the two observed gates is refused',()=>{const w=atEnd();const gates=observations(w);gates[1].tag='B';assert.equal(verifyGates(w,gates).verdict,'refused');});
test('station | two actual observations recover independent incoming speed and impulse',()=>{const w=atEnd();assert.deepEqual(verifyGates(w,observations(w)),{verdict:'verified',speed:q(8,3),at:q(25,4),impulse:q(16,3)});});
test('station | missing one observed gate remains pending',()=>{const w=atEnd();assert.equal(verifyGates(w,observations(w).slice(0,1)).verdict,'pending');});
test('station | equal original labels from a different rail run do not pass',()=>assert.equal(verifyGates(atEnd(),observations(atEnd(true))).verdict,'refused'));
test('station | before the actual receiving stop no projected gate is issued',()=>assert.deepEqual(observations(at(5)),[]));

test('session | a locked original remains merged after a real halfway reopen',()=>{const w=at(2,true);const opened=open(save(w,[record(atEnd())]));assert.equal(opened.current.carts[0].tag,'AB');assert.deepEqual(advance(opened.current,q(14)),atEnd(true));});
test('session | changing the signed bare report impulse is refused',()=>{const slip=record(atEnd());slip.events[1].impulse=q(4);assert.throws(()=>verify(slip),/differ/);});
test('session | original archive survives staging a heavier C',()=>{const archive=[record(atEnd())];assert.deepEqual(open(save(begin(3),archive)).archive,archive);});
test('session | rail CSV includes measured arrival and later second contact',()=>{const body=csv(atEnd());assert.match(body,/25\/4,right,C,20,,8\/3/);assert.match(body,/7,impact,A\|B,4,4\/3,/);});
test('session | a negative time or a guessed observation will not load',()=>{const slip=record(atEnd());slip.t=q(-1);assert.throws(()=>verify(slip),/outside/);});
