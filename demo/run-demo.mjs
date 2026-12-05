import {q,text} from '../src/measure.mjs';
import {simulate,chooseRod,previewRod,stage,advance,defaultRatings,judge} from '../src/recovery.mjs';
import {saveRecovery,openRecovery,benchTicket,recoveryRecord,recoveryCsv,recoveryJson} from '../src/recovery-session.mjs';
import {writeFileSync} from 'node:fs';

const out=[];
const log=line=>{out.push(line);console.log(line);};

log('== 默认工单选杆（左 [3/4,5/2]，右 [7/2,8]）==');
const choice=chooseRod();
choice.options.forEach(o=>log(`预看 ${o.rod} 格: 间隙=${text(o.gap)} 左=${text(o.leftEnergy)}(${o.checks.left}) 右=${text(o.rightEnergy)}(${o.checks.right}) 合计=${text(o.total)} 可交=${o.deliverable}`));
choice.reasons.forEach(r=>log('  '+r));
log(`=> 采用 ${choice.rod} 格，码 ${choice.code}`);

log('\n== 6 格杆整班实跑 ledger ==');
const six=simulate(6);
six.events.forEach(e=>{
  if(e.kind==='collision'){log(`t=${text(e.time)} 同冲 [${e.carts.join(',')}] 碰前=${JSON.stringify(Object.fromEntries(Object.entries(e.pre).map(([k,v])=>[k,text(v)])))} 碰后=${JSON.stringify(Object.fromEntries(Object.entries(e.post).map(([k,v])=>[k,text(v)])))}`);
    e.joints.forEach(j=>log(`    接头 ${j.pair}${j.rod?'(杆)':''} 时刻=${text(e.time)} 闭合=${text(j.closing)} 分离=${text(j.separation)} 冲量=${text(j.impulse)}`));}
  else log(`t=${text(e.time)} ${e.kind==='left'?'左站':'右站'} ${e.tag} 入速=${text(e.v)} 动能=${text(e.energy)}`);
});

log('\n== 第一次冲击刚过即 Save shift 并重开，续用同一档 ==');
let half=advance(stage(6),q(1));
const shift=saveRecovery(half,[]);
const reopened=openRecovery(shift).current;
const continued=advance(reopened,q(14));
log(`重开后事件数=${reopened.events.length}，续跑到 14 与整班一致=${JSON.stringify(continued)===JSON.stringify(six)}`);

const ticket=recoveryRecord(six,{real:true});
writeFileSync(new URL('./rod6-ticket.json',import.meta.url),JSON.stringify(ticket,null,2)+'\n');
writeFileSync(new URL('./rod6-fraction-times.csv',import.meta.url),recoveryCsv(six));
writeFileSync(new URL('./rod6-collision-arrival.json',import.meta.url),recoveryJson(six));

log('\n== 回收台：先重放再按当前额定区间判票 ==');
const field=benchTicket(structuredClone(ticket),defaultRatings());
log(`原现场区间 => ${field.verdict.verdict} (${field.verdict.code})`);
const tightBands={left:{lo:q(3,4),hi:q(3,2)},right:{lo:q(7,2),hi:q(8)}};
const rechecked=benchTicket(structuredClone(ticket),tightBands);
log(`只改左站上限为 3/2 => ${rechecked.verdict.verdict} (${rechecked.verdict.code})`);
rechecked.verdict.sides.forEach(s=>log(`  ${s.name} 动能=${text(s.energy)} 状态=${s.status}`));

log('\n== 重开一班：右站上限改为 5，迫使采用 6 格杆 ==');
const bands5={left:{lo:q(3,4),hi:q(5,2)},right:{lo:q(7,2),hi:q(5)}};
const second=chooseRod(bands5);
log(`右站上限=5 时选杆=${second.rod}；5格右动能=${text(previewRod(5,bands5).rightEnergy)} 判定=${previewRod(5,bands5).checks.right}`);
const verdictSecond=judge(recoveryRecord(simulate(second.rod),{real:true}),bands5);
log(`该班 6 格票判定=${verdictSecond.verdict}`);

log('\n== 拒收守卫 ==');
log(`预演票(real!=true): ${judge(recoveryRecord(stage(6)),defaultRatings()).verdict}/${judge(recoveryRecord(stage(6)),defaultRatings()).code}`);
log(`缺到站(只跑到1): ${judge(recoveryRecord(half,{real:true}),defaultRatings()).code}`);
log(`缺额定量(null): ${judge(recoveryRecord(six,{real:true}),null).code}`);
const tampered=structuredClone(ticket);tampered.events[0].joints[1].impulse=q(-1);
try{benchTicket(tampered,defaultRatings());log('篡改杆冲量: 未拦截(异常!)');}catch(e){log(`篡改杆冲量(负): 已拒收 -> ${e.message}`);}

writeFileSync(new URL('./demo-log.txt',import.meta.url),out.join('\n')+'\n');
