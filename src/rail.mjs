import {q,add,sub,div,cmp,encounter,moveAll} from './measure.mjs';
import {limits} from './stock.mjs';
import {collide} from './impact.mjs';

const zero=q(0);

function next(carts) {
  const events=[];
  carts.forEach((cart,i)=>{
    const contact=encounter(cart,carts[i+1]);
    if (contact) events.push({i,contact:true,dt:contact});
    if (cart.dock||cmp(cart.v,zero)===0) return;
    const dock=cmp(cart.v,zero)>0?'right':'left';
    events.push({i,contact:false,dock,dt:div(sub(q(limits[dock]),cart.x),cart.v)});
  });
  return events.sort((a,b)=>cmp(a.dt,b.dt)||Number(b.contact)-Number(a.contact)||a.i-b.i)[0];
}

export function advance(state,end) {
  if (cmp(end,state.t)<=0 || cmp(end,q(limits.last))>0) throw new RangeError('Advance the actual rail clock within the demonstration.');
  let t=state.t,carts=state.carts;
  const events=[...state.events];
  let upcoming=next(carts);
  while (upcoming && cmp(add(t,upcoming.dt),end)<=0) {
    const {i,dt,contact,dock}=upcoming;
    if (cmp(dt,zero)<0) throw new Error('The rail cannot move back through a recorded event.');
    t=add(t,dt);
    carts=moveAll(carts,dt);
    const a=carts[i];
    if (contact) {
      const hit=collide(a,carts[i+1],state.lock);
      carts.splice(i,2,...hit.carts);
      events.push({time:t,kind:hit.kind,tag:hit.pair,x:a.x,impulse:hit.impulse,v:null});
    } else {
      events.push({time:t,kind:dock,tag:a.tag,x:a.x,impulse:null,v:a.v});
      carts[i]={...a,v:zero,dock};
    }
    upcoming=next(carts);
  }
  return {...state,t:end,carts:moveAll(carts,sub(end,t)),events};
}
