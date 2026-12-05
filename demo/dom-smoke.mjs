// Minimal DOM shim: enough surface for app.mjs event wiring in node (verification only).
const elements=new Map();
function makeEl(id){
  const defaults={'r-left-lo':'3/4','r-left-hi':'5/2','r-right-lo':'7/2','r-right-hi':'8','view':'current','mode':'original'};
  return {id,value:defaults[id]!==undefined?defaults[id]:'',style:{setProperty(){}},dataset:{},classList:{_s:new Set(),add(c){this._s.add(c);},remove(c){this._s.delete(c);},contains(c){return this._s.has(c);}},
    children:[],options:[],files:[],textContent:'',hidden:false,disabled:false,
    appendChild(c){this.children.push(c);},replaceChildren(...kids){this.children=kids;this.options=kids;if(this.id==='view')this.value='current';},
    append(...kids){this.children.push(...kids);},addEventListener(type,fn){this.handlers=this.handlers||{};this.handlers[type]=fn;},
    click(){this.handlers?.click?.();},dispatch(type,payload){this.handlers?.[type]?.({target:this,...payload});},
    getContext(){return {fillStyle:'',fillRect(){}};},toBlob(cb){cb(new Blob(['x']));},
  };
}
globalThis.Option=class{constructor(text,value){this.text=text;this.value=value;}};
globalThis.document={
  getElementById:id=>{if(!elements.has(id))elements.set(id,makeEl(id));return elements.get(id);},
  createElement:tag=>{const el=makeEl('el-'+tag+'-'+Math.random());el.append=function(...kids){this.children.push(...kids);};return el;},
  querySelectorAll:()=>[],
};
globalThis.URL={createObjectURL:()=>'blob:x',revokeObjectURL(){}};
globalThis.Blob=class{constructor(parts){this.parts=parts;}};
globalThis.structuredClone=globalThis.structuredClone||(v=>JSON.parse(JSON.stringify(v)));

await import('../src/app.mjs');
const $=id=>document.getElementById(id);
const fire=(id,type,payload)=>$(id).dispatch(type,payload);

// Switch to recovery bench, keep default rating inputs.
$('mode').value='recovery';fire('mode','change');
fire('r-choose','click');
console.log('choice text:',$('r-choice').textContent);
console.log('audit:',$('r-audit').textContent.slice(0,80)+'...');
fire('r-stage','click');
// First impact only, then save -> reopen -> finish.
fire('step','click');
const saved=[];
const realDownload=globalThis.URL.createObjectURL;
fire('r-save','click');
console.log('after one step events rendered:',$('r-events').children.length);
// Reopen the shift through the file input path using the same JSON the builder emits.
const {saveRecovery}=await import('../src/recovery-session.mjs');
const {stage,advance}=await import('../src/recovery.mjs');
const {q}=await import('../src/measure.mjs');
const shift=saveRecovery(advance(stage(6),q(1)),[]);
const file=new TextEncoder().encode(shift);
// Shim: invoke the uploaded change handler directly with a file-like object.
await $('r-open').handlers.change({target:{files:[{text:async()=>shift}],value:''}});
console.log('reopen audit:',$('r-audit').textContent);
fire('finish','click');
console.log('dock after finish:',$('r-dock').textContent);
fire('r-bench','click');
console.log('bench verdict:',$('r-audit').textContent);
// Back to original bench and confirm the original buttons still work.
$('mode').value='original';fire('mode','change');
fire('finish','click');
console.log('original dock:',$('dock').textContent);
console.log('SMOKE OK');
