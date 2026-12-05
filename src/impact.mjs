import {q,add,sub,mul,div} from './measure.mjs';

export function together(a,b) {
  return div(add(mul(q(a.mass),a.v),mul(q(b.mass),b.v)),q(a.mass+b.mass));
}

export function collide(a,b,lock) {
  const mass=a.mass+b.mass;
  const center=together(a,b);
  if (lock && a.tag==='A' && b.tag==='B') {
    return {carts:[{tag:'AB',mass,x:a.x,v:center,dock:null}],kind:'couple',pair:'AB',impulse:mul(q(a.mass),sub(a.v,center))};
  }
  const v1=sub(mul(q(2),center),a.v);
  const v2=sub(mul(q(2),center),b.v);
  return {carts:[{...a,v:v1},{...b,v:v2}],kind:'impact',pair:`${a.tag}|${b.tag}`,impulse:mul(q(a.mass),sub(a.v,v1))};
}
