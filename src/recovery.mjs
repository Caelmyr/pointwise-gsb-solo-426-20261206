import {q,add,sub,mul,div,cmp,text,moveAll} from './measure.mjs';
import {limits} from './stock.mjs';

// IS-02 double-end recovery siding.
// A=1 at 0 (release speed 4), B=1 at 4 carrying a massless front strut, C=2 at 10.
// The strut only transmits a non-negative compression impulse B -> C and never locks.
export const RODS=Object.freeze([5,6]);
const ZERO=q(0);
const LAST=q(limits.last);

export function defaultRatings() {
  return {left:{lo:q(3,4),hi:q(5,2)},right:{lo:q(7,2),hi:q(8)}};
}

export function energy(mass,v) {
  return mul(q(mass,2),mul(v,v));
}

function isRatings(value) {
  if (!value||typeof value!=='object') return false;
  return ['left','right'].every(side=>{
    const band=value[side];
    return band&&Array.isArray(band.lo)&&Array.isArray(band.hi)&&cmp(band.lo,band.hi)<=0;
  });
}

export function stage(rod,ratings=defaultRatings()) {
  if (!RODS.includes(rod)) throw new RangeError('Choose the real 5 or 6 unit front strut.');
  if (!isRatings(ratings)) throw new RangeError('Fill both receiver rating bands before staging.');
  const carts=[['A',1,0,4],['B',1,4,0],['C',2,10,0]].map(([tag,mass,x,v])=>({tag,mass,x:q(x),v:q(v),dock:null}));
  return {mode:'recovery',mass:2,speed:4,lock:false,rod,ratings:structuredClone(ratings),t:q(0),carts,events:[]};
}

// B/C joint gap = original C ruler position - original B ruler position - strut length.
function isRodJoint(carts,j) {
  return carts[j]?.tag==='B'&&carts[j+1]?.tag==='C';
}
function jointGap(carts,j,rod) {
  return sub(sub(carts[j+1].x,carts[j].x),q(isRodJoint(carts,j)?rod:0));
}
function jointEncounter(carts,j,rod) {
  const a=carts[j],b=carts[j+1];
  if (a.dock||b.dock||cmp(a.v,b.v)<=0) return null;
  const gap=jointGap(carts,j,rod);
  if (cmp(gap,ZERO)<0) throw new Error('A recovery joint closed through its own strut.');
  return div(gap,sub(a.v,b.v));
}

function next(carts,rod) {
  const found=[];
  for (let j=0;j<carts.length-1;j++) {
    const dt=jointEncounter(carts,j,rod);
    if (dt) found.push({contact:true,j,dt});
  }
  carts.forEach((cart,i)=>{
    if (cart.dock||cmp(cart.v,ZERO)===0) return;
    const dock=cmp(cart.v,ZERO)>0?'right':'left';
    found.push({contact:false,i,dock,dt:div(sub(q(limits[dock]),cart.x),cart.v)});
  });
  return found.sort((a,b)=>cmp(a.dt,b.dt)||Number(b.contact)-Number(a.contact)||(a.j??a.i)-(b.j??b.i))[0]??null;
}

function touching(carts,j,rod,open) {
  const a=carts[j],b=carts[j+1];
  if (!a||!b||a.dock||b.dock||open.has(j)) return false;
  return cmp(jointGap(carts,j,rod),ZERO)===0&&cmp(a.v,b.v)>=0;
}
function bounds(seed,carts,rod,open) {
  let l=seed,r=seed+1;
  while (l>0&&touching(carts,l-1,rod,open)) l--;
  while (r<carts.length-1&&touching(carts,r,rod,open)) r++;
  return [l,r+1];
}

// Solve one simultaneous contact cluster. Every participating joint keeps restitution 1
// (separation speed = closing speed), the cluster conserves momentum, and a strut joint
// is dropped whenever its impulse would be negative (a strut cannot pull).
function solveCluster(seed,carts,rod) {
  const open=new Set();
  let post=new Map();
  let joints=[];
  for (;;) {
    const [l,r]=bounds(seed,carts,rod,open);
    post=new Map();joints=[];let bad=false;
    let pl=l;
    while (pl<r) {
      let pr=pl+1;
      while (pr<r&&!open.has(pr-1)) pr++;
      if (pr-pl>=2) {
        const part=carts.slice(pl,pr);
        const mass=part.reduce((sum,cart)=>sum+cart.mass,0);
        const momentum=part.reduce((sum,cart)=>add(sum,mul(q(cart.mass),cart.v)),ZERO);
        const center=div(momentum,q(mass));
        const velocities=part.map(cart=>sub(mul(q(2),center),cart.v));
        part.forEach((cart,k)=>post.set(pl+k,velocities[k]));
        let cumulative=ZERO;
        for (let j=pl;j<pr-1;j++) {
          cumulative=add(cumulative,mul(q(carts[j].mass),sub(carts[j].v,velocities[j-pl])));
          joints.push({j,pair:`${carts[j].tag}|${carts[j+1].tag}`,rod:isRodJoint(carts,j),impulse:cumulative,
            closing:sub(carts[j].v,carts[j+1].v),separation:sub(velocities[j+1-pl],velocities[j-pl])});
          if (isRodJoint(carts,j)&&cmp(cumulative,ZERO)<0) {open.add(j);bad=true;}
        }
      }
      pl=pr;
    }
    if (!bad) return {post,joints:joints.filter(joint=>cmp(joint.impulse,ZERO)!==0||cmp(joint.closing,ZERO)!==0)};
  }
}

export function advance(state,end) {
  if (state?.mode!=='recovery') throw new RangeError('Advance a staged recovery shift.');
  if (cmp(end,state.t)<=0||cmp(end,LAST)>0) throw new RangeError('Advance the actual rail clock within the demonstration.');
  let t=state.t;let carts=state.carts;const events=[...state.events];
  let upcoming=next(carts,state.rod);
  while (upcoming&&cmp(add(t,upcoming.dt),end)<=0) {
    const {dt}=upcoming;
    if (cmp(dt,ZERO)<0) throw new Error('The rail cannot move back through a recorded event.');
    t=add(t,dt);
    carts=moveAll(carts,dt);
    if (upcoming.contact) {
      const {post,joints}=solveCluster(upcoming.j,carts,state.rod);
      const indices=[...post.keys()].sort((a,b)=>a-b);
      const pre=Object.fromEntries(indices.map(i=>[carts[i].tag,carts[i].v]));
      indices.forEach(i=>{carts[i]={...carts[i],v:post.get(i)};});
      const after=Object.fromEntries(indices.map(i=>[carts[i].tag,carts[i].v]));
      const at=Object.fromEntries(indices.map(i=>[carts[i].tag,carts[i].x]));
      events.push({time:t,kind:'collision',tag:indices.map(i=>carts[i].tag).join('|'),x:at,
        carts:indices.map(i=>carts[i].tag),pre,post:after,
        joints:joints.map(({pair,rod,impulse,closing,separation})=>({pair,rod,impulse,closing,separation}))});
    } else {
      const cart=carts[upcoming.i];
      events.push({time:t,kind:upcoming.dock,tag:cart.tag,x:cart.x,impulse:null,v:cart.v,energy:energy(cart.mass,cart.v)});
      carts[upcoming.i]={...cart,v:ZERO,dock:upcoming.dock};
    }
    upcoming=next(carts,state.rod);
  }
  return {...state,t:end,carts:moveAll(carts,sub(end,t)),events};
}

export function simulate(rod,ratings=defaultRatings()) {
  return advance(stage(rod,ratings),LAST);
}

export function namedArrivals(state) {
  const left=state.events.find(event=>event.kind==='left'&&event.tag==='A')??null;
  const right=state.events.find(event=>event.kind==='right'&&event.tag==='C')??null;
  return {left,right};
}

function bandCheck(value,band) {
  if (cmp(value,band.lo)<0) return 'below';
  if (cmp(value,band.hi)<0) return 'ok';
  return cmp(value,band.hi)===0?'ok':'above';
}

// A preview is a pure projection: callers must never write it into a real ledger.
export function previewRod(rod,ratings=defaultRatings()) {
  const run=simulate(rod,ratings);
  const {left,right}=namedArrivals(run);
  if (!left||!right) throw new Error(`The ${rod} unit strut cannot reach both real stations.`);
  const checks={left:bandCheck(left.energy,ratings.left),right:bandCheck(right.energy,ratings.right)};
  return {projected:true,rod,gap:q(6-rod),left,right,
    leftEnergy:left.energy,rightEnergy:right.energy,total:add(left.energy,right.energy),checks,
    deliverable:checks.left==='ok'&&checks.right==='ok'};
}

// Pareto rule first: a rod is banned when the other gives more on one side and no less
// on the other. A surviving tie is broken by the larger real recoverable total, then the
// primary C (right) receiver, then the shorter strut.
export function chooseRod(ratings=defaultRatings()) {
  const options=RODS.map(rod=>previewRod(rod,ratings));
  const qualified=options.filter(option=>option.deliverable);
  if (qualified.length===0) return {rod:null,code:'none-qualified',options,reasons:['两档杆都不能双边合格，留待调整。']};
  const dominated=new Set();
  for (const option of qualified) {
    if (qualified.some(other=>other.rod!==option.rod
      &&cmp(other.leftEnergy,option.leftEnergy)>=0&&cmp(other.rightEnergy,option.rightEnergy)>=0
      &&(cmp(other.leftEnergy,option.leftEnergy)>0||cmp(other.rightEnergy,option.rightEnergy)>0))) dominated.add(option.rod);
  }
  const candidates=qualified.filter(option=>!dominated.has(option.rod));
  let code='unique-qualified';
  if (candidates.length>1) {
    candidates.sort((a,b)=>cmp(b.total,a.total)||cmp(b.rightEnergy,a.rightEnergy)||a.rod-b.rod);
    code='tie-total';
  }
  const adopted=candidates[0];
  const rejected=options.filter(option=>option.rod!==adopted.rod);
  const reasons=[];
  if (dominated.size) code='pareto';
  reasons.push(`采用 ${adopted.rod} 格杆：左站 A 可回收 ${text(adopted.leftEnergy)}、右站 C 可回收 ${text(adopted.rightEnergy)}，双边均在额定区间内。`);
  for (const option of rejected) {
    if (!option.deliverable) reasons.push(`舍弃 ${option.rod} 格杆：${option.checks.left!=='ok'?`左站 ${text(option.leftEnergy)} 越界`:`左站合格`}，${option.checks.right!=='ok'?`右站 ${text(option.rightEnergy)} 越界`:`右站合格`}，不能双端可交。`);
    else reasons.push(`暂不采用 ${option.rod} 格杆：左站多收 ${text(sub(option.leftEnergy,adopted.leftEnergy))} 但右站少收 ${text(sub(adopted.rightEnergy,option.rightEnergy))}，互不占优；${adopted.rod} 格杆合计回收 ${text(adopted.total)} 更高。`);
  }
  return {rod:adopted.rod,code,options,adopted,rejected,reasons};
}

export function judge(record,ratings) {
  if (!isRatings(ratings)) return {verdict:'pending',code:'missing-rating',reasons:['两只接收器的额定区间未填齐，缺额定量，待补。']};
  if (record?.real!==true) return {verdict:'pending',code:'projected-only',reasons:['只有预演预计，没有实跑票，不能发双端可交签。']};
  const {left,right}=namedArrivals(record);
  if (!left||!right) return {verdict:'pending',code:'missing-arrival',reasons:['缺 A 到左站或 C 到右站的实到站记录，待补。']};
  const checks={left:bandCheck(left.energy,ratings.left),right:bandCheck(right.energy,ratings.right)};
  const sides=[['left','左站 A'],['right','右站 C']].map(([key,name])=>{
    const event=record.events.find(item=>item.kind===(key==='left'?'left':'right')&&item.tag===(key==='left'?'A':'C'));
    return {side:key,name,energy:event.energy,status:checks[key]};
  });
  if (sides.some(side=>side.status!=='ok')) {
    return {verdict:'isolated',code:'out-of-band',checks,sides,
      reasons:sides.filter(side=>side.status!=='ok').map(side=>`${side.name} 实动能 ${text(side.energy)} 超出当前额定区间，隔离。`)};
  }
  return {verdict:'deliverable',code:'in-band',checks,sides,reasons:['两端实到、额定量齐全且动能均在区间内，发双端可交签。']};
}
