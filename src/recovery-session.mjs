import {q,text} from './measure.mjs';
import {stage,simulate,advance,judge,defaultRatings,namedArrivals} from './recovery.mjs';

export const RECOVERY_SCHEMA='impulse-siding-recovery@1';

function equal(a,b) {
  if (a===b) return true;
  if (!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&equal(a[key],b[key]));
}

// A ticket carries the actual fitting and the whole fractional ledger. The recovery
// bench independently rebuilds the run from the rod instead of trusting the slip.
export function recoveryRecord(state,extra={}) {
  return {...structuredClone(state),real:extra.real===true,gates:namedArrivals(state),...extra};
}

export function saveRecovery(state,archive) {
  return JSON.stringify({schema:RECOVERY_SCHEMA,current:recoveryRecord(state,{real:state.events.length>0}),
    archive:archive.map(item=>recoveryRecord(item,{real:true}))},null,2)+'\n';
}

export function replay(record) {
  if (record?.mode!=='recovery') throw new RangeError('Hand a real recovery ticket to the recovery bench.');
  if (!Array.isArray(record.t)||record.t.length!==2||record.t[1]!==1||!Number.isSafeInteger(record.t[0])||record.t[0]<0) {
    throw new RangeError('The saved recovery clock is not an exact rail fraction.');
  }
  const fresh=stage(record.rod,record.ratings);
  const rebuilt=record.t[0]===0?fresh:advance(fresh,record.t);
  const {real,gates,...body}=structuredClone(record);
  if (!equal(rebuilt,body)) {
    throw new RangeError('The real strut fitting, advances or fractional contacts differ from the ticket.');
  }
  return rebuilt;
}

export function verifyRecoveryTicket(record) {
  const rebuilt=replay(record);
  if (record.gates!==undefined&&!equal(record.gates,namedArrivals(rebuilt))) {
    throw new RangeError('The ticket dock record does not match the independently rebuilt run.');
  }
  const full=simulate(record.rod,record.ratings);
  return {rebuilt,full:recoveryRecord(full,{real:true})};
}

// Bench verdict: replay first for the complete real record, then fill the current
// receiver bands independently. Refusals never mutate a cart or the real history.
export function benchTicket(source,ratings=defaultRatings()) {
  const record=typeof source==='string'?JSON.parse(source):source;
  if (!record||record.mode!=='recovery') throw new RangeError('The recovery bench only accepts 5/6 unit strut tickets.');
  const {full}=verifyRecoveryTicket(record);
  const verdict=judge(full,ratings);
  return {ticket:full,verdict};
}

export function openRecovery(source) {
  const file=JSON.parse(source);
  if (file?.schema!==RECOVERY_SCHEMA||!Array.isArray(file.archive)||file.archive.length>100) throw new RangeError('Open an IS-02 recovery shift.');
  const current=replay(file.current);
  file.archive.forEach(replay);
  return {current,archive:file.archive.map(item=>{const {real,gates,...body}=item;return body;})};
}

export function recoveryCsv(state) {
  const head='time,kind,joint,rod,tag,position,impulse,closing_speed,separation_speed,incoming_velocity,recoverable_energy';
  const rows=state.events.map(event=>{
    if (event.kind==='collision') {
      return event.joints.map(joint=>[text(event.time),'collision',joint.pair,joint.rod?'yes':'no','',
        text(event.x[joint.pair.split('|')[0]]),text(joint.impulse),text(joint.closing),text(joint.separation),'',''].join(','));
    }
    return [text(event.time),event.kind,'','',event.tag,text(event.x),'','','',text(event.v),text(event.energy)].join(',');
  }).flat();
  return [head,...rows].join('\n')+'\n';
}

export function recoveryJson(state) {
  const {left,right}=namedArrivals(state);
  return JSON.stringify({
    schema:RECOVERY_SCHEMA,
    fitting:{rod:state.rod,rod_gap:q(6-state.rod),release:state.speed,masses:{A:1,B:1,C:2},
      original_positions:{A:[0,1],B:[4,1],C:[10,1]},stations:{left:-4,right:20}},
    collisions:state.events.filter(event=>event.kind==='collision').map(event=>({
      time:event.time,
      simultaneous_carts:event.carts,
      pre:event.pre,post:event.post,
      joints:event.joints.map(joint=>({joint:joint.pair,strut:joint.rod,impulse:joint.impulse,
        closing:joint.closing,separation:joint.separation}))
    })),
    arrivals:{left:left&&{tag:'A',time:left.time,x:left.x,incoming_velocity:left.v,recoverable_energy:left.energy},
      right:right&&{tag:'C',time:right.time,x:right.x,incoming_velocity:right.v,recoverable_energy:right.energy}},
    real:state.events.length>0,
    ratings:state.ratings
  },null,2)+'\n';
}
