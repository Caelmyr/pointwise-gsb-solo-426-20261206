import {q} from './measure.mjs';
export const limits=Object.freeze({left:-4,right:20,last:14});
export const palette=Object.freeze({A:'#c26b3e',B:'#326d64',C:'#4c74a9',AB:'#86675e'});

export function begin(mass=2,speed=4,lock=false) {
  if (![2,3].includes(mass)||![2,3,4].includes(speed)||typeof lock!=='boolean') throw new RangeError('Choose a real demonstration load and release setting.');
  const carts=[['A',1,0,speed],['B',1,4,0],['C',mass,10,0]].map(([tag,kg,x,v])=>({tag,mass:kg,x:q(x),v:q(v),dock:null}));
  return {mass,speed,lock,t:q(0),carts,events:[]};
}
