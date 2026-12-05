export function q(n,d=1) {
  if (!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||d===0) throw new RangeError('Invalid exact rail measure.');
  const sign=d<0?-1:1;
  let a=Math.abs(n),b=Math.abs(d);
  while (b) [a,b]=[b,a%b];
  return [n===0?0:sign*n/a,Math.abs(d)/a];
}
export const add=(a,b)=>q(a[0]*b[1]+b[0]*a[1],a[1]*b[1]);
export const sub=(a,b)=>q(a[0]*b[1]-b[0]*a[1],a[1]*b[1]);
export const mul=(a,b)=>q(a[0]*b[0],a[1]*b[1]);
export const div=(a,b)=>q(a[0]*b[1],a[1]*b[0]);
export const cmp=(a,b)=>a[0]*b[1]-b[0]*a[1];
export const text=([n,d])=>d===1?String(n):`${n}/${d}`;
export const numeric=([n,d])=>n/d;

export function moveAll(carts,dt) {
  return carts.map(cart=>({...cart,x:add(cart.x,mul(cart.v,dt))}));
}

export function encounter(left,right) {
  if (!left||!right||left.dock||right.dock||cmp(left.v,right.v)<=0) return null;
  return div(sub(right.x,left.x),sub(left.v,right.v));
}
