import {begin,limits,palette} from './stock.mjs';
import {q,numeric,text} from './measure.mjs';
import {advance} from './rail.mjs';
import {currentReceipt,observations,verifyGates} from './station.mjs';
import {csv,open,record,save,verify} from './session.mjs';
import {stage,advance as rAdvance,chooseRod,previewRod,defaultRatings,namedArrivals,judge} from './recovery.mjs';import {saveRecovery,openRecovery,recoveryCsv,recoveryJson,benchTicket,recoveryRecord} from './recovery-session.mjs';

const $=id=>document.getElementById(id);
let mode='original';
let current=begin();
let archive=[];
let rCurrent=null;
let rArchive=[];
let rChoice=null;
let rRatings=defaultRatings();

function node(tag,value) {
  const item=document.createElement(tag);item.textContent=value;return item;
}
function note(where,message,error=false) {$(where).textContent=message;$(where).dataset.error=String(error);}
function download(name,data) {
  const a=node('a','');a.href=URL.createObjectURL(data);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
const asText=(name,value,type)=>download(name,new Blob([value],{type}));
function upload(id,fn) {
  $(id).addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    try {fn(await file.text());}catch(error){note(mode==='recovery'?'r-audit':'audit',error.message,true);}
  });
}
function parseFraction(raw) {
  const value=String(raw).trim();
  if (!/^[+-]?\d+(\/\d+)?$|^[+-]?\d+\.\d+$/.test(value)) throw new RangeError(`“${raw}” 不是有效分数或整数。`);
  if (value.includes('/')) {const [n,d]=value.split('/').map(Number);return q(n,d);}
  if (value.includes('.')) {const decimals=value.split('.')[1].length;const signed=Number(value.replace(/[+-]/,''));return q((value.startsWith('-')?-1:1)*signed*10**decimals,10**decimals);}
  return q(Number(value));
}
function readRatings() {
  const ratings={left:{lo:parseFraction($('r-left-lo').value),hi:parseFraction($('r-left-hi').value)},
    right:{lo:parseFraction($('r-right-lo').value),hi:parseFraction($('r-right-hi').value)}};
  if (['left','right'].some(side=>numeric(ratings[side].lo)>numeric(ratings[side].hi))) throw new RangeError('区间下限不能大于上限。');
  return ratings;
}
function setMode(next) {
  mode=next;
  document.querySelectorAll('[data-bench]').forEach(panel=>panel.hidden=panel.dataset.bench!==mode);
  update();
}

function percent(x) {return (numeric(x)-limits.left)/(limits.right-limits.left)*100;}
function drawCarts(carts) {
  $('carts').replaceChildren(...carts.map(cart=>{
    const sprite=node('span',cart.tag);sprite.className='cart';sprite.dataset.tag=cart.tag;
    sprite.dataset.x=text(cart.x);sprite.dataset.v=text(cart.v);
    if (cart.dock) sprite.dataset.dock=cart.dock;
    sprite.style.setProperty('--x',`${percent(cart.x)}%`);
    sprite.style.setProperty('--color',palette[cart.tag]);
    sprite.title=`${cart.tag} · mass ${cart.mass} · x ${text(cart.x)} · v ${text(cart.v)}`;
    return sprite;
  }));
}
function drawRods(state) {
  const rods=$('rods');rods.replaceChildren();
  if (state?.mode!=='recovery') return;
  const b=state.carts.find(cart=>cart.tag==='B'),c=state.carts.find(cart=>cart.tag==='C');
  if (!b||!c) return;
  const bar=node('span','');bar.className='strut';bar.dataset.rod=String(state.rod);
  bar.style.setProperty('--from',`${percent(b.x)}%`);
  bar.style.setProperty('--to',`${percent(c.x)}%`);
  bar.title=`${state.rod} 格前撑杆（只压不拉）· B/C 间隙 ${text(q(6-state.rod))}`;
  rods.append(bar);
}

function updateOriginal() {
  $('time').textContent=`Time ${text(current.t)} / ${limits.last}`;
  for (const name of ['mass','speed','lock']) $(name).value=String(current[name]);
  $('step').disabled=$('finish').disabled=numeric(current.t)>=limits.last;
  drawCarts(current.carts);drawRods(null);
  const events=current.events.map(event=>{
    const row=node('li',`${text(event.time)} · ${event.kind} · ${event.tag} · ${event.impulse?'impulse '+text(event.impulse):'entry speed '+text(event.v)}`);
    row.dataset.event=event.kind;row.dataset.tag=event.tag;row.dataset.t=text(event.time);return row;
  });
  $('events').replaceChildren(...(events.length?events:[node('li','No contact or arrival yet.')]));
  const {arrival,hit}=currentReceipt(current);
  $('dock').textContent=arrival?`Original C at ${text(arrival.time)} · incoming ${text(arrival.v)} · contact impulse ${text(hit.impulse)}.`:'Awaiting original C.';
  const selection=$('view').value;
  $('view').replaceChildren(new Option('Current run','current'),...archive.map((value,i)=>new Option(`${i+1} · C mass ${value.mass} · ${text(value.t)}`,String(i))));
  if ([...$('view').options].some(option=>option.value===selection)) $('view').value=selection;
  const haveGates=observations(printable()).length===2;
  $('png-a').disabled=$('png-b').disabled=!haveGates;
}

function updateRecovery() {
  if (!rCurrent) {
    rCurrent=stage(5);
    rChoice=null;
  }
  $('time').textContent=`Time ${text(rCurrent.t)} / ${limits.last} · 杆 ${rCurrent.rod} 格`;
  $('step').disabled=$('finish').disabled=numeric(rCurrent.t)>=limits.last;
  drawCarts(rCurrent.carts);drawRods(rCurrent);
  const rows=rCurrent.events.map(event=>{
    if (event.kind==='collision') {
      const head=node('li',`${text(event.time)} · 同时碰撞 ${event.carts.join('·')} · 碰前 ${Object.entries(event.pre).map(([k,v])=>`${k}=${text(v)}`).join(' ')} → 碰后 ${Object.entries(event.post).map(([k,v])=>`${k}=${text(v)}`).join(' ')}`);
      const list=node('ul','');list.className='joints';
      event.joints.forEach(joint=>list.append(node('li',`接头 ${joint.pair}${joint.rod?'（撑杆）':''} · 时刻 ${text(event.time)} · 闭合 ${text(joint.closing)} · 分离 ${text(joint.separation)} · 冲量 ${text(joint.impulse)}`)));
      head.append(list);return head;
    }
    return node('li',`${text(event.time)} · ${event.kind==='left'?'左站':'右站'}入站 · ${event.tag} · 入速 ${text(event.v)} · 可回收动能 ${text(event.energy)}`);
  });
  $('r-events').replaceChildren(...(rows.length?rows:[node('li','本班尚未真跑。')]));
  const {left,right}=namedArrivals(rCurrent);
  $('r-dock').textContent=left&&right
    ?`A 左站 t=${text(left.time)} 入速 ${text(left.v)} 动能 ${text(left.energy)} ｜ C 右站 t=${text(right.time)} 入速 ${text(right.v)} 动能 ${text(right.energy)}`
    :'等待 A 到左站、C 到右站的实到站。';
  if (!rChoice) {$('r-choice').textContent='';$('r-previews').replaceChildren(node('li','先预看 5 格和 6 格两档双端动能，再开单。'));return;}
  $('r-choice').textContent=rChoice.rod?`本班选杆：${rChoice.rod} 格（${rChoice.code}）`:'两档无双边合格，留待调整。';
  $('r-previews').replaceChildren(...rChoice.options.map(option=>{
    const row=node('li',`${option.rod} 格杆 · 间隙 ${text(option.gap)} · 左站 A ${text(option.leftEnergy)}（${option.checks.left==='ok'?'合格':option.checks.left==='above'?'超上限':'低于下限'}）· 右站 C ${text(option.rightEnergy)}（${option.checks.right==='ok'?'合格':option.checks.right==='above'?'超上限':'低于下限'}）· 合计 ${text(option.total)}`);
    row.dataset.qualified=String(option.deliverable);return row;
  }));
}
function update(){mode==='original'?updateOriginal():updateRecovery();}
function act(where,action,message) {
  try {action();update();if(message)note(where,message);}
  catch(error) {note(where,error.message,true);}
}

const printable=()=>$('view').value==='current'?current:verify(archive[Number($('view').value)]);
const rName=(state,part)=>`is-02-rod${state.rod}-${text(state.t)}-${part}`;

// ---- IS-01 original wiring (unchanged behaviour) ----
$('mode').addEventListener('change',event=>setMode(event.target.value));
$('fit').addEventListener('click',()=>act('status',()=>{current=begin(Number($('mass').value),Number($('speed').value),$('lock').value==='true');$('view').value='current';},'Original carts staged with new release settings.'));
$('step').addEventListener('click',()=>act('status',()=>{
  if (mode==='original') current=advance(current,q(numeric(current.t)+1));
  else rCurrent=rAdvance(rCurrent,q(numeric(rCurrent.t)+1));
},'Rail advanced by one real unit.'));
$('finish').addEventListener('click',()=>act('status',()=>{
  if (mode==='original') current=advance(current,q(limits.last));
  else rCurrent=rAdvance(rCurrent,q(limits.last));
},'Run completed. Real arrivals are recorded.'));
$('archive').addEventListener('click',()=>act('audit',()=>{archive.push(record(current));},`Archived rail slip ${archive.length}.`));
$('view').addEventListener('change',update);
function png(i) {
  const work=printable();const gate=observations(work)[i];if (!gate) return;
  const pixelsPerUnit=60;
  const canvas=node('canvas','');canvas.width=(limits.right-limits.left)*pixelsPerUnit+1;canvas.height=2;
  const g=canvas.getContext('2d');g.fillStyle='#ecf4f6';g.fillRect(0,0,canvas.width,canvas.height);
  const position=Math.round((numeric(gate.x)-limits.left)*pixelsPerUnit);
  g.fillStyle=palette.C;g.fillRect(position,0,1,2);
  canvas.toBlob(blob=>download(`is-01-${work.mass}-${work.speed}-${work.lock?'locked':'bare'}-${text(work.t)}-gate-${i+1}.png`,blob),'image/png');
}
$('png-a').addEventListener('click',()=>png(0));$('png-b').addEventListener('click',()=>png(1));
$('csv').addEventListener('click',()=>{const w=printable();asText(`is-01-${w.mass}-${w.speed}-${w.lock?'locked':'bare'}-${text(w.t)}-contact.csv`,csv(w),'text/csv');});
$('slip').addEventListener('click',()=>{const w=printable();asText(`is-01-${w.mass}-${w.speed}-${w.lock?'locked':'bare'}-${text(w.t)}-slip.json`,JSON.stringify(record(w),null,2)+'\n','application/json');});
$('save').addEventListener('click',()=>asText(`is-01-${current.mass}-${current.speed}-${current.lock?'locked':'bare'}-${text(current.t)}-shift.json`,save(current,archive),'application/json'));
upload('open',source=>{const result=open(source);current=result.current;archive=result.archive;$('view').value='current';update();note('audit','Original Impulse Siding shift reopened.');});
upload('verify',source=>{const packet=JSON.parse(source);const result=verifyGates(current,packet.gates);note('audit',result.verdict==='verified'?`Original C gates verified · speed ${text(result.speed)} · arrival ${text(result.at)} · impulse ${text(result.impulse)}.`:result.reason,result.verdict==='refused');});

// ---- IS-02 double-end recovery wiring ----
$('r-choose').addEventListener('click',()=>act('r-audit',()=>{
  rRatings=readRatings();rChoice=chooseRod(rRatings);
  if (rChoice.rod) rCurrent=stage(rChoice.rod,rRatings);
  note('r-audit',rChoice.reasons.join(' '));
}));
$('r-stage').addEventListener('click',()=>act('r-audit',()=>{
  if (!rChoice||!rChoice.rod) throw new RangeError('没有可交档，先预看并调整区间。');
  rCurrent=stage(rChoice.rod,rRatings);
  note('r-audit',`已装 ${rChoice.rod} 格前撑杆，一个班只跑这一档；可 Advance 1 unit / Finish run。`);
}));
$('r-finishview').addEventListener('click',()=>act('r-audit',()=>{
  rCurrent=rAdvance(rCurrent,q(limits.last));
  const {left,right}=namedArrivals(rCurrent);
  if (!left||!right) throw new RangeError('缺任一实到站，不能发双端可交签。');
  const verdict=judge(recoveryRecord(rCurrent,{real:true}),rRatings);
  note('r-audit',`实到站齐全：左 ${text(left.energy)}、右 ${text(right.energy)}。判定：${verdict.verdict} · ${verdict.reasons.join(' ')}`);
},''));
$('r-save').addEventListener('click',()=>act('r-audit',()=>{
  if (!rCurrent.events.length) throw new RangeError('开跑前无可保存的实跑冲击。');
  asText(rName(rCurrent,'shift.json'),saveRecovery(rCurrent,rArchive),'application/json');
  note('r-audit','Save shift 已导出；Open shift 可续用同一档和同一已发生的冲击。');
}));
upload('r-open',source=>{
  const result=openRecovery(source);rCurrent=result.current;rArchive=result.archive;
  rRatings=rCurrent.ratings;rChoice={rod:rCurrent.rod,code:'reopened',options:[previewRod(rCurrent.rod,rRatings)],reasons:['按已保存真史重开。']};
  update();note('r-audit',`IS-02 班次重开：${rCurrent.rod} 格杆，已发生 ${rCurrent.events.length} 个事件，续跑不重放历史。`);
});
$('r-csv').addEventListener('click',()=>act('r-audit',()=>asText(rName(rCurrent,'fraction-times.csv'),recoveryCsv(rCurrent),'text/csv'),'分数时刻 CSV 已导出。'));
$('r-json').addEventListener('click',()=>act('r-audit',()=>asText(rName(rCurrent,'collision-arrival.json'),recoveryJson(rCurrent),'application/json'),'同时碰撞及双端实到 JSON 已导出。'));
$('r-bench').addEventListener('click',()=>act('r-audit',()=>{
  if (!rCurrent.events.length) throw new RangeError('只有预计、没有实跑票时不能发双端可交签。');
  const bands=readRatings();
  const {verdict}=benchTicket(recoveryRecord(rCurrent,{real:true}),bands);
  note('r-audit',`回收台已按实际装杆与分数碰撞独立重放。判定 ${verdict.verdict} · ${verdict.reasons.join(' ')}`);
}));
upload('r-ticket',source=>{
  const bands=readRatings();
  const {verdict,ticket}=benchTicket(source,bands);
  note('r-audit',`实跑票重放完成（${ticket.fitting?.rod??rCurrent.rod} 格）：${verdict.verdict} · ${verdict.reasons.join(' ')}`,verdict.verdict!=='deliverable');
});

setMode('original');
