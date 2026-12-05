import {begin,limits,palette} from './stock.mjs';
import {q,numeric,text} from './measure.mjs';
import {advance} from './rail.mjs';
import {currentReceipt,observations,verifyGates} from './station.mjs';
import {csv,open,record,save,verify} from './session.mjs';

const $=id=>document.getElementById(id);
let current=begin();
let archive=[];

function node(tag,value) {
  const item=document.createElement(tag);item.textContent=value;return item;
}
function update() {
  $('time').textContent=`Time ${text(current.t)} / ${limits.last}`;
  for (const name of ['mass','speed','lock']) $(name).value=String(current[name]);
  $('step').disabled=$('finish').disabled=numeric(current.t)>=limits.last;
  $('carts').replaceChildren(...current.carts.map(cart=>{
    const sprite=node('span',cart.tag);sprite.className='cart';sprite.dataset.tag=cart.tag;
    sprite.dataset.x=text(cart.x);sprite.dataset.v=text(cart.v);
    if (cart.dock) sprite.dataset.dock=cart.dock;
    sprite.style.setProperty('--x',`${(numeric(cart.x)-limits.left)/(limits.right-limits.left)*100}%`);
    sprite.style.setProperty('--color',palette[cart.tag]);
    sprite.title=`Original ${cart.tag}, mass ${cart.mass}, x ${text(cart.x)}, v ${text(cart.v)}`;
    return sprite;
  }));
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
function note(where,message,error=false) {$(where).textContent=message;$(where).dataset.error=String(error);}
function act(action,message) {
  try {current=action();update();note('status',message);}
  catch(error) {note('status',error.message,true);}
}
function download(name,data) {
  const a=node('a','');a.href=URL.createObjectURL(data);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
const printable=()=>$('view').value==='current'?current:verify(archive[Number($('view').value)]);
const name=(state,part)=>`is-01-${state.mass}-${state.speed}-${state.lock?'locked':'bare'}-${text(state.t)}-${part}`;
const asText=(name,value,type)=>download(name,new Blob([value],{type}));
function png(i) {
  const work=printable();const gate=observations(work)[i];if (!gate) return;
  const pixelsPerUnit=60;
  const canvas=node('canvas','');canvas.width=(limits.right-limits.left)*pixelsPerUnit+1;canvas.height=2;
  const g=canvas.getContext('2d');g.fillStyle='#ecf4f6';g.fillRect(0,0,canvas.width,canvas.height);
  const position=Math.round((numeric(gate.x)-limits.left)*pixelsPerUnit);
  g.fillStyle=palette.C;g.fillRect(position,0,1,2);
  canvas.toBlob(blob=>download(name(work,`gate-${i+1}.png`),blob),'image/png');
}
function upload(id,fn) {
  $(id).addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    try {fn(await file.text());}catch(error){note('audit',error.message,true);}
  });
}
$('fit').addEventListener('click',()=>act(()=>{const stock=begin(Number($('mass').value),Number($('speed').value),$('lock').value==='true');$('view').value='current';return stock;},'Original carts staged with new release settings.'));
$('step').addEventListener('click',()=>act(()=>advance(current,q(numeric(current.t)+1)),'Rail advanced by one real unit.'));
$('finish').addEventListener('click',()=>act(()=>advance(current,q(limits.last)),'Run completed. Real arrivals are recorded.'));
$('archive').addEventListener('click',()=>{archive.push(record(current));update();note('audit',`Archived rail slip ${archive.length}.`);});
$('view').addEventListener('change',update);
$('png-a').addEventListener('click',()=>png(0));$('png-b').addEventListener('click',()=>png(1));
$('csv').addEventListener('click',()=>{const w=printable();asText(name(w,'contact.csv'),csv(w),'text/csv');});
$('slip').addEventListener('click',()=>{const w=printable();asText(name(w,'slip.json'),JSON.stringify(record(w),null,2)+'\n','application/json');});
$('save').addEventListener('click',()=>asText(name(current,'shift.json'),save(current,archive),'application/json'));
upload('open',source=>{const result=open(source);current=result.current;archive=result.archive;$('view').value='current';update();note('audit','Original Impulse Siding shift reopened.');});
upload('verify',source=>{const packet=JSON.parse(source);const result=verifyGates(current,packet.gates);note('audit',result.verdict==='verified'?`Original C gates verified · speed ${text(result.speed)} · arrival ${text(result.at)} · impulse ${text(result.impulse)}.`:result.reason,result.verdict==='refused');});
update();
