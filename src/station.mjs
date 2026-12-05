import {q,cmp,add,sub,mul,div} from './measure.mjs';
import {advance} from './rail.mjs';
import {begin,limits} from './stock.mjs';

export function currentReceipt(state) {
  const arrival=state.events.find(event=>event.kind==='right'&&event.tag==='C')??null;
  const hit=state.events.find(event=>event.kind==='impact'&&event.tag.endsWith('|C'))??null;
  return {arrival,hit};
}

export function observations(state) {
  const {arrival,hit}=currentReceipt(state);
  if (!arrival||!hit) return [];
  return [q(2),q(1)].map(offset=>({tag:'C',time:sub(arrival.time,offset),x:sub(arrival.x,mul(arrival.v,offset))}));
}

export function verifyGates(state,readings) {
  if (!Array.isArray(readings)||readings.length!==2) return {verdict:'pending',reason:'Supply both original gate observations.'};
  const {arrival,hit}=currentReceipt(state);
  if (!arrival||!hit) return {verdict:'pending',reason:'The original C has yet to clear the right dock.'};
  const expected=observations(state);
  if (readings.some((gate,i)=>gate?.tag!=='C'||JSON.stringify(gate.time)!==JSON.stringify(expected[i].time)||JSON.stringify(gate.x)!==JSON.stringify(expected[i].x))) {
    return {verdict:'refused',reason:'An original gate trace differs from this C run.'};
  }
  const [first,second]=readings;
  const speed=div(sub(second.x,first.x),sub(second.time,first.time));
  const at=add(second.time,div(sub(q(limits.right),second.x),speed));
  const impulse=mul(q(state.mass),speed);
  if (cmp(at,arrival.time)!==0||cmp(impulse,hit.impulse)!==0) throw new Error('Gate and collision reports disagree.');
  return {verdict:'verified',speed,at,impulse};
}

export function restore(report) {
  const {mass,speed,lock,t}=report;
  const initial=begin(mass,speed,lock);
  if (!Array.isArray(t)||t.length!==2||t[1]!==1||!Number.isInteger(t[0])||t[0]<0||t[0]>limits.last) throw new RangeError('The saved clock lies outside the track.');
  return t[0]>0?advance(initial,t):initial;
}
