import {text} from './measure.mjs';
import {restore,observations} from './station.mjs';

export function record(state) {
  return {...structuredClone(state),gates:observations(state)};
}

export function save(state,archive) {
  return JSON.stringify({schema:'impulse-siding@1',current:record(state),archive},null,2)+'\n';
}

function equal(a,b) {
  if (a===b) return true;
  if (!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&equal(a[key],b[key]));
}

export function verify(report) {
  const real=restore(report);
  if (!equal(record(real),report)) throw new RangeError('The original rail motion, contacts or gates differ from the saved ledger.');
  return real;
}

export function open(text) {
  const file=JSON.parse(text);
  if (file?.schema!=='impulse-siding@1'||!Array.isArray(file.archive)||file.archive.length>100) throw new RangeError('Open an Impulse Siding shift.');
  const current=verify(file.current);
  file.archive.forEach(verify);
  return {current,archive:file.archive};
}

export function csv(state) {
  const head='time,event,original,position,impulse,incoming_velocity';
  const rows=state.events.map(({time,kind,tag,x,impulse,v})=>[text(time),kind,tag,text(x),impulse?text(impulse):'',v?text(v):''].join(','));
  return [head,...rows].join('\n')+'\n';
}
