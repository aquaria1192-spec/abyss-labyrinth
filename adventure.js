'use strict';
// Adventure extension. Existing creation, careers, town facilities and save key remain authoritative.
const R={version:'2.01',stage:5,random:()=>Math.random(),cooldown:3,encounter:[0,.12,.15,.18,.16,.17,.18,.18,.19,.19,.20]};
const dice=n=>Math.floor(R.random()*n), chance=p=>R.random()<p, limit=(v,a,b)=>Math.max(a,Math.min(b,v));
const hero=id=>state.roster.find(p=>p.id===+id);
const team=()=>state.party.map(hero).filter(p=>p&&!p.stranded);
const living=()=>team().filter(p=>p.hp>0&&!['死亡','灰化','ロスト'].includes(p.status));
const able=p=>p&&p.hp>0&&!p.stranded&&!['死亡','灰化','ロスト','石化','麻痺'].includes(p.status)&&!p.effects?.sleep;
const enemies=[
 ['slime','スライム',8,3,8,3,24,14,0],['rat','ジャイアントラット',6,3,8,9,22,12,1],['bat','ジャイアントバット',5,2,7,12,22,12,2],['kobold','コボルド',9,4,7,7,34,20,3],['goblin','ゴブリン',11,4,7,6,40,24,4],['skeleton','スケルトン',13,5,6,6,48,28,5],['zombie','ゾンビ',18,5,8,3,55,30,6],['orc','オーク',20,6,6,7,65,36,7],['wolf','ウルフ',13,5,7,12,48,24,8],['bandit','バンディット',16,5,6,10,60,38,9]
].map(([id,name,hp,power,ac,speed,xp,gold,sprite],i)=>({id,name,hp,power,ac,speed,xp,gold,sprite,floor:1,weight:i<5?3:1,max:i<3?4:2,defense:0,undead:['skeleton','zombie'].includes(id),resist:{},drop:'potion'}));
function migrate(){state.schema=R.stage;state.defeated??={};state.cooldown??=0;state.rescues??=[];for(let p of state.roster){normalizeHero(p);p.effects??={};p.buffs??={}}}
const originalStatus=heroStatus;
heroStatus=function(p){return p.stranded?'救出待ち':originalStatus(p)};
const originalSave=save,originalTown=town,originalExplore=exploreUI,originalAction=mazeAction,originalAdmit=admitTemple,originalPatients=templePatients,originalTreat=templeTreat,originalTavern=tavern;
let sandboxMode=false;
save=function(){if(sandboxMode){try{localStorage.setItem(key+'-test',JSON.stringify(state))}catch(e){$('error').textContent='テスト保存に失敗しました。'}}else originalSave()};
admitTemple=function(s){s.party=s.party.filter(id=>!s.roster.find(p=>p.id===id)?.stranded);originalAdmit(s)};
templePatients=s=>originalPatients(s).filter(p=>!p.stranded);
templeTreat=function(s,id,payer,random){if(s.roster.find(p=>p.id===id)?.stranded)return {ok:false,message:'迷宮で救出が必要です。'};return originalTreat(s,id,payer,random)};
tavern=function(){originalTavern();app.querySelectorAll('[data-join]').forEach(b=>{if(hero(b.dataset.join)?.stranded)b.disabled=true})};
function partyPanel(){return '<div class="party-status">'+team().map((p,i)=>'<div><strong>'+esc(p.name)+'</strong><small>'+(i<3?'前衛':'後衛')+' '+esc(p.job)+' Lv.'+p.lv+'</small><progress max="'+p.maxHp+'" value="'+Math.max(0,p.hp)+'"></progress><small>HP '+p.hp+'/'+p.maxHp+' '+condition(p)+' ／ AC '+armorClass(p)+'</small></div>').join('')+'</div>'}
function condition(p){let names=[p.status&&p.status!=='正常'?p.status:'',...Object.keys(p.effects||{}).map(k=>({poison:'毒',sleep:'睡眠',silence:'沈黙',blind:'暗闇',confuse:'混乱',paralysis:'麻痺',stone:'石化',hidden240:'隠密'}[k]||'状態異常'))];return esc([...new Set(names.filter(Boolean))].join('・')||'正常')}
function armorClass(p){return 10-Object.values(p.equipment||{}).reduce((sum,it)=>sum+(itemDef(it)?.slot!=='weapon'?(itemDef(it)?.power||0):0),0)-(p.buffs?.ac?.value||0)-(p.job==='忍者'?Math.floor(p.lv/5):0)-dungeonBuff272(p,'ac')}
function physical(attacker,target,options={}){let a=options.enemy?attacker:itemDef(attacker.equipment?.weapon)||{power:attacker.job==='格闘家'?3+Math.floor(attacker.lv/2):1};let ac=options.enemy?armorClass(target):target.ac;let hit=limit(.62+(options.enemy?attacker.speed/100:(attacker.stats[0]-8)/80+attacker.lv/100)+(ac-8)*.035+(a.hit||0)/100-(attacker.effects?.blind ? .3 : 0)-(options.enemy?dungeonBuff272(target,'evasion'):0),.1,.96);if(!chance(hit))return 0;let crit=chance(options.enemy ? .03 : attacker.job==='忍者' ? .12 : .05);let power=(a.power||1)+(options.enemy?0:Math.floor(attacker.stats[0]/4)+Math.floor(attacker.lv/3)+(attacker.job==='戦士'?2:0))+(attacker.buffs?.attack?.value||0)+(options.enemy?(attacker.buffs?.charge281?.value||0):dungeonBuff272(attacker,'attack'));return Math.max(0,Math.max(1,Math.floor((power*.65+dice(Math.max(2,Math.ceil(power*.5))))*(crit?1.8:1)*(options.defending ? .5 : 1)*(!options.enemy&&target.buffs?.guard281?.turns>0?.65:1)))-(options.enemy?0:Math.min(target.defense||0,2)))}
function logBattle(text){let b=state.battle;b.log.push(text);b.log=b.log.slice(-45)}
function enemyAlive(e){return e.hp>0&&!['死亡','石化'].includes(e.status)}
function battleEnemies(){return state.battle.groups.flatMap(g=>g.members).filter(enemyAlive)}
/* Ver.2.53 — six enemies maximum across all encounter groups. */
const MAX_ENEMIES253=6;
function encounterAllocation253(desired){
 const counts=desired.map(()=>1);let remaining=MAX_ENEMIES253-counts.length;
 // Preserve all groups, then distribute spare slots in randomized order.
 const order=counts.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=dice(i+1);[order[i],order[j]]=[order[j],order[i]]}
 while(remaining>0){let changed=false;for(const i of order){if(remaining<=0)break;if(counts[i]<desired[i]){counts[i]++;remaining--;changed=true}}if(!changed)break}
 return counts;
}
function makeEncounter(ids){
 const defs=ids.slice(0,4).map(id=>enemies.find(e=>e.id===id)).filter(Boolean);
 const counts=encounterAllocation253(defs.map(m=>Math.min(MAX_ENEMIES253,encounterCount194(m))));
 return defs.map((m,g)=>({id:m.id,name:m.name,members:Array.from({length:counts[g]},(_,i)=>({...m,uid:m.id+'-'+i+'-'+dice(1e8),hp:m.hp+dice(3),status:'正常',effects:{},buffs:{}}))}));
}
function startBattle(ids=['slime'],fixed=null){if(state.battle||state.chest||!living().length)return false;state.battle={groups:makeEncounter(ids),fixed,phase:'commands',round:1,commands:{},log:['魔物が現れた。'],floor:state.floor||1,x:dungeonState().x,y:dungeonState().y};save();battleUI();return true}
function groupOptions(){const groups=state.battle.groups,front=groups.findIndex(g=>g.members.some(enemyAlive));return groups.map((g,i)=>g.members.some(enemyAlive)?'<option value="'+i+'"'+(i===front?' selected':'')+'>'+(i===front?'【前衛】':'【後衛】')+esc(g.name)+' ×'+g.members.filter(enemyAlive).length+'</option>':'').join('')}
const eliteSprites={graveSkeleton:0,templeMage:1,elderWraith:2};
function sprite(e){if(eliteSprites[e.id]!==undefined)return '<div class="monster-icon monster-elite" style="--sx:'+(eliteSprites[e.id]*50)+'%;--sy:0%" role="img" aria-label="'+esc(e.name)+'"><span>'+esc(e.name.slice(0,2))+'</span></div>';return '<div class="monster-icon" style="--sx:'+((e.sprite%4)*100/3)+'%;--sy:'+Math.floor(e.sprite/4)*100/3+'%" role="img" aria-label="'+esc(e.name)+'"><span>'+esc(e.name.slice(0,2))+'</span></div>'}
function battleUI(){let b=state.battle;if(!b)return exploreUI();if(b.phase==='result')return battleResultUI();show('battle','<section class="panel">'+title('地下'+(state.floor||1)+'階・戦闘 第'+b.round+'ターン')+'<div class="battle-view">'+dungeonScene(dungeonState())+'<div class="enemy-groups">'+b.groups.map(g=>'<div>'+sprite(g.members[0])+'<strong>'+esc(g.name)+' ×'+g.members.filter(enemyAlive).length+'</strong><small>'+g.members.filter(enemyAlive).map(e=>e.effects.sleep?'睡眠':e.status).join('・')+'</small></div>').join('')+'</div></div>'+partyPanel()+'<h3>各冒険者の行動</h3>'+team().map(p=>!able(p)?'<p>'+esc(p.name)+'：行動不能</p>':'<div class="command-row"><strong>'+esc(p.name)+'</strong><label>行動<select id="cmd-'+p.id+'"><option value="attack">攻撃</option><option value="defend">防御</option>'+(R.stage>=2?'<option value="spell" '+(knownSpells(p,'battle').some(s=>spellUsable204(p,s))?'':'disabled')+'>魔法</option>':'')+(R.stage>=4?'<option value="skill">特殊技能</option>':'')+'<option value="item">道具</option><option value="flee">逃走</option></select></label><label>対象の敵グループ<select id="target-'+p.id+'">'+groupOptions()+'</select></label>'+(R.stage>=2?'<label>魔法<select id="spell-'+p.id+'">'+spellOptions204(p,'battle')+'</select></label><label>味方対象<select id="ally-'+p.id+'">'+team().map(q=>'<option value="'+q.id+'">'+esc(q.name)+' HP '+q.hp+'/'+q.maxHp+'</option>').join('')+'</select></label>':'')+'<label>道具<select id="item-'+p.id+'">'+p.inventory.map((it,i)=>it.identified!==false&&itemDef(it)?.id==='potion'||R.stage>=4&&it.identified!==false&&itemDef(it)?.scenes?.includes('battle')?'<option value="'+i+'">'+esc(itemName(it))+'</option>':'').join('')+'</select></label></div>').join('')+'<button class="primary" id="resolveRound">この行動でターンを実行</button><div class="battle-log" aria-live="polite">'+b.log.slice(-16).map(t=>'<p>'+esc(t)+'</p>').join('')+'</div></section>');drawMaze(dungeonState());$('resolveRound').onclick=()=>{let commands={};for(let p of team().filter(able))commands[p.id]={type:$('cmd-'+p.id).value,group:+$('target-'+p.id).value,spell:$('spell-'+p.id)?.value,ally:+($('ally-'+p.id)?.value||p.id),item:+($('item-'+p.id).value||0),skill:$('skill-'+p.id)?.value};resolveRound(commands)}}
function attackHero(p,c){let front=living().slice(0,3).includes(p),w=itemDef(p.equipment.weapon),range=w?.range||(w?.id==='bow'?3:1),b=state.battle;let gi=+c.group,g=b.groups[gi];if(!g?.members.some(enemyAlive)){gi=b.groups.findIndex(g=>g.members.some(enemyAlive));g=b.groups[gi]}let first=b.groups.findIndex(g=>g.members.some(enemyAlive));if(!g||(!p.effects?.hidden240&&((!front&&range<2)||(gi!==first&&range<3)))){logBattle(p.name+'：射程外。弓や魔法で攻撃してください。');return}let hits=limit((w?.attacks||1)+(p.job==='戦士'?Math.floor(p.lv/5):p.job==='格闘家'?1+Math.floor(p.lv/6):0),1,6);for(let i=0;i<hits;i++){let t=g.members.find(enemyAlive);if(!t)break;let damage=physical(p,t);t.hp=Math.max(0,t.hp-damage);logBattle(p.name+' → '+t.name+'：'+(damage?damage+'ダメージ':'攻撃を外した'))}}
function hurt(p,n){p.hp=Math.max(0,p.hp-Math.max(0,n));if(!p.hp)p.status='死亡'}
function enemyRange278(e){return e.id==='boneArcher'?3:e.boss||['minotaur','troll','fireGiant','frostGiant','boneDragon','behemoth','abyssHydra','iceDragon','chimera','warGod'].includes(e.id)||/^heavy/.test(e.role200||'')?2:1}
function enemyTargets278(e,groups=state.battle.groups,candidates=living()){
 const first=groups.findIndex(g=>g.members.some(enemyAlive)),index=groups.findIndex(g=>g.members.includes(e)),range=enemyRange278(e);
 if(index<0||first<0||range===1&&index!==first)return [];
 return range===3?candidates:candidates.slice(0,3);
}
/* Ver.2.81: enemies choose appropriate non-basic actions without changing reach or encounter size. */
function enemyTactic281(e,hasTarget,round,roll){
 if(e.training248)return hasTarget?'attack':'wait';
 if(!hasTarget)return roll<.05?'guard':'wait';
 if(e.buffs?.charge281?.turns>0)return 'attack';
 const guardRate=e.boss?.08:(/^guard/.test(e.role200||'')||e.defense>=2)?.17:.05;
 const chargeRate=e.magic||e.buffs?.charge281||e.boss&&round%3===2?0:e.boss?.08:/^swift/.test(e.role200||'')?.08:.10;
 return roll<guardRate?'guard':roll<guardRate+chargeRate?'charge':'attack';
}
/* Ver.2.87: choose a single action, without a second magic/breath roll.
   Target and status-effect rolls are independent of choosing the action. */
function enemyAction287(e,hasTarget,round,roll){
 if(e.training248)return hasTarget?'attack':'wait';
 // Keep scripted boss attacks on their existing three-turn cycle.
 if(e.boss&&round%3===0){
  if(e.pattern==='heavy')return 'bossHeavy';
  if(e.pattern==='drain')return 'bossDrain';
  if(e.pattern==='breath')return 'bossBreath';
 }
 if(e.buffs?.charge281?.turns>0)return hasTarget?'attack':'wait';
 const role=e.role200||'',hasMagic=!!e.magic&&!e.effects?.silence;
 const breath=newMonsterIds200.has(e.id)&&(role==='fire'||role==='ice');
 if(breath){
  if(hasTarget){
   const b=hasMagic?.45:.60,m=hasMagic?.25:0;
   if(roll<b)return 'breath';
   if(roll<b+m)return 'magic';
   return roll<.95?'attack':'guard';
  }
  const b=hasMagic?.50:.80,m=hasMagic?.35:0;
  if(roll<b)return 'breath';
  if(roll<b+m)return 'magic';
  return roll<.90?'guard':'wait';
 }
 if(newMonsterIds200.has(e.id)&&role==='drain'&&hasTarget){
  if(roll<.30)return 'drain';
  return enemyTactic281(e,true,round,(roll-.30)/.70);
 }
 if(hasMagic){
  const rate=hasTarget?(e.magic==='group'?.60:.70):.85;
  if(roll<rate)return 'magic';
  if(!hasTarget)return roll<.90?'guard':'wait';
  return roll<rate+.05?'guard':'attack';
 }
 return enemyTactic281(e,hasTarget,round,roll);
}
function enemyTurn(e){
 if(!enemyAlive(e)||e.effects.sleep||e.status==='麻痺')return;
 const targets=enemyTargets278(e),b=state.battle,choice=enemyAction287(e,targets.length>0,b.round,e.training248?0:R.random());
 if(choice==='bossHeavy'){let p=living()[0];if(p){let n=Math.max(1,Math.floor(e.power*1.6));hurt(p,n);logBattle(e.name+'の重撃：'+p.name+'に'+n+'ダメージ')}return}
 if(choice==='bossDrain'){let p=living()[dice(living().length)];if(p){hurt(p,10);e.hp=Math.min(e.hp+10,e.maxHp||190);setEffect(p,'poison',999);logBattle(e.name+'の呪いが生命を奪う。')}return}
 if(choice==='bossBreath'){living().forEach(p=>hurt(p,Math.max(1,Math.floor(15*(1-(p.buffs.resist?.value||0))))));logBattle(e.name+'の息吹が全員を襲う。');return}
 if(choice==='magic'){
  const party=living(),affected=e.magic==='group'?party:[party[dice(party.length)]];
  for(let p of affected.filter(Boolean)){let n=Math.max(1,Math.floor((e.power+4)*(1-(p.buffs.resist?.value||0))*(1-resistance244(p,'magicResist'))));hurt(p,n);if(e.inflict&&chance(.2))setEffect(p,e.inflict);logBattle(e.name+'の魔法 → '+p.name+'：'+n+'ダメージ')}
  return;
 }
 if(choice==='breath'){
  const party=living(),element=e.role200==='fire'?'火':'氷',affected=e.floor>=7?party:[party[dice(party.length)]];
  for(let p of affected.filter(Boolean)){let n=Math.max(1,Math.floor((e.power+2)*(1-(p.buffs.resist?.value||0))*(1-resistance244(p,'elementResist',element))));hurt(p,n);logBattle(e.name+'の'+element+'の息吹：'+p.name+'に'+n+'ダメージ')}
  return;
 }
 if(choice==='drain'){
  const p=targets[dice(targets.length)];if(!p)return;
  let before=p.hp,n=Math.max(1,Math.floor(e.power*.65));hurt(p,n);e.hp=Math.min(e.maxHp||e.hp,e.hp+Math.max(0,before-p.hp));logBattle(e.name+'の吸血：'+p.name+'に'+(before-p.hp)+'ダメージ');return;
 }
 if(choice==='guard'){e.buffs??={};e.buffs.guard281={turns:1,value:.35};logBattle(e.name+'は防御の構えをとった（このターンの物理ダメージ軽減）。');return}
 if(choice==='charge'){e.buffs??={};e.buffs.charge281={turns:2,value:Math.max(1,Math.round(e.power*.35))};logBattle(e.name+'は力をためている。次の通常攻撃に注意！');return}
 if(choice==='wait'||!targets.length){logBattle(e.name+'：射程外のため通常攻撃できない。');return}
 const p=targets[dice(targets.length)],charged=e.buffs?.charge281?.turns>0;
 let damage=physical(e,p,{enemy:true,defending:b.commands[p.id]?.type==='defend'});
 if(charged)delete e.buffs.charge281;
 hurt(p,damage);logBattle(e.name+(charged?'の溜め攻撃':'')+' → '+p.name+'：'+damage+'ダメージ');
 if(damage>0&&p.hp>0&&e.inflict&&chance(.15))setEffect(p,e.inflict);
}
function resolveRound(commands){let b=state.battle;if(!b||b.phase!=='commands')return false;b.phase='resolving';b.commands=commands;b.reportRound=b.round;b.actionReport=[];b.playback191={cursor:0,done:false,outcome:'next',initial:visual191(b),frames:{}};
 let order=[...team().filter(able).map(p=>({p,speed:p.stats[4]+(p.buffs.haste?.value||0)+dice(8)})),...battleEnemies().map(e=>({e,speed:e.speed+dice(8)}))].sort((a,c)=>c.speed-a.speed);
 for(let p of team().filter(p=>!able(p)))b.actionReport.push({actor:p.name,action:'行動不能',side:'ally',lines:['状態：'+condition(p)]});
 for(let a of order){if(partyDefeated()||!battleEnemies().length||b.escaped)break;
 if(a.e){let e=a.e;if(!enemyAlive(e))continue;reportAction(b,combatName(e,b),e.effects.sleep?'睡眠で行動不能':e.status==='麻痺'?'麻痺で行動不能':'敵の行動',()=>{if(e.effects.sleep||e.status==='麻痺'){logBattle('行動できなかった。');return}enemyTurn(e)},'enemy');continue}
 let p=a.p,c=commands[p.id]||{type:'defend'};if(!able(p)){b.actionReport.push({actor:p.name,action:'行動不能',side:'ally',lines:['状態：'+condition(p)]});continue}
 reportAction(b,p.name,actionTitle(p,c),()=>{
 if(c.type==='flee'){if(chance(limit(.55+(p.stats[4]-8)/100,.3,.85))&&!b.fixed){b.escaped=true;logBattle(p.name+'：逃走に成功した。')}else logBattle(p.name+'：逃走できなかった。')}
 else if(p.effects.confuse&&chance(.4)){let q=living()[dice(living().length)];if(q){hurt(q,Math.max(1,Math.floor(p.stats[0]/2)));eventLog(p.name+'は混乱して'+q.name+'を攻撃した。')}}
 else if(c.type==='attack')attackHero(p,c);else if(c.type==='spell'&&R.stage>=2)return castSpell(p,c.spell,c,'battle');else if(c.type==='skill'&&R.stage>=4)return useSkill(p,c);else if(c.type==='item'){if(R.stage>=4)return useItem(p,c.item,hero(c.ally)||p,'battle',c);else if(p.inventory[c.item]?.id==='potion'){p.inventory.splice(c.item,1);p.hp=Math.min(p.maxHp,p.hp+20);logBattle(p.name+'は回復薬を使った。')}else return false}
 else if(c.type==='defend')logBattle(p.name+'は防御した。');else return false;});
 }
 reportAction(b,'ターン終了','継続効果・状態変化',()=>tickEffects(),'system');
 if(partyDefeated()){b.playback191.outcome='wipe';b.phase='commands';save();battleUI();return true}if(!battleEnemies().length){b.playback191.outcome='victory';finishBattle();return true}if(b.escaped){b.playback191.outcome='escape';b.phase='commands';save();battleUI();return true}b.phase='commands';b.round++;save();battleUI();return true}
function tickEffects(){for(let p of [...team(),...battleEnemies()]){if(p.effects?.poison&&p.hp>0){let n=Math.max(1,Math.floor(p.maxHp?p.maxHp/20:2));p.maxHp?hurt(p,n):p.hp=Math.max(0,p.hp-n)}for(let [k,v] of Object.entries(p.effects||{})){if(['poison','hidden240','paralysis','stone'].includes(k))continue;if(--v.turns<=0)delete p.effects[k]}for(let [k,v] of Object.entries(p.buffs||{}))if(--v.turns<=0)delete p.buffs[k]}}
function clearBattleBuffs(){for(let p of team()){p.buffs={};for(let k of ['sleep','silence','blind','confuse','hidden240'])delete p.effects[k]}}
function finishBattle(){let b=state.battle;if(b.rewarded)return;b.rewarded=true;b.phase='result';let all=b.groups.flatMap(g=>g.members),xp=all.reduce((s,e)=>s+e.xp,0),gold=all.reduce((s,e)=>s+e.gold,0),recipients=living();recipients.forEach((p,i)=>{p.xp+=Math.floor(xp/recipients.length)+(i<xp%recipients.length?1:0);p.gold+=Math.floor(gold/recipients.length)+(i<gold%recipients.length?1:0)});b.reward={xp,gold};if(b.fixed)state.defeated[b.fixed]=true;if(/^boss(?:[1-9]|10)$/.test(b.fixed||'')&&state.story){state.story[b.fixed]=true;if(b.fixed==='boss3')state.story.relic=true}state.cooldown=R.cooldown;clearBattleBuffs();save();battleResultUI()}
function battleResultUI(){let b=state.battle;show('result','<section class="panel">'+title('勝利')+'<p>経験値 '+b.reward.xp+' ／ '+b.reward.gold+' G を生存者に分配しました。</p><p>レベルアップは宿屋・馬小屋で行います。</p><button id="battleContinue">探索へ進む</button></section>');$('battleContinue').onclick=()=>{if(R.stage>=3){afterVictory();return}state.battle=null;save();exploreUI()}}
function wipeParty(){let d=dungeonState();let ids=team().map(p=>p.id);for(let p of team()){delete p.effects?.hidden240;p.stranded={floor:state.floor||1,x:d.x,y:d.y}}state.rescues.push({floor:state.floor||1,x:d.x,y:d.y,ids});state.party=[];state.battle=null;state.chest=null;d.active=false;save();town();$('error').textContent='パーティーは迷宮に倒れました。新しい仲間を編成し、同じ地点で救出してください。'}
function rescueHere(){let d=dungeonState(),found=state.rescues.filter(r=>r.floor===(state.floor||1)&&r.x===d.x&&r.y===d.y);if(!found.length)return false;for(let r of found)for(let id of r.ids){let p=hero(id);if(p)p.stranded=null}state.rescues=state.rescues.filter(r=>!found.includes(r));save();exploreUI('倒れた冒険者を救出し、街へ搬送した。寺院で治療できます。');return true}
function afterMove(d,before){if(d.steps===before)return;if(R.stage>=2&&team().some(p=>p.effects.poison)){team().filter(p=>p.effects.poison).forEach(p=>hurt(p,1));if(partyDefeated()){wipeParty();return}}if(tile(d.x,d.y)==='E')return;if(rescueHere())return;let fixed=(state.floor||1)+':'+cellKey(d.x,d.y);if(d.x===7&&d.y===7&&!state.defeated[fixed]){startBattle(['goblin'],fixed);return}if(state.cooldown>0){state.cooldown--;return}if(chance(R.encounter[state.floor||1])){let pool=enemies.filter(e=>e.floor===(state.floor||1)&&!e.boss),id=pool[dice(pool.length)].id;startBattle([id]);}}
mazeAction=function(d,act){let before=d.steps,result=originalAction(d,act);if(d.steps!==before)R.pendingMove=before;return result};
exploreUI=function(message=''){if(state.battle)return battleUI();if(state.chest&&R.stage>=3)return chestUI();originalExplore(message);if(view!=='explore')return;let d=dungeonState();if(R.pendingMove!==undefined){let before=R.pendingMove;delete R.pendingMove;afterMove(d,before);save();if(state.battle||view!=='explore')return}let footer=document.createElement('section');footer.className='panel';footer.innerHTML=partyPanel()+'<button id="adventureMenu">冒険メニュー・救出情報</button>';app.appendChild(footer);$('adventureMenu').onclick=adventureMenu};
function adventureMenu(){show('menu','<section class="panel">'+title('冒険メニュー')+partyPanel()+'<h3>救出を待つ冒険者</h3>'+state.rescues.map(r=>'<p>地下'+r.floor+'階 '+(r.x+1)+','+(r.y+1)+'：'+r.ids.map(id=>esc(hero(id)?.name||'不明')).join('・')+'</p>').join('')+'<button id="menuBack">探索へ戻る</button></section>');$('menuBack').onclick=()=>exploreUI()}
function enterTest(){if(sandboxMode)return;save();localStorage.setItem(key+'-mode','test');let raw=localStorage.getItem(key+'-test');state=raw?JSON.parse(raw):fresh();sandboxMode=true;migrate();if(!state.roster.length)addDemo(state);save();resumeAdventure()}
function leaveTest(){localStorage.removeItem(key+'-mode');state=JSON.parse(localStorage.getItem(key)||JSON.stringify(fresh()));sandboxMode=false;migrate();resumeAdventure()}
town=function(){originalTown();let banner=document.createElement('section');banner.className='panel';banner.innerHTML='<p>'+(sandboxMode?'検証モード：通常のセーブには影響しません。':'冒険の進行は自動保存されます。')+'</p><button id="testSwitch">'+(sandboxMode?'通常プレイへ戻る':'独立した検証モードを開く')+'</button>';app.appendChild(banner);$('testSwitch').onclick=sandboxMode?leaveTest:enterTest;if($('demoAdd'))$('demoAdd').onclick=enterTest;for(let p of state.roster.filter(p=>p.stranded)){let note=document.createElement('p');note.textContent=p.name+'：地下'+p.stranded.floor+'階で救出待ち';app.appendChild(note)}};
function resumeAdventure(){migrate();if(state.battle)battleUI();else if(state.chest&&R.stage>=3)chestUI();else if(state.explore?.active&&partyReady())exploreUI();else town()}


// Ver.1.37 — spell definitions, shared charges, elemental and persistent effects.
const spellRows=[
 ['fire','ファイア',0,1,'enemy','damage',14,'火'],['sleep','スリープ',0,1,'enemyGroup','sleep',0,'無'],['shield','シールド',0,1,'ally','ac',2,'無'],
 ['ice','アイス',0,2,'enemy','damage',22,'氷'],['blind','ブラインド',0,2,'enemyGroup','blind',0,'闇'],['mapping','マッピング',0,2,'map','map',0,'無'],
 ['thunder','サンダー',0,3,'enemy','damage',34,'雷'],['fireball','ファイアボール',0,3,'enemyGroup','damage',22,'火'],['silence','サイレンス',0,3,'enemyGroup','silence',0,'風'],
 ['blizzard','ブリザード',0,4,'enemyGroup','damage',36,'氷'],['haste','ヘイスト',0,4,'party','haste',4,'風'],['teleport','テレポート',0,4,'map','teleport',0,'無'],
 ['storm','サンダーストーム',0,5,'allEnemies','damage',40,'雷'],['paralyze','パラライズ',0,5,'enemyGroup','paralysis',0,'土'],
 ['inferno','インフェルノ',0,6,'allEnemies','damage',55,'火'],['death','デス',0,6,'enemy','death',0,'闇'],['meteor','メテオ',0,7,'allEnemies','damage',72,'土'],['ultima','アルテマ',0,7,'allEnemies','damage',90,'無'],
 ['heal','ヒール',1,1,'ally','heal',14,'光'],['protect','プロテクト',1,1,'ally','ac',2,'光'],['light','ホーリーライト',1,1,'enemy','holy',15,'光'],
 ['curePoison','キュアポイズン',1,2,'ally','curePoison',0,'光'],['bless','ブレス',1,2,'party','attack',3,'光'],['holy','ホーリー',1,2,'enemy','holy',25,'光'],
 ['hiHeal','ハイヒール',1,3,'ally','heal',35,'光'],['cureParalysis','キュアパラライズ',1,3,'ally','cureParalysis',0,'光'],['barrier','バリア',1,3,'party','resist',.4,'光'],
 ['groupHeal','グループヒール',1,4,'party','heal',25,'光'],['recovery','リカバリー',1,4,'ally','recovery',0,'光'],['fullHeal','フルヒール',1,5,'ally','heal',999,'光'],['cross','ホーリークロス',1,5,'enemyGroup','holy',44,'光'],
 ['resurrection','リザレクション',1,6,'ally','revive',0,'光'],['greatHeal','グレートヒール',1,6,'party','heal',65,'光'],['divineHeal','ディバインヒール',1,7,'party','heal',999,'光'],['miracle','ミラクル',1,7,'party','miracle',999,'光'],
 ['summonWolf','ウルフ',2,1,'party','summon',9,'無'],['golem','ゴーレム',2,2,'party','summon',16,'土'],['salamander','サラマンダー',2,3,'party','summon',23,'火'],['undine','ウンディーネ',2,3,'party','summon',23,'氷'],['sylph','シルフ',2,4,'party','summon',30,'風'],['gnome','ノーム',2,4,'party','summon',30,'土'],['demon','デーモン',2,5,'party','summon',40,'闇'],['phoenix','フェニックス',2,6,'party','summon',50,'火'],['dragon','エンシェントドラゴン',2,7,'party','summon',68,'雷'],
 ['dark','ダーク',3,1,'enemy','damage',16,'闇'],['curse','カース',3,2,'enemyGroup','curse',3,'闇'],['drain','ドレイン',3,3,'enemy','drain',30,'闇'],['darkWave','ダークウェーブ',3,4,'enemyGroup','damage',35,'闇'],['bloodSword','ブラッドソード',3,5,'ally','blood',10,'闇'],['soulDrain','ソウルドレイン',3,6,'enemyGroup','drain',45,'闇'],['apocalypse','アポカリプス',3,7,'allEnemies','damage',85,'闇']
];
spellDefinitions.splice(0,spellDefinitions.length,...spellRows.map(([id,name,school,level,target,effect,power,element])=>({id,name,school:magicSchools[school],level,target,effect,power,element,success:['sleep','blind','silence','paralysis','curse','death'].includes(effect)?(effect==='death'?.4:.75):1,scenes:['map','teleport'].includes(effect)?['explore']:['heal','curePoison','cureParalysis','recovery','revive','miracle'].includes(effect)?['battle','explore']:['battle'],duration:effect==='summon'?4:['ac','attack','haste','resist','blood'].includes(effect)?5:3,cost:1,description:name+'：'+({damage:'属性攻撃',holy:'光属性攻撃。不死系には威力2倍',drain:'攻撃して使用者のHPを吸収回復',sleep:'敵1グループを眠らせる',heal:'HPを回復',revive:'死亡者を蘇生（失敗で灰化）',miracle:'全員のHP・状態を回復し死亡者を蘇生判定',summon:'使い魔を4ターン召喚。1人1体まで',teleport:'階層とマップを選び、探索済みの安全なマスへ転移',map:'周囲5×5の通路を記録',recovery:'石化・麻痺・毒などを解除',curePoison:'毒を解除',cureParalysis:'麻痺を解除',ac:'ACを低下',attack:'攻撃力を上昇',haste:'素早さを上昇',resist:'属性ダメージを軽減',blood:'攻撃力上昇・与ダメージの一部を吸収',curse:'敵のACを上昇',blind:'命中率を低下',silence:'魔法を封印',paralysis:'麻痺させる',death:'即死判定'}[effect]||effect)})));
const oldMigrate=migrate;
migrate=function(){oldMigrate();for(let p of state.roster){for(let s of spellDefinitions)if(unlockedMagicLevel(p.job,s.school,p.lv)>=s.level&&!p.spells.includes(s.id))p.spells.push(s.id)}};
function knownSpells(p,scene){return spellDefinitions.filter(s=>p.spells.includes(s.id)&&s.scenes.includes(scene))}
/* Ver.2.04: classic spell book, grouped by school and level. */
function spellUsable204(p,s){return !!(p&&s&&able(p)&&!p.effects?.silence&&(p.magicRemaining?.[s.school]?.[s.level-1]||0)>=s.cost&&(!s.expedition272||!expeditionMagicActive272(s.expedition272)))}
function spellTargetLabel204(s){if(s.effect==='summon')return '召喚';return {enemy:'敵1体',enemyGroup:'敵1グループ',allEnemies:'敵全体',ally:'味方1人',party:'味方全員',map:'探索'}[s.target]||''}
function spellOptions204(p,scene){let known=knownSpells(p,scene),html='';for(let school of magicSchools)for(let level=1;level<=7;level++){let list=known.filter(s=>s.school===school&&s.level===level);if(!list.length)continue;let left=p.magicRemaining[school][level-1],max=p.magicUses[school][level-1];html+='<optgroup label="'+esc(school+' Lv.'+level+'　残り '+left+'/'+max)+'">'+list.map(s=>'<option value="'+esc(s.id)+'" '+(spellUsable204(p,s)?'':'disabled')+'>'+esc(s.name+' ／ '+spellTargetLabel204(s))+'</option>').join('')+'</optgroup>'}return html||'<option value="" disabled selected>習得済みの魔法なし</option>'}
function spellQuota204(p){return magicSchools.filter(s=>p.magicUses[s].some(n=>n>0)||p.spells.some(id=>spellDefinitions.some(m=>m.id===id&&m.school===s))).map(s=>'<div class="magic-quota-row204"><strong>'+esc(s)+'</strong>'+p.magicUses[s].map((n,i)=>'<span class="'+(p.magicRemaining[s][i]===0?'empty204':'')+'" title="Lv.'+(i+1)+' 残り／最大">'+p.magicRemaining[s][i]+'/'+n+'</span>').join('')+'</div>').join('')}
function spellBook204(p,scene,select){let book=document.createElement('div');book.className='magic-book204';book.innerHTML='<div class="magic-quota-row204 magic-head204"><strong>魔法Lv.</strong>'+Array.from({length:7},(_,i)=>'<span>'+(i+1)+'</span>').join('')+'</div>'+spellQuota204(p);let note=document.createElement('div');note.className='magic-note204';let refresh=()=>{let spell=spellDefinitions.find(s=>s.id===select.value);note.innerHTML=spell?spellLink256(spell,p,'魔法詳細：'+spell.name):''};select.addEventListener('change',refresh);refresh();book.append(note);return book}

const oldSpellGuide=spellGuide;
spellGuide=function(){return '<h3>魔法の仕様</h3><p>各系統・各Lv.は使用回数を共有（新規習得時4回、習得後2レベルごとに1回増加、上限10）。転職時は継承分の残り・最大を半減し、宿泊では現在の最大まで回復します。</p>'+spellDefinitions.map(s=>'<p>'+spellLink256(s)+' ／ '+esc(s.school)+' Lv.'+s.level+'</p>').join('')};
function eventLog(t){if(state.battle)logBattle(t);else R.message=t}
function setEffect(p,name,turns=3){if(!p||p.hp<=0||['死亡','灰化','ロスト'].includes(p.status))return false;p.effects??={};p.effects[name]={turns:['paralysis','stone'].includes(name)?999:turns,value:1};if(name==='paralysis')p.status='麻痺';if(name==='stone')p.status='石化'}
function cure(p,all=false){if(['死亡','灰化','ロスト'].includes(p.status))return;if(all){p.effects={};p.status='正常'}else delete p.effects.poison}
function spellTargets(s,p,c,scene){if(s.target==='party')return team();if(s.target==='ally')return [hero(c.ally)||p];if(s.target==='map')return [p];if(!state.battle)return [];if(s.target==='allEnemies')return battleEnemies();let g=state.battle.groups[c.group||0];if(!g?.members.some(enemyAlive))g=state.battle.groups.find(g=>g.members.some(enemyAlive));return s.target==='enemyGroup'?(g?.members.filter(enemyAlive)||[]):(g?.members.filter(enemyAlive).slice(0,1)||[])}
function castSpell(p,id,c={},scene='battle'){let s=spellDefinitions.find(s=>s.id===id);if(!s||!able(p)||!p.spells.includes(id)||!s.scenes.includes(scene)||p.effects.silence||p.magicRemaining[s.school][s.level-1]<s.cost){eventLog(p.name+'：その魔法は今は使えない。');return false}if(s.expedition272)return castExpedition272(p,s,scene);let targets=spellTargets(s,p,c,scene);if(!targets.length)return false;p.magicRemaining[s.school][s.level-1]-=s.cost;let stat=s.school==='僧侶系'?p.stats[2]:p.stats[1];eventLog(p.name+'は'+s.name+'を唱えた。');
 if(s.effect==='map'){let d=dungeonState();for(let y=d.y-2;y<=d.y+2;y++)for(let x=d.x-2;x<=d.x+2;x++)if(passage(d,x,y)&&!d.seen.includes(cellKey(x,y)))d.seen.push(cellKey(x,y));return true}
 if(s.effect==='teleport'){if(!moveTeleport276(c.floor??(state.floor||1),c.destination)){p.magicRemaining[s.school][s.level-1]+=s.cost;eventLog('安全な転移先を階層とマップから選択してください。');return false}return true}
 if(s.effect==='summon'){p.summon={name:s.name,power:s.power,element:s.element,turns:s.duration};return true}
 for(let t of targets){let hostile=!state.roster.includes(t);if(hostile&&!enemyAlive(t))continue;if(!hostile&&t.stranded)continue;if(s.effect==='heal'){if(t.hp>0)t.hp=Math.min(t.maxHp,t.hp+s.power+Math.floor(stat/3));continue}
 if(['revive','miracle'].includes(s.effect)){if(t.status==='死亡'){if(chance(Math.min(.95,.55+p.stats[2]/50))){t.status='正常';t.hp=Math.max(1,Math.floor(t.maxHp/2))}else t.status='灰化'}if(s.effect==='miracle'&&t.hp>0){cure(t,true);t.hp=t.maxHp}continue}
 if(s.effect==='curePoison'){delete t.effects.poison;continue}if(s.effect==='cureParalysis'){if(t.status==='麻痺'){t.status='正常';delete t.effects.paralysis}continue}if(s.effect==='recovery'){cure(t,true);continue}
 if(['ac','attack','haste','resist','blood'].includes(s.effect)){t.buffs[s.effect==='blood'?'attack':s.effect]={value:s.power,turns:s.duration};if(s.effect==='blood')t.buffs.blood={value:.25,turns:s.duration};continue}
 if(!chance(s.success*(t.resist?.[s.effect]??1))){eventLog(t.name+'は抵抗した。');continue}
 if(['damage','holy','drain'].includes(s.effect)){let n=Math.max(0,Math.floor((s.power+stat/3+(p.buffs.spell?.value||0)+dice(5))*(1+Math.min(.5,equippedEffects244(p).reduce((n,e)=>n+(e.magic||0),0)))*(t.resist?.[s.element]??1)*(s.effect==='holy'&&t.undead?2:1)));t.hp=Math.max(0,t.hp-n);delete t.effects.sleep;if(s.effect==='drain')p.hp=Math.min(p.maxHp,p.hp+Math.floor(n/2));eventLog(t.name+'に'+n+'ダメージ。')}
 else if(s.effect==='death'){if(!t.boss&&!t.undead)t.hp=0;else eventLog(t.name+'には効かなかった。')}
 else if(s.effect==='curse')t.ac+=s.power;
 else setEffect(t,s.effect,s.duration)
 }return true}
const previousTick=tickEffects;
tickEffects=function(){for(let p of team()){if(p.hp>0&&!['死亡','灰化','ロスト','石化'].includes(p.status)&&p.summon&&p.summon.turns>0){let e=battleEnemies()[0];if(e){let n=Math.floor(p.summon.power*(e.resist?.[p.summon.element]??1));e.hp=Math.max(0,e.hp-n);logBattle(p.summon.name+'が'+e.name+'に'+n+'ダメージ。')}if(--p.summon.turns<=0)p.summon=null}}previousTick();};
const prevClearBuffs=clearBattleBuffs;
clearBattleBuffs=function(){prevClearBuffs();for(let p of team())p.summon=null};
const prevMenu=adventureMenu;
adventureMenu=function(){prevMenu();let section=document.createElement('section');section.className='panel';section.innerHTML='<h3>探索中の魔法</h3><label>使用者<select id="fieldCaster">'+team().filter(able).map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label><label>魔法<select id="fieldSpell"></select></label><label>対象<select id="fieldAlly">'+team().map(p=>'<option value="'+p.id+'">'+esc(p.name)+' HP '+p.hp+'/'+p.maxHp+'</option>').join('')+'</select></label><button id="fieldCast">魔法を使う</button><p id="fieldMessage" role="status"></p>';app.appendChild(section);function restore(id,value){let n=$(id);if(n&&value!=null&&Array.from(n.options).some(o=>o.value===String(value)))n.value=String(value)}
function readSelection(){return {caster:$('fieldCaster').value,spell:$('fieldSpell').value,ally:$('fieldAlly').value,floor:state.floor||1}}
function update(wanted){let p=hero($('fieldCaster').value);$('fieldSpell').innerHTML=p?spellOptions204(p,'explore'):'';restore('fieldSpell',wanted);availability()}
function availability(){let p=hero($('fieldCaster').value),s=spellDefinitions.find(s=>s.id===$('fieldSpell').value);$('fieldCast').disabled=!p||!able(p)||!s||p.effects.silence||!p.spells.includes(s.id)||!s.scenes.includes('explore')||p.magicRemaining[s.school][s.level-1]<s.cost||(s.expedition272&&expeditionMagicActive272(s.expedition272))}
let prior=state.fieldMagicSelection179||{};restore('fieldCaster',prior.caster);update($('fieldCaster').value===String(prior.caster)?prior.spell:null);restore('fieldAlly',prior.ally);
$('fieldCaster').onchange=()=>{update(null);state.fieldMagicSelection179=readSelection()};
$('fieldSpell').onchange=()=>{availability();state.fieldMagicSelection179=readSelection()};
$('fieldAlly').onchange=()=>{state.fieldMagicSelection179=readSelection()};
$('fieldCast').onclick=()=>{availability();if($('fieldCast').disabled)return;let choice=readSelection(),p=hero(choice.caster);if(choice.spell==='teleport'){openTeleport275(choice);return}state.fieldMagicSelection179=choice;R.message='';let cast=()=>castSpell(p,choice.spell,{ally:+choice.ally},'explore');let s=spellDefinitions.find(s=>s.id===choice.spell);let persistent=!!s?.expedition272;let ok=persistent?atomic260(cast).ok:cast();let message=R.message||(ok?'魔法を使用した。':'魔法を使用できませんでした。');if(!persistent)save();adventureMenu();let note=$('fieldMessage');if(note)note.textContent=message};
};


// Ver.1.38 — durable chest state; taking rewards mutates and saves exactly once.
const trapNames=['罠なし','毒針','毒ガス','石弓','爆弾','麻痺ガス','石化','魔法封印','テレポーター','警報'];
const chestKinds=[{name:'木製宝箱',difficulty:15,multiplier:1},{name:'鉄製宝箱',difficulty:30,multiplier:2},{name:'豪華な宝箱',difficulty:45,multiplier:3},{name:'魔法の宝箱',difficulty:60,multiplier:4}];
function createChest(force){let f=state.floor||1,k=force??Math.min(3,dice(f+1));let kind=chestKinds[k],pool=f>1?['fineSword','cursedSword','potion','antidote',...(R.stage>=4?['ringGuard','silverBow',...(f===3?['ancientCharm','flameBlade']:[])]:[])]:['potion','antidote','fineSword','cursedSword'];return {kind:k,trap:dice(trapNames.length),difficulty:kind.difficulty+f*3,investigated:false,diagnosis:null,disarmTried:false,triggered:false,disarmed:false,opened:false,goldPaid:false,gold:(15+dice(25))*kind.multiplier*f,items:[{id:pool[dice(pool.length)],identified:false,cursed:false}],message:''}}
const CHEST_DROP_RATE185=.5;
function canDropChest(b){return !!b&&b.fixed!=='trainingGhost248'&&b.phase==='result'&&(/^boss(?:[1-9]|10)$/.test(b.fixed||'')||b.groups?.some(g=>g.members.some(e=>e.boss))||chance(CHEST_DROP_RATE185))}
function afterVictory(){let b=state.battle;if(!b||b.phase!=='result')return;state.battle=null;if(state.pendingChest){state.chest=state.pendingChest;delete state.pendingChest}else {if(b.fixed==='secretGuardian2')state.story.secretChest=true;if(canDropChest(b)){state.chest=createChest(b.fixed==='secretGuardian2'?2:undefined,b);if(b.fixed==='secretGuardian2')state.chest.items[0]={id:'fineSword',identified:false,cursed:false}}}save();if(state.chest)chestUI();else exploreUI()}
const trapProfiles229={'盗賊':{bonus:.28,cap:.95},'忍者':{bonus:.20,cap:.85},'狩人':{bonus:.15,cap:.80},'吟遊詩人':{bonus:.10,cap:.75}};
function trapSkill(p,chest=state.chest){const profile=trapProfiles229[p.job]||{bonus:0,cap:.65};const difficulty=Math.max(0,Number(chest?.difficulty)||0),lv=Math.max(1,Number(p.lv)||1),speed=Math.max(0,Number(p.stats?.[4])||0),luck=Math.max(0,Number(p.stats?.[5])||0);const raw=.45+lv*.012+(speed+luck)*.007+profile.bonus-difficulty*.0025;return Math.round(limit(raw,.05,profile.cap)*100)/100}
function trapCombined233(p,chest=state.chest){const rate=trapSkill(p,chest);return Math.round(rate*rate*1000)/10}
function investigateChest(p){let c=state.chest;if(!c||!able(p)||c.investigated||c.opened)return false;c.investigated=true;c.diagnosis=chance(trapSkill(p))?c.trap:null;c.message=c.diagnosis===null?p.name+'の調査：罠を判別できなかった。解除する罠を推測するか、宝箱を放棄してください。':p.name+'の調査：'+trapNames[c.diagnosis]+'を確認した。';if(c.diagnosis===0)c.message=p.name+'の調査：罠なし。解除は不要です。';save();return true}
function disarmChest(p,guess){let c=state.chest;if(!c||!able(p)||c.disarmTried||c.opened||c.disarmed||c.triggered||guess===null||guess===undefined||String(guess).trim()===''||!Number.isInteger(Number(guess))||Number(guess)<0||Number(guess)>=trapNames.length)return false;if(c.trap===0){c.disarmed=true;c.disarmTried=true;c.message='罠はありません。安全に開けられます。';save();return true}c.disarmTried=true;if(+guess===c.trap&&chance(trapSkill(p))){c.disarmed=true;c.message='罠を解除した。';save();return true}c.message='解除に失敗した。';triggerTrap(p);save();return false}
/* Ver.2.50: independent evasion after a chest trap activates. */
function trapEvasion250(p,c=state.chest){
 if(!p||!able(p))return 0;
 const bonus={'盗賊':.15,'忍者':.20,'狩人':.10,'吟遊詩人':.05}[p.job]||0;
 const difficulty=Math.max(0,Number(c?.difficulty)||0);
 return Math.round(limit(.18+(Number(p.stats?.[4])||0)*.009+(Number(p.stats?.[5])||0)*.007+(Number(p.lv)||1)*.004+bonus-difficulty*.002,.05,.80)*100)/100;
}
function triggerTrap(p){
 const c=state.chest;if(!c||c.triggered||c.disarmed||c.trap===0)return;
 c.triggered=true;const f=state.floor||1;c.message+=' '+trapNames[c.trap]+'が作動！';
 const dodge=q=>{const rate=trapEvasion250(q,c),ok=rate>0&&chance(rate);c.message+=' '+q.name+'：'+(ok?'罠を回避した！':'回避失敗。')+'（回避率'+Math.round(rate*100)+'%）';return ok};
 if([8,9].includes(c.trap)){
  if(dodge(p)){c.message+=' パーティーは被害を免れた。';return}
  if(c.trap===8){const d=dungeonState(),cells=d.seen.filter(k=>{const [x,y]=k.split(',').map(Number);return tile(x,y)!=='#'&&(tile(x,y)!=='S'||d.discovered.includes(k))});const dest=(cells.length?cells[dice(cells.length)]:'1,1')||'1,1';[d.x,d.y]=dest.split(',').map(Number);markSeen(d);c.message+=' パーティーが転移した。';return}
  state.pendingChest=c;state.chest=null;startBattle([f===1?'goblin':enemies.find(e=>e.floor===f&&!e.boss&&!e.training248)?.id||'skeleton']);return
 }
 const targets=[2,4,5,7].includes(c.trap)?living():[p];
 for(const q of targets){if(dodge(q))continue;
  if(c.trap===1||c.trap===2)setEffect(q,'poison',999);
  if(c.trap===3)hurt(q,5+f*3);
  if(c.trap===4)hurt(q,4+f*3);
  if(c.trap===5)setEffect(q,'paralysis',999);
  if(c.trap===6)setEffect(q,'stone',999);
  if(c.trap===7)setEffect(q,'silence',8);
 }
 if(partyDefeated())wipeParty();
}
function openChest(p){let c=state.chest;if(!c||!able(p)||c.opened)return false;triggerTrap(p);if(state.chest!==c)return false;c.opened=true;if(!c.goldPaid){let members=living();members.forEach((q,i)=>q.gold+=Math.floor(c.gold/members.length)+(i<c.gold%members.length?1:0));c.goldPaid=true;c.message+=' '+c.gold+'Gを分配した。'}save();return true}
function takeLoot(id,index=0){let c=state.chest,p=hero(id);if(!c?.opened||!p||!team().includes(p)||!able(p)||itemCount(p)>=ITEM_LIMIT||!c.items[index])return false;p.inventory.push(c.items.splice(index,1)[0]);c.message='戦利品を受け取った。';save();return true}
/* Ver.2.71 — suppress redundant chest notices, retain trap results and warnings. */
function chestMessage271(message){
 return String(message??'').replace(/宝箱を発見した。/g,'').replace(/(?:^|\s)\d+Gを分配した。/g,' ').replace(/(?:^|\s)\d+個の戦利品を自動配分しました。/g,' ').replace(/戦利品を受け取った。/g,'').replace(/^[^。\n]*?が[^。\n]*を受け取りました。\s*$/,'').trim();
}
function chestUI(){let c=state.chest;if(!c)return state.battle?battleUI():exploreUI();show('chest','<section class="panel">'+title(chestKinds[c.kind].name)+'<figure class="chest-art"><img src="./%E6%9D%BE%E6%98%8E%E3%81%AB%E7%85%A7%E3%82%89%E3%81%95%E3%82%8C%E3%81%9F%E5%AE%9D%E7%AE%B1%E3%81%AE%E5%88%87%E3%82%8A%E6%8A%9C%E3%81%8D.png" alt="重厚な木製宝箱" decoding="async" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="chest-fallback" hidden aria-label="宝箱">▣</span></figure><p role="status">'+esc(chestMessage271(c.message))+'</p>'+partyPanel()+'<label>調査・解除する冒険者<select id="chestHero">'+team().filter(able).map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ '+p.job+'</option>').join('')+'</select></label>'+(!c.opened?'<div class="row"><button id="inspectChest" '+(c.investigated?'disabled':'')+'>罠を調べる（一度のみ）</button><button id="disarmChest" '+(c.disarmTried||c.disarmed||c.triggered||c.investigated&&c.diagnosis===0?'disabled':'')+'>罠を解除する</button></div><label>解除する罠<select id="trapGuess">'+trapNames.map((n,i)=>'<option value="'+i+'" '+(c.diagnosis===i?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button class="primary" id="openChest">宝箱を開ける</button>':'<h3>戦利品</h3><p></p>')+'<button id="abandonChest">'+(c.opened&&!c.items.length?'探索へ戻る':'宝箱・残りの品を放棄する')+'</button></section>');function refresh(){if(state.battle)battleUI();else if(state.chest)chestUI();else if(view==='chest')exploreUI()}if(!c.opened){$('inspectChest').onclick=()=>{investigateChest(hero($('chestHero').value));refresh()};$('disarmChest').onclick=()=>{disarmChest(hero($('chestHero').value),$('trapGuess').value);refresh()};$('openChest').onclick=()=>{openChest(hero($('chestHero').value));refresh()}}$('abandonChest').onclick=()=>ask('残りの宝箱を放棄して探索へ戻りますか？',()=>{state.chest=null;save();exploreUI()})}
function bishopIdentify(p,index){let it=p?.inventory[index];if(!p||!able(p)||p.job!=='司教'||p.identifyFatigue||!it||it.identified!==false)return false;if(chance(bishopAppraisalRate255(p))){it.identified=true;it.cursed=!!itemDef(it)?.cursed;R.message=itemName(it)+'と判明した。'}else{p.identifyFatigue=true;if(itemDef(it)?.cursed)setEffect(p,'silence',6);R.message='鑑定に失敗して疲労した。宿泊で再挑戦できます。呪いの品では沈黙することがあります。'}save();return true}
const oldRestHero=restHero;
restHero=function(p,stable,random){let result=oldRestHero(p,stable,random);if(result.ok){p.identifyFatigue=false;for(let k of ['sleep','silence','blind','confuse'])delete p.effects[k]}return result};
const menuBeforeItems=adventureMenu;
adventureMenu=function(){menuBeforeItems();let section=document.createElement('section');section.className='panel';section.innerHTML='<h3>司教の鑑定</h3>'+team().filter(p=>p.job==='司教').map(p=>'<p>'+esc(p.name)+(p.identifyFatigue?'：疲労中（宿泊が必要）':'')+'</p>'+p.inventory.map((it,i)=>it.identified===false?'<button data-bishop="'+p.id+':'+i+'" '+(p.identifyFatigue?'disabled':'')+'>'+esc(itemName(it))+'を鑑定</button>':'').join('')).join('')+'<p id="identifyMessage"></p>';app.appendChild(section);app.querySelectorAll('[data-bishop]').forEach(b=>b.onclick=()=>{let [id,i]=b.dataset.bishop.split(':').map(Number);bishopIdentify(hero(id),i);adventureMenu();$('identifyMessage').textContent=R.message})};


// Ver.1.39 — equipment, inventory, original job techniques and explicit AC.
slotNames.accessory='装飾品';
shopItems.push(
{id:'ringGuard',name:'守りの指輪',type:'装飾品',slot:'accessory',power:1,price:180,jobs:'*',stock:-1},
{id:'silverBow',name:'銀の長弓',type:'武器',slot:'weapon',power:12,range:3,hit:8,attacks:1,element:'光',price:650,jobs:'狩人 盗賊 戦士 忍者 吟遊詩人',stock:2,rarity:2},
{id:'flameBlade',name:'炎の剣',type:'武器',slot:'weapon',power:17,range:1,element:'火',price:1200,jobs:'戦士 侍 君主 暗黒騎士',stock:1,rarity:3},
{id:'elixir',name:'状態回復薬',type:'道具',price:100,stock:-1,use:'recovery',scenes:['battle','explore']},
{id:'bomb',name:'火炎瓶',type:'道具',price:80,stock:-1,use:'damage',power:24,element:'火',scenes:['battle']},
{id:'scroll',name:'雷の巻物',type:'道具',price:120,stock:-1,use:'damage',power:36,element:'雷',scenes:['battle']},
{id:'returnStone',name:'帰還石',type:'魔法アイテム',price:200,stock:-1,use:'return',scenes:['explore']},
{id:'smoke',name:'煙玉',type:'道具',price:60,stock:-1,use:'escape',scenes:['battle']},
{id:'ancientCharm',name:'古代の護符',type:'装飾品',slot:'accessory',power:3,price:2000,jobs:'*',stock:0,rarity:4}
);
for(let d of shopItems){d.hit??=0;d.attacks??=1;d.range??=d.id==='bow'?3:1;d.element??='無';d.rarity??=d.stock===0?2:1;d.acBonus??=d.slot&&d.slot!=='weapon'?-d.power:0;if(d.id==='potion'){d.use='heal';d.power=25;d.scenes=['battle','explore']}if(d.id==='antidote'){d.use='antidote';d.scenes=['battle','explore']}}
const jobSkills={
'戦士':{id:'onslaught',name:'連続斬り',description:'前衛から2回攻撃。通常攻撃もLv.5ごとに攻撃回数増加。'},
'魔術師':{id:'focus',name:'魔力集中',description:'自身の魔法威力を3ターン8増加。'},
'僧侶':{id:'turnUndead',name:'聖なる祈り',description:'不死系の敵1グループに光のダメージ。'},
'盗賊':{id:'ambush',name:'不意打ち',description:'隠密中に射程を無視して敵1体へ通常の1.5倍の威力で攻撃。罠の調査・解除に職業補正。'},
'司教':{id:'ward',name:'魔除けの祈り',description:'味方全員の属性被害を3ターン30%軽減。探索メニューで鑑定。'},
'侍':{id:'iaido',name:'居合斬り',description:'前衛から2回攻撃。魔術師系魔法をLv.4から習得。'},
'君主':{id:'guard',name:'王者の守護',description:'味方全員のACを3ターン2低下。'},
'忍者':{id:'assassinate',name:'急所突き',description:'最前列の敵を狙い20%で急所撃破（ボス無効）。回避に補正。罠発見・解除技能あり（盗賊より低い成功率）。'},
'狩人':{id:'snipe',name:'狙撃',description:'弓で全敵グループを射程に収め2回攻撃。遭遇率を15%軽減。'},
'格闘家':{id:'flurry',name:'連打',description:'前衛から2回攻撃。素手威力・通常攻撃回数はレベルで増加。'},
'吟遊詩人':{id:'song',name:'勇気の歌',description:'味方全員の攻撃力を3ターン4増加。'},
'暗黒騎士':{id:'bloodStrike',name:'暗黒斬り',description:'最大HPの10%を消費し敵1体に闇属性の強攻撃。'},
'召喚士':{id:'pact',name:'使い魔との契約',description:'召喚中の使い魔を2ターン延長（最大6ターン）。'},
'錬金術師':{id:'alchemy',name:'応急調合',description:'解毒薬1個から回復薬1個を調合。探索中も調合可能。'}
};
for(let [job,s] of Object.entries(jobSkills)){s.job=job;s.inheritable=true}
const priorNormalize=normalizeHero;
normalizeHero=function(p){priorNormalize(p);p.effects??={};p.buffs??={};let skill=jobSkills[p.job];if(skill&&!p.skills.some(x=>x.id===skill.id))p.skills.push({...skill});return p};
const beforeJobMigrate=migrate;
migrate=function(){beforeJobMigrate();state.roster.forEach(normalizeHero)};
function skillAvailable(p){return [jobSkills[p.job],...(p.inheritedSkills||[])].filter(Boolean)}
function useSkill(p,c){let s=skillAvailable(p).find(s=>s.id===c.skill)||jobSkills[p.job];if(!s||!able(p))return false;let b=state.battle,g=b?.groups[c.group||0],t=g?.members.find(enemyAlive)||(b?battleEnemies()[0]:null);eventLog(p.name+'：'+s.name);if(['onslaught','iaido','flurry','snipe'].includes(s.id)){if(s.id==='snipe'&&itemDef(p.equipment.weapon)?.range!==3){eventLog('射程3の弓が必要です。');return false}attackHero(p,c);attackHero(p,c)}
 else if(s.id==='focus')p.buffs.spell={value:8,turns:3};
 else if(s.id==='turnUndead'){for(let e of g?.members.filter(enemyAlive)||[])if(e.undead)e.hp=Math.max(0,e.hp-(6+p.lv*2+p.stats[2]))}
 else if(s.id==='ambush'||s.id==='assassinate'){if(t){if(s.id==='assassinate'&&!t.boss&&chance(.2))t.hp=0;else t.hp=Math.max(0,t.hp-physical(p,t))}}
 else if(['ward','guard','song'].includes(s.id)){for(let q of team())q.buffs[s.id==='ward'?'resist':s.id==='guard'?'ac':'attack']={value:s.id==='ward'?.3:s.id==='guard'?2:4,turns:3}}
 else if(s.id==='bloodStrike'){let cost=Math.max(1,Math.ceil(p.maxHp*.1));if(p.hp<=cost){eventLog('HPが不足しています。');return false}hurt(p,cost);if(t)t.hp=Math.max(0,t.hp-Math.floor((15+p.lv*3)*(t.resist?.['闇']??1)))}
 else if(s.id==='pact'){if(!p.summon){eventLog('先に使い魔を召喚してください。');return false}p.summon.turns=Math.min(6,p.summon.turns+2)}
 else if(s.id==='alchemy'){let i=p.inventory.findIndex(it=>it.id==='antidote'&&it.identified!==false);if(i<0){eventLog('解毒薬が必要です。');return false}p.inventory.splice(i,1,{id:'potion',identified:true,cursed:false})}return true}
const physicalBeforeElements=physical;
physical=function(a,t,o={}){let n=physicalBeforeElements(a,t,o);if(!o.enemy){let w=itemDef(a.equipment.weapon);n=Math.max(0,Math.floor(n*(t.resist?.[w?.element||'無']??1)));if(a.buffs.blood&&n)a.hp=Math.min(a.maxHp,a.hp+Math.floor(n*a.buffs.blood.value))}return n};
function transferItem(from,index,to){let it=from?.inventory[index];if(!it||!to||!team().includes(from)||!team().includes(to)||from===to||from.stranded||to.stranded||itemCount(to)>=ITEM_LIMIT||it.cursed)return false;to.inventory.push(from.inventory.splice(index,1)[0]);if(!save()){from.inventory.splice(index,0,to.inventory.pop());return false}return true}
function useItem(p,index,target,scene,c={}){let it=p?.inventory[index],d=itemDef(it);if(!able(p)||!it||it.identified===false||!d?.use||!d.scenes?.includes(scene)||!target||target.stranded)return false;if(d.use==='heal'&&target.hp<=0)return false;if(d.use==='return'&&state.battle)return false;p.inventory.splice(index,1);if(d.use==='heal')target.hp=Math.min(target.maxHp,target.hp+d.power);else if(d.use==='antidote')delete target.effects.poison;else if(d.use==='recovery')cure(target,true);else if(d.use==='damage'){let g=state.battle?.groups[c.group||0];for(let e of g?.members.filter(enemyAlive)||[])e.hp=Math.max(0,e.hp-Math.floor(d.power*(e.resist?.[d.element]??1)))}else if(d.use==='escape'){if(chance(.8)&&!state.battle.fixed)state.battle.escaped=true;else eventLog('煙玉で逃げきれなかった。')}else if(d.use==='return'){if(R.stage>=5&&state.floor!==1)changeFloor(1,false);let x=dungeonState();x.x=1;x.y=1;x.dir=0;markSeen(x)}eventLog(p.name+'は'+d.name+'を使った。');return true}
function inventoryUI(message=''){show('inventory','<section class="panel">'+title('所持品・道具・受け渡し')+'<p role="status">'+esc(message)+'</p>'+partyPanel()+'<label>対象の仲間<select id="inventoryTarget">'+team().map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>'+team().map(p=>'<h3>'+esc(p.name)+'（'+itemCount(p)+'/8）</h3>'+p.inventory.map((it,i)=>'<div class="entry">'+itemButton246(it)+(itemDef(it)?.slot?' '+equipMark193(p,itemDef(it),it):'')+'<div class="row">'+(it.identified!==false&&itemDef(it)?.scenes?.includes('explore')?'<button data-use="'+p.id+':'+i+'">使用</button>':'')+'<button data-give="'+p.id+':'+i+'" '+(it.cursed?'disabled':'')+'>対象の仲間へ渡す</button><button data-equipfield="'+p.id+':'+i+'" '+(it.identified===false||!canEquip(p,itemDef(it))?'disabled':'')+'>装備</button></div></div>').join('')+'<p>AC '+armorClass(p)+' ／ '+Object.entries(p.equipment).map(([k,it])=>esc(slotNames[k])+':'+esc(itemName(it))).join('・')+'</p>'+(p.job==='錬金術師'?'<button data-mix="'+p.id+'">解毒薬から回復薬を調合</button>':'')).join('')+'<button id="inventoryBack">冒険メニューへ</button></section>');$('inventoryBack').onclick=adventureMenu;for(let [attr,fn] of [['use',(p,i,t)=>useItem(p,i,t,'explore')],['give',(p,i,t)=>transferItem(p,i,t)],['equipfield',(p,i)=>shopAction(state,p,'equip',i)]])app.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>{let [id,i]=b.dataset[attr].split(':').map(Number);let result=fn(hero(id),i,hero($('inventoryTarget').value));save();inventoryUI(typeof result==='string'?result:result?'操作しました。':'使用条件・所持品上限・呪いを確認してください。')});app.querySelectorAll('[data-mix]').forEach(b=>b.onclick=()=>{useSkill(hero(b.dataset.mix),{skill:'alchemy'});save();inventoryUI(R.message||'調合しました。')})}
const oldDetail=detail;
detail=function(id){oldDetail(id);let p=hero(id);if(!p)return;let section=document.createElement('section');section.className='panel';section.innerHTML='<h3>防御・技能</h3><p>基本AC 10 ／ 装備・職業・魔法を含む現在AC '+armorClass(p)+'（低いほど有利）</p>'+skillAvailable(p).map(s=>'<p><strong>'+esc(s.name)+'</strong>：'+esc(s.description)+'</p>').join('')+'<p>Lv.50で職業マスター。転職時に未継承の固有技能を1つ継承します。</p>';app.appendChild(section)};
const beforeInventoryMenu=adventureMenu;
adventureMenu=function(){beforeInventoryMenu();let b=document.createElement('button');b.textContent='所持品・道具・受け渡し';b.onclick=()=>inventoryUI();app.appendChild(b)};
const shopBeforeExpansion=shop;
shop=function(id,mode='buy',message=''){shopBeforeExpansion(id,mode,message);let p=hero($('shopHero')?.value);if(!p)return;let section=document.createElement('section');section.className='panel';section.innerHTML='<h3>装備比較</h3><p>現在AC '+armorClass(p)+' ／ 現在武器威力 '+(itemDef(p.equipment.weapon)?.power||1)+'</p><label>商品種別<select id="shopFilter"><option value="all">すべて</option><option>武器</option><option>防具</option><option>道具</option><option>装飾品</option><option>魔法アイテム</option></select></label>';app.appendChild(section);if(mode==='buy'){app.querySelectorAll('[data-shop^="buy:"]').forEach(b=>{let d=itemDef(b.dataset.shop.split(':')[1]);if(!d)return;let note=document.createElement('p');note.className='muted';note.textContent=d.slot==='weapon'?'威力 '+(itemDef(p.equipment.weapon)?.power||1)+' → '+d.power+' ／ 射程 '+d.range+' ／ 命中補正 '+d.hit:d.slot?'装備時AC '+(armorClass(p)+(itemDef(p.equipment[d.slot])?.power||0)-d.power):'使用可能：'+(d.scenes||[]).map(k=>({battle:'戦闘中',explore:'探索中',town:'街',camp:'キャンプ'}[k]||'その他')).join('・');b.parentElement.appendChild(note)});$('shopFilter').onchange=()=>app.querySelectorAll('[data-shop^="buy:"]').forEach(b=>{let d=itemDef(b.dataset.shop.split(':')[1]);b.parentElement.hidden=$('shopFilter').value!=='all'&&d.type!==$('shopFilter').value})}};
const battleBeforeSkills=battleUI;
battleUI=function(){battleBeforeSkills();if(view!=='battle'||state.battle.phase!=='commands')return;for(let p of team().filter(able)){let label=document.createElement('label');label.textContent='特殊技能';let select=document.createElement('select');select.id='skill-'+p.id;select.innerHTML=skillAvailable(p).map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('');label.appendChild(select);$('cmd-'+p.id).closest('.command-row').appendChild(label)}};


// Ver.1.40 — independent floors, original story, boss gates and resumable route walking.
const floorNames=['','忘れられた地下牢','呪われた地下墓地','古代魔術の神殿'];
const maps={1:maze.map(row=>row.slice())};
for(let f=2;f<=3;f++){let m=Array.from({length:20},()=>Array(20).fill('#'));for(let y=1;y<=17;y+=4)for(let x=1;x<=18;x++)m[y][x]='.';for(let x=1;x<=17;x+=4)for(let y=1;y<=18;y++)m[y][x]='.';for(let [cx,cy] of (f===2?[[7,3],[3,11],[15,7]]:[[3,7],[11,3],[15,15]]))for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)m[y][x]='.';for(let [x,y] of [[3,1],[9,3],[13,7],[5,11],[17,15]])m[y][x]='D';m[9][11]='S';m[17][16]='L';m[1][1]='E';m[17][17]='T';m[5][17]='K';if(f===2){m[9][12]='#';m[10][11]='.';m[11][11]='.'}maps[f]=m}
const addedEnemies=[
{id:'wraith',name:'墓地の亡霊',floor:2,hp:28,power:8,ac:5,speed:11,xp:120,gold:65,sprite:10,max:3,weight:2,undead:true,inflict:'paralysis',resist:{'光':1.6,'闇':.3}},
{id:'necromancer',name:'墓守の術師',floor:2,hp:26,power:8,ac:6,speed:10,xp:135,gold:75,sprite:11,max:2,weight:2,magic:'single',inflict:'poison',resist:{'光':1.3,'闇':.5}},
{id:'graveSkeleton',name:'古墓の骸骨兵',floor:2,hp:25,power:8,ac:4,speed:9,xp:100,gold:50,sprite:5,max:4,weight:3,undead:true,resist:{'光':1.6}},
{id:'golemEnemy',name:'神殿の石像',floor:3,hp:58,power:12,ac:2,speed:6,xp:240,gold:120,sprite:12,max:2,weight:3,resist:{'火':.5,'氷':.5,'雷':1.5}},
{id:'templeMage',name:'神殿の魔導師',floor:3,hp:42,power:12,ac:4,speed:14,xp:260,gold:140,sprite:11,max:3,weight:2,magic:'group',inflict:'silence',resist:{'闇':.4,'光':1.4}},
{id:'elderWraith',name:'深淵の怨霊',floor:3,hp:48,power:13,ac:3,speed:13,xp:280,gold:150,sprite:10,max:3,weight:2,undead:true,magic:'single',inflict:'confuse',resist:{'闇':0,'光':1.8}},
{id:'jailer',name:'封印の獄卒',floor:1,hp:75,power:8,ac:6,speed:7,xp:600,gold:360,sprite:13,max:1,weight:0,boss:true,pattern:'heavy',resist:{'火':.7,'氷':1.3,sleep:.2,paralysis:.1}},
{id:'graveLord',name:'灰冠の王',floor:2,hp:190,power:13,ac:3,speed:12,xp:1800,gold:1000,sprite:14,max:1,weight:0,boss:true,undead:true,magic:'group',inflict:'paralysis',pattern:'drain',resist:{'闇':.2,'光':1.6,sleep:0,paralysis:0}},
{id:'abyssDragon',name:'深淵の古竜',floor:3,hp:420,power:19,ac:0,speed:15,xp:4500,gold:2400,sprite:15,max:1,weight:0,boss:true,magic:'group',pattern:'breath',resist:{'火':.4,'闇':.4,'氷':1.5,sleep:0,paralysis:0}}
];for(let e of addedEnemies)enemies.push({defense:0,resist:{},drop:'potion',...e});
const bossIds=['','jailer','graveLord','abyssDragon'];
const oldDungeonState=dungeonState;
function applyMap(f){for(let y=0;y<20;y++)maze[y]=maps[f][y].slice()}
const migrateBeforeFloors=migrate;
migrate=function(){if(!Number.isInteger(state.floor)||state.floor<1||state.floor>10)state.floor=1;state.floors??={};applyMap(state.floor);if(!state.explore&&state.floors[state.floor])state.explore=state.floors[state.floor];migrateBeforeFloors();state.story??={accepted:false,reports:{},unlocked:1,puzzle:false,relic:false};state.story.reports??={};state.story.unlocked=limit(Math.max(state.story.unlocked||1,state.story.reports[3]?4:1),1,10);state.floors[state.floor]=dungeonState()};
dungeonState=function(){let d=oldDungeonState();if(state.floors)state.floors[state.floor||1]=d;return d};
function changeFloor(f,gate=true){let old=state.floor||1;if(f<1||f>10||state.battle||state.chest)return false;if(gate&&f>state.story.unlocked)return false;state.floors[old]=dungeonState();state.floor=f;applyMap(f);state.explore=state.floors[f]||{x:1,y:1,dir:1,seen:[],opened:[],discovered:[],unlocked:[],key:false,steps:0,active:true};let d=dungeonState();d.x=f>old?1:17;d.y=f>old?1:17;d.dir=f>old?1:3;d.active=true;markSeen(d);state.cooldown=R.cooldown;save();return true}
const previousRay=rayMaze,previousAdjacent=adjacentMaze;
rayMaze=function(d,x,y){let hit=previousRay(d,x,y);if(state.floor>1&&hit.t==='H')hit.t='#';return hit};
adjacentMaze=function(d,offset){let result=previousAdjacent(d,offset);if(state.floor>1&&result.label==='帰還ハシゴ')return {label:'壁',kind:'wall'};return result};
const drawBeforeStairs=drawMaze;
drawMaze=function(d){drawBeforeStairs(d);let cv=$('mazeCanvas');if(!cv)return;let context=cv.getContext('2d');if(!context?.fillText)return;if(tile(d.x,d.y)==='E'||tile(d.x,d.y)==='T'){context.save();context.fillStyle='#10131cbb';context.fillRect(100,240,280,60);context.fillStyle='#ecd19a';context.textAlign='center';context.font='bold 20px serif';context.fillText(tile(d.x,d.y)==='T'?'▼ 下り階段':state.floor>1?'▲ 上り階段':'▲ 街への帰還ハシゴ',240,278);context.restore()}};
function fixedAt(d,f=state.floor||1){if(d.x===17&&d.y===17)return {id:'boss'+f,enemies:[bossIds[f]],respawn:'never'};if(d.x===7&&d.y===7&&f===1)return {id:'1:7,7',enemies:['goblin'],respawn:'never'};if(d.x===13&&d.y===9&&f>1)return {id:'guardian'+f,enemies:[f===2?'wraith':'golemEnemy'],respawn:'entry'};return null}
const afterMoveBeforeFloors=afterMove;
afterMove=function(d,before){if(d.steps===before)return;for(let p of team().filter(p=>p.effects.poison))hurt(p,1);if(partyDefeated()){wipeParty();return}if(rescueHere())return;if(tile(d.x,d.y)==='E')return;if(state.floor===2&&d.x===11&&d.y===11&&!state.story.secretChest&&!state.defeated.secretGuardian2){startBattle(['wraith'],'secretGuardian2');return}let fixed=fixedAt(d);if(fixed&&(fixed.id==='trainingGhost248'||!state.defeated[fixed.id])){if(fixed.id==='boss2'&&!state.story.puzzle){R.message='灰冠の王の結界がある。地下2階の座標6,10の碑文を調べてください。';return}startBattle(fixed.enemies,fixed.id);return}if(state.cooldown>0){state.cooldown--;return}let encounter=R.encounter[state.floor]*(team().some(p=>p.job==='狩人')?.85:1);if(chance(encounter)){let pool=enemies.filter(e=>e.floor===state.floor&&!e.boss&&!e.training248),weighted=pool.flatMap(e=>Array(e.weight||1).fill(e.id));let ids=Array.from({length:state.floor===1?1:1+dice(Math.min(3,state.floor))},()=>weighted[dice(weighted.length)]);startBattle(ids)}};
const finishBeforeStory=finishBattle;
finishBattle=function(){return finishBeforeStory()};
const makeBeforeBoss=makeEncounter;
makeEncounter=function(ids){let groups=makeBeforeBoss(ids);for(let e of groups.flatMap(g=>g.members))e.maxHp=e.hp;return groups};
const actionBeforePuzzle=mazeAction;
mazeAction=function(d,act){if(act==='search'&&state.floor===2&&d.x===5&&d.y===9&&!state.story.puzzle){puzzleUI();return '碑文を発見した。'}if(act==='search'&&rescueHere())return '冒険者を救出した。';let result=actionBeforePuzzle(d,act);if(['forward','backward','open'].includes(act)&&tile(d.x,d.y)==='T')return state.floor===10?'深淵の玉座に到着した。':'下り階段がある。討伐報告後に次の階層へ進めます。';if(state.floor>1&&result==='街へ戻るハシゴがある。')return '上り階段がある。';return result};
function puzzleUI(message=''){show('puzzle','<section class="panel">'+title('墓地の碑文')+'<p>「夜を退け、死者を安らげるもの。炎でも影でもなく、朝とともに訪れる。」</p><p>'+esc(message)+'</p><label>碑文に捧げる言葉<select id="puzzleWord"><option>影</option><option>光</option><option>炎</option></select></label><button id="solvePuzzle">言葉を告げる</button><button id="leavePuzzle">探索へ戻る</button></section>');$('solvePuzzle').onclick=()=>{if($('puzzleWord').value==='光'){state.story.puzzle=true;save();exploreUI('碑文が輝き、王の結界が解けた。')}else puzzleUI('碑文は静かなままだ。')};$('leavePuzzle').onclick=()=>exploreUI()}
// Exploration presentation now names the actual floor and all return walking uses real moves.
const exploreBeforeFloors=exploreUI;
exploreUI=function(message=''){if(view==='puzzle'&&R.puzzlePending)return;const queued269=[...new Set([message,R.message].filter(Boolean))].join('\n');R.message='';exploreBeforeFloors(queued269);if(view==='explore'&&R.message){const notice=app.querySelector('.maze-message');if(notice)notice.textContent=[...new Set([queued269,R.message].filter(Boolean))].join('\n')}R.message='';if(view!=='explore')return;let d=dungeonState(),h=app.querySelector('h2');if(h)h.textContent='地下'+state.floor+'階・'+floorNames[state.floor];app.querySelectorAll('p').forEach(n=>{if(n.textContent.startsWith('地下1階 ／ 古びた鍵'))n.textContent='地下'+state.floor+'階 ／ 古びた鍵：'+(d.key?'所持':'未取得');if(n.textContent.includes('戦闘・地下2階'))n.textContent='探索・戦闘・宝箱は自動保存されます。';if(n.textContent.includes('帰還ハシゴ：')&&state.floor>1)n.textContent='上り階段：座標2,2 ／ 下り階段：座標18,18。'});let summary=app.querySelector('p.gold');if(summary)summary.textContent='地下'+state.floor+'階 ｜ '+directionNames[d.dir]+' ｜ '+(d.x+1)+','+(d.y+1)+' ｜ 歩数 '+d.steps;let status=app.querySelector('.party-status'),controls=app.querySelector('.maze-controls');if(status&&controls)controls.before(status);if(typeof matchMedia==='function'&&matchMedia('(max-width:600px)').matches){let map=app.querySelector('details');if(map)map.open=false}let ret=$('returnTown');ret.textContent=tile(d.x,d.y)==='E'?(state.floor===1?'↑ ハシゴを登って街へ戻る':'↑ 上の階へ戻る'):'この階の入口へ自動移動';ret.onclick=()=>{if(tile(d.x,d.y)==='E'){if(state.floor===1){ask('街へ戻りますか？',()=>{d.active=false;save();town()})}else{changeFloor(state.floor-1,false);exploreUI('上の階へ戻った。')}return}let route=returnRoute(d);if(route===null)return exploreUI('入口までの探索済み経路がありません。');ask('入口まで'+route.length+'歩。途中で敵と遭遇する可能性があります。自動帰還しますか？',()=>{state.autoRoute=route;walkRoute()})};if(tile(d.x,d.y)==='T'){let section=document.createElement('section');section.className='panel';let completed=state.story.reports[state.floor];section.innerHTML=state.floor<10?'<p>▼ 地下'+(state.floor+1)+'階への階段</p><button id="descendFloor" '+(!completed?'disabled':'')+'>'+(completed?'下の階へ進む':'ボスを倒し、国王への報告が必要です')+'</button>':'<p>深淵の玉座。最終ボスを討ち、王城で最後の報告をしてください。</p>';app.appendChild(section);if($('descendFloor'))$('descendFloor').onclick=()=>{changeFloor(state.floor+1);exploreUI('新たな階層へ降りた。')}}};
function walkRoute(){if(!state.autoRoute||view!=='explore')return;if(!state.autoRoute.length){state.autoRoute=null;save();exploreUI('入口に到着した。');return}if(state.battle||state.chest||!partyReady()){state.autoRoute=null;save();return}let d=dungeonState(),[x,y]=state.autoRoute.shift().split(',').map(Number),dir=directions.findIndex(([dx,dy])=>d.x+dx===x&&d.y+dy===y);if(dir<0||!edgeAllowed(d,d.x,d.y,x,y)){state.autoRoute=null;save();exploreUI('経路を通れなくなったため自動移動を中断した。');return}d.dir=dir;let before=d.steps;actionBeforePuzzle(d,'forward');delete R.pendingMove;afterMove(d,before);if(state.battle||state.chest||!d.active||view!=='explore'){state.autoRoute=null;save();return}save();exploreUI();if(state.autoRoute){let route=state.autoRoute;setTimeout(()=>{if(state.autoRoute===route&&view==='explore')walkRoute()},340)}}
const startBeforeRoute=startBattle;
startBattle=function(ids,fixed){state.autoRoute=null;return startBeforeRoute(ids,fixed)};
const moveBeforeRoute=moveMaze;
moveMaze=function(act){if(view==='puzzle')return;if(state.autoRoute){state.autoRoute=null;save()}if(act==='search'&&state.floor===2&&dungeonState().x===5&&dungeonState().y===9&&!state.story.puzzle){puzzleUI();return}moveBeforeRoute(act)};
castle=function(){migrate();let s=state.story,reportable=[1,2,3].find(f=>s['boss'+f]&&!s.reports[f]),goal=!s.accepted?'国王の調査依頼を受ける':reportable?'地下'+reportable+'階の討伐を報告する':s.reports[3]?'王国に平穏が戻った':s.unlocked===1?'地下1階・座標18,18の獄卒を討つ':s.unlocked===2?'地下2階・座標6,10の碑文と座標18,18の灰冠の王を調べる':'地下3階・座標18,18の古竜を倒し古代の護符を取り戻す';let tale=!s.reports[1]?'王国の地下から魔物と呪いが広がり始めた。古い牢獄を調査してほしい。':!s.reports[2]?'獄卒の鎖に王家の紋章があった。かつて王家は墓地の死者を封印の守り手としたのだ。':!s.reports[3]?'呪いの源は神殿の古竜だった。護符を祭壇から取り戻し、古い盟約を終わらせてほしい。':'護符が迷宮の呪いを鎮めた。王は過去の罪を民に伝え、再び迷宮を牢獄にしないと誓った。';show('castle','<section class="panel">'+title('王城・謁見の間')+'<p class="royal-quest">「'+tale+'」</p><h3>現在の目的</h3><p>'+goal+'</p><p>解放済み：地下1〜'+s.unlocked+'階</p>'+(!s.accepted?'<button id="acceptQuest">調査依頼を受ける</button>':'')+(reportable?'<button id="reportQuest">討伐報告・報酬を受け取る</button>':'')+'<p class="muted">依頼報酬は街の預かり金へ入り、商店の「所持金を集める」で受け取れます。</p><h3>達成済みの依頼</h3>'+[1,2,3].map(f=>'<p>'+(s.reports[f]?'✓':'○')+' 地下'+f+'階・'+enemies.find(e=>e.id===bossIds[f]).name+'（報酬 '+([0,300,900,2000][f])+'G）</p>').join('')+'<button id="castleDungeon">迷宮へ向かう</button></section>'+back());bindBack();$('castleDungeon').onclick=dungeonEntry;if($('acceptQuest'))$('acceptQuest').onclick=()=>{s.accepted=true;save();castle()};if($('reportQuest'))$('reportQuest').onclick=()=>{let f=reportable;if(s.reports[f])return;s.reports[f]=true;s.accepted=true;s.unlocked=Math.min(3,f+1);state.gold+=[0,300,900,2000][f];save();castle()}};
const entryBeforeFloors=dungeonEntry;
dungeonEntry=function(){if(state.floor!==1){state.floors[state.floor]=dungeonState();state.floor=1;applyMap(1);state.explore=state.floors[1]||{x:1,y:1,dir:1,seen:[],opened:[],discovered:[],unlocked:[],key:false,steps:0,active:false}}let entry=dungeonState();entry.x=1;entry.y=1;entry.dir=1;entry.active=false;entryBeforeFloors();if($('enterMaze')){let go=$('enterMaze').onclick;$('enterMaze').onclick=()=>{for(let id of Object.keys(state.defeated))if(id.startsWith('guardian'))delete state.defeated[id];go()}}};
// Diagnostics affect only the independent test save.
function diagnosticsUI(message=''){if(mazeBusy)return;if(!sandboxMode)return town();show('diagnostics','<section class="panel">'+title('検証モード')+'<p class="test-banner">通常セーブと分離されています。テスト報酬は通常プレイに移りません。</p><p>'+esc(message)+'</p><label>対象<select id="diagnosticHero">'+state.roster.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label><div class="grid">'+['HP減少','魔法減少','レベルアップ','麻痺','石化','死亡','灰化','未鑑定','呪い装備','通常戦闘','宝箱','ボス戦','全滅','救出','通常状態','通常Lv1パーティー','表示390px','表示844px','表示を戻す','画像代替表示'].map((n,i)=>'<button data-diagnostic="'+i+'">'+n+'</button>').join('')+'</div><button id="testTown">検証の街へ</button><button id="testExplore">検証の迷宮へ</button><button id="testExit">通常プレイへ戻る</button></section>');$('testTown').onclick=town;$('testExit').onclick=leaveTest;$('testExplore').onclick=()=>{dungeonState().active=true;exploreUI()};app.querySelectorAll('[data-diagnostic]').forEach(b=>b.onclick=()=>runDiagnostic(+b.dataset.diagnostic,+$('diagnosticHero').value))}
function runDiagnostic(n,id){if(!sandboxMode)return;let p=hero(id)||state.roster[0];if(!p)return;state.battle=null;state.chest=null;let d=dungeonState();d.active=true;if(n===0)p.hp=1;if(n===1)for(let s of magicSchools)p.magicRemaining[s]=p.magicUses[s].map(v=>Math.min(v,1));if(n===2)p.xp=nextLevelXP(p);if([3,4,5,6].includes(n)){p.status=['麻痺','石化','死亡','灰化'][n-3];if(n>=5)p.hp=0}if(n===7&&itemCount(p)<8)p.inventory.push({id:'fineSword',identified:false,cursed:false});if(n===8)p.equipment.weapon={id:'cursedSword',identified:true,cursed:true};if(n===9){startBattle(['slime','rat']);return}if(n===10){state.chest=createChest();save();chestUI();return}if(n===11){startBattle([bossIds[state.floor]],'testBoss'+state.floor);return}if(n===12){team().forEach(q=>{q.hp=0;q.status='死亡'});wipeParty();return}if(n===13){for(let q of state.roster)q.stranded=null;state.rescues=[]}if(n===14){p.status='正常';p.hp=p.maxHp;p.effects={};restoreMagic(p);p.stranded=null;if(!state.party.includes(p.id)&&state.party.length<6)state.party.push(p.id)}if(n===15){state=fresh();migrate();let jobList=['戦士','戦士','僧侶','魔術師','盗賊','狩人'];for(let i=0;i<6;i++){let job=jobList[i],base=values({race:'人間',gender:i===3?'女性':'男性',alloc:[0,0,0,0,0,0]}),stats=base.map((v,k)=>Math.min(v+10,Math.max(v,jobs.find(j=>j.n===job).r[k])));let spent=stats.reduce((n,v,k)=>n+v-base[k],0);stats[3]+=Math.min(10-(stats[3]-base[3]),Math.max(0,6-spent));let q=normalizeHero({id:state.next++,name:'Lv1検証'+(i+1),race:'人間',gender:i===3?'女性':'男性',align:'善',job,lv:1,stats,maxHp:Math.max(1,jobs.find(j=>j.n===job).hp+Math.floor((stats[3]-8)/2)),hp:Math.max(1,jobs.find(j=>j.n===job).hp+Math.floor((stats[3]-8)/2)),xp:0,gold:100,inventory:[],equipment:{},demo:true});learnMagic(q,true);restoreMagic(q);state.roster.push(q);state.party.push(q.id);shopAction(state,q,'buy',job==='魔術師'?'staff':job==='狩人'?'bow':job==='僧侶'?'mace':job==='盗賊'?'dagger':'sword');shopAction(state,q,'equip',0);shopAction(state,q,'buy',job==='魔術師'?'robe':'leather');shopAction(state,q,'equip',0);shopAction(state,q,'buy','potion')}}if(n===16||n===17)document.querySelector('main').style.maxWidth=n===16?'390px':'844px';if(n===18)document.querySelector('main').style.maxWidth='900px';if(n===19){R.fallbackImages=!R.fallbackImages;doorTexture=null;mazeTexture=null;document.body.classList.toggle('fallback-art',R.fallbackImages);if(!R.fallbackImages){loadDoorTexture();loadMazeTexture()}}save();diagnosticsUI('検証状態を適用しました。')}
const townBeforeDiagnostics=town;
town=function(){migrate();townBeforeDiagnostics();if(sandboxMode){let b=document.createElement('button');b.textContent='検証状態を設定する';b.onclick=()=>diagnosticsUI();app.appendChild(b)}let b=document.createElement('button');b.textContent='セーブのバックアップ・復元';b.onclick=backupUI;app.appendChild(b)};
function backupUI(message=''){show('backup','<section class="panel">'+title('セーブのバックアップ・復元')+'<p>下の文字列をコピーして保存してください。復元すると現在の'+(sandboxMode?'検証':'通常')+'データを置き換えます。</p><textarea id="saveText" rows="10" style="width:100%">'+esc(JSON.stringify({...state,saveMode:sandboxMode?'test':'normal'}))+'</textarea><button id="restoreBackup">この内容を復元する</button><p role="status">'+esc(message)+'</p></section>'+back());bindBack();$('restoreBackup').onclick=()=>{let value;try{value=JSON.parse($('saveText').value);validateBackup(value);validateRestoreMode(value)}catch(e){backupUI('復元できません：'+e.message);return}ask('現在のデータをこのバックアップで置き換えますか？',()=>{let previous=JSON.stringify(state);try{state=value;migrate();if(!save())throw Error('保存失敗');resumeAdventure()}catch(e){state=JSON.parse(previous);migrate();backupUI('復元に失敗しました。元のデータを維持しました。')}})}}
function validateBackup(s){if(!s||!Array.isArray(s.roster)||!Array.isArray(s.party)||s.party.length>6||!Number.isInteger(s.next)||!Number.isFinite(s.gold))throw Error('基本情報が不正です');let ids=new Set();for(let p of s.roster){if(!Number.isInteger(p.id)||ids.has(p.id)||!races[p.race]||!jobs.some(j=>j.n===p.job)||!Array.isArray(p.stats)||p.stats.length!==6||!p.stats.every(Number.isFinite)||!Number.isFinite(p.hp)||!Number.isFinite(p.maxHp)||!Number.isFinite(p.gold)||!Array.isArray(p.inventory))throw Error('冒険者情報が不正です');ids.add(p.id)}if(s.party.some(id=>!ids.has(id))||new Set(s.party).size!==s.party.length)throw Error('パーティーが不正です');if(s.battle&&(!Array.isArray(s.battle.groups)||s.battle.groups.length>4||!['commands','result'].includes(s.battle.phase)||s.battle.groups.some(g=>!Array.isArray(g.members)||g.members.length>9||g.members.some(e=>!Number.isFinite(e.hp)))))throw Error('戦闘データが不正です');return true}
const resumeBeforeFinal=resumeAdventure;
resumeAdventure=function(){state.autoRoute=null;resumeBeforeFinal()};
// Keep transient controls and image fetches outside the durable save.
let monsterAtlasReady=false;const monsterAtlas=new Image();monsterAtlas.onload=()=>{monsterAtlasReady=true;document.body.classList.add('monster-art-ready')};monsterAtlas.onerror=()=>{monsterAtlasReady=false;document.body.classList.remove('monster-art-ready')};monsterAtlas.src='./monsters.webp';
const eliteAtlas=new Image();eliteAtlas.onload=()=>document.body.classList.add('elite-art-ready');eliteAtlas.onerror=()=>document.body.classList.remove('elite-art-ready');eliteAtlas.src='./monsters-elite.webp';

const shopActionBeforeTreasury=shopAction;
shopAction=function(s,p,op,index){if(op==='pool'&&p&&heroStatus(p)==='正常'&&s.party.includes(p.id)){p.gold+=s.gold||0;s.gold=0}return shopActionBeforeTreasury(s,p,op,index)};
// More useful per-survivor experience without changing the existing level-up formula.
for(let e of enemies)if(!e.boss)e.xp*=4;
const showBeforeDiagnostics=show;
show=function(name,html){showBeforeDiagnostics(name,html);let control=$('testControl');if(sandboxMode){if(!control){control=document.createElement('button');control.id='testControl';document.querySelector('header')?.appendChild(control)}control.textContent='検証設定へ';control.onclick=()=>diagnosticsUI();control.hidden=false}else if(control)control.hidden=true};

const validateBeforeFinal=validateBackup;
validateBackup=function(s){validateBeforeFinal(s);if(s.floor!==undefined&&(!Number.isInteger(s.floor)||s.floor<1||s.floor>10))throw Error('階層が不正です');for(let p of s.roster){if(!Number.isInteger(p.lv)||p.lv<1||p.lv>999||p.maxHp<1||p.hp>p.maxHp||typeof p.name!=='string'||!p.equipment||typeof p.equipment!=='object')throw Error('冒険者の数値が不正です');for(let it of [...p.inventory,...Object.values(p.equipment).filter(Boolean)])if(!itemDef(it))throw Error('不明な所持品があります');for(let [school,uses] of Object.entries(p.magicUses||{}))if(!magicSchools.includes(school)||!Array.isArray(uses)||uses.length!==7||uses.some(v=>!Number.isInteger(v)||v<0||v>10))throw Error('魔法回数が不正です')}for(let [floor,d] of Object.entries(s.floors||{})){if(!maps[floor]||!Number.isInteger(d.x)||!Number.isInteger(d.y)||maps[floor][d.y]?.[d.x]===undefined||maps[floor][d.y][d.x]==='#'||!Array.isArray(d.seen))throw Error('探索データが不正です')}if(s.chest&&(!Number.isInteger(s.chest.kind)||s.chest.kind<0||s.chest.kind>3||!Number.isInteger(s.chest.trap)||s.chest.trap<0||s.chest.trap>9||!Number.isFinite(s.chest.gold)||!Array.isArray(s.chest.items)||s.chest.items.some(it=>!itemDef(it))))throw Error('宝箱データが不正です');if(s.battle&&(s.battle.groups.some(g=>g.members.some(e=>!enemies.some(m=>m.id===e.id)))||!Array.isArray(s.battle.log)||s.battle.phase==='result'&&(!s.battle.reward||!Number.isFinite(s.battle.reward.xp)||!Number.isFinite(s.battle.reward.gold))))throw Error('戦闘結果が不正です');return true};

const wipeBeforeFinal=wipeParty;
wipeParty=function(){state.pendingChest=null;state.autoRoute=null;wipeBeforeFinal()};
const menuBeforeRouteCancel=adventureMenu;
adventureMenu=function(){state.autoRoute=null;save();menuBeforeRouteCancel()};
for(let [job,s] of Object.entries(jobSkills))jobDescriptions[job][1]=s.description+(magicLearningRules[job]?' 魔法の習得時期は下記の職業別表に従います。':' 新しい魔法は習得しませんが、転職で継承した魔法は使えます。');
const changeBeforeLearning=changeJob;
changeJob=function(p,j){let old=JSON.parse(JSON.stringify(p.magicUses));let changed=changeBeforeLearning(p,j);if(changed){learnMagic(p,true);for(let school of magicSchools)for(let i=0;i<7;i++)if(!old[school][i]&&p.magicUses[school][i])p.magicRemaining[school][i]=p.magicUses[school][i];normalizeHero(p)}return changed};
const battleBeforeCompact=battleUI;
battleUI=function(){battleBeforeCompact();if(view!=='battle'||state.battle.phase!=='commands')return;for(let p of team().filter(able)){let update=()=>{let type=$('cmd-'+p.id).value,spell=spellDefinitions.find(s=>s.id===$('spell-'+p.id).value),item=itemDef(p.inventory[+$('item-'+p.id).value]);let friendly=type==='spell'?['ally','party'].includes(spell?.target):type==='item'?['heal','antidote','recovery'].includes(item?.use):false;for(let [field,visible] of [['target',type==='attack'||type==='skill'||type==='spell'&&['enemy','enemyGroup'].includes(spell?.target)||type==='item'&&!friendly],['spell',type==='spell'],['ally',friendly&&(type!=='spell'||spell?.target==='ally')],['item',type==='item'],['skill',type==='skill']])$(''+field+'-'+p.id).closest('label').hidden=!visible};$('cmd-'+p.id).onchange=update;$('spell-'+p.id).onchange=update;$('item-'+p.id).onchange=update;update()}let execute=document.createElement('button');execute.className='primary';execute.textContent='選択した行動を実行';execute.onclick=()=>$('resolveRound').click();app.querySelector('h3')?.before(execute)};


/* 1.41: independent save slots and backup provenance. */
function readSlot(mode){let raw=localStorage.getItem(mode==='test'?key+'-test':key);if(!raw)return fresh();let v=JSON.parse(raw);validateBackup(v);if(v.saveMode&&v.saveMode!==mode)throw Error('保存データの区分が一致しません。');return v}
let saveBlocked=false;
function reportStorageError(e){saveBlocked=true;$('error').textContent='保存データの確認が必要です。元の保存内容は変更しません。 '+e.message}
save=function(){if(saveBlocked)return false;try{state.saveMode=sandboxMode?'test':'normal';localStorage.setItem(sandboxMode?key+'-test':key,JSON.stringify(state));$('error').textContent='';return true}catch(e){reportStorageError(e);return false}};
enterTest=function(){if(sandboxMode||saveBlocked)return;let next;try{next=readSlot('test')}catch(e){$('error').textContent='検証データを読み込めません。元の内容は維持しています。';return}if(!save())return;try{localStorage.setItem(key+'-mode','test')}catch(e){reportStorageError(e);return}state=next;sandboxMode=true;migrate();if(!state.roster.length)addDemo(state);save();resumeAdventure()};
leaveTest=function(){if(!sandboxMode||saveBlocked)return;let next;try{next=readSlot('normal')}catch(e){$('error').textContent='通常セーブを読み込めません。';return}if(!save())return;try{localStorage.removeItem(key+'-mode')}catch(e){reportStorageError(e);return}state=next;sandboxMode=false;migrate();resumeAdventure()};
const validateBeforeIsolation=validateBackup;
validateBackup=function(s){validateBeforeIsolation(s);if(s.saveMode!==undefined&&!['normal','test'].includes(s.saveMode))throw Error('保存区分が不正です');if(s.next<=Math.max(0,...s.roster.map(p=>p.id)))throw Error('冒険者IDの採番が不正です');if(s.roster.some(p=>p.gold<0||!Number.isFinite(p.xp)||p.xp<0||p.hp<0||p.inventory.length+Object.values(p.equipment||{}).filter(Boolean).length>ITEM_LIMIT))throw Error('所持金・経験値・HP・所持数が不正です');return true};
function validateRestoreMode(s){let mode=sandboxMode?'test':'normal';if(s.saveMode&&s.saveMode!==mode)throw Error('通常・検証モード間の復元はできません');if(!sandboxMode&&s.roster.some(p=>p.demo))throw Error('テスト冒険者を含むバックアップは通常モードに復元できません');return true}
/* 1.42: temporary incapacitation, inherited magic, temple treatment. */
function partyDefeated(){return !team().some(p=>p.hp>0&&!['死亡','灰化','ロスト','石化'].includes(p.status)&&p.status!=='麻痺')}
function magicQuota(job,school,level,i){let unlock=magicLearningRules[job]?.[school]?.[i];return unlock===undefined||level<unlock?0:Math.min(MAX_MAGIC_USES,4+Math.floor((level-unlock)/2))}
function upgradeMagic221(p){if(p.quotaMigrated221)return;for(const school of magicSchools)for(let i=0;i<7;i++){const q=magicQuota(p.job,school,p.lv,i);if(!q)continue;const old=p.magicUses[school][i],remaining=p.magicRemaining[school][i],unlock=magicLearningRules[p.job][school][i],oldQuota=Math.min(MAX_MAGIC_USES,1+Math.floor((p.lv-unlock)/2));const next=p.transfers?Math.min(MAX_MAGIC_USES,old+Math.max(0,q-oldQuota)):Math.max(old,q);p.magicUses[school][i]=next;p.magicRemaining[school][i]=Math.min(next,remaining+next-old)}p.quotaMigrated221=true}
learnMagic=function(p,initial=false){let learned=[];for(let school of magicSchools)for(let i=0;i<7;i++){let q=magicQuota(p.job,school,p.lv,i);if(!q)continue;let increment=initial?0:Math.max(0,q-magicQuota(p.job,school,p.lv-1,i));if(initial){if(!p.magicUses[school][i])p.magicUses[school][i]=q}else p.magicUses[school][i]=Math.min(MAX_MAGIC_USES,p.magicUses[school][i]+increment);for(let s of spellDefinitions.filter(s=>s.school===school&&s.level===i+1))if(!p.spells.includes(s.id)){p.spells.push(s.id);learned.push(s.name)}}p.quotaMigrated221=true;return learned};
const migrateBeforeQuota=migrate;
migrate=function(){migrateBeforeQuota();for(let p of state.roster){upgradeMagic221(p);if(p.quotaMigrated145)continue;for(let school of magicSchools)for(let i=0;i<7;i++){if(p.magicUses[school][i]===0&&!p.transfers){let q=magicQuota(p.job,school,p.lv,i);if(q){p.magicUses[school][i]=q;p.magicRemaining[school][i]=q}}}p.quotaMigrated145=true}state.schemaVersion='1.45'};
const treatBeforeEffects=templeTreat;
templeTreat=function(s,id,payer,random){let p=s.roster.find(q=>q.id===id),r=treatBeforeEffects(s,id,payer,random);if(r.ok&&p&&p.hp>0&&p.status==='正常'){p.effects={};p.buffs={};p.summon=null}return r};
const tickBeforeStatus=tickEffects;
tickEffects=function(){let permanent=team().filter(p=>p.status==='麻痺'&&!p.effects?.paralysis);tickBeforeStatus();for(let p of permanent)if(p.hp>0)p.status='麻痺'};
const hurtBeforeStatus=hurt;
hurt=function(p,n){hurtBeforeStatus(p,n);if(p.hp<=0){p.effects={};p.buffs={};p.summon=null}};
/* 1.43: route interruption and floor consistency. */
const rescueBeforeSafe=rescueHere;
rescueHere=function(){let found=state.rescues.filter(r=>r.floor===(state.floor||1)&&r.x===dungeonState().x&&r.y===dungeonState().y);if(!found.length)return false;state.autoRoute=null;return rescueBeforeSafe()};
const resumeBeforeSafe=resumeAdventure;
resumeAdventure=function(){state.autoRoute=null;resumeBeforeSafe()};
const floorBeforeSafe=changeFloor;
changeFloor=function(f,gate=true){if(!Number.isInteger(f)||f<1||f>10||f===(state.floor||1))return false;state.autoRoute=null;return floorBeforeSafe(f,gate)};
/* 1.44: accurate interface and available commands. */
const townBeforeLabels=town;
town=function(){townBeforeLabels();let b=$('demoAdd');if(b&&!sandboxMode){b.disabled=false;b.textContent='独立した検証モードを開く'}let remove=$('demoRemove');if(remove&&!sandboxMode){remove.disabled=true;remove.textContent='検証モード内で削除'}};
const battleBeforeControls=battleUI;
battleUI=function(){battleBeforeControls();if(view!=='battle'||state.battle?.phase!=='commands')return;for(let p of team().filter(able)){let cmd=$('cmd-'+p.id);if(!cmd)continue;let item=cmd.querySelector('option[value="item"]');if(item)item.disabled=!p.inventory.some(it=>it.identified!==false&&itemDef(it)?.scenes?.includes('battle'));let skill=cmd.querySelector('option[value="skill"]');if(skill)skill.disabled=!skillAvailable(p).length}let execute=$('resolveRound');if(execute&&!team().some(able))execute.textContent='行動不能：次のターンへ'};
/* 1.45: safe initialization. */
function boot145(){loadDoorTexture();loadMazeTexture();try{sandboxMode=localStorage.getItem(key+'-mode')==='test';state=readSlot(sandboxMode?'test':'normal');migrate();if(sandboxMode&&!state.roster.length)addDemo(state);resumeAdventure()}catch(e){reportStorageError(e);show('storageError','<section class="panel"><h2>セーブデータを保護しました</h2><p>読み込みに失敗したため、自動保存を停止しました。ブラウザの保存内容は削除していません。</p><button id="retryBoot">再読み込み</button></section>');$('retryBoot').onclick=()=>location.reload()}}


/* Ver.1.47: action-by-action combat report, without changing damage or RNG. */
const reportEffects={hidden240:'隠密',sleep:'睡眠',poison:'毒',paralysis:'麻痺',stone:'石化',silence:'沈黙',blind:'暗闇',confuse:'混乱'};
const reportBuffs={ac:'防御強化',attack:'攻撃強化',haste:'素早さ強化',resist:'耐性強化',spell:'魔法強化',blood:'吸収効果',guard281:'防御の構え',charge281:'力をためる'};
function combatName(p,b){for(let i=0;i<b.groups.length;i++){let k=b.groups[i].members.indexOf(p);if(k>=0)return p.name+'（敵'+(i+1)+'組・'+(k+1)+'体目）'}return p.name}
function reportSnapshot(b){return [...team(),...b.groups.flatMap(g=>g.members)].map(p=>({p,name:combatName(p,b),hp:p.hp,status:p.status||'正常',effects:Object.keys(p.effects||{}),buffs:JSON.stringify(p.buffs||{}),summon:JSON.stringify(p.summon||null),inventory:p.inventory?JSON.stringify(p.inventory):null,ac:p.ac}))}
function reportChanges(before,b){let lines=[];for(let s of before){let p=s.p;if(p.hp!==s.hp)lines.push(s.name+'：HP '+s.hp+' → '+p.hp+'（'+(p.hp>s.hp?'回復 '+(p.hp-s.hp):'減少 '+(s.hp-p.hp))+'）');if(s.hp>0&&p.hp<=0)lines.push(s.name+(state.roster.includes(p)?'は倒れた。':'を撃破した。'));if((p.status||'正常')!==s.status)lines.push(s.name+'：'+s.status+' → '+(p.status||'正常'));for(let k of Object.keys(p.effects||{}))if(!s.effects.includes(k))lines.push(s.name+'：'+(reportEffects[k]||'状態異常')+'が付与された。');for(let k of s.effects)if(!p.effects?.[k])lines.push(s.name+'：'+(reportEffects[k]||'状態異常')+'が解除された。');let old=JSON.parse(s.buffs),now=p.buffs||{};for(let k of Object.keys(now))if(JSON.stringify(old[k])!==JSON.stringify(now[k]))lines.push(s.name+'：'+(reportBuffs[k]||'補助効果')+'（'+now[k].turns+'ターン）');for(let k of Object.keys(old))if(!now[k])lines.push(s.name+'：'+(reportBuffs[k]||'補助効果')+'が終了。');if(s.summon!==JSON.stringify(p.summon||null))lines.push(s.name+'：'+(p.summon?p.summon.name+'（残り'+p.summon.turns+'ターン）':'召喚効果終了'));if(s.ac!==p.ac)lines.push(s.name+'：AC '+s.ac+' → '+p.ac);if(s.inventory!==null&&s.inventory!==JSON.stringify(p.inventory))lines.push(s.name+'：所持品が変化した。')}return lines}
function reportAction(b,actor,action,fn,side='ally'){let before=reportSnapshot(b),old=b.log.slice(),result=fn(),overlap=Math.min(old.length,b.log.length);while(overlap>0&&!old.slice(-overlap).every((v,i)=>v===b.log[i]))overlap--;let messages=b.log.slice(overlap);let changes=reportChanges(before,b);b.actionReport??=[];b.actionReport.push({actor,action,side,lines:[...messages,...changes,...(result===false?['実行できなかった。']:!messages.length&&!changes.length?['変化なし。']:[])]});return result}
function actionTitle(p,c){if(c.type==='spell')return '魔法：'+(spellDefinitions.find(s=>s.id===c.spell)?.name||'未選択');if(c.type==='skill')return '特殊技能：'+(skillAvailable(p).find(s=>s.id===c.skill)?.name||'未選択');if(c.type==='item')return '道具：'+(itemDef(p.inventory[c.item])?.name||'未選択');return {attack:'攻撃',defend:'防御',flee:'逃走'}[c.type]||'待機'}
function reportHTML(b){if(!b?.actionReport?.length)return '';return '<section class="turn-report" aria-label="戦闘行動結果"><h3>第'+(b.reportRound||1)+'ターンの行動結果</h3><div class="turn-report-list" role="log" aria-live="polite">'+b.actionReport.map((r,i)=>'<article class="turn-action '+(r.side==='enemy'?'enemy-action':r.side==='system'?'system-action':'ally-action')+'"><header><span class="turn-number">'+(i+1)+'</span><strong>'+esc(r.actor)+'</strong><span>'+esc(r.action)+'</span></header><div>'+r.lines.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div></article>').join('')+'</div></section>'}
const reportBattleUI=battleUI;
battleUI=function(){reportBattleUI();if(view!=='battle'||!state.battle?.actionReport?.length)return;let log=app.querySelector('.battle-log');if(log)log.outerHTML=reportHTML(state.battle)};
const reportVictoryUI=battleResultUI;
battleResultUI=function(){reportVictoryUI();let button=$('battleContinue');if(button&&state.battle?.actionReport?.length)button.insertAdjacentHTML('beforebegin',reportHTML(state.battle))};


/* Ver.1.48: compact desktop exploration and preferred trap specialist. */
function preferredChestHero(members=team().filter(able),savedId=null){let candidates=members.filter(able);if(savedId!==null){let chosen=candidates.find(p=>p.id===+savedId);if(chosen)return chosen}return candidates.slice().sort((a,b)=>trapSkill(b)-trapSkill(a)||(trapProfiles229[b.job]?.bonus||0)-(trapProfiles229[a.job]?.bonus||0))[0]||null}
const compactChestUI=chestUI;
chestUI=function(){compactChestUI();if(view!=='chest'||!state.chest)return;let select=$('chestHero');if(!select)return;let c=state.chest,p=preferredChestHero(team(),c.selectedHero??null);if(p)select.value=String(p.id);let hint=document.createElement('small');hint.className='chest-specialist-hint muted';function refreshHint(){let q=hero(select.value);hint.textContent=q?((q.job==='盗賊'?'罠発見・解除の専門職':trapProfiles229[q.job]?'罠発見・解除技能あり':'一般職（職業補正なし）')+' ／ 発見成功率 '+Math.round(trapSkill(q)*100)+'% ／ 正しい罠を選択した場合の解除成功率 '+Math.round(trapSkill(q)*100)+'%'+(!c.investigated?' ／ 同じ冒険者が発見と解除の両方に成功する確率（罠あり） '+trapCombined233(q)+'%':'')):'行動できる冒険者がいません。'}refreshHint();select.after(hint);select.onchange=()=>{c.selectedHero=+select.value;refreshHint();save()}};
const compactShow=show;
show=function(name,html){compactShow(name,html);document.body.classList.toggle('explore-layout',name==='explore')};
const compactExploreUI=exploreUI;
exploreUI=function(message=''){compactExploreUI(message);if(view!=='explore')return;let panel=app.querySelector('.panel'),canvas=$('mazeCanvas');if(!panel||!canvas)return;let titleNode=panel.querySelector('h2'),locationNode=panel.querySelector('p.gold'),directions=panel.querySelector('.maze-directions'),notice=panel.querySelector('.maze-message'),controls=panel.querySelector('.maze-controls'),map=panel.querySelector('details'),party=app.querySelector('.party-status'),returnButton=$('returnTown'),menu=$('adventureMenu');if(!titleNode||!locationNode||!directions||!notice||!controls||!map||!party||!returnButton||!menu)return;
 let shell=document.createElement('div');shell.className='explore-shell';let left=document.createElement('section');left.className='explore-vision';let right=document.createElement('section');right.className='explore-side';let action=document.createElement('div');action.className='explore-actions';let teamBlock=document.createElement('section');teamBlock.className='explore-team';let caption=document.createElement('h3');caption.textContent='パーティー';let mapCaption=document.createElement('p');mapCaption.className='explore-legend muted';mapCaption.textContent='金：入口　橙：扉　紫：下り階段';
 let info=document.createElement('p');info.className='explore-key muted';info.textContent='古びた鍵：'+(dungeonState().key?'所持':'未取得')+' ／ 自動保存';
 left.append(canvas,directions,notice,controls);right.append(map,mapCaption,info);teamBlock.append(caption,party);action.append(returnButton,menu);let descend=$('descendFloor');if(descend)action.append(descend);else if(tile(dungeonState().x,dungeonState().y)==='T'&&state.floor===10){let altar=document.createElement('small');altar.textContent='深淵の玉座：最終ボス討伐後は王城へ報告';action.append(altar)}right.append(teamBlock,action);shell.append(left,right);
 titleNode.classList.add('explore-title');locationNode.classList.add('explore-location');panel.replaceChildren(titleNode,locationNode,shell);panel.classList.add('explore-panel');for(let node of Array.from(app.children))if(node!==panel)node.remove();
};


/* Ver.1.49 — shared classic dungeon-crawler layout. Keep original controls and handlers. */
function classicNode(tag,cls,content){let n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n}
function status277(p){const label=condition(p);return '<span class="party-condition277 '+(label==='正常'?'condition-ok277':'condition-alert277')+'">'+label+'</span>'}
function classicPartyTable(members=team()){
 return '<table class="classic-party"><thead><tr><th scope="col">隊列</th><th scope="col">冒険者</th><th scope="col">職業</th><th scope="col">Lv</th><th scope="col">HP</th><th scope="col">AC</th><th scope="col">状態</th></tr></thead><tbody>'+members.map((p,i)=>'<tr><td>'+(i<3?'前衛':'後衛')+'</td><th scope="row">'+esc(p.name)+'</th><td>'+esc(p.job)+'</td><td>'+p.lv+'</td><td class="classic-hp '+(p.hp<=p.maxHp*.25?'hp-low':'')+'">'+p.hp+'/'+p.maxHp+'</td><td>'+armorClass(p)+'</td><td>'+status277(p)+'</td></tr>').join('')+'</tbody></table>';
}
function classicHeroHTML(p,i){
 return '<div class="classic-hero-name"><strong>'+esc(p.name)+'</strong><small>'+(i<3?'前衛':'後衛')+' ／ '+esc(p.job)+' Lv.'+p.lv+'</small></div><div class="classic-hero-health"><strong class="'+(p.hp<=p.maxHp*.25?'hp-low':'')+'">HP '+p.hp+'/'+p.maxHp+'</strong><small>AC '+armorClass(p)+' ／ '+condition(p)+'</small></div>';
}
const classicPreviousShow=show;
show=function(name,html){classicPreviousShow(name,html);document.body.classList.toggle('classic-layout',name==='explore'||name==='battle');document.body.classList.toggle('classic-battle-layout',name==='battle')};
const classicPreviousExplore=exploreUI;
exploreUI=function(message=''){
 classicPreviousExplore(message);if(view!=='explore')return;
 let panel=app.querySelector('.explore-panel'),left=panel?.querySelector('.explore-vision'),right=panel?.querySelector('.explore-side'),shell=panel?.querySelector('.explore-shell');
 if(!panel||!left||!right||!shell)return;
 let directions=left.querySelector('.maze-directions'),controls=left.querySelector('.maze-controls'),notice=left.querySelector('.maze-message'),party=right.querySelector('.explore-team'),actions=right.querySelector('.explore-actions'),map=right.querySelector('details');
 if(!directions||!controls||!notice||!party||!actions||!map)return;
 panel.classList.add('classic-panel','classic-explore-panel');shell.classList.add('classic-top');
 let tableBlock=classicNode('section','classic-party-block');tableBlock.setAttribute('aria-label','パーティー情報');tableBlock.innerHTML=classicPartyTable();
 let summary=classicNode('div','classic-message');summary.append(notice,directions);
 right.append(controls,actions);party.remove();panel.append(summary,tableBlock);
 let mapSummary=map.querySelector('summary');if(mapSummary)mapSummary.textContent='オートマップ（'+dungeonState().seen.length+'マス）';
 if(typeof matchMedia==='function'&&matchMedia('(min-width:900px)').matches)map.open=true;
};
const classicPreviousBattle=battleUI;
battleUI=function(){
 classicPreviousBattle();if(view!=='battle'||!state.battle||state.battle.phase!=='commands')return;
 let panel=app.querySelector('.panel'),scene=panel?.querySelector('.battle-view'),log=panel?.querySelector('.turn-report')||panel?.querySelector('.battle-log'),titleNode=panel?.querySelector('h2'),execute=$('resolveRound');
 if(!panel||!scene||!log||!titleNode||!execute)return;
 let rows=team().map((p,i)=>({p,i,row:$('cmd-'+p.id)?.closest('.command-row')||null}));
 let top=classicNode('div','classic-top classic-battle-top'),left=classicNode('section','classic-battle-scene'),right=classicNode('section','classic-combat-log'),logTitle=classicNode('h3','classic-log-title','戦闘経過');
 left.append(scene);if(!log.classList.contains('turn-report'))right.append(logTitle);right.append(log);top.append(left,right);
 let commands=classicNode('section','classic-commands');commands.setAttribute('aria-label','各冒険者の行動');
 let columns=classicNode('div','classic-command-head');columns.innerHTML='<span>冒険者・隊列</span><span>HP・AC・状態</span><span>行動・対象</span>';commands.append(columns);
 let list=classicNode('div','classic-command-list');
 for(let {p,i,row} of rows){
  let line=classicNode('div','classic-command-line');let status=classicNode('div','classic-hero-status');status.innerHTML=classicHeroHTML(p,i);
  let fields=classicNode('div','classic-command-fields');
  if(row){row.querySelectorAll('label').forEach(label=>fields.append(label));}
  else fields.append(classicNode('span','muted','行動不能'));
  line.append(status,fields);list.append(line);
 }
 commands.append(list);let bottom=classicNode('div','classic-battle-footer');execute.textContent=team().some(able)?'戦闘開始 ／ ターン実行':'次のターンへ';bottom.append(execute);
 panel.classList.add('classic-panel','classic-battle-panel');panel.replaceChildren(titleNode,top,commands,bottom);
};


/* Ver.1.50: clearly reveal treasure after opening; preserve reward and identification rules. */
function chestContentsHTML(c){if(!c?.opened)return '';let obtained=Array.isArray(c.receivedLoot)?c.receivedLoot:[];return '<section class="chest-contents" aria-label="宝箱の中身"><h3>宝箱の中身</h3><p class="chest-gold"><strong>'+c.gold+' G</strong> <small>'+(c.goldPaid?'生存者に分配済み':'未分配')+'</small></p><p class="chest-count">残りのアイテム：'+c.items.length+'個</p>'+(c.items.length?'<ul>'+c.items.map(it=>'<li>'+esc(itemName(it))+(it.identified===false?' <small>（鑑定が必要）</small>':'')+'</li>').join('')+'</ul>':'<p>残っているアイテムはありません。</p>')+(obtained.length?'<h4>受け取り済み</h4><ul>'+obtained.map(it=>'<li>'+esc(it.name)+' → '+esc(it.hero)+'</li>').join('')+'</ul>':'')+'</section>'}
const lootBeforeReceipt=takeLoot;
takeLoot=function(id,index=0){let c=state.chest,p=hero(id),it=c?.items?.[index],name=it?itemName(it):null;if(!lootBeforeReceipt(id,index))return false;c.receivedLoot??=[];c.receivedLoot.push({name,hero:p.name});save();return true};
const chestBeforeReveal=chestUI;
chestUI=function(){chestBeforeReveal();if(view!=='chest'||!state.chest?.opened)return;let panel=app.querySelector('.panel'),art=panel?.querySelector('.chest-art'),heading=panel?.querySelector('h2');if(!panel||!heading)return;let c=state.chest;heading.textContent=chestKinds[c.kind].name+'を開けた！';heading.insertAdjacentHTML('afterend',chestContentsHTML(c));if(art)art.hidden=true;let selector=$('chestHero')?.closest('label');if(selector)selector.hidden=true;let label=Array.from(panel.querySelectorAll('h3')).find(n=>n.textContent==='戦利品');if(label)label.textContent='戦利品の受け取り';for(let [i,it] of c.items.entries()){let select=$('lootHero-'+i);if(!select)continue;let eligible=team().filter(p=>able(p)&&itemCount(p)<ITEM_LIMIT);for(let option of Array.from(select.options))option.disabled=!eligible.some(p=>p.id===+option.value);if(eligible.length)select.value=String(eligible[0].id);let btn=panel.querySelector('[data-loot="'+i+'"]');if(btn)btn.disabled=!eligible.length}let exit=$('abandonChest');if(exit&&!c.items.length)exit.onclick=()=>{state.chest=null;save();exploreUI()}};


/* Ver.1.53: original procedural BGM, no external assets or requests. */
const musicTracks={
 town:{name:'城下町',bpm:94,voice:'triangle',roots:[48,55,45,53],melody:[[60,64,67,null,69,67,64,null],[62,67,71,null,69,67,62,null],[60,64,69,null,72,69,64,null],[65,69,67,64,62,null,60,null]]},
 castle:{name:'王城',bpm:78,voice:'triangle',roots:[48,53,55,48],melody:[[67,null,72,null,76,74,72,null],[69,null,72,null,77,76,72,null],[71,null,74,null,79,77,74,null],[76,74,72,null,67,null,72,null]]},
 training:{name:'訓練場',bpm:110,voice:'triangle',roots:[50,53,48,57],melody:[[62,65,69,65,62,null,69,null],[65,69,72,69,65,null,72,null],[64,67,72,67,64,null,67,null],[64,69,73,69,64,62,61,null]]},
 tavern:{name:'酒場',bpm:116,voice:'triangle',roots:[55,48,50,55],melody:[[67,71,74,71,67,69,71,null],[72,76,74,72,67,64,67,null],[69,74,76,74,69,66,69,null],[71,69,67,62,67,null,67,null]]},
 inn:{name:'宿屋・馬小屋',bpm:60,voice:'sine',roots:[48,45,53,55],melody:[[72,null,67,null,64,null,67,null],[69,null,64,null,60,null,64,null],[65,null,69,null,72,null,69,null],[67,null,62,null,64,null,60,null]]},
 temple:{name:'寺院',bpm:58,voice:'sine',roots:[45,53,48,55],melody:[[69,null,null,72,null,76,null,null],[77,null,76,null,72,null,69,null],[67,null,72,null,76,null,79,null],[74,null,71,null,67,null,69,null]]},
 shop:{name:'商店',bpm:100,voice:'triangle',roots:[48,53,50,55],melody:[[64,67,72,67,64,null,67,null],[65,69,72,69,65,null,69,null],[62,65,69,65,62,65,69,null],[67,71,74,71,67,64,60,null]]},
 entrance:{name:'迷宮入口',bpm:64,voice:'sine',roots:[45,41,43,40],melody:[[57,null,60,null,64,null,null,null],[65,null,60,null,57,null,null,null],[55,null,62,null,58,null,null,null],[56,null,59,null,64,null,57,null]]},
 dungeon1:{name:'忘れられた地下牢',bpm:66,voice:'triangle',roots:[38,34,36,33],melody:[[50,null,53,null,57,null,53,null],[46,null,null,53,50,null,null,null],[48,null,55,null,51,null,null,null],[49,null,52,null,57,null,50,null]]},
 dungeon2:{name:'呪われた地下墓地',bpm:56,voice:'sine',roots:[40,41,36,35],melody:[[64,null,null,65,null,null,59,null],[60,null,65,null,68,null,null,null],[60,null,null,63,null,67,null,null],[59,null,62,null,65,null,64,null]]},
 dungeon3:{name:'古代魔術の神殿',bpm:76,voice:'triangle',roots:[45,48,42,40],melody:[[69,72,null,76,null,74,72,null],[67,null,72,76,null,79,76,null],[66,69,null,73,null,76,73,null],[68,null,71,76,null,71,69,null]]},
 battle:{name:'通常戦闘',bpm:142,voice:'triangle',roots:[45,41,43,40],melody:[[69,69,72,76,74,72,69,67],[65,69,72,77,76,72,69,65],[67,70,74,79,77,74,70,67],[68,71,76,80,76,71,68,69]]},
 boss:{name:'ボス戦',bpm:156,voice:'sawtooth',roots:[38,39,34,33],melody:[[62,62,65,68,69,68,65,62],[63,67,70,75,73,70,67,63],[58,62,65,70,68,65,62,58],[61,64,67,73,72,67,64,62]]},
 victory:{name:'勝利',bpm:120,voice:'triangle',roots:[48,53,55,48],melody:[[60,64,67,72,null,76,74,72],[65,69,72,77,null,76,72,69],[67,71,74,79,null,77,74,71],[72,76,79,84,null,null,72,null]]},
 chest:{name:'宝箱・罠',bpm:70,voice:'sine',roots:[45,46,43,40],melody:[[69,null,72,null,71,null,67,null],[70,null,73,null,69,null,null,null],[67,null,70,null,74,null,70,null],[68,null,71,null,76,null,69,null]]},
 loot:{name:'宝箱開封',bpm:102,voice:'triangle',roots:[48,45,53,55],melody:[[72,76,79,null,84,null,79,null],[69,72,76,null,81,null,76,null],[65,69,72,null,77,null,72,null],[67,71,74,null,79,null,72,null]]},
 puzzle:{name:'謎解き',bpm:62,voice:'sine',roots:[42,45,40,43],melody:[[66,null,69,null,73,null,71,null],[69,null,72,null,76,null,74,null],[64,null,67,null,71,null,69,null],[67,null,70,null,74,null,66,null]]}
};
const musicSettingsKey=key+'-music';
let musicPrefs={enabled:false,volume:35};
try{let v=JSON.parse(localStorage.getItem(musicSettingsKey)||'null');if(v&&typeof v.enabled==='boolean'&&Number.isFinite(v.volume))musicPrefs={enabled:v.enabled,volume:Math.max(0,Math.min(100,v.volume))}}catch(e){}
let musicContext=null,musicMaster=null,musicTimer=null,musicScene=null,musicStep=0,musicNext=0,musicVoices=new Set(),musicEpoch=0;
function musicSceneFor(name){
 if(name==='battle')return state.battle?.groups?.some(g=>g.members.some(e=>e.boss))?'boss':'battle';
 if(name==='result')return 'victory';
 if(name==='chest')return state.chest?.opened?'loot':'chest';
 if(['explore','menu','inventory'].includes(name))return 'dungeon'+(state.floor||1);
 if(name==='dungeon')return 'entrance';
 if(['training','creation','transfer','detail'].includes(name))return 'training';
 if(['inn','stable','rest'].includes(name))return 'inn';
 if(['town','castle','temple','tavern','shop','puzzle'].includes(name))return name;
 if(name==='storageError')return null;
 return 'town';
}
function musicSave(){try{localStorage.setItem(musicSettingsKey,JSON.stringify(musicPrefs))}catch(e){}}
function musicUpdateControls(){let button=$('musicToggle'),volume=$('musicVolume'),label=$('musicTrack');if(button){button.textContent=musicPrefs.enabled?'♫ 音楽：入':'♫ 音楽：切';button.setAttribute('aria-pressed',String(musicPrefs.enabled))}if(volume)volume.value=String(musicPrefs.volume);if(label)label.textContent=musicPrefs.enabled?(musicTracks[musicScene]?.name||'待機中'):'消音中'}
function musicStop(){musicEpoch++;if(musicTimer!==null){clearInterval(musicTimer);musicTimer=null}for(let v of musicVoices){try{v.stop()}catch(e){}}musicVoices.clear()}
function musicNote(midi,time,length,level,type){if(midi==null||!musicContext||!musicMaster)return;let o=musicContext.createOscillator(),g=musicContext.createGain();o.type=type;o.frequency.value=440*Math.pow(2,(midi-69)/12);g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(level,time+.018);g.gain.exponentialRampToValueAtTime(.0001,time+Math.max(.04,length));o.connect(g);g.connect(musicMaster);musicVoices.add(o);o.onended=()=>{musicVoices.delete(o);o.disconnect();g.disconnect()};o.start(time);o.stop(time+length+.03)}
function musicSchedule(){let t=musicTracks[musicScene];if(!t||!musicContext||musicContext.state!=='running'||!musicPrefs.enabled||document.hidden)return;let now=musicContext.currentTime,beat=60/t.bpm/2;if(musicNext<now-.1)musicNext=now+.03;let count=0;while(musicNext<now+.18&&count++<16){let bar=Math.floor(musicStep/8)%t.roots.length,i=musicStep%8,root=t.roots[bar];musicNote(t.melody[bar][i],musicNext,beat*.9,t.voice==='sawtooth'?.022:.065,t.voice);if(i===0||i===4){musicNote(root,musicNext,beat*3.6,.055,'sine');musicNote(root+7,musicNext,beat*3.2,.025,'triangle')}if(['battle','boss','training'].includes(musicScene)&&i%2===0)musicNote(root-12,musicNext,beat*.65,.045,'triangle');musicStep=(musicStep+1)%(t.roots.length*8);musicNext+=beat}}
function musicStart(){if(!musicPrefs.enabled||!musicScene||!musicContext||musicContext.state!=='running'||document.hidden||musicTimer!==null)return;musicStep=0;musicNext=musicContext.currentTime+.04;musicSchedule();musicTimer=setInterval(musicSchedule,80)}
async function musicUnlock(){if(!musicPrefs.enabled)return;try{if(!musicContext){let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('unsupported');musicContext=new Audio();musicMaster=musicContext.createGain();musicMaster.gain.value=musicPrefs.volume/100*.32;musicMaster.connect(musicContext.destination)}await musicContext.resume();if(musicPrefs.enabled)musicStart()}catch(e){musicPrefs.enabled=false;musicStop();musicSave();musicUpdateControls()}}
function musicSwitch(next){if(next===musicScene)return;musicStop();musicScene=next;musicUpdateControls();musicStart()}
const musicShowBefore=show;
show=function(name,html){musicShowBefore(name,html);musicSwitch(musicSceneFor(name))};
function installMusic(){let header=document.querySelector('main>header');if(!header)return;let box=document.createElement('div');box.className='music-controls';box.innerHTML='<button type="button" id="musicToggle" aria-pressed="false">♫ 音楽：切</button><label for="musicVolume">音量<input id="musicVolume" type="range" min="0" max="100" step="5" value="35"></label><small id="musicTrack" aria-live="polite">消音中</small>';header.append(box);$('musicToggle').onclick=()=>{musicPrefs.enabled=!musicPrefs.enabled;musicSave();musicUpdateControls();if(musicPrefs.enabled)musicUnlock();else musicStop()};$('musicVolume').oninput=()=>{musicPrefs.volume=Number($('musicVolume').value);if(musicMaster&&musicContext)musicMaster.gain.setTargetAtTime(musicPrefs.volume/100*.32,musicContext.currentTime,.03);musicSave()};document.addEventListener('pointerdown',()=>{if(musicPrefs.enabled&&(!musicContext||musicContext.state!=='running'))musicUnlock()},{passive:true});document.addEventListener('keydown',()=>{if(musicPrefs.enabled&&(!musicContext||musicContext.state!=='running'))musicUnlock()});document.addEventListener('visibilitychange',()=>{if(document.hidden)musicStop();else musicStart()});musicUpdateControls()}


/* Ver.1.54–1.57 — layered original scores and sound effects. */
const instruments157={
 strings:{h:[1,.48,.24,.13,.06],a:.09,r:.15,d:7,f:2200},
 harp:{h:[1,.48,.18,.08],a:.008,r:.35,dec:.16,f:4200},
 flute:{h:[1,.11,.04,.02],a:.05,r:.13,f:3500},
 organ:{h:[1,.35,.32,.12,.1],a:.04,r:.22,f:2900},
 horn:{h:[1,.62,.35,.17,.07],a:.045,r:.13,f:1500},
 choir:{h:[1,.35,.24,.11],a:.16,r:.25,d:10,f:1250},
 bell:{h:[1,.15,.48,.13,.27],a:.004,r:.5,dec:.22,f:5800},
 bass:{h:[1,.24,.1],a:.025,r:.12,f:650},
 timpani:{h:[1,.3,.17],a:.006,r:.25,dec:.1,f:380}
};
const arrangements157={
 town:['flute','harp','strings'],castle:['horn','organ','strings'],training:['horn','harp','strings'],tavern:['flute','harp','bass'],inn:['harp','flute','strings'],temple:['organ','choir','bell'],shop:['harp','flute','strings'],entrance:['flute','choir','strings'],dungeon1:['strings','harp','choir'],dungeon2:['choir','bell','strings'],dungeon3:['organ','flute','choir'],battle:['horn','strings','timpani'],boss:['horn','choir','timpani'],victory:['horn','bell','strings'],chest:['harp','strings','bell'],loot:['bell','harp','strings'],puzzle:['flute','harp','choir'],defeat:['choir','strings','bell']
};
musicTracks.defeat={name:'敗北・鎮魂',bpm:62,voice:'sine',roots:[45,41,38,40],melody:[[69,null,64,null,60,null,null,null],[65,null,60,null,57,null,null,null],[62,null,65,null,69,null,65,null],[64,null,59,null,57,null,null,null]]};
const scores157={};
function expand157(t,id){let slow=['inn','temple','entrance','dungeon1','dungeon2','chest','puzzle','defeat'].includes(id),minor=['training','entrance','dungeon1','dungeon2','dungeon3','battle','boss','chest','puzzle','defeat'].includes(id),bars=Math.max(16,Math.ceil((75*t.bpm/240)/4)*4);return Array.from({length:bars},(_,b)=>{let section=Math.floor(b/4)%4,k=b%4,root=t.roots[k],shift=section===1?[0,2,0,-2][k]:section===2?[5,0,3,0][k]:section===3?[0,-2,2,0][k]:0,melody=t.melody[k].map((n,i)=>n===null?(section===2&&i===3&&!slow?root+12+(minor?3:4):null):section===3&&i===7||slow&&section===1&&i%4===2?null:Math.max(45,Math.min(88,n+shift)));if(b===bars-1){melody[6]=t.roots[0]+12;melody[7]=null}return {root,melody,third:minor?3:4}})}
for(let [id,t] of Object.entries(musicTracks))scores157[id]=expand157(t,id);
let sePrefs={sfxEnabled:true,sfxVolume:50};try{let v=JSON.parse(localStorage.getItem(musicSettingsKey)||'null');if(v){sePrefs.sfxEnabled=v.sfxEnabled!==false;sePrefs.sfxVolume=Number.isFinite(v.sfxVolume)?Math.max(0,Math.min(100,v.sfxVolume)):50}}catch(e){}
let mix157=null,wet157=null,se157=null,unlock157=null,defeat157=false,waves157=new Map(),retired157=new Set(),seVoices157=new Set(),seNext157=0;
musicSave=function(){try{localStorage.setItem(musicSettingsKey,JSON.stringify({...musicPrefs,...sePrefs}))}catch(e){}};
function gain157(n,v,t=.06){if(n&&musicContext)n.gain.setTargetAtTime(v,musicContext.currentTime,t)}
function graph157(){let c=musicContext;mix157=c.createGain();mix157.gain.value=.65;let comp=c.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=3;mix157.connect(comp);comp.connect(c.destination);wet157=c.createConvolver();let len=Math.floor(c.sampleRate*1.7),buf=c.createBuffer(2,len,c.sampleRate);for(let ch=0;ch<2;ch++){let data=buf.getChannelData(ch),seed=431+919*ch;for(let i=0;i<len;i++){seed=(seed*1664525+1013904223)>>>0;data[i]=(seed/2147483648-1)*Math.pow(1-i/len,3)*.35}}wet157.buffer=buf;let wg=c.createGain();wg.gain.value=.2;wet157.connect(wg);wg.connect(mix157);se157=c.createGain();se157.gain.value=sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.45:0;se157.connect(mix157);se157.connect(wet157)}
function wave157(type){if(waves157.has(type))return waves157.get(type);let p=instruments157[type],real=new Float32Array(p.h.length+1),imag=new Float32Array(p.h.length+1);p.h.forEach((v,i)=>imag[i+1]=v);let w=musicContext.createPeriodicWave(real,imag);waves157.set(type,w);return w}
function note157(n,time,length,level,type,bus=musicMaster,voices=musicVoices){if(n===null||!Number.isFinite(n)||!musicContext||!bus)return;let c=musicContext,p=instruments157[type],f=c.createBiquadFilter(),g=c.createGain();f.type='lowpass';f.frequency.value=p.f;f.Q.value=.2;f.connect(g);g.connect(bus);let at=time+Math.min(p.a,length*.4),end=time+length,peak=Math.max(.0002,level);g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(peak,at);if(p.dec)g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak*.12),Math.min(end,at+p.dec));g.gain.exponentialRampToValueAtTime(.0001,end+p.r);let ds=p.d?[-p.d,p.d]:[0],done=0;for(let d of ds){let o=c.createOscillator();o.setPeriodicWave(wave157(type));o.frequency.value=440*2**((n-69)/12);o.detune.value=d;o.connect(f);voices.add(o);o.onended=()=>{voices.delete(o);o.disconnect();if(++done===ds.length){f.disconnect();g.disconnect()}};o.start(time);o.stop(end+p.r+.02)}}
musicSchedule=function(){let t=musicTracks[musicScene],score=scores157[musicScene];if(!t||!score||!musicContext||musicContext.state!=='running'||!musicPrefs.enabled||document.hidden||!musicMaster)return;let now=musicContext.currentTime,beat=30/t.bpm;if(musicNext<now-.1)musicNext=now+.035;let count=0,ins=arrangements157[musicScene];while(musicNext<now+.20&&count++<16){let bar=score[Math.floor(musicStep/8)%score.length],i=musicStep%8,r=bar.root,at=musicNext;note157(bar.melody[i],at,beat*.86,.10,ins[0]);if(i===0){note157(r,at,beat*7.5,.065,'bass');for(let n of [r+12,r+12+bar.third,r+19])note157(n,at,beat*7.2,.022,ins[2]==='timpani'?'strings':ins[2])}if(i%2===0)note157(r+12+[0,bar.third,7,bar.third][i/2],at,beat*.8,.045,ins[1]);if(['battle','boss','training'].includes(musicScene)&&i%2===0)note157(r-12,at,beat*.7,.075,'timpani');if(musicScene==='boss'&&i===4)note157(r+19,at,beat*3,.035,'choir');musicStep=(musicStep+1)%(score.length*8);musicNext+=beat}};
musicStop=function(immediate=false){if(musicTimer!==null){clearInterval(musicTimer);musicTimer=null}let bus=musicMaster,voices=musicVoices;musicMaster=null;musicVoices=new Set();if(!bus)return;let retired={bus,voices,timer:null};let finish=()=>{for(let o of voices){try{o.stop()}catch(e){}}voices.clear();try{bus.disconnect()}catch(e){}retired157.delete(retired)};if(immediate){finish();return}retired157.add(retired);gain157(bus,0,.055);retired.timer=setTimeout(finish,320)};
function stop157(){musicStop(true);for(let r of retired157){clearTimeout(r.timer);for(let o of r.voices){try{o.stop()}catch(e){}}r.voices.clear();try{r.bus.disconnect()}catch(e){}}retired157.clear();for(let o of seVoices157){try{o.stop()}catch(e){}}seVoices157.clear();seNext157=0;gain157(se157,0,.01)}
musicStart=function(){if(!musicPrefs.enabled||!musicScene||!musicContext||musicContext.state!=='running'||document.hidden||musicTimer!==null||!mix157)return;musicMaster=musicContext.createGain();musicMaster.gain.value=0;musicMaster.connect(mix157);musicMaster.connect(wet157);gain157(musicMaster,musicPrefs.volume/100*.58,.1);musicStep=0;musicNext=musicContext.currentTime+.04;musicSchedule();musicTimer=setInterval(musicSchedule,80)};
musicUnlock=async function(){if(!musicPrefs.enabled&&!sePrefs.sfxEnabled)return false;if(unlock157)return unlock157;let attempt=(async()=>{try{if(!musicContext){let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;musicContext=new Audio();graph157()}await musicContext.resume();gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.45:0);musicStart();return musicContext.state==='running'}catch(e){return false}})();unlock157=attempt;try{return await attempt}finally{unlock157=null}};
musicSwitch=function(next){if(next===musicScene)return;musicStop();musicScene=next;musicUpdateControls();musicStart()};
const effects157={attack:[[48,0,.12,'horn'],[36,.04,.10,'timpani']],miss:[[76,0,.07,'flute'],[69,.06,.07,'flute']],spell:[[72,0,.18,'bell'],[79,.09,.23,'harp'],[84,.18,.3,'bell']],heal:[[60,0,.16,'harp'],[64,.10,.16,'harp'],[72,.2,.32,'bell']],kill:[[55,0,.14,'horn'],[48,.13,.23,'timpani']],door:[[38,0,.17,'bass'],[45,.14,.12,'timpani']],chest:[[60,0,.12,'harp'],[67,.09,.15,'bell'],[76,.19,.3,'bell']],trap:[[42,0,.20,'timpani'],[49,.05,.18,'horn']],disarm:[[67,0,.10,'harp'],[72,.1,.18,'bell']],level:[[60,0,.13,'horn'],[64,.11,.13,'horn'],[67,.22,.13,'horn'],[72,.33,.35,'bell']]};
function effect157(id){if(!sePrefs.sfxEnabled||!se157||!musicContext||musicContext.state!=='running'||document.hidden||!effects157[id])return false;let now=musicContext.currentTime;if(seVoices157.size>36)return false;let start=Math.max(now+.008,seNext157);if(start>now+.75)return false;seNext157=start+.09;for(let [n,d,len,ins] of effects157[id])note157(n,start+d,len,.15,ins,se157,seVoices157);return true}
const report157=reportAction;reportAction=function(b,actor,action,fn,side='ally'){let r=report157(b,actor,action,fn,side),lines=b.actionReport?.[b.actionReport.length-1]?.lines||[];if(lines.some(t=>t.includes('を撃破した')))effect157('kill');else if(lines.some(t=>t.includes('回復 ')||t.includes('回復した')))effect157('heal');else if(action.startsWith('魔法'))effect157('spell');else if(lines.some(t=>t.includes('攻撃を外した')))effect157('miss');else if(lines.some(t=>t.includes('ダメージ')||t.includes('減少 ')))effect157('attack');return r};
const door157=mazeAction;mazeAction=function(d,act){let [dx,dy]=directions[d.dir],sign=act==='backward'?-1:1,e=edgeDoor(d.x,d.y,d.x+dx*sign,d.y+dy*sign),before=d.steps,r=door157(d,act);if(e&&d.steps>before)effect157('door');return r};
const trap157=triggerTrap;triggerTrap=function(p){let c=state.chest,will=c&&!c.triggered&&!c.disarmed&&c.trap!==0,r=trap157(p);if(will&&c.triggered)effect157('trap');return r};
const disarm157=disarmChest;disarmChest=function(p,g){let r=disarm157(p,g);if(r)effect157('disarm');return r};
const open157=openChest;openChest=function(p){let r=open157(p);if(r)effect157('chest');return r};
const grow157=growHero;growHero=function(p,random){let r=grow157(p,random);if(r.level>r.old)effect157('level');return r};
const wipe157=wipeParty;wipeParty=function(){defeat157=true;try{return wipe157()}finally{defeat157=false}};
const scene157=musicSceneFor;musicSceneFor=function(name){return defeat157&&name==='town'?'defeat':scene157(name)};
const controls157=musicUpdateControls;musicUpdateControls=function(){controls157();let b=$('sfxToggle'),v=$('sfxVolume');if(b){b.textContent=sePrefs.sfxEnabled?'効果音：入':'効果音：切';b.setAttribute('aria-pressed',String(sePrefs.sfxEnabled))}if(v)v.value=String(sePrefs.sfxVolume)};
installMusic=function(){let header=document.querySelector('main>header');if(!header)return;let box=document.createElement('div');box.className='music-controls';box.innerHTML='<button type="button" id="musicToggle" aria-pressed="false">♫ 音楽：切</button><label for="musicVolume">音楽の音量<input id="musicVolume" type="range" min="0" max="100" step="5" value="35"></label><button type="button" id="sfxToggle" aria-pressed="true">効果音：入</button><label for="sfxVolume">効果音の音量<input id="sfxVolume" type="range" min="0" max="100" step="5" value="50"></label><small id="musicTrack" aria-live="polite">消音中</small>';header.append(box);
 $('musicToggle').onclick=()=>{musicPrefs.enabled=!musicPrefs.enabled;musicSave();musicUpdateControls();if(musicPrefs.enabled)musicUnlock();else musicStop()};
 $('musicVolume').oninput=()=>{musicPrefs.volume=Number($('musicVolume').value);gain157(musicMaster,musicPrefs.volume/100*.58);musicSave()};
 $('sfxToggle').onclick=()=>{sePrefs.sfxEnabled=!sePrefs.sfxEnabled;musicSave();musicUpdateControls();gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.45:0);if(sePrefs.sfxEnabled)musicUnlock();else{for(let o of seVoices157){try{o.stop()}catch(e){}}seVoices157.clear();seNext157=0}};
 $('sfxVolume').oninput=()=>{sePrefs.sfxVolume=Number($('sfxVolume').value);gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.45:0);musicSave()};
 let unlock=(e)=>{if(e?.target?.closest?.('.music-controls'))return;if((musicPrefs.enabled||sePrefs.sfxEnabled)&&(!musicContext||musicContext.state!=='running'))musicUnlock()};document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop157();else{gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.45:0);musicStart()}});musicUpdateControls()};


/* Ver.1.58 — audio recovery, user-gesture startup, visible diagnostics. */
let audioError158='',simple158=false,audioAttempt158=null;
function audioStatus158(message){audioError158=message||'';let n=$('musicTrack');if(n){n.textContent=audioError158||(!musicPrefs.enabled?'音楽停止中':musicPrefs.volume===0?'音楽の音量0%':musicContext?.state==='running'&&musicTimer!==null?'再生中：'+(musicTracks[musicScene]?.name||'音楽'):'再生ボタンを押してください');n.title=n.textContent}}
const control158=musicUpdateControls;
musicUpdateControls=function(){control158();let n=$('musicToggle');if(n)n.textContent=musicPrefs.enabled&&musicTimer!==null?'♫ 音楽停止':'♫ 音楽再生';audioStatus158(audioError158)};
function simpleGraph158(){let c=musicContext;mix157=c.createGain();mix157.gain.value=.85;mix157.connect(c.destination);wet157=c.createGain();wet157.gain.value=0;wet157.connect(mix157);se157=c.createGain();se157.gain.value=sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.5:0;se157.connect(mix157);simple158=true;waves157.clear()}
const richNote158=note157;
note157=function(n,time,length,level,type,bus=musicMaster,voices=musicVoices){if(n==null||!Number.isFinite(n)||!bus||!musicContext)return;if(!simple158){try{return richNote158(n,time,length,level,type,bus,voices)}catch(e){simple158=true}}let c=musicContext,o=c.createOscillator(),g=c.createGain();o.type=['bass','choir','flute'].includes(type)?'sine':'triangle';o.frequency.value=440*2**((n-69)/12);g.gain.setValueAtTime(.0001,time);g.gain.linearRampToValueAtTime(level,time+.015);g.gain.exponentialRampToValueAtTime(.0001,time+Math.max(.04,length));o.connect(g);g.connect(bus);voices.add(o);o.onended=()=>{voices.delete(o);o.disconnect();g.disconnect()};o.start(time);o.stop(time+length+.04)};
const schedule158=musicSchedule;
musicSchedule=function(){try{schedule158()}catch(e){musicStop(true);audioStatus158('再生エラー：音楽再生を押してください')}};
musicStart=function(){if(!musicPrefs.enabled||!musicScene||!musicContext||musicContext.state!=='running'||document.hidden||musicTimer!==null||!mix157)return false;try{musicMaster=musicContext.createGain();musicMaster.gain.value=musicPrefs.volume/100*.8;musicMaster.connect(mix157);if(wet157)musicMaster.connect(wet157);musicStep=0;musicNext=musicContext.currentTime+.04;musicTimer=setInterval(musicSchedule,80);musicSchedule();if(musicTimer===null)return false;audioStatus158('');musicUpdateControls();return true}catch(e){musicStop(true);audioStatus158('再生エラー：'+(e.message||'音声初期化失敗'));return false}};
musicUnlock=async function(){if(!musicPrefs.enabled&&!sePrefs.sfxEnabled)return false;if(audioAttempt158)return audioAttempt158;let attempt=(async()=>{try{let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){audioStatus158('このブラウザは音声再生に非対応');return false}if(!musicContext||musicContext.state==='closed'){musicContext=new Audio();waves157.clear();try{graph157();simple158=false}catch(e){simpleGraph158()}musicContext.onstatechange=()=>{if(musicContext.state==='running'){musicStart();audioStatus158('')}else if(musicContext.state==='suspended'||musicContext.state==='interrupted'){musicStop(true);audioStatus158('音声停止中：音楽再生を押してください')}}}else if(!mix157){try{graph157()}catch(e){simpleGraph158()}}await musicContext.resume();if(musicContext.state!=='running'){audioStatus158('音声許可待ち：音楽再生を押してください');return false}gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.5:0);if(musicPrefs.enabled)musicStart();audioStatus158('');musicUpdateControls();return true}catch(e){audioStatus158('音声エラー：'+(e.message||'再生できません'));return false}})();audioAttempt158=attempt;try{return await attempt}finally{audioAttempt158=null}};
const switch158=musicSwitch;musicSwitch=function(next){switch158(next);musicUpdateControls()};
const install158=installMusic;
installMusic=function(){install158();let btn=$('musicToggle'),volume=$('musicVolume');if(!btn||!volume)return;btn.onclick=()=>{if(musicPrefs.enabled&&musicTimer!==null&&musicContext?.state==='running'){musicPrefs.enabled=false;musicStop(true);musicSave();audioStatus158('');musicUpdateControls();return}musicPrefs.enabled=true;if(musicPrefs.volume===0)musicPrefs.volume=35;musicSave();audioStatus158('音声を準備中…');musicUpdateControls();musicUnlock()};volume.oninput=()=>{musicPrefs.volume=Number(volume.value);gain157(musicMaster,musicPrefs.volume/100*.8);musicSave();audioStatus158('')};let test=document.createElement('button');test.type='button';test.id='musicTest';test.textContent='試聴';test.title='音声出力を確認';btn.after(test);test.onclick=async()=>{let was=sePrefs.sfxEnabled;sePrefs.sfxEnabled=true;let ok=await musicUnlock();sePrefs.sfxEnabled=was;if(!ok)return;let c=musicContext,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=440;g.gain.setValueAtTime(.0001,c.currentTime);g.gain.linearRampToValueAtTime(.18,c.currentTime+.03);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.45);o.connect(g);g.connect(c.destination);o.onended=()=>{o.disconnect();g.disconnect()};o.start();o.stop(c.currentTime+.48);gain157(se157,was?sePrefs.sfxVolume/100*.5:0);audioStatus158('試聴音を再生しました')};document.addEventListener('visibilitychange',()=>{if(!document.hidden&&musicPrefs.enabled){if(musicContext?.state==='running')musicStart();else audioStatus158('音楽再生を押してください')}});musicUpdateControls()};


/* Ver.1.59: resume must be attempted from the explicit click, never await a stale resume indefinitely. */
let audioGeneration159=0, audioPending159=false, audioTimeout159=null;
function clearAudioWait159(){if(audioTimeout159!==null){clearTimeout(audioTimeout159);audioTimeout159=null}audioPending159=false}
function audioFailure159(g,msg){if(g!==audioGeneration159)return false;clearAudioWait159();audioStatus158(msg);musicUpdateControls();return false}
function audioSuccess159(g,c){if(g!==audioGeneration159||c!==musicContext)return false;if(c.state!=='running')return false;clearAudioWait159();gain157(se157,sePrefs.sfxEnabled?sePrefs.sfxVolume/100*.5:0);if(musicPrefs.enabled&&musicTimer===null)musicStart();if(musicPrefs.enabled&&musicTimer===null&&!document.hidden&&musicScene){audioStatus158('音源の再生に失敗しました。もう一度お試しください');musicUpdateControls();return false}audioStatus158('');musicUpdateControls();return true}
function ensureAudio159(){let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('音声API非対応');if(!musicContext||musicContext.state==='closed'){musicContext=new Audio();waves157.clear();try{graph157();simple158=false}catch(e){simpleGraph158()}}else if(!mix157){try{graph157()}catch(e){simpleGraph158()}}return musicContext}
musicUnlock=function(force=false){
 if(!musicPrefs.enabled&&!sePrefs.sfxEnabled)return Promise.resolve(false);
 if(audioPending159&&!force)return Promise.resolve(false);
 let g=++audioGeneration159;clearAudioWait159();let c;
 try{c=ensureAudio159()}catch(e){return Promise.resolve(audioFailure159(g,'音声初期化エラー：'+e.message))}
 if(c.state==='running')return Promise.resolve(audioSuccess159(g,c));
 audioPending159=true;
 return new Promise(resolve=>{
 let settled=false;let finish=v=>{if(settled)return;settled=true;resolve(v)};
 audioTimeout159=setTimeout(()=>{if(g===audioGeneration159){if(c.state==='running'){finish(audioSuccess159(g,c));return}audioFailure159(g,'音声許可が得られません。音楽再生を再度押すか、Chromeで開いてください（'+c.state+'）')}finish(false)},2500);
 c.onstatechange=()=>{if(g!==audioGeneration159||c!==musicContext)return;if(c.state==='running'){finish(audioSuccess159(g,c))}else if(!audioPending159){musicStop(true);audioStatus158('音声が停止しました。音楽再生を押してください');musicUpdateControls()}};
 try{let resume=c.resume();Promise.resolve(resume).then(()=>{if(g!==audioGeneration159){finish(false);return}if(c.state==='running')finish(audioSuccess159(g,c));else{audioFailure159(g,'音声停止中（'+c.state+'）。再生を押してください');finish(false)}},e=>{audioFailure159(g,'音声許可エラー：'+(e?.message||'再生不可'));finish(false)})}catch(e){audioFailure159(g,'音声エラー：'+e.message);finish(false)}
 })
};
const install159=installMusic;
installMusic=function(){install159();let btn=$('musicToggle'),test=$('musicTest');if(!btn)return;
 btn.onclick=()=>{if(musicPrefs.enabled&&musicTimer!==null&&musicContext?.state==='running'){audioGeneration159++;clearAudioWait159();musicPrefs.enabled=false;musicStop(true);musicSave();audioStatus158('');musicUpdateControls();return}musicPrefs.enabled=true;if(musicPrefs.volume===0)musicPrefs.volume=35;musicSave();audioStatus158('音声を準備中…');musicUpdateControls();musicUnlock(true)};
 if(test)test.onclick=async()=>{let was=sePrefs.sfxEnabled;sePrefs.sfxEnabled=true;let ok=await musicUnlock(true);sePrefs.sfxEnabled=was;if(!ok)return;try{let c=musicContext,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=440;g.gain.setValueAtTime(.0001,c.currentTime);g.gain.linearRampToValueAtTime(.18,c.currentTime+.03);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.45);o.connect(g);g.connect(c.destination);o.onended=()=>{o.disconnect();g.disconnect()};o.start();o.stop(c.currentTime+.48);audioStatus158('試聴音を再生しました')}catch(e){audioStatus158('試聴エラー：'+e.message)}finally{gain157(se157,was?sePrefs.sfxVolume/100*.5:0)}};
 // Prevent automatic pointerdown from starting a stale resume before the explicit audio button click.
 document.addEventListener('visibilitychange',()=>{if(document.hidden){audioGeneration159++;clearAudioWait159()}else if(musicPrefs.enabled&&musicContext?.state==='running'){musicStart();musicUpdateControls()}});
};


/* Ver.1.60: remove defeated groups from the visual overlay only; command indices remain unchanged. */
function visibleEnemyGroups160(groups){return groups.filter(g=>g.members.some(enemyAlive))}
const battleArt160=battleUI;
battleUI=function(){battleArt160();if(view!=='battle'||state.battle?.phase!=='commands')return;let overlay=app.querySelector('.enemy-groups');if(!overlay)return;let groups=visibleEnemyGroups160(state.battle.groups);overlay.dataset.count=String(groups.length);overlay.innerHTML=groups.map(g=>{let live=g.members.filter(enemyAlive);return '<div>'+sprite(live[0])+'<strong>'+esc(g.name)+' ×'+live.length+'</strong><small>'+live.map(e=>esc(e.effects?.sleep?'睡眠':e.status||'正常')).join('・')+'</small></div>'}).join('')};


/* Ver.1.62 — integrity checks and backward-compatible recovery. */
const migrate162=migrate;
migrate=function(){migrate162();for(let f=1;f<=10;f++)if(state.defeated?.['boss'+f]&&state.story){state.story['boss'+f]=true;if(f===3)state.story.relic=true}if(state.pendingChest&&!state.battle)delete state.pendingChest;for(let p of state.roster){if(p.hp<=0&&!['死亡','灰化','ロスト'].includes(p.status)){p.hp=0;p.status='死亡';p.effects={};p.buffs={};p.summon=null}}};
// Disable misleading empty action selectors while preserving existing command IDs.
const battle162=battleUI;
battleUI=function(){battle162();if(view!=='battle'||state.battle?.phase!=='commands')return;for(let p of team().filter(able)){let cmd=$('cmd-'+p.id),sp=$('spell-'+p.id),it=$('item-'+p.id);if(!cmd)continue;let magic=cmd.querySelector('option[value="spell"]'),item=cmd.querySelector('option[value="item"]');if(magic)magic.disabled=!sp||!Array.from(sp.options).some(o=>!o.disabled);if(item)item.disabled=!it||!Array.from(it.options).some(o=>!o.disabled)}};


/* Ver.1.63–1.75 integrated expansion. Data IDs are stable and old floors are retained. */
const deep175=[
[4,'地底の大洞窟','岩窟の番人','洞窟蜘蛛','水晶の精霊','水晶巨獣','雷'],
[5,'亡者の城塞','亡者の騎士','怨念の兵士','骨の術師','黒鉄の亡王','光'],
[6,'灼熱の溶岩迷宮','炎の獣','溶岩の石像','火炎術師','灼熱の魔神','氷'],
[7,'永遠の氷結宮殿','氷の獣','霜の騎士','氷結術師','白銀の女王','火'],
[8,'魔族の地下都市','魔族の兵士','魔界の獣','暗黒術師','魔界の公爵','光'],
[9,'混沌の異界','異界の影','混沌の獣','虚無の術師','混沌の化身','光'],
[10,'深淵の玉座','深淵の騎士','終末の獣','深淵の賢者','深淵の王','光']
];
const special175={},rarity175=['','コモン','アンコモン','レア','エピック','レジェンダリー'];
function buildMap175(f){let m=Array.from({length:20},()=>Array(20).fill('#'));let ys=[1,5,9,13,17],xs=[1,5,9,13,17];for(let y of ys)for(let x=1;x<=17;x++)m[y][x]='.';for(let x of xs)for(let y=1;y<=17;y++)m[y][x]='.';for(let k=0;k<4;k++){let cx=3+4*((k+f)%4),cy=3+4*k;for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)m[y][x]='.'}m[1][1]='E';m[17][17]='T';m[5][17]='K';m[1][3]='D';m[13][7]='D';m[9][11]='S';special175[f]={'5,5':f%2?'rotate':'dark','9,5':f%2?'warp':'silence','13,13':f%2?'dark':'rotate'};return m}
for(let [f,name,guard,beast,mage,boss,weak] of deep175){floorNames[f]=name;maps[f]=buildMap175(f);bossIds[f]='deepBoss'+f;let tier=f-3;let defs=[[guard,7,1.15,1.0,2],[beast,8,1.0,1.12,3],[mage,11,.82,1.0,2],[boss,15,4.4,1.35,1]];for(let i=0;i<4;i++){let [n,s,hp,power,max]=defs[i];let isBoss=i===3;enemies.push({id:isBoss?bossIds[f]:'deep'+f+'_'+i,name:n,floor:f,hp:Math.round((42+tier*21)*hp),power:Math.round((12+tier*2.5)*power),ac:Math.max(-5,5-tier-(isBoss?2:0)),speed:10+tier+(i===1?3:0),xp:isBoss?[5200,6500,8000,9800,12000,15000,20000][f-4]:260+tier*160,gold:isBoss?[2800,3400,4200,5100,6200,7600,10000][f-4]:120+tier*65,sprite:s,max,weight:isBoss?0:2,boss:isBoss,pattern:['heavy','breath','drain'][f%3],magic:i===2?'single':undefined,undead:f===5,resist:{[weak]:1.4,sleep:isBoss?.25:1,paralysis:isBoss?.2:1},defense:Math.min(2,tier)})}}
const gear175=[];
for(let f=4;f<=10;f++){let tier=f-3,element=['雷','光','火','氷','闇','無','光'][tier-1],names=['水晶','黒鉄','灼熱','氷晶','魔界','混沌','深淵'];let prefix=names[tier-1],rare=Math.min(5,2+Math.floor(tier/2));gear175.push({id:'deepSword'+f,name:prefix+'の剣',type:'武器',slot:'weapon',power:17+tier*4,range:1,hit:tier*2,attacks:1,element,price:900+tier*800,jobs:'戦士 侍 君主 暗黒騎士 忍者',stock:0,rarity:rare,floor:f},{id:'deepArmor'+f,name:prefix+'の鎧',type:'防具',slot:'armor',power:6+tier,price:800+tier*700,jobs:'戦士 僧侶 侍 君主 暗黒騎士',stock:0,rarity:rare,floor:f},{id:'deepBow'+f,name:prefix+'の弓',type:'武器',slot:'weapon',power:13+tier*3,range:3,hit:tier*2,attacks:1,element,price:800+tier*700,jobs:'狩人 盗賊 戦士 忍者 吟遊詩人',stock:0,rarity:rare,floor:f},{id:'deepStaff'+f,name:prefix+'の杖',type:'武器',slot:'weapon',power:7+tier*2,range:2,hit:tier,attacks:1,element,price:700+tier*600,jobs:'魔術師 僧侶 司教 召喚士 錬金術師 吟遊詩人',stock:0,rarity:rare,floor:f},{id:'deepRing'+f,name:prefix+'の指輪',type:'装飾品',slot:'accessory',power:2+Math.floor(tier/2),price:500+tier*500,jobs:'*',stock:0,rarity:rare,floor:f})}
for(let d of gear175){d.hit??=0;d.attacks??=1;d.range??=1;d.element??='無';d.acBonus=d.slot==='weapon'?0:-d.power;shopItems.push(d)}
const migrate175=migrate;
migrate=function(){migrate175();state.codex??={monsters:{},items:{}};state.codex.monsters??={};state.codex.items??={};state.story.unlocked=Math.max(state.story.unlocked,...Object.keys(state.story.reports).filter(k=>state.story.reports[k]).map(k=>Math.min(10,+k+1)),1);for(let p of state.roster){p.records175??={battles:0,kills:0,deaths:0,mastery:{}};p.records175.mastery??={};for(let it of [...p.inventory,...Object.values(p.equipment||{})].filter(Boolean))if(it.identified!==false&&itemDef(it))state.codex.items[it.id]=true}};
// Separate catalog and progress are persisted only in the current save slot.
const fixed175=fixedAt;
fixedAt=function(d,f=state.floor||1){if(f>=4&&d.x===13&&d.y===9)return {id:'guardian'+f,enemies:['deep'+f+'_0'],respawn:'entry'};return fixed175(d,f)};
function drawRarity175(f){let x=R.random()*100,weights=[55,25,14,5,1];for(let i=0;i<weights.length;i++){if(x<weights[i])return i+1;x-=weights[i]}return 5}
function loot175(f){let eligible=shopItems.filter(d=>d.floor?d.floor<=f:(!['cursedSword'].includes(d.id)||f>=1));let r=drawRarity175(f),pool=eligible.filter(d=>(d.rarity||1)===r);while(!pool.length&&r>1){r--;pool=eligible.filter(d=>(d.rarity||1)===r)}let d=pool[dice(pool.length)]||itemDef('potion');return {id:d.id,identified:false,cursed:false}}
const chest175=createChest;
createChest=function(force){let c=chest175(force),f=state.floor||1;let count=1+dice(Math.min(3,1+c.kind));if(f>=4)count=Math.max(2,count);c.items=Array.from({length:count},()=>loot175(f));c.gold=Math.round(c.gold*(1+Math.max(0,f-3)*.25));return c};
const name175=itemName;
itemName=function(it){let n=name175(it),d=itemDef(it);return it?.identified!==false&&d&&(d.rarity||1)>1?n+'［'+rarity175[d.rarity]+'］':n};
const finish175=finishBattle;
finishBattle=function(){let b=state.battle;if(b&&!b.rewarded){migrate();for(let g of b.groups)state.codex.monsters[g.id]=(state.codex.monsters[g.id]||0)+g.members.filter(e=>!enemyAlive(e)).length;for(let p of team()){let r=p.records175;r.battles++;r.mastery[p.job]=(r.mastery[p.job]||0)+1;if(p.hp<=0)r.deaths++}}return finish175()};
const report175=reportAction;
reportAction=function(b,actor,action,fn,side='ally'){let r=report175(b,actor,action,fn,side);if(side==='ally'){let p=team().find(q=>q.name===actor);if(p?.records175)p.records175.kills+=(b.actionReport.at(-1)?.lines||[]).filter(x=>x.includes('を撃破した')).length}return r};
function title175(p){let r=p.records175||{};return r.kills>=100?'深淵の討伐者':r.battles>=50?'熟練の冒険者':p.lv>=20?'歴戦の勇士':'駆け出しの冒険者'}
function codex175(){migrate();let monsters=enemies.filter(e=>state.codex.monsters[e.id]),items=shopItems.filter(d=>state.codex.items[d.id]);show('codex','<section class="panel">'+title('冒険の記録・図鑑')+'<p>モンスター '+monsters.length+'/'+enemies.length+' ／ アイテム '+items.length+'/'+shopItems.length+'</p><details open><summary>討伐したモンスター</summary>'+monsters.map(e=>'<p>'+esc(e.name)+' ／ 地下'+e.floor+'階 ／ 討伐 '+state.codex.monsters[e.id]+'体</p>').join('')+'</details><details><summary>発見済みアイテム</summary>'+items.map(d=>'<p>'+itemButton246({id:d.id,identified:true})+' ／ '+rarity175[d.rarity||1]+'</p>').join('')+'</details><details open><summary>冒険者の記録</summary>'+state.roster.map(p=>'<p>'+esc(p.name)+' ／ '+title175(p)+' ／ 戦闘 '+p.records175.battles+' ／ 撃破 '+p.records175.kills+' ／ 戦闘不能 '+p.records175.deaths+' ／ 現職熟練 '+(p.records175.mastery[p.job]||0)+'</p>').join('')+'</details><button id="codexBack">戻る</button></section>');$('codexBack').onclick=dungeonState().active?adventureMenu:town}
const town175=town;town=function(){town175();let b=document.createElement('button');b.textContent='冒険の記録・図鑑';b.onclick=codex175;app.appendChild(b)};
const menu175=adventureMenu;adventureMenu=function(){menu175();let b=document.createElement('button');b.textContent='冒険の記録・図鑑';b.onclick=codex175;app.appendChild(b)};
const reward175=f=>[0,300,900,2000][f]||f*1200;
function reportQuest175(f){let s=state.story;if(!s['boss'+f]||s.reports[f])return false;s.reports[f]=true;s.accepted=true;s.unlocked=Math.max(s.unlocked,Math.min(10,f+1));state.gold+=reward175(f);if(f===10)s.completed=true;save();return true}
castle=function(){migrate();let s=state.story,fs=Array.from({length:10},(_,i)=>i+1),r=fs.find(f=>s['boss'+f]&&!s.reports[f]),goal=s.completed?'深淵の王を討伐した。王国に真の平穏が戻った。':r?'地下'+r+'階の討伐を報告する':!s.accepted?'国王の調査依頼を受ける':'地下'+s.unlocked+'階・'+floorNames[s.unlocked]+'の守護者を討つ'+(s.unlocked===2?'（碑文を調べる）':''),story=s.completed?'長い戦いの末、深淵の封印は解かれ、冒険者たちは王国の英雄となった。':s.reports[3]?'古竜の護符がさらに深い迷宮への道を開いた。王国を救う最後の戦いが始まる。':'地下から広がる呪いを調査し、各階の守護者を討ってほしい。';show('castle','<section class="panel">'+title('王城・謁見の間')+'<p class="royal-quest">'+story+'</p><h3>現在の目的</h3><p>'+goal+'</p><p>解放済み：地下1〜'+s.unlocked+'階</p>'+(!s.accepted?'<button id="acceptQuest">依頼を受ける</button>':'')+(r?'<button id="reportQuest">討伐報告・報酬を受け取る</button>':'')+'<details open><summary>討伐記録</summary>'+fs.map(f=>'<p>'+(s.reports[f]?'✓':'○')+' 地下'+f+'階・'+esc(enemies.find(e=>e.id===bossIds[f]).name)+'（'+reward175(f)+'G）</p>').join('')+'</details><button id="castleDungeon">迷宮へ向かう</button></section>'+back());bindBack();$('castleDungeon').onclick=dungeonEntry;if($('acceptQuest'))$('acceptQuest').onclick=()=>{s.accepted=true;save();castle()};if($('reportQuest'))$('reportQuest').onclick=()=>{reportQuest175(r);castle()}};
const step175=afterMove;
afterMove=function(d,before){if(d.steps!==before&&state.floor>=4){let effect=special175[state.floor]?.[cellKey(d.x,d.y)];if(effect==='rotate'){d.dir=(d.dir+1+dice(3))%4;R.message='回転床が作動した。'}else if(effect==='warp'){d.x=5;d.y=9;markSeen(d);R.message='転移床が作動した。'}else if(effect==='dark')R.message='暗闇に包まれた。';else if(effect==='silence')R.message='魔法を封じる領域に入った。'}return step175(d,before)};
const cast175=castSpell;castSpell=function(p,id,c={},scene='battle'){let d=dungeonState();if(special175[state.floor]?.[cellKey(d.x,d.y)]==='silence'){eventLog('魔法禁止区域のため魔法を使用できない。');return false}return cast175(p,id,c,scene)};
const draw175=drawMaze;drawMaze=function(d){draw175(d);if(special175[state.floor]?.[cellKey(d.x,d.y)]==='dark'){let cv=$('mazeCanvas'),ctx=cv?.getContext?.('2d');if(ctx){ctx.fillStyle='rgba(0,0,0,.62)';ctx.fillRect(0,0,cv.width,cv.height)}}};
for(let [f,name] of deep175){let id='dungeon'+f,t=musicTracks['dungeon'+(1+(f%3))];musicTracks[id]={...t,name,bpm:Math.max(55,t.bpm+f-5)};arrangements157[id]=arrangements157['dungeon'+(1+(f%3))].slice();scores157[id]=expand157(musicTracks[id],id)}
// Command memory does not persist dangerous item indices or stale spell/target options.
let speed175='normal',remember175=true;
try{let pref=JSON.parse(localStorage.getItem(key+'-battle-options')||'null');if(pref){speed175=['normal','fast','instant'].includes(pref.speed)?pref.speed:'normal';remember175=pref.remember!==false}}catch(e){}
function saveOptions175(){try{localStorage.setItem(key+'-battle-options',JSON.stringify({speed:speed175,remember:remember175}))}catch(e){}}
const resolve175=resolveRound;
resolveRound=function(commands){let b=state.battle;if(b&&b.phase==='commands'){state.lastCommands175=Object.fromEntries(Object.entries(commands).map(([id,c])=>[id,{type:c.type==='item'?'attack':c.type,group:c.group,spell:c.spell,skill:c.skill,ally:c.ally}]))}return resolve175(commands)};
function replay175(b){let log=app.querySelector('.turn-report-list'),scene=app.querySelector('.battle-view');if(!log||!b?.actionReport?.length||speed175==='instant')return;let cards=Array.from(log.children),delay=speed175==='fast'?80:210;cards.forEach(n=>n.style.opacity='.45');cards.forEach((n,i)=>setTimeout(()=>{if(!n.isConnected)return;n.style.opacity='1';let r=b.actionReport[i];if(scene&&r?.side==='ally'&&r.lines.some(t=>t.includes('ダメージ')||t.includes('減少 '))){scene.classList.remove('impact175');void scene.offsetWidth;scene.classList.add('impact175');let match=r.lines.join(' ').match(/(\d+)ダメージ|減少 (\d+)/);if(match){let label=document.createElement('span');label.className='damage175';label.textContent=match[1]||match[2];scene.appendChild(label);setTimeout(()=>label.remove(),500)}}},i*delay))}
const ui175=battleUI;
battleUI=function(){ui175();if(view!=='battle'||state.battle?.phase!=='commands')return;let b=state.battle;if(remember175)for(let p of team().filter(able)){let c=state.lastCommands175?.[p.id],cmd=$('cmd-'+p.id);if(!c||!cmd)continue;for(let [field,value] of [['cmd',c.type],['target',c.group],['spell',c.spell],['skill',c.skill],['ally',c.ally]]){if(field==='target'&&b.round===1)continue;let n=$(field+'-'+p.id);if(n&&Array.from(n.options).some(o=>o.value===String(value)&&!o.disabled))n.value=String(value)}cmd.onchange?.()}let footer=app.querySelector('.classic-battle-footer');if(footer){let settings=document.createElement('div');settings.className='battle-options175';settings.innerHTML='<label>演出速度<select id="battleSpeed175"><option value="normal">通常</option><option value="fast">高速</option><option value="instant">即時</option></select></label><label><input id="battleRemember175" type="checkbox">前回コマンド</label>';footer.prepend(settings);$('battleSpeed175').value=speed175;$('battleRemember175').checked=remember175;$('battleSpeed175').onchange=()=>{speed175=$('battleSpeed175').value;saveOptions175()};$('battleRemember175').onchange=()=>{remember175=$('battleRemember175').checked;saveOptions175()}}replay175(b)};



/* Ver.1.81–1.84: deterministic winding mazes, optional secret shortcuts, room encounters.
   Keep important event coordinates; migrate old positions to nearest valid tiles. */
const rooms180={},edges184={},oneWay184={},features184={};
function rng184(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function edgeKey184(x,y,a,b){return [cellKey(x,y),cellKey(a,b)].sort().join('|')}
function build184(f){
 let rand=rng184(18400+f*971),m=Array.from({length:20},()=>Array(20).fill('#')),edges=[],rooms=[],one={},features={};
 let dirs=[[2,0],[-2,0],[0,2],[0,-2]],visited=new Set(['1,1']),stack=[[1,1]];
 m[1][1]='.';
 while(stack.length){let [x,y]=stack.at(-1),opts=dirs.map(([dx,dy])=>[x+dx,y+dy]).filter(([a,b])=>a>=1&&a<=17&&b>=1&&b<=17&&!visited.has(cellKey(a,b)));if(!opts.length){stack.pop();continue}let [a,b]=opts[Math.floor(rand()*opts.length)];visited.add(cellKey(a,b));m[b][a]=m[(b+y)/2][(a+x)/2]='.';stack.push([a,b])}
 // Open a small number of loops, not a regular grid.
 let candidates=[];for(let y=1;y<=17;y++)for(let x=1;x<=17;x++)if(m[y][x]==='#'&&((x%2===0&&y%2===1)||(x%2===1&&y%2===0)))candidates.push([x,y]);
 for(let k=0;k<3+f%4&&candidates.length;k++){let i=Math.floor(rand()*candidates.length),[x,y]=candidates.splice(i,1)[0];m[y][x]='.'}
 // Preserve the coordinates of the entrance, boss, key, inscription, and special guardians.
 let reserved=new Set(['1,1','17,17','17,5','13,9','5,9','11,11','7,7']);
 let chosen=[[3,3],[7,3],[11,3],[15,3],[3,7],[7,7],[11,7],[15,7],[3,11],[7,11],[11,11],[15,11],[3,15],[7,15],[11,15],[15,15]].filter(([x,y])=>!reserved.has(cellKey(x,y)));
 let count=6+f%3;
 for(let k=0;k<count;k++){let i=Math.floor(rand()*chosen.length),[x,y]=chosen.splice(i,1)[0];let w=k%3===0?1:0,hh=k%3===1?1:0;
  // Rectangular chambers with varied footprints; keep corridors between them.
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((w||hh||dx===0||dy===0)&&x+dx>=1&&x+dx<=17&&y+dy>=1&&y+dy<=17)m[y+dy][x+dx]='.';
  let pool=enemies.filter(e=>e.floor===f&&!e.boss),enemy=pool[(k+f)%pool.length];rooms.push({id:'guardianRoom'+f+':'+x+','+y,x,y,enemies:[enemy.id],respawn:'entry'});
 }
 m[1][1]='E';m[17][17]='T';m[5][17]='K';
 // Existing important encounters are on odd/odd cells and remain reachable.
 // Optional hidden passages across formerly solid walls: the original path remains open.
 let secretCandidates=[];for(let y=1;y<=17;y++)for(let x=2;x<=16;x+=2)if(y%2===1&&m[y][x]==='#'&&m[y][x-1]!== '#'&&m[y][x+1]!=='#')secretCandidates.push([x,y]);
 for(let k=0;k<Math.min(3,secretCandidates.length);k++){let i=Math.floor(rand()*secretCandidates.length),[x,y]=secretCandidates.splice(i,1)[0];m[y][x]='S';edges.push([x,y,x-1,y],[x,y,x+1,y])}
 // One-way shortcut opens a previously closed connector, with a normal alternative route.
 let ow=secretCandidates.find(([x,y])=>m[y][x]==='#');if(ow){let [x,y]=ow;m[y][x]='D';edges.push([x,y,x-1,y]);one[edgeKey184(x-1,y,x,y)]={from:cellKey(x-1,y),to:cellKey(x,y)}}
 // Optional conventional room entrances; no extra locks on the mandatory route.
 for(let r of rooms.slice(0,3)){let x=r.x,y=r.y,a=x-1,b=y;if(m[b]?.[a]==='.'&&m[y][x]==='.'){m[y][x]='D';edges.push([x,y,a,b])}}
 let options=[];for(let y=1;y<=17;y++)for(let x=1;x<=17;x++)if(m[y][x]==='.'&&!reserved.has(cellKey(x,y))&&!rooms.some(r=>r.x===x&&r.y===y)&&((x+y)%2===1))options.push([x,y]);
 let kinds=f===1?[]:f===2?['dark']:f===3?['warp']:f===4?['rotate']:f===5?['dark','rotate']:f===6?['silence','rotate']:f===7?['rotate','dark']:f===8?['warp','silence']:['warp','dark','silence'];
 for(let kind of kinds){if(!options.length)break;let i=Math.floor(rand()*options.length),[x,y]=options.splice(i,1)[0];features[cellKey(x,y)]=kind}
 return {m,edges,rooms,one,features}
}
for(let f=1;f<=10;f++){let built=build184(f);maps[f]=built.m;edges184[f]=built.edges;rooms180[f]=built.rooms;oneWay184[f]=built.one;features184[f]=built.features;special175[f]=built.features}
const edge184=edgeDoor;
edgeDoor=function(x,y,a,b,f=state.floor||1){for(let [cx,cy,nx,ny] of edges184[f]||[]){if(x===cx&&y===cy&&a===nx&&b===ny||x===nx&&y===ny&&a===cx&&b===cy)return {t:maps[f]?.[cy]?.[cx]||'#',x:cx,y:cy,k:cellKey(cx,cy)}}return null};
const allow184=edgeAllowed;
edgeAllowed=function(d,x,y,a,b){let o=oneWay184[state.floor||1]?.[edgeKey184(x,y,a,b)];if(o&&cellKey(x,y)!==o.from)return false;return allow184(d,x,y,a,b)};
const adjacent184=adjacentMaze;
adjacentMaze=function(d,offset){let [dx,dy]=directions[(d.dir+offset+4)%4],a=d.x+dx,b=d.y+dy,o=oneWay184[state.floor||1]?.[edgeKey184(d.x,d.y,a,b)];if(o)return {label:cellKey(d.x,d.y)===o.from?'一方通行の扉':'逆方向には開かない扉',kind:'door'};return adjacent184(d,offset)};
const fixed184=fixedAt;
fixedAt=function(d,f=state.floor||1){let old=fixed184(d,f);if(old)return old;return rooms180[f]?.find(r=>r.x===d.x&&r.y===d.y)||null};
function nearest184(f,x,y){let m=maps[f]||maps[1],best=[1,1],dist=Infinity;for(let b=1;b<=17;b++)for(let a=1;a<=17;a++)if(m[b][a]!== '#'&&m[b][a]!=='S'&&Math.abs(a-x)+Math.abs(b-y)<dist){best=[a,b];dist=Math.abs(a-x)+Math.abs(b-y)}return best}
const migrate184=migrate;
migrate=function(){if(state.mazeRevision!==184){let f=Number.isInteger(state.floor)&&state.floor>=1&&state.floor<=10?state.floor:1;let done=new Set();function repair(d,f){if(!d||done.has(d))return;done.add(d);let [x,y]=nearest184(f,Number(d.x)||1,Number(d.y)||1);d.x=x;d.y=y;d.seen=[cellKey(x,y)];d.opened=[];d.discovered=[];d.unlocked=[];d.dir=Number.isInteger(d.dir)&&d.dir>=0&&d.dir<4?d.dir:1}repair(state.explore,f);for(let [k,d] of Object.entries(state.floors||{}))repair(d,+k);for(let r of state.rescues||[]){let [x,y]=nearest184(r.floor,r.x,r.y);r.x=x;r.y=y;for(let id of r.ids||[]){let p=hero(id);if(p?.stranded){p.stranded.x=x;p.stranded.y=y}}}state.autoRoute=null;state.mazeRevision=184}migrate184()};
const map184=mazeMap;
mazeMap=function(d){let html=map184(d),rs=rooms180[state.floor||1]||[],marks=rs.filter(r=>d.seen.includes(cellKey(r.x,r.y))&&state.defeated[r.id]).map(r=>'<circle cx="'+(r.x*10+5)+'" cy="'+(r.y*10+5)+'" r="2.5" fill="#8caaa0"><title>討伐済み</title></circle>').join('');return html.replace('</svg>',marks+'</svg>')};
const move184=afterMove;
afterMove=function(d,before){if(d.steps!==before&&state.floor<=3){let effect=features184[state.floor]?.[cellKey(d.x,d.y)];if(effect==='dark')R.message='暗闇に包まれた。';if(effect==='warp'){d.x=5;d.y=9;markSeen(d);R.message='転移床が作動した。'}}return move184(d,before)};
const explore184=exploreUI;
exploreUI=function(message=''){explore184(message);if(view!=='explore')return;let box=app.querySelector('.classic-message')||app.querySelector('.maze-message');if(box){let p=document.createElement('p');p.className='room-progress180';p.textContent='探索済みの部屋：緑印は固定敵の討伐済み地点。隠し扉は正面を調べて発見できます。';box.appendChild(p)}};


/* Ver.1.87 — B1 entrance and secret-door consistency, no map reset. */
delete oneWay184[1][edgeKey184(1,1,2,1)];
// The starting-floor shortcut must permit retreat in both directions.
// All approaches to a secret connector must obey its discovery flag.
for(let y=1;y<=17;y++)for(let x=1;x<=17;x++)if(maps[1][y][x]==='S'){
 for(let [dx,dy] of directions){let a=x+dx,b=y+dy;if(maps[1][b]?.[a]&&maps[1][b][a]!=='#'&&!edges184[1].some(([cx,cy,nx,ny])=>cx===x&&cy===y&&nx===a&&ny===b))edges184[1].push([x,y,a,b])}
}
const map187=mazeMap;
mazeMap=function(d){if((state.floor||1)!==1)return map187(d);
 let seen=new Set(d.seen),out='<svg class="maze-map" viewBox="0 0 200 200" role="img" aria-label="地下1階の探索済みマップ"><rect width="200" height="200" fill="#11131b"/>';
 for(let y=1;y<=17;y++)for(let x=1;x<=17;x++){let k=cellKey(x,y),t=tile(x,y);if(!seen.has(k)||t==='#'||t==='S'&&!d.discovered.includes(k))continue;out+='<rect x="'+(x*10)+'" y="'+(y*10)+'" width="10" height="10" fill="'+(t==='E'?'#bc9a60':t==='T'?'#8865ac':t==='K'?'#a0a773':'#736453')+'" stroke="#29252a" stroke-width=".4"/>'}
 for(let [x,y,a,b] of edges184[1]){let k=cellKey(x,y),n=cellKey(a,b),t=tile(x,y);if(!seen.has(k)&&!seen.has(n)||t==='S'&&!d.discovered.includes(k))continue;let cx=(x+a+1)*5,cy=(y+b+1)*5,vertical=x!==a;out+='<path d="M'+(cx-(vertical?0:3))+' '+(cy-(vertical?3:0))+'L'+(cx+(vertical?0:3))+' '+(cy+(vertical?3:0))+'" stroke="#e9ae57" stroke-width="2.4"/>'}
 for(let r of rooms180[1])if(seen.has(cellKey(r.x,r.y))&&state.defeated[r.id])out+='<circle cx="'+(r.x*10+5)+'" cy="'+(r.y*10+5)+'" r="2.5" fill="#8caaa0"/>';
 let [dx,dy]=directions[d.dir],cx=d.x*10+5,cy=d.y*10+5;return out+'<circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="#f8d28b"/><path d="M'+cx+' '+cy+'l'+dx*6+' '+dy*6+'" stroke="#fff" stroke-width="2"/></svg>'};


/* Ver.1.88 — batch rest using the same per-character rules as individual rest. */
function restGroup188(stable,ids=state.party.slice(),random=Math.random){
 let results=[];
 for(let id of [...new Set(ids)]){let p=hero(id);if(!p||!state.party.includes(p.id))continue;let result=restHero(p,stable,random);results.push({name:p.name,result})}
 return results
}
function restSummary188(rows,stable){let ok=rows.filter(x=>x.result.ok),fail=rows.filter(x=>!x.result.ok);return '<h3>一括宿泊結果：'+ok.length+'人完了'+(fail.length?' ／ '+fail.length+'人対象外':'')+'</h3><p>宿泊費合計 '+(stable?0:ok.length*100)+'G</p>'+rows.map(({name,result:r})=>{if(!r.ok)return '<div class="entry"><strong>'+esc(name)+'</strong><p>'+esc(r.message)+'</p></div>';let g=r.growth;return '<div class="entry"><strong>'+esc(name)+'</strong><p>HP '+r.hp+'/'+r.maxHp+' ／ 魔法使用回数全快</p>'+(g.level>g.old?'<p class="gold">レベルアップ！ Lv.'+g.old+' → '+g.level+' ／ 最大HP ＋'+g.hpGain+(g.hpGain>0?' ／ HP全快':'')+'</p><p>'+g.changes.map((n,i)=>n?statNames[i]+(n>0?'＋':'−')+Math.abs(n):'').filter(Boolean).join('・')+'</p>'+(g.learned.length?'<p>習得魔法：'+g.learned.map(esc).join('・')+'</p>':''):'')+'</div>'}).join('')}
const restUI188=restUI;
restUI=function(stable,message=''){restUI188(stable,message);let members=team(),eligible=members.filter(p=>heroStatus(p)==='正常'&&(stable||p.gold>=100)),panel=app.querySelector('.panel');if(!panel)return;let section=document.createElement('div');section.className='royal-quest rest-group188';section.innerHTML='<h3>パーティー一括宿泊</h3><p>'+eligible.length+' / '+members.length+'人 宿泊可能 ／ 合計 '+(stable?0:eligible.length*100)+'G</p><button class="primary" id="restAll188" '+(!eligible.length?'disabled':'')+'>全員まとめて宿泊（'+(stable?'無料':eligible.length*100+'G')+'）</button>'+(eligible.length<members.length?'<p class="muted">状態異常・所持金不足の冒険者は対象外となります。</p>':'');let first=panel.querySelector('.royal-quest');if(first)first.after(section);else panel.prepend(section);$('restAll188').onclick=()=>{if($('restAll188').disabled)return;ask('宿泊可能な'+eligible.length+'人をまとめて宿泊させますか？（合計 '+(stable?0:eligible.length*100)+'G）',()=>{let button=$('restAll188');if(button)button.disabled=true;let rows=restGroup188(stable);save();restUI(stable,restSummary188(rows,stable))})}};


/* Ver.1.89 — readable turn summaries with structured HP changes and optional details. */
function classify189(t){if(/を撃破した|は倒れた/.test(t))return 'defeat';if(/HP \d+ → \d+（回復 \d+）|回復した/.test(t))return 'heal';if(/ダメージ|HP \d+ → \d+（減少 \d+）/.test(t))return 'damage';if(/付与|解除|抵抗|麻痺|睡眠|石化|沈黙|毒|行動不能|効かなかった/.test(t))return 'status';return 'normal'}
function line189(t){let m=t.match(/^(.*?)：HP (\d+) → (\d+)（(回復|減少) (\d+)）$/);if(m)return '<p class="report-hp189"><span>'+esc(m[1])+'</span><strong class="'+(m[4]==='回復'?'heal189':'damage189')+'">'+(m[4]==='回復'?'回復 ＋':'被害 −')+m[5]+'</strong><small>HP '+m[2]+' → '+m[3]+'</small></p>';let kind=classify189(t);return '<p class="report-line189 '+kind+'189">'+esc(t)+'</p>'}
function actionLines189(r){let lines=[...new Set(r.lines||[])],hp=lines.filter(t=>/：HP \d+ → \d+（(?:回復|減少) \d+）$/.test(t)),primary=lines.filter(t=>!hp.includes(t)&&(/を撃破した|は倒れた|実行できなかった|行動不能|付与された|解除された|抵抗した|効かなかった/.test(t))),detail=lines.filter(t=>!hp.includes(t)&&!primary.includes(t));if(!hp.length&&!primary.length){primary=detail;detail=[]}return {main:[...hp,...primary],detail}}
function reportHTML189(b){if(!b?.actionReport?.length)return '';let rows=b.actionReport,loss=0,heal=0,kills=0,fallen=0;for(let r of rows)for(let t of r.lines||[]){let m=t.match(/：HP \d+ → \d+（(回復|減少) (\d+)）$/);if(m){if(m[1]==='回復')heal+=+m[2];else loss+=+m[2]}if(/を撃破した。$/.test(t))kills++;if(/は倒れた。$/.test(t))fallen++}return '<section class="turn-report report189" aria-label="戦闘行動結果"><div class="report-head189"><h3>第'+(b.reportRound||1)+'ターンの結果</h3><span>行動 '+rows.length+'件</span></div><div class="report-summary189"><span>総HP減少 <b class="damage189">'+loss+'</b></span><span>総回復 <b class="heal189">'+heal+'</b></span><span>敵撃破 <b>'+kills+'</b></span><span>味方戦闘不能 <b>'+fallen+'</b></span></div><div class="turn-report-list" role="log" aria-live="polite">'+rows.map((r,i)=>{let lines=actionLines189(r),side=r.side==='enemy'?'enemy':r.side==='system'?'system':'ally',label=side==='enemy'?'敵':side==='system'?'継続':'味方';return '<article class="turn-action '+side+'-action"><div class="action-head189"><span class="turn-number">'+(i+1)+'</span><span class="side189">'+label+'</span><strong>'+esc(r.actor)+'</strong><span class="action-name189">'+esc(r.action)+'</span></div><div class="action-body189">'+lines.main.map(line189).join('')+(lines.detail.length?'<details class="action-detail189"><summary>詳細（'+lines.detail.length+'件）</summary>'+lines.detail.map(line189).join('')+'</details>':'')+'</div></article>'}).join('')+'</div></section>'}
reportHTML=reportHTML189;
// Keep text fully visible even while the visual impact animation plays.
replay175=function(b){let scene=app.querySelector('.battle-view');if(!scene||!b?.actionReport?.length||speed175==='instant'||scene.dataset.replayRound===String(b.reportRound))return;scene.dataset.replayRound=String(b.reportRound);let delay=speed175==='fast'?80:210;b.actionReport.forEach((r,i)=>{if(r.side!=='ally')return;let match=(r.lines||[]).join(' ').match(/(\d+)ダメージ|減少 (\d+)/);if(!match)return;setTimeout(()=>{if(!scene.isConnected)return;scene.classList.remove('impact175');void scene.offsetWidth;scene.classList.add('impact175');let label=document.createElement('span');label.className='damage175';label.textContent=match[1]||match[2];scene.appendChild(label);setTimeout(()=>label.remove(),500)},i*delay)})};
const result189=battleResultUI;
battleResultUI=function(){result189();if(view!=='result'||!state.battle?.reward)return;let panel=app.querySelector('.panel'),button=$('battleContinue'),reward=state.battle.reward;if(!panel||!button)return;let summary=document.createElement('div');summary.className='victory-summary189';summary.innerHTML='<div><small>獲得経験値（合計）</small><strong>'+Number(reward.xp).toLocaleString('ja-JP')+' 経験値</strong></div><div><small>獲得ゴールド（合計）</small><strong>'+Number(reward.gold).toLocaleString('ja-JP')+' G</strong></div>';let heading=panel.querySelector('h2');if(heading)heading.after(summary);button.classList.add('primary','victory-next189');button.textContent='次へ進む（宝箱・探索）';let report=panel.querySelector('.turn-report');if(report){let wrap=document.createElement('details');wrap.className='victory-details189';wrap.open=true;let s=document.createElement('summary');s.textContent='最後のターンの行動結果';wrap.appendChild(s);report.before(wrap);wrap.appendChild(report)}};


/* Ver.1.90 — victory is a phase of the battle screen, not a separate view. */
function victoryHTML190(b){let reward=b.reward||{xp:0,gold:0};return '<section class="panel classic-panel classic-battle-panel battle-finished190">'+title('地下'+(b.floor||state.floor||1)+'階・戦闘勝利')+'<div class="classic-top classic-battle-top"><section class="classic-battle-scene"><div class="battle-view">'+dungeonScene(dungeonState())+'<div class="victory-overlay190"><strong>戦闘勝利</strong><small>すべての敵を倒した！</small></div></div></section><section class="classic-combat-log">'+(reportHTML(b)||'<p>戦闘が終了しました。</p>')+'</section></div><section class="classic-party-block" aria-label="戦闘後のパーティー情報">'+classicPartyTable()+'</section><div class="victory-summary189"><div><small>獲得経験値（合計）</small><strong>'+Number(reward.xp).toLocaleString('ja-JP')+' 経験値</strong></div><div><small>獲得ゴールド（合計）</small><strong>'+Number(reward.gold).toLocaleString('ja-JP')+' G</strong></div></div><p class="muted victory-note190">報酬は生存者に分配済み。レベルアップは宿屋・馬小屋で行います。</p><div class="classic-battle-footer"><button class="primary victory-next189" id="battleContinue">次へ進む（宝箱・探索）</button></div></section>'}
const scene190=musicSceneFor;
musicSceneFor=function(name){if(name==='battle'&&state.battle?.phase==='result')return 'victory';return scene190(name)};
battleResultUI=function(){let b=state.battle;if(!b||b.phase!=='result')return;show('battle',victoryHTML190(b));drawMaze(dungeonState());$('battleContinue').onclick=()=>{if(state.battle!==b||b.phase!=='result')return;$('battleContinue').disabled=true;afterVictory()}};


/* Ver.1.91 — manual action-by-action presentation. Combat is resolved once;
   only the playback cursor changes when the player taps. */
function visual191(b){return {party:team().map(p=>({id:p.id,name:p.name,job:p.job,lv:p.lv,hp:p.hp,maxHp:p.maxHp,ac:armorClass(p),status:p.status||'正常',effects:Object.keys(p.effects||{})})),groups:b.groups.map(g=>({id:g.id,name:g.name,count:g.members.filter(enemyAlive).length}))}}
const record191=reportAction;
reportAction=function(b,actor,action,fn,side='ally'){let result=record191(b,actor,action,fn,side);if(b.playback191&&!b.playback191.done)b.playback191.frames[b.actionReport.length-1]=visual191(b);return result};
function pending191(b){return !!(b?.playback191&&!b.playback191.done&&b.actionReport?.length)}
function frame191(b,index){let p=b.playback191;if(!p)return visual191(b);for(let i=index;i>=0;i--)if(p.frames?.[i])return p.frames[i];return p.initial||visual191(b)}
function oneAction191(b,index){let rows=b.actionReport||[],r=rows[index];if(!r)return '<p>戦闘結果はありません。</p>';let side=r.side==='enemy'?'enemy':r.side==='system'?'system':'ally',label=side==='enemy'?'敵':side==='system'?'継続':'味方',lines=actionLines189(r);return '<section class="turn-report report189 single-report191" aria-label="行動結果"><div class="report-head189"><h3>第'+(b.reportRound||1)+'ターンの結果</h3><span>行動 '+(index+1)+' / '+rows.length+'</span></div><div class="step-track191"><span style="width:'+((index+1)/rows.length*100)+'%"></span></div><article class="turn-action '+side+'-action"><div class="action-head189"><span class="turn-number">'+(index+1)+'</span><span class="side189">'+label+'</span><strong>'+esc(r.actor)+'</strong><span class="action-name189">'+esc(r.action)+'</span></div><div class="action-body189">'+lines.main.map(line189).join('')+(lines.detail.length?'<details class="action-detail189"><summary>詳細（'+lines.detail.length+'件）</summary>'+lines.detail.map(line189).join('')+'</details>':'')+'</div></article></section>'}
function playbackParty191(frame){let names={poison:'毒',sleep:'睡眠',silence:'沈黙',blind:'暗闇',confuse:'混乱',paralysis:'麻痺',stone:'石化',hidden240:'隠密'};return '<table class="classic-party"><thead><tr><th>隊列</th><th>冒険者</th><th>職業</th><th>レベル</th><th>HP</th><th>防御値</th><th>状態</th></tr></thead><tbody>'+frame.party.map((p,i)=>'<tr><td>'+(i<3?'前衛':'後衛')+'</td><th scope="row">'+esc(p.name)+'</th><td>'+esc(p.job)+'</td><td>'+p.lv+'</td><td class="'+(p.hp<=p.maxHp*.25?'hp-low':'')+'">'+p.hp+'/'+p.maxHp+'</td><td>'+p.ac+'</td><td>'+esc([...new Set([p.status==='正常'?'':p.status,...p.effects.map(k=>names[k]||'状態異常')].filter(Boolean))].join('・')||'正常')+'</td></tr>').join('')+'</tbody></table>'}
function enemyRank279(e,i){return '<span class="enemy-rank279 '+(i===0?'enemy-front279':'enemy-back279')+'">'+(i===0?'前衛':'後衛')+' ／ 射程'+enemyRange278(e||{})+'</span>'}
function playbackHTML191(b){let i=Math.max(0,Math.min(b.actionReport.length-1,Math.floor(Number(b.playback191.cursor)||0))),frame=frame191(b,i),groups=frame.groups.filter(g=>g.count>0),last=i===b.actionReport.length-1;let enemiesHTML=groups.map((g,i)=>{let e=enemies.find(m=>m.id===g.id);return '<div>'+enemyRank279(e,i)+(e?groupArt194(e,g.count):'')+'<strong>'+esc(g.name)+' ×'+g.count+'</strong></div>'}).join('');let label=last?(b.playback191.outcome==='victory'?'勝利結果を確認':b.playback191.outcome==='escape'?'探索へ戻る':b.playback191.outcome==='wipe'?'全滅結果を確認':'次のターンへ'):'次の行動結果 ▶';return '<section class="panel classic-panel classic-battle-panel battle-playback191">'+title('地下'+(b.floor||state.floor||1)+'階・戦闘 第'+(b.reportRound||1)+'ターン')+'<div class="classic-top classic-battle-top"><section class="classic-battle-scene"><div class="battle-view">'+dungeonScene(dungeonState())+'<div class="enemy-groups" data-count="'+groups.length+'">'+enemiesHTML+'</div></div></section><section class="classic-combat-log" id="actionTap191">'+oneAction191(b,i)+'<p class="tap-hint191">画面の行動結果をタップして進む</p></section></div><section class="classic-party-block" aria-label="現在の行動後のパーティー情報">'+playbackParty191(frame)+'</section><div class="classic-battle-footer"><button class="primary next-action191" id="nextAction191">'+label+'</button></div></section>'}
function advance191(b){if(state.battle!==b||!pending191(b))return false;let p=b.playback191,n=b.actionReport.length;if(p.cursor<n-1){p.cursor++;save();playbackUI191();return true}if(p.outcome==='wipe'){wipeParty();return true}if(p.outcome==='escape'){let alarm=!!state.pendingChest;delete state.pendingChest;state.battle=null;state.cooldown=R.cooldown;clearBattleBuffs();save();exploreUI(alarm?'戦闘から逃れ、警報が鳴った宝箱を放棄した。':'戦闘から逃れた。');return true}p.done=true;save();if(b.phase==='result')battleResultUI();else battleUI();return true}
function playbackUI191(){let b=state.battle;if(!pending191(b))return;let p=b.playback191;p.cursor=Math.max(0,Math.min(b.actionReport.length-1,Math.floor(Number(p.cursor)||0)));show('battle',playbackHTML191(b));drawMaze(dungeonState());let button=$('nextAction191'),zone=$('actionTap191'),used=false;let next=()=>{if(used)return;used=true;button.disabled=true;advance191(b)};button.onclick=next;zone.onclick=e=>{if(!e.target.closest('details,button,a,select,input'))next()}}
const normalBattle191=battleUI,normalVictory191=battleResultUI,resolve191=resolveRound;
battleUI=function(){if(pending191(state.battle))return playbackUI191();return normalBattle191()};
battleResultUI=function(){if(pending191(state.battle))return playbackUI191();return normalVictory191()};
resolveRound=function(commands){if(pending191(state.battle))return false;return resolve191(commands)};
reportHTML=function(b){if(!b?.actionReport?.length)return '';return oneAction191(b,b.actionReport.length-1)};
replay175=function(){};
const music191=musicSceneFor;
musicSceneFor=function(name){if(name==='battle'&&pending191(state.battle)){return state.battle.groups.some(g=>g.members.some(e=>e.boss))?'boss':'battle'}return music191(name)};


/* Ver.1.92 — shared party inspection and compact camp. */
function memberDetails192(p){let eq=Object.entries(p.equipment||{}).filter(([,it])=>it),items=p.inventory||[],spells=spellDefinitions.filter(s=>p.spells?.includes(s.id));return '<div class="hero-detail192"><div class="hero-stats192">'+statNames.map((n,i)=>'<div><small>'+esc(n)+'</small><strong>'+p.stats[i]+'</strong></div>').join('')+'</div><p>経験値 '+p.xp.toLocaleString('ja-JP')+' ／ 次のレベルまで '+Math.max(0,nextLevelXP(p)-p.xp).toLocaleString('ja-JP')+' 経験値</p><div class="hero-items192"><section><h4>装備</h4>'+(eq.length?eq.map(([k,it])=>'<p><small>'+esc(slotNames[k]||'その他の装備')+'</small> '+itemButton246(it)+(it.identified!==false&&it.cursed?'（呪い）':'')+'</p>').join(''):'<p>装備なし</p>')+'</section><section><h4>所持品（装備含む '+itemCount(p)+' / '+ITEM_LIMIT+'）</h4>'+(items.length?items.map(it=>'<p>'+itemButton246(it)+(itemDef(it)?.slot?' '+equipMark193(p,itemDef(it),it):'')+'</p>').join(''):'<p>なし</p>')+'</section></div><details class="magic-detail192"><summary>習得魔法・残り使用回数（'+spells.length+'種）</summary>'+magicSchools.map(s=>{let list=spells.filter(m=>m.school===s);if(!list.length)return '';return '<h4>'+esc(s)+'</h4>'+Array.from({length:7},(_,i)=>{let level=list.filter(m=>m.level===i+1);return level.length?'<p>Lv.'+(i+1)+' 残り '+p.magicRemaining[s][i]+'/'+p.magicUses[s][i]+'：'+level.map(m=>spellLink256(m,p)).join(' ')+'</p>':''}).join('')}).join('')+'</details></div>'}
function partyCards192(members){return '<div class="party-cards192">'+members.map((p,i)=>'<details class="hero-card192" data-member192="'+p.id+'"><summary><span class="hero-name192"><small>'+(i<3?'前衛':'後衛')+' ／ '+esc(p.job)+' Lv.'+p.lv+'</small><strong>'+esc(p.name)+'</strong></span><span class="hero-hp192"><small>HP '+p.hp+'/'+p.maxHp+'</small><progress max="'+p.maxHp+'" value="'+Math.max(0,p.hp)+'"></progress></span><span class="hero-meta192"><small>AC '+armorClass(p)+' ／ '+p.gold.toLocaleString('ja-JP')+' G</small><strong class="'+(condition(p)==='正常'?'healthy192':'warning192')+'">'+condition(p)+'</strong></span></summary>'+memberDetails192(p)+'</details>').join('')+'</div>'}
const tavern192=tavern;
tavern=function(){tavern192();let panel=app.querySelector('.panel');if(!panel)return;let members=team();let overview=document.createElement('section');overview.className='tavern-overview192';overview.innerHTML='<h3>パーティーの状態・装備・所持品</h3><p class="muted">冒険者を選ぶと詳細を確認できます。合計所持金 '+members.reduce((n,p)=>n+p.gold,0).toLocaleString('ja-JP')+' G</p>'+partyCards192(members);let head=panel.querySelector('p.gold');if(head)head.after(overview);else panel.appendChild(overview);for(let b of panel.querySelectorAll('[data-add]')){let p=hero(b.dataset.add);if(p?.stranded)b.disabled=true}};
const menu192=adventureMenu;
let campTab192='party',campOpen192=new Set();
adventureMenu=function(){menu192();if(view!=='menu')return;let original=app.querySelector('.panel'),magic=$('fieldCaster')?.closest('.panel'),bishop=$('identifyMessage')?.closest('.panel'),backBtn=$('menuBack');if(!original||!magic||!backBtn)return;let oldNodes=Array.from(app.children),rescue=document.createElement('section');rescue.className='camp-content192';rescue.innerHTML='<h3>救出情報</h3>'+(state.rescues.length?state.rescues.map(r=>'<p>地下'+r.floor+'階 '+(r.x+1)+','+(r.y+1)+'：'+r.ids.map(id=>esc(hero(id)?.name||'不明')).join('・')+'</p>').join(''):'<p>救出待ちの冒険者はいません。</p>');let party=document.createElement('section');party.className='camp-content192';party.innerHTML='<h3>パーティーの状態</h3>'+partyCards192(team());for(let node of party.querySelectorAll('[data-member192]')){node.open=campOpen192.has(node.dataset.member192);node.ontoggle=()=>{if(node.open)campOpen192.add(node.dataset.member192);else campOpen192.delete(node.dataset.member192)}}let tools=document.createElement('section');tools.className='camp-content192';tools.innerHTML='<h3>装備・道具の操作</h3><p>所持品の使用、受け渡し、装備変更ができます。</p><button class="primary" id="campInventory192">所持品・道具を管理</button>';if(bishop){bishop.classList.remove('panel');tools.appendChild(bishop)}let records=document.createElement('button');records.textContent='冒険の記録・図鑑';records.onclick=codex175;rescue.appendChild(records);let panel=document.createElement('section');panel.className='panel camp-panel192';let heading=document.createElement('div');heading.className='camp-heading192';heading.innerHTML='<h2>キャンプ</h2><p>地下'+state.floor+'階 ／ 座標 '+(dungeonState().x+1)+','+(dungeonState().y+1)+'</p>';backBtn.textContent='探索へ戻る';backBtn.classList.add('primary');heading.appendChild(backBtn);let tabs=document.createElement('nav');tabs.className='camp-tabs192';tabs.setAttribute('aria-label','キャンプメニュー');let content=document.createElement('div');content.className='camp-body192';magic.classList.remove('panel');magic.classList.add('camp-content192','camp-magic192');let selectTarget=()=>{let spell=spellDefinitions.find(s=>s.id===$('fieldSpell').value);$('fieldAlly').closest('label').hidden=spell?.target!=='ally';let note=$('spellDescription192');if(note)note.textContent=spell?.description||'使用できる魔法を選択してください。'};let note=document.createElement('p');note.id='spellDescription192';note.className='camp-spell-note192';$('fieldSpell').closest('label').after(note);for(let id of ['fieldCaster','fieldSpell']){let n=$(id),old=n.onchange;n.onchange=()=>{old?.();selectTarget()}}$('fieldCast').classList.add('primary');let views={party,magic,tools,rescue};for(let [key,label] of Object.entries({party:'状態・装備',magic:'魔法',tools:'道具・鑑定',rescue:'救出・記録'})){let b=document.createElement('button');b.type='button';b.dataset.camp192=key;b.textContent=label;b.onclick=()=>activate(key);tabs.appendChild(b)}function activate(key){campTab192=key;for(let b of tabs.children){b.classList.toggle('active192',b.dataset.camp192===key);b.setAttribute('aria-pressed',String(b.dataset.camp192===key))}for(let [k,n] of Object.entries(views))n.hidden=k!==key;if(key==='magic')selectTarget()}panel.append(heading,tabs,content);for(let n of Object.values(views))content.appendChild(n);app.replaceChildren(panel);$('campInventory192').onclick=()=>inventoryUI();activate(views[campTab192]?campTab192:'party')};
const inventory192=inventoryUI;
inventoryUI=function(message=''){inventory192(message);let panel=app.querySelector('.panel');if(!panel)return;panel.classList.add('camp-inventory192');let target=$('inventoryTarget');if(target){let prior=state.campInventoryTarget192;if(Array.from(target.options).some(o=>o.value===String(prior)))target.value=String(prior);target.onchange=()=>{state.campInventoryTarget192=target.value}}let rows=Array.from(panel.children),groups=[],group=null;for(let n of rows){if(n.tagName==='H3'){group=document.createElement('details');group.className='inventory-person192';group.open=true;let summary=document.createElement('summary');summary.textContent=n.textContent;group.appendChild(summary);n.before(group);n.remove();groups.push(group)}else if(n.id==='inventoryBack'){group=null}else if(group)group.appendChild(n)}let back=$('inventoryBack');if(back){back.classList.add('primary');back.textContent='キャンプへ戻る'}};


/* Ver.1.93 — consistent equipment eligibility marks. Unknown equipment remains unknown. */
function equipMark193(p,d,it){if(!d?.slot)return '';let unknown=it?.identified===false,ok=!unknown&&canEquip(p,d),label=unknown?'未鑑定のため判定保留':ok?'装備可能':'装備不可';return '<span class="equip-mark193 '+(unknown?'equip-unknown193':ok?'equip-yes193':'equip-no193')+'" title="'+label+'" aria-label="'+label+'">'+(unknown?'？':ok?'〇':'×')+'</span>'}
const shop193=shop;
shop=function(id,mode='buy',message=''){shop193(id,mode,message);let select=$('shopHero');if(!select)return;let p=hero(select.value),panel=select.closest('.panel');if(!p||!panel)return;let legend=document.createElement('p');legend.className='equip-legend193';legend.innerHTML='<span class="equip-mark193 equip-yes193">〇</span> 装備可能　<span class="equip-mark193 equip-no193">×</span> 装備不可　<span class="equip-mark193 equip-unknown193">？</span> 未鑑定';select.closest('label').after(legend);for(let b of panel.querySelectorAll('[data-shop^="buy:"]')){let d=itemDef(b.dataset.shop.split(':')[1]);if(!d?.slot)continue;let row=document.createElement('div');row.className='equip-party193';row.innerHTML=team().map(q=>'<span'+(q.id===p.id?' class="equip-selected193"':'')+'>'+esc(q.name)+' '+equipMark193(q,d)+'</span>').join('');b.before(row);if(!canEquip(p,d)){let notes=b.parentElement.querySelectorAll('p.muted');for(let n of notes)if(n.textContent.startsWith('威力 ')||n.textContent.startsWith('装備時AC '))n.textContent='選択中の冒険者は装備できません。'}}};


/* Ver.1.94 — normal encounters contain multiple enemies; boss remains unique.
   Small silhouettes are arranged inside each group without enlarging the scene. */
function encounterCount194(m){if(m.training248||m.boss)return 1;let cap=Math.min(9,Math.max(3,Number(m.max)||2));return 2+dice(cap-1)}
function groupArt194(e,count){return count>0?sprite(e):''}
const battle194=battleUI;
battleUI=function(){battle194();if(view!=='battle'||state.battle?.phase!=='commands'||pending191(state.battle))return;let overlay=app.querySelector('.enemy-groups');if(!overlay)return;let groups=visibleEnemyGroups160(state.battle.groups);overlay.dataset.count=String(groups.length);overlay.innerHTML=groups.map((g,i)=>{let live=g.members.filter(enemyAlive);return '<div>'+enemyRank279(live[0],i)+groupArt194(live[0],live.length)+'<strong>'+esc(g.name)+' ×'+live.length+'</strong><small>'+live.map(e=>esc(e.effects?.sleep?'睡眠':e.status||'正常')).join('・')+'</small></div>'}).join('')};


/* Ver.1.96 — visual consistency across town and dungeon without altering gameplay. */
const uiLabels196={town:'冒険者の街',castle:'王城',training:'訓練場',creation:'冒険者の作成',transfer:'転職',detail:'冒険者の詳細',tavern:'酒場',shop:'商店',inn:'宿屋',stable:'馬小屋',temple:'寺院',dungeon:'迷宮入口',explore:'迷宮探索',battle:'戦闘',result:'戦闘結果',menu:'キャンプ',inventory:'所持品管理',chest:'宝箱',codex:'冒険の記録・図鑑',puzzle:'迷宮の謎',diagnostics:'検証モード',backup:'セーブ管理',storageError:'セーブ保護'};
const show196=show;
show=function(name,html){show196(name,html);document.body.dataset.screen196=name;let header=document.querySelector('main>header');if(header){let crumb=header.querySelector('.screen-location196');if(!crumb){crumb=document.createElement('span');crumb.className='screen-location196';header.appendChild(crumb)}crumb.textContent=uiLabels196[name]||'';crumb.hidden=!uiLabels196[name]}};
const town196=town;
town=function(){town196();let grid=app.querySelector('.grid'),heroPanel=app.querySelector('.town');if(!grid||!heroPanel)return;grid.classList.add('town-facilities196');let order=['castle','dungeonPreview','training','tavern','shop','inn','stable','temple'];for(let id of order){let n=$(id);if(n&&n.parentElement===grid)grid.appendChild(n)}let dungeon=$('dungeonPreview');if(dungeon)dungeon.classList.add('primary','dungeon-entry196');let tav=$('tavern');if(tav){let n=tav.querySelector('span');if(n)n.textContent='編成・状態・装備・所持品'}let members=team();let status=document.createElement('div');status.className='town-status196';status.innerHTML='<div><small>パーティー</small><strong>'+members.length+' / 6</strong></div><div><small>所持金（合計）</small><strong>'+members.reduce((s,p)=>s+p.gold,0).toLocaleString('ja-JP')+' G</strong></div><div><small>到達可能な階層</small><strong>地下'+Math.max(1,...Object.keys(state.floors||{}).map(Number).filter(Number.isFinite),Number(state.floor)||1)+'階まで探索済み</strong></div>';status.lastElementChild.querySelector('small').textContent='探索記録';let old=heroPanel.querySelector('p.gold');if(old)old.replaceWith(status);else heroPanel.appendChild(status);let nodes=Array.from(app.children).filter(n=>n!==heroPanel&&n!==grid);if(nodes.length){let d=document.createElement('details');d.className='panel town-management196';let s=document.createElement('summary');s.textContent='セーブ管理・検証・その他の機能';d.appendChild(s);for(let n of nodes){if(n.tagName==='BUTTON'&&n.textContent==='冒険の記録・図鑑'){n.classList.add('town-record196');grid.after(n);continue}d.appendChild(n)}app.appendChild(d)}};
const camp196=adventureMenu;
adventureMenu=function(){camp196();let panel=app.querySelector('.camp-panel192');if(!panel)return;let body=panel.querySelector('.camp-body192');if(body){body.classList.add('camp-body196');let magic=body.querySelector('.camp-magic192');if(magic){let cast=$('fieldCast');if(cast)cast.textContent='選択した魔法を使う'}}};
const explore196=exploreUI;
exploreUI=function(message=''){explore196(message);if(view!=='explore')return;let menu=$('adventureMenu');if(menu)menu.textContent='キャンプ（魔法・道具・状態）';let actions=app.querySelector('.explore-actions');if(actions&&menu)actions.prepend(menu);let controls=app.querySelector('.maze-controls');if(controls){let f=controls.querySelector('[data-move="forward"]');if(f)f.classList.add('primary');let ret=$('returnTown');if(ret)ret.classList.remove('primary')}};
const shop196=shop;
shop=function(id,mode='buy',message=''){shop196(id,mode,message);let filter=$('shopFilter'),select=$('shopHero');if(!filter||!select)return;let panel=select.closest('.panel'),comparison=filter.closest('.panel');if(!panel||!comparison||panel===comparison)return;let first=panel.querySelector('[data-shop]')?.closest('.entry');let legend=panel.querySelector('.equip-legend193');comparison.classList.add('shop-tools196');if(first)first.before(comparison);else if(legend)legend.after(comparison);else panel.appendChild(comparison);let tabs=panel.querySelector('[data-tab]')?.parentElement;if(tabs)tabs.classList.add('shop-tabs196')};
const chest196=chestUI;
chestUI=function(){chest196();if(view!=='chest')return;let panel=app.querySelector('.panel');if(!panel)return;panel.classList.add('chest-panel196');let message=panel.querySelector('[role="status"]');if(message)message.classList.add('chest-message196');let open=$('openChest');if(open)open.classList.add('primary');for(let b of panel.querySelectorAll('[data-loot]'))b.classList.add('primary')};


/* Ver.1.97 — treasure changes only; encounter size unchanged. */
const earlyLoot197={fineSword:1,cursedSword:2,ringGuard:1,silverBow:2,flameBlade:3,ancientCharm:3,elixir:2,scroll:2,returnStone:2};
function lootFloor197(d){return d.floor||earlyLoot197[d.id]||1}
function quality197(b,f){let all=b?.groups?.flatMap(g=>g.members)||[];if(all.some(e=>e.boss)||/^boss(?:[1-9]|10)$/.test(b?.fixed||''))return 3;if(!all.length)return 0;let pool=enemies.filter(e=>e.floor===f&&!e.boss),avg=pool.reduce((s,e)=>s+e.xp,0)/Math.max(1,pool.length),strength=all.reduce((s,e)=>s+(e.xp||0),0)/all.length;return (b.fixed?1:0)+(strength>=avg*1.12?1:0)}
function pick197(pool,weight){let n=R.random()*pool.reduce((s,d)=>s+weight(d),0);for(let d of pool){n-=weight(d);if(n<0)return d}return pool[pool.length-1]}
function loot197(f,q){let eligible=shopItems.filter(d=>lootFloor197(d)<=f),tiers=[1,2,3,4,5].filter(t=>eligible.some(d=>(d.rarity||1)===t)),base=[65,24,8,2,1];let t=pick197(tiers,t=>base[t-1]*Math.pow(1.45,q*(t-1))*Math.pow(1.12,(f-1)*(t-1)))||1;let d=pick197(eligible.filter(d=>(d.rarity||1)===t),d=>Math.max(.08,Math.pow(.48,f-lootFloor197(d)))*(d.slot?1.3:1))||itemDef('potion');return {id:d.id,identified:false,cursed:false}}
const chest197=createChest;
createChest=function(force,b=null){let f=Math.max(1,Math.min(10,b?.floor||state.floor||1)),q=quality197(b,f),k=force??pick197([0,1,2,3].filter(i=>i<=Math.min(3,Math.floor((f+q)/2))),i=>[55,30,12,3][i]*Math.pow(1.25,(f-1)*i/2)*Math.pow(1.7,q*i)),c=chest197(k);let min=q===3?2:f>=5?2:1,max=q===3?4:Math.max(min,Math.min(3,1+Math.floor((f+q)/3)));c.items=Array.from({length:min+dice(max-min+1)},()=>loot197(f,q));c.gold=Math.round((15+dice(25))*chestKinds[k].multiplier*f*(1+q*.45+Math.max(0,f-3)*.15));c.lootSource197={floor:f,quality:q};return c};


/* Ver.1.98–2.00: 53 additional ordinary monsters, unique encounter identities,
   role-based stats, and floor-limited signature loot. Existing monster IDs stay intact. */
const monsterRows200={
1:[['giantSpider','ジャイアントスパイダー','poison',2,'火'],['gnome','ノーム','guard',3,'雷'],['rogue','ローグ','swift',9,'土'],['viper','ヴァイパー','poison',2,'氷'],['giantBeetle','ジャイアントビートル','guard',7,'雷']],
2:[['ghoul','グール','undead',6,'光'],['mummy','マミー','guardUndead',6,'火'],['ghost','ゴースト','mageUndead',10,'光'],['revenant','レヴナント','guardUndead',5,'光'],['boneArcher','骸骨の弓兵','swiftUndead',5,'火'],['cryptSpider','墓地蜘蛛','poison',2,'火']],
3:[['gargoyle','ガーゴイル','guard',12,'雷'],['minotaur','ミノタウロス','heavy',7,'氷'],['darkMage','ダークメイジ','mage',11,'光'],['harpy','ハーピー','silence',2,'雷'],['livingArmor','リビングアーマー','guard',5,'雷'],['medusa','メデューサ','stone',10,'火']],
4:[['troll','トロール','heavy',7,'火'],['basilisk','バジリスク','stone',8,'氷'],['caveWorm','ケイブワーム','poison',0,'雷'],['crystalBat','水晶蝙蝠','swift',2,'雷'],['rockElemental','岩の精霊','guard',12,'雷']],
5:[['vampire','ヴァンパイア','drain',10,'光'],['deathKnight','デスナイト','guardUndead',5,'光'],['lich','リッチ','mageUndead',11,'光'],['boneDragon','骨竜','heavyUndead',15,'光'],['banshee','バンシー','silenceUndead',10,'光']],
6:[['fireGiant','ファイアジャイアント','heavy',7,'氷'],['hellhound','ヘルハウンド','swift',8,'氷'],['salamanderEnemy','火蜥蜴','fire',8,'氷'],['magmaSlime','マグマスライム','guard',0,'氷'],['infernalSorcerer','煉獄の魔術師','fire',11,'氷']],
7:[['frostGiant','フロストジャイアント','heavy',7,'火'],['iceDragon','アイスドラゴン','ice',15,'火'],['snowWolf','スノーウルフ','swift',8,'火'],['iceGolem','氷のゴーレム','guard',12,'火'],['frostWitch','氷霜の魔女','ice',11,'火']],
8:[['archDemon','アークデーモン','mage',15,'光'],['succubus','サキュバス','confuse',10,'光'],['devil','デビル','heavy',7,'光'],['imp','インプ','swift',2,'光'],['demonGuard','魔界の近衛兵','guard',5,'光']],
9:[['chaosKnight','カオスナイト','guard',5,'光'],['behemoth','ベヒーモス','heavy',7,'雷'],['chimera','キマイラ','fire',15,'氷'],['voidEye','ヴォイドアイ','confuse',10,'光'],['chaosElemental','混沌の精霊','mage',12,'光']],
10:[['greaterDemon','グレーターデーモン','mage',15,'光'],['elderLich','エルダーリッチ','mageUndead',11,'光'],['warGod','破滅の魔神','heavy',7,'光'],['abyssHydra','深淵のヒュドラ','poison',15,'雷'],['doomKnight','終焉の騎士','guardUndead',5,'光'],['abyssWatcher','深淵の監視者','stone',10,'光']]
};
const newMonsterIds200=new Set();
for(let [floor,rows] of Object.entries(monsterRows200)){let f=+floor,pool=enemies.filter(e=>e.floor===f&&!e.boss),avg=k=>pool.reduce((n,e)=>n+(e[k]||0),0)/pool.length;for(let [id,name,role,spriteIndex,weak] of rows){let guard=role.startsWith('guard'),heavy=role.startsWith('heavy'),fast=role.startsWith('swift'),undead=role.toLowerCase().includes('undead')||role==='drain',mage=role.startsWith('mage')||['fire','ice'].includes(role),strong=heavy||guard||mage||role==='stone',inflict=role==='poison'?'poison':role==='stone'?'stone':role.startsWith('silence')?'silence':role==='confuse'?'confuse':role==='drain'?'poison':null,round=(v)=>Math.max(1,Math.round(v));let def={id,name,floor:f,hp:round(avg('hp')*(guard?1.30:heavy?1.2:fast?.78:mage?.86:1)),power:round(avg('power')*(heavy?1.28:fast?.87:mage?1.08:1)),ac:Math.round(avg('ac'))-(guard?2:0),speed:round(avg('speed')*(fast?1.3:guard?.8:1)),xp:round(avg('xp')*(strong?1.25:fast?.85:1.05)),gold:round(avg('gold')*(strong?1.2:1)),sprite:spriteIndex,max:fast?4:2,weight:strong?1:2,defense:guard?2:0,undead,boss:false,resist:{[weak]:1.4},role200:role,magic:mage?(f>=6&&role.startsWith('mage')?'group':'single'):undefined,inflict:inflict||undefined};if(role==='fire')def.resist['火']=.45;if(role==='ice')def.resist['氷']=.45;if(undead){def.resist['闇']=.5;def.resist['光']=1.5}enemies.push(def);newMonsterIds200.add(id)}}
// Signature gear is only drawn from a chest won against its designated enemy.
// Each floor has one signature item, available through normal identification.
const signatures200=[
[1,'giantSpider','spiderDagger','蜘蛛糸の短剣','weapon',5,'盗賊 忍者 戦士','無'],
[2,'boneArcher','boneBow','骨の長弓','weapon',11,'狩人 盗賊 戦士 忍者 吟遊詩人','闇'],
[3,'minotaur','minotaurAxe','猛牛の戦斧','weapon',16,'戦士 君主 暗黒騎士','無'],
[4,'basilisk','basiliskRing','石眼の指輪','accessory',3,'*','無'],
[5,'vampire','vampireBlade','吸血鬼の剣','weapon',23,'戦士 侍 君主 暗黒騎士','闇'],
[6,'fireGiant','fireGiantArmor','炎巨人の鎧','armor',11,'戦士 僧侶 侍 君主 暗黒騎士','火'],
[7,'iceDragon','iceDragonStaff','氷竜の杖','weapon',18,'魔術師 僧侶 司教 召喚士 錬金術師','氷'],
[8,'archDemon','demonBlade','魔王の刃','weapon',36,'戦士 侍 君主 暗黒騎士 忍者','闇'],
[9,'behemoth','behemothArmor','巨獣の鎧','armor',15,'戦士 僧侶 侍 君主 暗黒騎士','無'],
[10,'elderLich','lichStaff','古代死霊の杖','weapon',25,'魔術師 僧侶 司教 召喚士 錬金術師','闇']
];
for(let [f,enemy,id,name,slot,power,jobsAllowed,element] of signatures200)shopItems.push({id,name,type:slot==='weapon'?'武器':slot==='armor'?'防具':'装飾品',slot,power,jobs:jobsAllowed,element,price:300+f*900,stock:0,rarity:Math.min(5,2+Math.floor(f/3)),floor:f,signature200:enemy,hit:slot==='weapon'?4:0,range:id==='boneBow'?3:slot==='weapon'&&id.endsWith('Staff')?2:1,attacks:1,acBonus:slot==='weapon'?0:-power});
const baseLoot200=loot197;
loot197=function(f,q){let eligible=shopItems.filter(d=>!d.signature200&&lootFloor197(d)<=f),tiers=[1,2,3,4,5].filter(t=>eligible.some(d=>(d.rarity||1)===t)),base=[65,24,8,2,1],t=pick197(tiers,t=>base[t-1]*Math.pow(1.45,q*(t-1))*Math.pow(1.12,(f-1)*(t-1)))||1,d=pick197(eligible.filter(d=>(d.rarity||1)===t),d=>Math.max(.08,Math.pow(.48,f-lootFloor197(d)))*(d.slot?1.3:1))||itemDef('potion');return {id:d.id,identified:false,cursed:false}};
const chest200=createChest;
createChest=function(force,b=null){let c=chest200(force,b),f=b?.floor||state.floor||1,ids=new Set(b?.groups?.flatMap(g=>g.members.map(e=>e.id))||[]),pool=shopItems.filter(d=>d.signature200&&d.floor<=f&&ids.has(d.signature200));if(pool.length&&chance(.18)){let d=pool[dice(pool.length)];c.items[c.items.length-1]={id:d.id,identified:false,cursed:false}}return c};


/* Ver.2.08 — dedicated monster portraits, with the previous atlas as fallback. */
const portrait201=new Set(["giantSpider","gnome","rogue","ghoul","mummy","ghost","abyssDragon","cryptSpider","darkMage","deathKnight","gargoyle","hellhound","livingArmor","slime","viper","giantBeetle","revenant","boneArcher","minotaur","harpy","medusa","troll","basilisk","caveWorm","crystalBat","rockElemental","vampire","lich","boneDragon","banshee","fireGiant","salamanderEnemy","magmaSlime","infernalSorcerer","frostGiant","iceDragon","snowWolf","iceGolem","frostWitch","archDemon","succubus","devil","imp","demonGuard","chaosKnight","behemoth","chimera","voidEye","chaosElemental","greaterDemon","elderLich","warGod","abyssHydra","doomKnight","abyssWatcher"]);
const sprite201=sprite;
// Ver.2.85: 地下5階の亡者の騎士に専用の騎士画像を割り当てる。
// Ver.2.84: 地下5階の怨念の兵士に専用の亡霊兵士画像を割り当てる。
// Ver.2.83: 地下4階の水晶の精霊に専用の精霊画像を割り当てる。
// Ver.2.80: cave spiders have their own explicit spider artwork, even in battles saved before this fix.
// The old generic beast atlas cell is a wolf; never display it when the portrait is unavailable.
sprite=function(e){if(e.id==='deep5_0')return '<div class="monster-icon" style="background-image:none!important" role="img" aria-label="'+esc(e.name)+'"><span style="display:block!important">⚔️</span><img class="monster-portrait201" src="./monsters/undeadKnight.webp" alt="'+esc(e.name)+'" width="640" height="640" decoding="async" onerror="this.hidden=true"></div>';if(e.id==='deep5_1')return '<div class="monster-icon" style="background-image:none!important" role="img" aria-label="'+esc(e.name)+'"><span style="display:block!important">👻</span><img class="monster-portrait201" src="./monsters/vengefulSoldier.webp" alt="'+esc(e.name)+'" width="640" height="640" decoding="async" onerror="this.hidden=true"></div>';if(e.id==='deep4_1')return '<div class="monster-icon" style="background-image:none!important" role="img" aria-label="'+esc(e.name)+'"><span style="display:block!important">🕷</span><img class="monster-portrait201" src="./monsters/giantSpider.webp" alt="'+esc(e.name)+'" width="640" height="640" decoding="async" onerror="this.hidden=true"></div>';if(e.id==='deep4_2')return '<div class="monster-icon" style="background-image:none!important" role="img" aria-label="'+esc(e.name)+'"><span style="display:block!important">💎</span><img class="monster-portrait201" src="./monsters/crystalSpirit.webp" alt="'+esc(e.name)+'" width="640" height="640" decoding="async" onerror="this.hidden=true"></div>';if(!portrait201.has(e.id))return sprite201(e);return sprite201(e).replace('</span></div>','</span><img class="monster-portrait201" src="./monsters/'+e.id+'.webp" alt="'+esc(e.name)+'" width="640" height="640" decoding="async" onerror="this.hidden=true"></div>')};

/* Ver.2.04: keep original command IDs and turn execution, add spell book displays. */
const battle204=battleUI;
battleUI=function(){battle204();if(view!=='battle'||state.battle?.phase!=='commands'||pending191(state.battle))return;for(let p of team().filter(able)){let select=$('spell-'+p.id),cmd=$('cmd-'+p.id);if(!select||!cmd)continue;let label=select.closest('label');if(!label)continue;let book=spellBook204(p,'battle',select);label.append(book);let refresh=()=>{if(cmd.value==='spell'&&!Array.from(select.options).some(o=>o.value===select.value&&!o.disabled)){let first=Array.from(select.options).find(o=>!o.disabled);if(first){select.value=first.value;select.dispatchEvent(new Event('change'))}else{cmd.value='defend';cmd.onchange?.()}}};cmd.addEventListener('change',refresh);refresh()}};
const camp204=adventureMenu;
adventureMenu=function(){camp204();if(view!=='menu')return;let caster=$('fieldCaster'),select=$('fieldSpell');if(!caster||!select)return;let container=document.createElement('div');select.closest('label').after(container);let refresh=()=>{let p=hero(caster.value);container.replaceChildren();if(p)container.append(spellBook204(p,'explore',select))};caster.addEventListener('change',refresh);refresh()};
/* Ver.2.05: explicit item handoff, independent of item-use target. */
function handoffReason205(from,it,to){if(!from||!it||!team().includes(from)||from.stranded)return '渡すことができません';if(it.cursed)return '呪われた道具';if(!to||!team().includes(to)||from===to)return '本人には渡せません';if(to.stranded)return '救出待ち';if(itemCount(to)>=ITEM_LIMIT)return '所持品が満杯';return ''}
/* Ver.2.82 — compare the receiving adventurer's equipment before transfer, without equipping it. */
function handoffEquipReason282(p,it,d){
 if(!canEquip(p,d))return '職業・装備条件が合わないため装備できません。';
 const eq=p.equipment||{},old=eq[d.slot],conflict=gripConflict242(p,d);
 if(old&&(old.cursed||itemDef(old)?.cursed))return '現在の装備は呪いのため外せません。';
 if(conflict)return conflict;
 if(eq.offhand&&(d.slot==='shield'||d.slot==='weapon'&&!dualSword223(p,it)))return '副武器を先に外してください。';
 if(heroStatus(p)!=='正常')return '現在の状態では装備変更できません。';
 return '';
}
function handoffEquipPreview282(p,it){
 if(!p||!it)return '';
 if(it.identified===false)return '<p class="handoff-equip-note282">未鑑定のため性能は比較できません。鑑定後に確認できます。</p>';
 const d=itemDef(it);if(!d?.slot)return '';
 const current=p.equipment?.[d.slot],old=current&&current.identified!==false?itemDef(current):null,known=!current||!!old;
 const oldName=current?itemName(current):d.slot==='weapon'?'素手':'未装備';
 const reason=handoffEquipReason282(p,it,d);
 const rows=[];
 function num(label,a,b,lower=false){
   const n=typeof a==='number'&&typeof b==='number'?b-a:null;
   const cls=n===null||n===0?'same282':(lower?n<0:n>0)?'better282':'worse282';
   const change=n===null?'比較不可':n===0?'変化なし':(n>0?'+':'')+n+' '+(cls==='better282'?'改善':lower?'悪化':'低下');
   rows.push([label,a,b,change,cls]);
 }
 function label(label,a,b){rows.push([label,a,b,a===b?'変化なし':'変更','same282']);}
 if(d.slot==='weapon'){
   const bare=p.job==='格闘家'?3+Math.floor(p.lv/2):1;
   num('武器威力',known?(old?.power||bare):'不明',d.power||1);
   num('射程',known?(old?.range||1):'不明',d.range||1);
   num('命中補正',known?(old?.hit||0):'不明',d.hit||0);
   num('基本攻撃回数',known?(old?.attacks||1):'不明',d.attacks||1);
   label('持ち方',known?(old?weaponGrip242(old):'素手'):'不明',weaponGrip242(d));
   label('属性',known?(old?.element||'無'):'不明',d.element||'無');
 }else{
   num('防御性能',known?(old?.power||0):'不明',d.power||0);
   const ac=armorClass(p);
   num('装備時AC（低いほど良い）',known?ac:'不明',known?ac+(old?.power||0)-(d.power||0):'不明',true);
 }
 label('特殊性能',known?(effectLabel244(old)||'なし'):'不明',effectLabel244(d)||'なし');
 const table='<table class="handoff-compare-table282"><thead><tr><th scope="col">項目</th><th scope="col">現在</th><th scope="col">装備後</th><th scope="col">変化</th></tr></thead><tbody>'+rows.map(([k,a,b,v,cls])=>'<tr><th scope="row">'+esc(k)+'</th><td>'+esc(a)+'</td><td>'+esc(b)+'</td><td class="'+cls+'">'+esc(v)+'</td></tr>').join('')+'</tbody></table>';
 let note='';
 if(d.slot==='weapon'&&p.equipment?.offhand&&dualSword223(p,it)){const off=p.equipment.offhand,offDef=off.identified!==false?itemDef(off):null;note='<p class="handoff-equip-note282">副武器：'+esc(itemName(off))+(offDef?'（威力 '+offDef.power+' → '+d.power+'）':'')+'。上の表は主武器として装備する場合の比較です。</p>'}
 return '<section class="handoff-equip282" aria-label="受取人の装備比較"><h4>'+esc(p.name)+'の'+esc(slotNames[d.slot]||d.type)+'比較</h4><div class="handoff-equip-names282"><div><small>現在の装備</small><strong>'+esc(oldName)+'</strong></div><span aria-hidden="true">→</span><div><small>渡す装備</small><strong>'+esc(itemName(it))+'</strong></div></div>'+(reason?'<p class="handoff-equip-warn282">装備条件：'+esc(reason)+' 数値は参考値です。渡すことはできます。</p>':'<p class="handoff-equip-ok282">装備可能</p>')+(d.cursed||it.cursed?'<p class="handoff-equip-warn282">この装備には呪いがあります。</p>':'')+table+note+'<p class="handoff-equip-note282">同じ装備枠を交換した場合の比較です。渡しても自動で装備されません。</p></section>';
}
function openHandoff205(from,index,anchor){let it=from?.inventory[index];if(!it)return;app.querySelector('#handoff205')?.remove();let panel=document.createElement('section');panel.id='handoff205';panel.className='handoff205';let others=team().filter(p=>p!==from);panel.innerHTML='<h3>道具を渡す</h3><div class="handoff-flow205"><div><small>渡す人</small><strong>'+esc(from.name)+'</strong><span>'+itemCount(from)+' / '+ITEM_LIMIT+' 個</span></div><div class="handoff-arrow205" aria-hidden="true">→</div><div><small>渡す道具</small><strong>'+esc(itemName(it))+'</strong></div></div><fieldset><legend>受け取る人を選択</legend><div class="handoff-recipients205">'+others.map(p=>{let reason=handoffReason205(from,it,p),count=itemCount(p);return '<button type="button" data-recipient205="'+p.id+'" aria-pressed="false" '+(reason?'disabled':'')+'><strong>'+esc(p.name)+'</strong><small>'+esc(p.job)+' Lv.'+p.lv+'</small><span>'+count+' / '+ITEM_LIMIT+' 個'+(reason?' ｜ '+esc(reason):' ｜ 空き '+(ITEM_LIMIT-count)+' 個')+'</span></button>'}).join('')+(!others.length?'<p>受け取れる仲間がいません。</p>':'')+'</div></fieldset><p class="handoff-preview205" role="status">受け取る仲間を選択してください。</p><div class="handoff-comparison282" aria-live="polite"></div><div class="row"><button type="button" class="primary" id="handoffDo205" disabled>この道具を渡す</button><button type="button" id="handoffCancel205">キャンセル</button></div>';anchor.after(panel);let target=null,execute=panel.querySelector('#handoffDo205'),preview=panel.querySelector('.handoff-preview205'),buttons=Array.from(panel.querySelectorAll('[data-recipient205]'));let available=buttons.some(b=>!b.disabled);if(!available)preview.textContent='受け取れる仲間がいません。所持品の空きを確認してください。';for(let button of buttons)button.onclick=()=>{let candidate=hero(button.dataset.recipient205);if(handoffReason205(from,it,candidate))return;target=candidate;for(let b of buttons)b.setAttribute('aria-pressed',String(b===button));preview.textContent=from.name+' → '+target.name+'：'+itemName(it)+'（受け取り後 '+(itemCount(target)+1)+' / '+ITEM_LIMIT+' 個）';panel.querySelector('.handoff-comparison282').innerHTML=handoffEquipPreview282(target,it);execute.disabled=false};panel.querySelector('#handoffCancel205').onclick=()=>{panel.remove();anchor.querySelector('[data-give]')?.focus()};execute.onclick=()=>{if(execute.disabled)return;let reason=handoffReason205(from,it,target);if(from.inventory[index]!==it||reason){preview.textContent=reason||'所持品が変更されました。道具を選び直してください。';execute.disabled=true;return}execute.disabled=true;let msg=from.name+' から '+target.name+' へ「'+itemName(it)+'」を渡しました。';if(transferItem(from,index,target)){inventoryUI(msg);app.querySelector('.handoff-result205')?.scrollIntoView({block:'nearest'})}else{preview.textContent='受け渡しできませんでした。所持品を確認してください。';execute.disabled=false}};panel.scrollIntoView({block:'nearest',behavior:'auto'});buttons.find(b=>!b.disabled)?.focus({preventScroll:true})}
const inventory205=inventoryUI;
inventoryUI=function(message=''){inventory205(message);let panel=app.querySelector('.camp-inventory192');if(!panel)return;let target=$('inventoryTarget');if(target){let label=target.closest('label');if(label){for(let node of Array.from(label.childNodes)){if(node.nodeType===3)node.textContent='道具を使用する相手（受け渡しとは別）';}label.hidden=!panel.querySelector('[data-use]')}}let status=panel.querySelector('[role="status"]');if(status&&message){status.classList.add('handoff-result205')}let hint=document.createElement('p');hint.className='handoff-hint205';hint.textContent='渡したい道具の「渡す」を押し、受け取る仲間を選んで確定してください。装備中の道具は先に外してください。';let first=panel.querySelector('.inventory-person192');if(first)first.before(hint);for(let group of panel.querySelectorAll('.inventory-person192')){if(!group.querySelector('[data-give]')){let empty=document.createElement('p');empty.className='muted';empty.textContent='渡せる未装備の道具はありません。';group.querySelector('summary')?.after(empty)}}for(let button of panel.querySelectorAll('[data-give]')){let [id,index]=button.dataset.give.split(':').map(Number),from=hero(id),it=from?.inventory[index];button.textContent='渡す →';button.setAttribute('aria-label',itemName(it)+'を渡す');if(it?.cursed){button.title='呪われた道具は渡せません';continue}button.onclick=()=>{let entry=button.closest('.entry');if(entry)openHandoff205(from,index,entry)}}};
/* Ver.2.13: cloud sync is optional; local storage remains authoritative until explicit migration. */
window.abyssCloudBridge={
 normal:()=>!sandboxMode&&!saveBlocked&&guard213(),
 blocked:()=>saveBlocked,
 read:()=>localStorage.getItem(key),
 validate:raw=>{let v=JSON.parse(raw);validateBackup(v);if(v.saveMode==='test'||v.roster.some(p=>p.demo))throw Error('検証データは同期できません');return v},
 apply:raw=>{if(sandboxMode||saveBlocked||!guard213())throw Error('通常モードで実行してください');let v=window.abyssCloudBridge.validate(raw),before=state,old=localStorage.getItem(key);if(old!==null)localStorage.setItem(key+'-cloud-recovery',old);try{state=v;migrate();state.saveMode='normal';if(!save213Local())throw Error('端末への保存に失敗しました');localSeen213=localStorage.getItem(key);resumeAdventure()}catch(e){state=before;if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);localSeen213=old;throw e}},
 recovery:()=>localStorage.getItem(key+'-cloud-recovery')
};
const save213Local=save;
let localSeen213;
try{localSeen213=localStorage.getItem(key)}catch(e){}
function guard213(){try{if(localStorage.getItem(key)!==localSeen213){reportStorageError(Error('別タブで通常セーブが更新されました。この画面を再読み込みしてください。'));return false}return true}catch(e){reportStorageError(e);return false}}
save=function(){if(saveBlocked||(!sandboxMode&&!guard213()))return false;if(!sandboxMode){state.saveMode='normal';if(JSON.stringify(state)===localSeen213)return true}let ok=save213Local();if(ok&&!sandboxMode){localSeen213=localStorage.getItem(key);window.abyssCloud?.changed()}return ok};
window.addEventListener('storage',e=>{if(e.key===key&&!sandboxMode){guard213();window.abyssCloud?.render()}});
const show213=show;
function lock220(){if(!saveBlocked)return;app.inert=true;if(document.getElementById('saveLock220'))return;const d=document.createElement('dialog');d.id='saveLock220';d.innerHTML='<h2>セーブを保護しました</h2><p>保存が停止されています。別タブの更新または端末の保存容量を確認して再読み込みしてください。</p><button>再読み込み</button>';const reload=d.querySelector('button');if(reload)reload.onclick=()=>location.reload();d.addEventListener?.('cancel',e=>e.preventDefault());document.body.append(d);d.showModal()}
const report220=reportStorageError;reportStorageError=function(e){report220(e);lock220()};
show=function(name,html){show213(name,html);if(saveBlocked)lock220();window.abyssCloud?.render()};
/* Ver.2.22: tavern roster inspection and shared facility treasury. */
function availableTown222(p){return !!p&&state.roster.includes(p)&&!p.stranded&&!['死亡','灰化','ロスト','石化','麻痺'].includes(heroStatus(p))}
function townTransferReason222(from,it,to){if(!availableTown222(from)||!it)return '渡すことができません';if(it.cursed)return '呪われた道具';if(!availableTown222(to)||from===to)return '受け取れない冒険者';if(itemCount(to)>=ITEM_LIMIT)return '所持品が満杯';return ''}
function townTransfer222(from,index,to){const it=from?.inventory[index];if(townTransferReason222(from,it,to)||saveBlocked)return false;from.inventory.splice(index,1);to.inventory.push(it);if(!save()){to.inventory.pop();from.inventory.splice(index,0,it);return false}return true}
function collectTownGold222(target){if(saveBlocked||!availableTown222(target)||!state.party.includes(target.id))return false;const before=state.roster.map(p=>[p,p.gold]),treasury=state.gold;shopAction(state,target,'pool');if(!save()){for(const [p,g] of before)p.gold=g;state.gold=treasury;return false}return true}
function goldPanel222(panel,refresh){if(!panel)return;const members=team().filter(availableTown222),section=document.createElement('section');section.className='royal-quest town-gold222';section.innerHTML='<h3>所持金を集める</h3><p>集金可能額：'+(members.reduce((n,p)=>n+p.gold,0)+(state.gold||0)).toLocaleString('ja-JP')+' G（街の預かり金 '+(state.gold||0).toLocaleString('ja-JP')+' G を含む）</p>'+ (members.length?'<label>集金先<select class="gold-target222">'+members.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ '+p.gold.toLocaleString('ja-JP')+' G</option>').join('')+'</select></label><button type="button" class="primary gold-do222">所持金を集める</button><p class="muted">正常なパーティーメンバーと街の預かり金を選択した冒険者に集めます。</p>':'<p>正常なパーティーメンバーを編成してください。</p>');const anchor=panel.querySelector('h2');if(anchor)anchor.after(section);else panel.prepend(section);const button=section.querySelector('.gold-do222');if(button)button.onclick=()=>{const target=hero(section.querySelector('select').value);if(!availableTown222(target))return;ask(target.name+'にパーティーの所持金と街の預かり金を集めますか？',()=>{if(collectTownGold222(target))refresh('所持金を '+target.name+' に集めました。');else refresh('集金できませんでした。保存状態を確認してください。')})}}
function tavernRoster222(message=''){show('tavernRoster','<section class="panel">'+title('酒場・冒険者の状態と所持品')+'<p class="muted">パーティーに入っていない待機中の冒険者も確認できます。道具を渡すには正常で救出待ちでない冒険者を選んでください。</p><p role="status" class="gold">'+esc(message)+'</p>'+state.roster.map(p=>'<details class="hero-card192" data-roster222="'+p.id+'" open><summary><span class="hero-name192"><small>'+(state.party.includes(p.id)?'パーティー':'待機・治療・救出待ち')+' ／ '+esc(p.job)+' Lv.'+p.lv+'</small><strong>'+esc(p.name)+'</strong></span><span>HP '+p.hp+'/'+p.maxHp+' ／ '+condition(p)+(p.stranded?' ／ 救出待ち':'')+'</span></summary>'+memberDetails192(p)+'<h4>道具の受け渡し</h4>'+((p.inventory||[]).map((it,i)=>'<div class="entry"><strong>'+esc(itemName(it))+'</strong><button type="button" data-town-give222="'+p.id+':'+i+'" '+(!availableTown222(p)||it.cursed?'disabled':'')+'>渡す →</button></div>').join('')||'<p>渡せる未装備の道具はありません。</p>')+'</details>').join('')+'<button id="tavernBack222">← 酒場へ戻る</button></section>');$('tavernBack222').onclick=()=>tavern();for(const b of app.querySelectorAll('[data-town-give222]'))b.onclick=()=>{const [id,i]=b.dataset.townGive222.split(':').map(Number),from=hero(id),it=from?.inventory[i];if(!it||!availableTown222(from)||it.cursed)return;app.querySelector('#townHandoff222')?.remove();const box=document.createElement('section');box.id='townHandoff222';box.className='handoff205';const others=state.roster.filter(p=>p!==from);box.innerHTML='<h3>'+esc(itemName(it))+'を渡す</h3><label>受け取る冒険者<select><option value="">選択してください</option>'+others.map(p=>{const reason=townTransferReason222(from,it,p);return '<option value="'+p.id+'" '+(reason?'disabled':'')+'>'+esc(p.name)+'（'+itemCount(p)+'/'+ITEM_LIMIT+'）'+(reason?' ／ '+esc(reason):'')+'</option>'}).join('')+'</select></label><p role="status">渡す人：'+esc(from.name)+'</p><div class="row"><button class="primary" disabled>この道具を渡す</button><button>キャンセル</button></div>';b.closest('.entry').after(box);const sel=box.querySelector('select'),[ok,cancel]=box.querySelectorAll('button');sel.onchange=()=>{const to=hero(sel.value);ok.disabled=!!townTransferReason222(from,it,to);box.querySelector('[role=status]').textContent=ok.disabled?'受け取れる冒険者を選択してください。':from.name+' → '+to.name+' ／ '+itemName(it)};cancel.onclick=()=>box.remove();ok.onclick=()=>{const to=hero(sel.value);if(from.inventory[i]!==it||!to||townTransferReason222(from,it,to))return;ok.disabled=true;if(townTransfer222(from,i,to))tavernRoster222(from.name+' から '+to.name+' へ '+itemName(it)+' を渡しました。');else tavernRoster222('受け渡しできませんでした。')};box.scrollIntoView({block:'nearest'})}}
const tavern222=tavern;
tavern=function(message=''){tavern222();const panel=app.querySelector('.panel');if(!panel)return;goldPanel222(panel,tavern);const section=document.createElement('section');section.className='royal-quest';section.innerHTML='<h3>冒険者管理</h3>'+ (typeof message==='string'&&message?'<p role="status">'+esc(message)+'</p>':'')+'<button class="primary" type="button">状態・装備・所持品・道具の受け渡し</button>';section.querySelector('button').onclick=()=>tavernRoster222();const overview=panel.querySelector('.tavern-overview192');if(overview)overview.before(section);else panel.appendChild(section)};
const rest222=restUI;
restUI=function(stable,message=''){rest222(stable,message);if(!stable)goldPanel222(app.querySelector('.panel'),msg=>restUI(false,esc(msg)))};
const temple222=temple;
temple=function(message=''){temple222(message);goldPanel222(app.querySelector('.panel'),temple)};

/* Ver.2.23: Samurai's additional, non-inheritable dual wield skill. */
const dualSkill223={id:'dualWield',name:'二刀流',job:'侍',inheritable:false,description:'前衛専用。主武器と副武器に片手持ちの剣・刀を装備（盾との併用不可）。通常攻撃は両手で各1回、特殊技能の二刀流は主武器2回＋副武器1回。'};
function dualSword223(p,it){const d=itemDef(it);return !!it&&it.identified!==false&&!it.cursed&&!d?.cursed&&d?.slot==='weapon'&&d.hands===1&&d.range!==3&&/剣|刀|刃/.test(d.name)&&canEquip(p,d)}
function dualWeapons223(p){if(p.job!=='侍')return {reason:'侍専用技能です。'};if(p.equipment?.shield)return {reason:'盾を外してください。'};const main=p.equipment?.weapon;if(!dualSword223(p,main))return {reason:'鑑定済みの剣・刀を装備してください。'};const off=p.equipment?.offhand;if(!dualSword223(p,off))return {reason:'副武器に鑑定済みの剣・刀を装備してください。'};return {main,off}}
const normalize223=normalizeHero;
normalizeHero=function(p){normalize223(p);if(p.job==='侍'&&!p.skills.some(x=>x.id===dualSkill223.id))p.skills.push({...dualSkill223});return p};
const skills223=skillAvailable;
skillAvailable=function(p){const list=skills223(p).filter(s=>s.id!==dualSkill223.id);if(p.job==='侍')list.splice(1,0,dualSkill223);return list};
const skillUse223=useSkill;
useSkill=function(p,c){if(c.skill!==dualSkill223.id)return skillUse223(p,c);if(!state.battle||!able(p))return false;const weapons=dualWeapons223(p);if(weapons.reason){eventLog(p.name+'：二刀流を使えません。'+weapons.reason);return false}if(!living().slice(0,3).includes(p)){eventLog(p.name+'：二刀流は前衛専用です。');return false}const b=state.battle,first=b.groups.findIndex(g=>g.members.some(enemyAlive));if(first<0)return false;const requested=Number(c.group),group=b.groups[requested]?.members.some(enemyAlive)?requested:first;if(group!==first){eventLog(p.name+'：二刀流は最前列の敵専用です。');return false}eventLog(p.name+'：二刀流（'+itemName(weapons.main)+' ＋ '+itemName(weapons.off)+'）');const main=p.equipment.weapon;try{for(const w of [weapons.main,weapons.main,weapons.off]){const target=b.groups[group].members.find(enemyAlive);if(!target)break;p.equipment.weapon=w;const damage=physical(p,target);target.hp=Math.max(0,target.hp-damage);logBattle(p.name+'（'+itemName(w)+'） → '+target.name+'：'+(damage?damage+'ダメージ':'攻撃を外した'))}}finally{p.equipment.weapon=main}return true};
const battle223=battleUI;
battleUI=function(){battle223();if(view!=='battle'||state.battle?.phase!=='commands')return;for(const p of team().filter(p=>able(p)&&p.job==='侍')){const select=$('skill-'+p.id),option=select?.querySelector('option[value="dualWield"]');if(!option)continue;const w=dualWeapons223(p),reason=w.reason||(!living().slice(0,3).includes(p)?'前衛専用':'');option.textContent=reason?'二刀流（'+reason+'）':'二刀流（'+itemName(w.main)+'＋'+itemName(w.off)+'）';option.disabled=!!reason;if(option.disabled&&select.value==='dualWield')select.value='iaido'}};
jobDescriptions['侍'][1]+=' 固有技能：二刀流（剣・刀2本、盾なし、前衛専用）。';

/* Ver.2.24: dedicated defeat screen, existing rescue rules retained. */
function defeatScreen224(info){const people=info.ids.map(id=>hero(id)).filter(Boolean);show('defeat','<section class="panel defeat224"><div class="defeat-art224"><img src="./wipe.webp?v=2.25" alt="全滅。冒険者たちは力尽きた……" onerror="this.hidden=true"><div class="defeat-heading224"><h2>全 滅</h2><p>冒険者たちは力尽きた……</p></div></div><h3>地下'+info.floor+'階でパーティーが倒れました</h3><p>救出地点：座標 '+info.x+', '+info.y+'</p><div class="defeat-roster224">'+people.map(p=>'<p><strong>'+esc(p.name)+'</strong> ｜ '+esc(p.job)+' Lv.'+p.lv+' ｜ '+condition(p)+'</p>').join('')+'</div><p>倒れた冒険者は迷宮に残っています。街で新しいパーティーを編成し、同じ地点へ救出に向かってください。</p><button id="defeatTown224" class="primary">街へ戻る・救出の準備</button></section>');$('defeatTown224').onclick=()=>{delete state.defeat224;if(save())town()};}
const wipe224=wipeParty;
wipeParty=function(){const d=dungeonState(),ids=team().map(p=>p.id);if(!ids.length)return false;const info={floor:state.floor||1,x:d.x,y:d.y,ids};state.defeat224=info;wipe224();if(!saveBlocked)defeatScreen224(info)};
const resume224=resumeAdventure;
resumeAdventure=function(){const info=state.defeat224;if(info&&Array.isArray(info.ids)&&!state.party.length&&!state.battle&&state.rescues?.some(r=>r.floor===info.floor&&r.x===info.x&&r.y===info.y&&info.ids.every(id=>r.ids.includes(id))))return defeatScreen224(info);delete state.defeat224;return resume224()};
const music224=musicSceneFor;
musicSceneFor=function(name){return name==='defeat'?'defeat':music224(name)};

/* Ver.2.26: true offhand equipment and normal dual-wield attacks. */
slotNames.weapon='主武器';slotNames.offhand='副武器';
function offhandReason226(p,it){if(p?.job!=='侍')return '侍専用です。';if(!dualSword223(p,it))return '鑑定済みで呪われていない剣・刀が必要です。';if(p.equipment?.shield)return '盾を先に外してください。';if(!dualSword223(p,p.equipment?.weapon))return '主武器に剣・刀を装備してください。';if(p.equipment?.offhand&&(p.equipment.offhand.cursed||itemDef(p.equipment.offhand)?.cursed))return '副武器が呪われています。';return ''}
function equipOffhand226(p,index){if(saveBlocked||!p||!state.roster.includes(p)||p.stranded||heroStatus(p)!=='正常')return '装備できません。';const it=p.inventory[index],reason=offhandReason226(p,it);if(reason)return reason;const old=p.equipment.offhand;p.inventory.splice(index,1);if(old)p.inventory.push(old);p.equipment.offhand=it;if(!save()){if(old){p.inventory.pop();p.equipment.offhand=old}else delete p.equipment.offhand;p.inventory.splice(index,0,it);return '保存できませんでした。'}return itemName(it)+'を副武器に装備しました。'}
function removeOffhand226(p){if(saveBlocked||!p||!state.roster.includes(p)||p.stranded||heroStatus(p)!=='正常')return '装備できません。';const it=p.equipment.offhand;if(!it)return '副武器がありません。';if(it.cursed||itemDef(it)?.cursed)return '呪いにより外せません。';delete p.equipment.offhand;p.inventory.push(it);if(!save()){p.inventory.pop();p.equipment.offhand=it;return '保存できませんでした。'}return '副武器を外しました。'}
const shopAction226=shopAction;
shopAction=function(s,p,op,index){if(p?.equipment?.offhand){if(op==='equip'){const d=itemDef(p.inventory[index]);if(d?.slot==='shield')return '副武器を先に外してください。';if(d?.slot==='weapon'&&!dualSword223(p,p.inventory[index]))return '副武器を先に外してください。'}if(op==='unequip'&&index==='weapon')return '副武器を先に外してください。'}return shopAction226(s,p,op,index)};
const validate226=validateBackup;
validateBackup=function(s){validate226(s);for(const p of s.roster){if(p.equipment?.offhand&&(p.job!=='侍'||p.equipment.shield||!dualSword223(p,p.equipment.weapon)||!dualSword223(p,p.equipment.offhand)))throw Error('二刀流装備が不正です')}return true};
const attack226=attackHero;
attackHero=function(p,c){const w=dualWeapons223(p);if(w.reason||!living().slice(0,3).includes(p))return attack226(p,c);const b=state.battle,first=b.groups.findIndex(g=>g.members.some(enemyAlive));if(first<0)return;const group=b.groups[Number(c.group)]?.members.some(enemyAlive)?Number(c.group):first;if(group!==first)return attack226(p,c);const original=p.equipment.weapon;try{for(const it of [w.main,w.off]){const target=b.groups[group].members.find(enemyAlive);if(!target)break;p.equipment.weapon=it;const damage=physical(p,target);target.hp=Math.max(0,target.hp-damage);logBattle(p.name+'（'+itemName(it)+'） → '+target.name+'：'+(damage?damage+'ダメージ':'攻撃を外した'))}}finally{p.equipment.weapon=original}};
function offhandPanel226(p,refresh){const section=document.createElement('section');section.className='royal-quest';section.innerHTML='<h3>侍の二刀流装備</h3><p>主武器：'+esc(p.equipment.weapon?itemName(p.equipment.weapon):'未装備')+'</p><p>副武器：'+esc(p.equipment.offhand?itemName(p.equipment.offhand):'未装備')+'</p><p class="muted">'+esc(dualWeapons223(p).reason||'二刀流有効：通常攻撃2回／特殊技能3回')+'</p>'+p.inventory.map((it,i)=>dualSword223(p,it)?'<button type="button" data-offhand226="'+i+'" '+(offhandReason226(p,it)?'disabled':'')+'>'+esc(itemName(it))+'を副武器に装備</button>':'').join('')+(p.equipment.offhand?'<button type="button" data-removeoff226>副武器を外す</button>':'');for(const b of section.querySelectorAll('[data-offhand226]'))b.onclick=()=>refresh(equipOffhand226(p,+b.dataset.offhand226));const remove=section.querySelector('[data-removeoff226]');if(remove)remove.onclick=()=>refresh(removeOffhand226(p));return section}
const shopUI226=shop;
shop=function(id,mode='buy',message=''){shopUI226(id,mode,message);const select=$('shopHero'),p=select&&hero(select.value);if(mode==='equip'&&p?.job==='侍'){const panel=select.closest('.panel');if(panel)select.closest('label').after(offhandPanel226(p,msg=>shop(p.id,'equip',msg)))}};
const tavernRoster226=tavernRoster222;
tavernRoster222=function(message=''){tavernRoster226(message);for(const p of state.roster.filter(p=>p.job==='侍'&&!p.stranded&&heroStatus(p)==='正常')){const card=app.querySelector('[data-roster222="'+p.id+'"]');if(card)card.appendChild(offhandPanel226(p,tavernRoster222))}};
const inventoryUI226=inventoryUI;
inventoryUI=function(message=''){inventoryUI226(message);const panel=app.querySelector('.camp-inventory192');if(!panel)return;for(const p of team().filter(p=>p.job==='侍'&&heroStatus(p)==='正常'&&!p.stranded))panel.insertBefore(offhandPanel226(p,inventoryUI),$('inventoryBack'))};

/* Ver.2.27: remove equipment in camp and tavern without visiting a shop. */
function unequipReason227(p,slot){
 if(!p||!state.roster.includes(p)||p.stranded||heroStatus(p)!=='正常')return '装備を変更できない状態です。';
 if(state.battle)return '戦闘中は装備を変更できません。';
 const item=p.equipment?.[slot];
 if(!item||!itemDef(item))return '装備がありません。';
 if(item.cursed||itemDef(item).cursed)return '呪いにより外せません。';
 if(slot==='weapon'&&p.equipment.offhand)return '副武器を先に外してください。';
 return '';
}
function unequip227(p,slot){
 if(saveBlocked)return '保存が停止されています。';
 const reason=unequipReason227(p,slot);if(reason)return reason;
 const it=p.equipment[slot];const count=itemCount(p);
 if(count>ITEM_LIMIT)return '所持品の上限を確認してください。';
 delete p.equipment[slot];p.inventory.push(it);
 if(!save()){p.inventory.pop();p.equipment[slot]=it;return '保存できませんでした。'}
 return (slotNames[slot]||'その他の装備')+'：'+itemName(it)+'を外しました。';
}
function equipmentPanel227(p,refresh){
 const section=document.createElement('section');section.className='gear-panel227';
 const items=Object.entries(p.equipment||{}).filter(([,it])=>it);
 section.innerHTML='<h4>装備を外す</h4><p class="muted">外した装備は所持品へ戻ります（装備を含む '+itemCount(p)+' / '+ITEM_LIMIT+' 個）。</p>'+ (items.length?items.map(([slot,it])=>{const reason=unequipReason227(p,slot);return '<div class="gear-row227"><div><small>'+esc(slotNames[slot]||'その他の装備')+'</small><strong>'+itemButton246(it)+'</strong>'+(reason?'<small>'+esc(reason)+'</small>':'')+'</div><button type="button" data-unequip227="'+esc(slot)+'" '+(reason||saveBlocked?'disabled':'')+'>外す</button></div>'}).join(''):'<p class="muted">装備なし</p>');
 for(const b of section.querySelectorAll('[data-unequip227]'))b.onclick=()=>{const slot=b.dataset.unequip227;if(unequipReason227(p,slot)||saveBlocked)return;b.disabled=true;refresh(unequip227(p,slot))};
 return section;
}
const camp227=inventoryUI;
inventoryUI=function(message=''){
 camp227(message);
 const panel=app.querySelector('.camp-inventory192');if(!panel)return;
 const groups=Array.from(panel.querySelectorAll('.inventory-person192'));
 team().forEach((p,i)=>{const group=groups[i];if(group){group.appendChild(equipmentPanel227(p,inventoryUI));}});
};
const tavern227=tavernRoster222;
tavernRoster222=function(message=''){
 tavern227(message);
 for(const p of state.roster){const card=app.querySelector('[data-roster222="'+p.id+'"]');if(card)card.appendChild(equipmentPanel227(p,tavernRoster222));}
};

/* Ver.2.28: poison and silence wear off safely in town. */
function clearTownAilments228(s){
 if(s.battle||s.chest||s.explore?.active)return [];
 const healed=[];
 for(const p of s.roster){
  if(p.stranded||p.hp<=0||['死亡','灰化','ロスト'].includes(p.status)||!p.effects)continue;
  const names=[];
  for(const [key,label] of [['poison','毒'],['silence','沈黙']]){
   if(Object.prototype.hasOwnProperty.call(p.effects,key)){delete p.effects[key];names.push(label)}
  }
  if(names.length)healed.push({p,names});
 }
 return healed;
}
function cureTownAndSave228(){
 if(saveBlocked||(!sandboxMode&&!guard213()))return [];
 const previous=state.roster.map(p=>[p,{...p.effects}]);
 const healed=clearTownAilments228(state);
 if(healed.length&&!save()){for(const [p,effects] of previous)if(healed.some(x=>x.p===p))p.effects=effects;return []}
 return healed;
}
const town228=town;
town=function(){
 const healed=cureTownAndSave228();town228();
 if(healed.length&&view==='town'){
  const panel=app.querySelector('.town');if(panel){const note=document.createElement('p');note.className='gold';note.setAttribute('role','status');note.textContent='街に帰還し、'+healed.map(x=>x.p.name+'（'+x.names.join('・')+'）').join('、')+'が回復しました。';panel.appendChild(note)}
 }
};

/* Ver.2.29: passive chest trap expertise is separate from battle skills. */
for(const job of ['盗賊','忍者','狩人','吟遊詩人']){
 const profile=trapProfiles229[job];
 jobDescriptions[job][1]+=' 宝箱の罠発見・解除技能（成功率上限'+Math.round(profile.cap*100)+'%）。';
}
const member229=memberDetails192;
memberDetails192=function(p){const profile=trapProfiles229[p.job];return member229(p)+(profile?'<p class="muted">探索技能：罠発見・罠解除（成功率上限 '+Math.round(profile.cap*100)+'%）</p>':'')};
const detail229=detail;
detail=function(id){detail229(id);const p=hero(id),profile=p&&trapProfiles229[p.job];if(profile){const n=document.createElement('section');n.className='panel';n.innerHTML='<h3>探索技能</h3><p>罠発見・罠解除：成功率上限 '+Math.round(profile.cap*100)+'%。レベル、素早さ、運、宝箱難易度により変動します。</p>';app.appendChild(n)}};

/* Ver.2.30: independent alchemy spell school. */
const alchemyRows230=[
 ['alcAcid','アシッド',1,'enemy','damage',12,'無','腐食液で敵1体を攻撃'],
 ['alcTonic','ヒールポーション',1,'ally','heal',12,'無','味方1人のHPを回復'],
 ['alcAntidote','アンチドート',2,'ally','curePoison',0,'無','味方1人の毒を解除'],
 ['alcBomb','フレイムボム',2,'enemyGroup','damage',18,'火','敵1グループに火属性攻撃'],
 ['alcSmoke','スモーク',3,'enemyGroup','blind',0,'無','敵1グループの命中率を低下'],
 ['alcIron','アイアンコート',3,'party','ac',2,'無','味方全員のACを2低下（5ターン）'],
 ['alcFrost','フロストボム',4,'enemyGroup','damage',30,'氷','敵1グループに氷属性攻撃'],
 ['alcRegen','リカバリーポーション',4,'ally','heal',35,'無','味方1人のHPを回復'],
 ['alcThunder','サンダーボム',5,'enemyGroup','damage',42,'雷','敵1グループに雷属性攻撃'],
 ['alcCatalyst','カタリスト',5,'party','attack',5,'無','味方全員の攻撃力を5増加（5ターン）'],
 ['alcElixir','エリクサー',6,'party','heal',42,'無','味方全員のHPを回復'],
 ['alcBarrier','エレメントバリア',6,'party','resist',.35,'無','味方全員の属性被害を35%軽減（5ターン）'],
 ['alcNova','アルケミーノヴァ',7,'allEnemies','damage',68,'無','敵全体に無属性攻撃'],
 ['alcPanacea','パナケア',7,'party','recovery',0,'無','味方全員の毒・麻痺・石化などを解除（蘇生なし）']
];
for(const [id,name,level,target,effect,power,element,description] of alchemyRows230){
 spellDefinitions.push({id,name,school:'錬金系',level,target,effect,power,element,description,success:effect==='blind'?.75:1,scenes:['heal','curePoison','recovery'].includes(effect)?['battle','explore']:['battle'],duration:['ac','attack','resist'].includes(effect)?5:3,cost:1});
}
jobDescriptions['錬金術師'][0]='後衛・錬金魔法と調合';
jobDescriptions['錬金術師'][1]='独自の錬金系魔法で爆薬・薬液・防御や攻撃の補助を行う。Lv.1から習得し、2レベルごとに新しい魔法レベルを解放。応急調合も使用可能。';
const normalize230=normalizeHero;
normalizeHero=function(p){normalize230(p);if(!p.alchemyMigrated230){
 if(p.job==='錬金術師')for(let i=0;i<7;i++){const q=magicQuota(p.job,'錬金系',p.lv,i);if(!q)continue;const old=p.magicUses['錬金系'][i];p.magicUses['錬金系'][i]=Math.max(old,q);p.magicRemaining['錬金系'][i]=Math.min(p.magicUses['錬金系'][i],p.magicRemaining['錬金系'][i]+Math.max(0,q-old));for(const m of spellDefinitions.filter(m=>m.school==='錬金系'&&m.level===i+1))if(!p.spells.includes(m.id))p.spells.push(m.id)}
 p.alchemyMigrated230=true;
 }return p};

/* Ver.2.31: unified two-slot equipment editor for Samurai. */
function dualPlan231(p,mainIndex,offIndex){
 if(!p||p.job!=='侍'||!state.roster.includes(p)||p.stranded||heroStatus(p)!=='正常'||state.battle)return {reason:'装備を変更できない状態です。'};
 const pool=[p.equipment.weapon,p.equipment.offhand,...p.inventory],main=pool[mainIndex],off=offIndex===-1?null:pool[offIndex];
 if(!Number.isInteger(mainIndex)||!dualSword223(p,main)||offIndex!==-1&&(!Number.isInteger(offIndex)||!dualSword223(p,off)||mainIndex===offIndex))return {reason:'別々の剣・刀を選んでください。'};
 const locked=it=>it&&(it.cursed||itemDef(it)?.cursed);
 if(locked(p.equipment.weapon)||locked(p.equipment.offhand)||off&&locked(p.equipment.shield))return {reason:'呪われた装備は外せません。'};
 const equipment={...p.equipment,weapon:main};delete equipment.offhand;
 if(off){equipment.offhand=off;delete equipment.shield}
 const inventory=pool.filter((it,i)=>it&&i!==mainIndex&&i!==offIndex);
 if(off&&p.equipment.shield)inventory.push(p.equipment.shield);
 if(inventory.length+Object.values(equipment).filter(Boolean).length>ITEM_LIMIT)return {reason:'所持品の上限を超えています。'};
 return {equipment,inventory,main,off};
}
function applyDual231(p,mainIndex,offIndex){if(saveBlocked)return '保存が停止されています。';const plan=dualPlan231(p,mainIndex,offIndex);if(plan.reason)return plan.reason;const oldEquipment=p.equipment,oldInventory=p.inventory;p.equipment=plan.equipment;p.inventory=plan.inventory;if(!save()){p.equipment=oldEquipment;p.inventory=oldInventory;return '保存できませんでした。'}return plan.off?'二刀流の装備が完了しました。':'主武器を装備しました。'}
offhandPanel226=function(p,refresh){
 const section=document.createElement('section');section.className='royal-quest dual-panel231';
 const pool=[p.equipment.weapon,p.equipment.offhand,...p.inventory],choices=pool.map((it,i)=>({it,i})).filter(x=>dualSword223(p,x.it));
 const label=x=>itemName(x.it)+'（威力 '+itemDef(x.it).power+'／'+(x.i===0?'現在の主武器':x.i===1?'現在の副武器':'所持品 '+(x.i-1))+'）';
 const options=choices.map(x=>'<option value="'+x.i+'">'+esc(label(x))+'</option>').join('');
 section.innerHTML='<h3>侍の二刀流・武器設定</h3><p class="dual-status231 '+(!dualWeapons223(p).reason?'dual-on231':'')+'">'+(!dualWeapons223(p).reason?'二刀流 発動中':'二刀流 未設定')+'</p><div class="dual-slots231"><div><small>現在の主武器</small><strong>'+esc(p.equipment.weapon?itemName(p.equipment.weapon):'未装備')+'</strong></div><div><small>現在の副武器</small><strong>'+esc(p.equipment.offhand?itemName(p.equipment.offhand):'未装備')+'</strong></div></div><p>① 主武器と副武器を選ぶ　② 装備を確定</p><label>主武器<select data-main231><option value="-1">選択してください</option>'+options+'</select></label><label>副武器<select data-off231><option value="-1">装備しない</option>'+options+'</select></label><p class="muted" data-preview231 role="status"></p><button type="button" class="primary" data-apply231>選んだ武器を装備する</button><p class="muted">片手持ちの剣・刀2本で通常攻撃2回、特殊技能3回。盾は二刀流確定時に所持品へ戻ります。</p>';
 const main=section.querySelector('[data-main231]'),off=section.querySelector('[data-off231]'),btn=section.querySelector('[data-apply231]'),preview=section.querySelector('[data-preview231]');
 main.value=String(choices.some(x=>x.i===0)?0:choices[0]?.i??-1);
 off.value=String(choices.some(x=>x.i===1)?1:choices.find(x=>x.i!==+main.value)?.i??-1);
 function update(){for(const o of off.options)o.disabled=o.value!=='-1'&&o.value===main.value;if(off.value===main.value&&main.value!=='-1')off.value='-1';const plan=dualPlan231(p,+main.value,+off.value);btn.disabled=!!plan.reason||saveBlocked;preview.textContent=plan.reason||(plan.off?'主武器：'+itemName(plan.main)+' ＋ 副武器：'+itemName(plan.off)+(p.equipment.shield?' ／ 盾を外します':''):'主武器のみ：'+itemName(plan.main));if(!choices.length)preview.textContent='鑑定済みの剣・刀を用意してください。';else if(choices.length===1&&!plan.reason)preview.textContent+=' ／ 二刀流にはもう1本必要です。';}
 main.onchange=off.onchange=update;update();
 btn.onclick=()=>{const a=+main.value,b=+off.value,plan=dualPlan231(p,a,b);if(plan.reason||saveBlocked)return;const run=()=>refresh(applyDual231(p,a,b));if(plan.off&&p.equipment.shield)ask('盾を外して所持品へ戻し、二刀流にしますか？',run);else run()};
 return section;
};
const camp231=inventoryUI;
inventoryUI=function(message=''){camp231(message);const panel=app.querySelector('.camp-inventory192');if(!panel)return;const groups=Array.from(panel.querySelectorAll('.inventory-person192'));const samurai=team().filter(p=>p.job==='侍'&&heroStatus(p)==='正常'&&!p.stranded);const editors=Array.from(panel.querySelectorAll('.dual-panel231'));samurai.forEach((p,i)=>{const group=groups[team().indexOf(p)];if(group&&editors[i])group.querySelector('summary')?.after(editors[i])})};
const shop231=shop;
shop=function(id,mode='buy',message=''){shop231(id,mode,message);const p=hero($('shopHero')?.value);if(p?.job==='侍'&&mode==='equip'){for(const b of app.querySelectorAll('[data-shop^="equip:"]')){const it=p.inventory[+b.dataset.shop.split(':')[1]];if(dualSword223(p,it)){b.textContent='主武器に装備';}}}};

/* Ver.2.35: category-first chest loot, with identified consumables. */
function lootCategory235(d){return d.slot==='weapon'?'weapon':d.slot==='accessory'?'accessory':d.slot?'armor':'consumable'}
const lootWeights235={weapon:30,armor:30,accessory:15,consumable:25};
function loot235(f,q,category=null){
 const eligible=shopItems.filter(d=>!d.signature200&&lootFloor197(d)<=f),categories=Object.keys(lootWeights235).filter(k=>eligible.some(d=>lootCategory235(d)===k));
 const chosen=categories.includes(category)?category:pick197(categories,k=>lootWeights235[k]),pool=eligible.filter(d=>lootCategory235(d)===chosen);
 const tiers=[1,2,3,4,5].filter(t=>pool.some(d=>(d.rarity||1)===t)),base=[65,24,8,2,1],tier=pick197(tiers,t=>base[t-1]*Math.pow(1.45,q*(t-1))*Math.pow(1.12,(f-1)*(t-1)));
 const d=pick197(pool.filter(d=>(d.rarity||1)===tier),d=>Math.max(.08,Math.pow(.48,f-lootFloor197(d))))||itemDef('potion');
 return {id:d.id,identified:!d.slot,cursed:false};
}
loot197=loot235;
const createChest235=createChest;
createChest=function(force,b=null){
 const c=createChest235(force,b),f=Math.max(1,Math.min(10,b?.floor||state.floor||1)),q=quality197(b,f);
 if(c.items.length>=2&&c.items.every(it=>lootCategory235(itemDef(it))==='weapon')){
  const i=c.items.findIndex(it=>!itemDef(it)?.signature200);
  const eligible=shopItems.filter(d=>!d.signature200&&lootFloor197(d)<=f&&lootCategory235(d)!=='weapon');
  if(i>=0&&eligible.length){const categories=Object.keys(lootWeights235).filter(k=>k!=='weapon'&&eligible.some(d=>lootCategory235(d)===k));c.items[i]=loot235(f,q,pick197(categories,k=>lootWeights235[k]))}
 }
 return c;
};

/* Ver.2.36: architectural room boundaries and framed doors, keeping all saved tile coordinates. */
const walls236={};
function roomArchitecture236(m,oldEdges,rooms,one){
 const key=edgeKey184,edges=oldEdges.filter(([x,y,a,b])=>m[y][x]==='S'||m[y][x]==='L'||one[key(x,y,a,b)]).map(e=>e.slice()),walls=new Set();
 // Preserve the old one-way and hidden passage IDs; ordinary doors move from room centers to their perimeter.
 const walk=(x,y)=>m[y]?.[x]!==undefined&&m[y][x]!=='#';
 const normal=(x,y)=>walk(x,y)&&m[y][x]!=='S';
 const all=[];for(let y=0;y<20;y++)for(let x=0;x<20;x++)if(normal(x,y))all.push([x,y]);
 function connected(reverse=false){let seen=new Set(['1,1']),queue=[[1,1]];for(let i=0;i<queue.length;i++){const [x,y]=queue[i];for(const [dx,dy] of directions){const a=x+dx,b=y+dy,k=key(x,y,a,b),ow=one[k];if(!normal(a,b)||walls.has(k)||seen.has(cellKey(a,b))||ow&&ow.from!==cellKey(reverse?a:x,reverse?b:y))continue;seen.add(cellKey(a,b));queue.push([a,b])}}return all.every(([x,y])=>seen.has(cellKey(x,y)))}
 const baseline=connected()&&connected(true);
 for(const room of rooms){
  const {x,y}=room,perimeter=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let a=x+dx,b=y+dy;if(!normal(a,b))continue;for(const [vx,vy] of directions){let c=a+vx,d=b+vy;if(Math.abs(c-x)<=1&&Math.abs(d-y)<=1||!normal(c,d))continue;const k=key(a,b,c,d);if(edges.some(e=>key(...e)===k)||walls.has(k))continue;perimeter.push([a,b,c,d])}}
  // At least one entrance per room. Only seal redundant openings if all normal tiles remain reachable both ways.
  if(!perimeter.length)continue;
  const entrance=perimeter[0],ek=key(...entrance);edges.push(entrance);
  for(const e of perimeter.slice(1)){const k=key(...e);if(k===ek||edges.some(q=>key(...q)===k))continue;walls.add(k);if(!baseline||!connected()||!connected(true))walls.delete(k)}
 }
 // A hidden connector must be hidden from every approach.
 for(let y=0;y<20;y++)for(let x=0;x<20;x++)if(m[y][x]==='S')for(const [dx,dy] of directions){const a=x+dx,b=y+dy;if(walk(a,b)&&!edges.some(e=>key(...e)===key(x,y,a,b)))edges.push([x,y,a,b])}
 return {edges,walls};
}
for(let f=1;f<=10;f++){const a=roomArchitecture236(maps[f],edges184[f],rooms180[f],oneWay184[f]);edges184[f]=a.edges;walls236[f]=a.walls}
const edge236=edgeDoor;
edgeDoor=function(x,y,a,b,f=state.floor||1){const k=edgeKey184(x,y,a,b);if(walls236[f]?.has(k))return {t:'#',x:a,y:b,k};const e=edge236(x,y,a,b,f);if(e&&e.t!=='S'&&e.t!=='L')e.t='D';return e};
const adjacent236=adjacentMaze;
adjacentMaze=function(d,offset){const [dx,dy]=directions[(d.dir+offset+4)%4];if(walls236[state.floor||1]?.has(edgeKey184(d.x,d.y,d.x+dx,d.y+dy)))return {label:'壁',kind:'wall'};return adjacent236(d,offset)};
const map236=mazeMap;
mazeMap=function(d,f=state.floor||1,showPosition=true){
 const floorTile=(x,y)=>maps[f]?.[y]?.[x]||'#',knownSecrets=d.discovered||[],seen=new Set(d.seen),out=['<svg class="maze-map" viewBox="0 0 200 200" role="img" aria-label="探索済みマップ"><rect width="200" height="200" fill="#11131b"/>'];
 for(let y=0;y<20;y++)for(let x=0;x<20;x++){const k=cellKey(x,y),t=floorTile(x,y);if(!seen.has(k)||t==='#'||t==='S'&&!knownSecrets.includes(k))continue;out.push('<rect x="'+x*10+'" y="'+y*10+'" width="10" height="10" fill="'+(t==='E'?'#bc9a60':t==='T'?'#8865ac':t==='K'?'#a0a773':'#736453')+'"/>');for(const [dx,dy] of directions){const a=x+dx,b=y+dy,e=edgeDoor(x,y,a,b,f);if(seen.has(cellKey(a,b))&&(a<x||b<y))continue;const wall=floorTile(a,b)==='#'||e?.t==='#'||e?.t==='S'&&!knownSecrets.includes(e.k);if(!wall&&!e)continue;const cx=(x+.5+dx*.5)*10,cy=(y+.5+dy*.5)*10,len=wall?5:3.5;out.push('<path d="M'+(cx-Math.abs(dy)*len)+' '+(cy-Math.abs(dx)*len)+'L'+(cx+Math.abs(dy)*len)+' '+(cy+Math.abs(dx)*len)+'" stroke="'+(wall?'#171922':'#efb663')+'" stroke-width="'+(wall?1.4:2.6)+'"/>')}}
 for(const r of rooms180[f]||[])if(seen.has(cellKey(r.x,r.y))&&state.defeated[r.id])out.push('<circle cx="'+(r.x*10+5)+'" cy="'+(r.y*10+5)+'" r="2.5" fill="#8caaa0"/>');
 if(showPosition){const [dx,dy]=directions[d.dir]||directions[1],cx=d.x*10+5,cy=d.y*10+5;out.push('<circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="#f8d28b"/><path d="M'+cx+' '+cy+'l'+dx*6+' '+dy*6+'" stroke="#fff" stroke-width="2"/>')}out.push('</svg>');return out.join('');
};
const migrate236=migrate;
migrate=function(){migrate236();if(state.architectureRevision!==236){state.autoRoute=null;state.architectureRevision=236}};
const action236=mazeAction;
mazeAction=function(d,act){if(['forward','backward','open'].includes(act)){const [dx,dy]=directions[d.dir],sign=act==='backward'?-1:1;if(walls236[state.floor||1]?.has(edgeKey184(d.x,d.y,d.x+dx*sign,d.y+dy*sign)))return '壁に阻まれている。'}return action236(d,act)};

/* Ver.2.37: reset automapping once after the architectural rebuild. */
function resetMapping237(s){
 if(s.mappingRevision===237)return false;
 const done=new Set(),current=s.explore;
 for(const d of [current,...Object.values(s.floors||{})]){
  if(!d||done.has(d))continue;done.add(d);
  d.seen=[];d.opened=[];
 }
 // Keep the current position visible; discovered secret doors and unlocked doors
 // are gameplay state, not map history. Retain them to avoid trapping a party.
 if(current&&Number.isInteger(current.x)&&Number.isInteger(current.y))current.seen=[cellKey(current.x,current.y)];
 s.autoRoute=null;s.mappingRevision=237;return true;
}
const migrate237=migrate;
migrate=function(){migrate237();resetMapping237(state)};
const boot237=boot145;
boot145=function(){boot237();if(!saveBlocked&&state.mappingRevision===237){const raw=localStorage.getItem(sandboxMode?key+'-test':key);if(raw&&JSON.parse(raw).mappingRevision!==237)save()}};

/* Ver.2.38: random treasure distribution, targeted inventory sorting, party-wide bishop appraisal. */
function lootRecipients238(){return team().filter(p=>able(p)&&!p.stranded&&itemCount(p)<ITEM_LIMIT)}
function randomLoot238(all=false,index=0){
 const c=state.chest;if(saveBlocked||(!sandboxMode&&!guard213())||!c?.opened||state.battle)return {ok:false,count:0};
 const oldItems=c.items.slice(),oldReceipt=c.receivedLoot,oldMessage=c.message,oldInv=team().map(p=>[p,p.inventory.slice()]);
 let count=0,received=(oldReceipt||[]).slice();
 while(c.items.length){
  const eligible=lootRecipients238(),i=all?0:index;
  if(!eligible.length||!Number.isInteger(i)||i<0||i>=c.items.length)break;
  const p=eligible[dice(eligible.length)],it=c.items.splice(i,1)[0];p.inventory.push(it);received.push({name:itemName(it),hero:p.name});count++;
  if(!all)break;
 }
 if(!count)return {ok:false,count:0};
 c.receivedLoot=received;c.message=(oldMessage?oldMessage+' ':'')+count+'個の戦利品を自動配分しました。'+(c.items.length&&!lootRecipients238().length?' 空き枠がありません。所持品を整理してください。':'');
 if(!save()){c.items=oldItems;c.receivedLoot=oldReceipt;c.message=oldMessage;for(const [p,items] of oldInv)p.inventory=items;return {ok:false,count:0}}
 return {ok:true,count};
}
function discardLootSpace238(p,index){
 if(saveBlocked||(!sandboxMode&&!guard213())||!state.chest?.opened||state.battle||!team().includes(p)||!able(p)||p.stranded||!Number.isInteger(index)||!p.inventory[index]||p.inventory[index].cursed)return false;
 const it=p.inventory.splice(index,1)[0];if(!save()){p.inventory.splice(index,0,it);return false}return true;
}
const chest238=chestUI;let sortingHero238=null;
chestUI=function(){
 autoLoot239();chest238();const c=state.chest,panel=app.querySelector('.chest-panel196')||app.querySelector('.panel');if(view!=='chest'||!c?.opened||!panel)return;
 for(const b of panel.querySelectorAll('[data-loot]')){const entry=b.closest('.entry');if(entry)entry.remove();else b.remove()}
 for(const b of panel.querySelectorAll('[data-drop]')){const d=b.closest('details');if(d)d.hidden=true}
 for(const d of panel.querySelectorAll('details'))if(d.querySelector('summary')?.textContent.includes('の所持品を整理'))d.hidden=true;
 const exit=$('abandonChest');if(!exit||!c.items.length)return;
 const section=document.createElement('section');section.className='royal-quest loot-sort238';
 const members=team().filter(p=>able(p)&&!p.stranded),eligible=lootRecipients238();
 section.innerHTML='<h3>戦利品の配分</h3><p>空き枠のある冒険者 '+eligible.length+'人 ／ 残り '+c.items.length+'個</p><p class="muted"></p><h3>所持品の整理</h3>'+(!eligible.length?'<p class="gold">受け取り可能な空き枠がありません。整理する冒険者を選んでください。</p>':'')+'<label>整理する冒険者<select data-sort238><option value="">選択してください</option>'+members.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ '+itemCount(p)+' / '+ITEM_LIMIT+'</option>').join('')+'</select></label><div data-sort-items238></div>';
 exit.before(section);
 const select=section.querySelector('[data-sort238]'),list=section.querySelector('[data-sort-items238]');
 if(members.some(p=>String(p.id)===String(sortingHero238)))select.value=String(sortingHero238);
 function render(){sortingHero238=select.value;const p=members.find(x=>String(x.id)===select.value);list.innerHTML=p?'<p>装備を含む '+itemCount(p)+' / '+ITEM_LIMIT+' 個</p>'+(p.inventory.length?p.inventory.map((it,i)=>'<div class="entry"><strong>'+esc(itemName(it))+'</strong><button type="button" data-discard238="'+i+'" '+(it.cursed||saveBlocked?'disabled':'')+'>放棄する</button></div>').join(''):'<p>未装備の所持品はありません。</p>')+'<p class="muted">装備中の品はここでは放棄できません。</p>':'';
 for(const b of list.querySelectorAll('[data-discard238]'))b.onclick=()=>{const i=+b.dataset.discard238,it=p.inventory[i];if(!it)return;ask(p.name+'の'+itemName(it)+'を放棄しますか？',()=>{if(p.inventory[i]!==it)return;if(discardLootSpace238(p,i)){autoLoot239();chestUI()}})}}
 select.onchange=render;render();
};
/* Ver.2.55: improved bishop appraisal success rate. */
function bishopAppraisalRate255(p){return limit(.65+p.lv*.025+p.stats[1]*.015,.05,.99)}
function bishopIdentifyParty238(bishop,owner,index){
 if(saveBlocked||(!sandboxMode&&!guard213())||state.battle||!team().includes(bishop)||!team().includes(owner)||!able(bishop)||bishop.stranded||owner.stranded||bishop.job!=='司教'||bishop.identifyFatigue||!Number.isInteger(index))return false;
 const it=owner.inventory[index];if(!it||it.identified!==false||!itemDef(it))return false;
 const old={...it},fatigue=bishop.identifyFatigue,effects=JSON.parse(JSON.stringify(bishop.effects||{})),oldMsg=R.message;
 if(chance(bishopAppraisalRate255(bishop))){it.identified=true;it.cursed=!!itemDef(it).cursed;R.message=owner.name+'の所持品：'+itemName(it)+'と判明しました。'}
 else{bishop.identifyFatigue=true;if(itemDef(it).cursed)setEffect(bishop,'silence',6);R.message='鑑定に失敗しました。'+bishop.name+'は疲労しました。宿泊後に再挑戦できます。'}
 if(!save()){for(const k of Object.keys(it))delete it[k];Object.assign(it,old);bishop.identifyFatigue=fatigue;bishop.effects=effects;R.message=oldMsg;return false}return true;
}
bishopIdentify=function(p,index){return bishopIdentifyParty238(p,p,index)};
const menu238=adventureMenu;let bishopSelection238=null;
adventureMenu=function(){
 menu238();if(view!=='menu')return;const note=$('identifyMessage'),section=note?.closest('section');if(!section)return;
 const bishops=team().filter(p=>p.job==='司教'&&!p.stranded),owners=team().filter(p=>!p.stranded),targets=owners.flatMap(p=>p.inventory.map((it,i)=>({p,it,i})).filter(x=>x.it.identified===false));
 section.innerHTML='<h3>司教の鑑定（パーティー全体）</h3><p>未鑑定品 '+targets.length+'個</p>'+(!bishops.length?'<p>パーティーに司教がいません。</p>':'<label>鑑定する司教<select data-bishop238>'+bishops.map(p=>'<option value="'+p.id+'" '+(!able(p)||p.identifyFatigue?'disabled':'')+'>'+esc(p.name)+(p.identifyFatigue?' ／ 疲労中':!able(p)?' ／ 行動不能':' ／ 成功率 '+Math.round(bishopAppraisalRate255(p)*100)+'%')+'</option>').join('')+'</select></label>'+(!targets.length?'<p>未鑑定品はありません。</p>':owners.map(p=>{const list=targets.filter(x=>x.p===p);return list.length?'<div class="entry"><strong>'+esc(p.name)+' の所持品</strong>'+list.map(x=>'<div class="row"><span>'+esc(itemName(x.it))+'</span><button type="button" data-appraise238="'+p.id+':'+x.i+'">鑑定する</button></div>').join('')+'</div>':''}).join(''))+'<p class="muted">持ち主を変更せずに鑑定できます。失敗時は従来どおり司教が疲労します。</p>')+'<p id="identifyMessage" role="status"></p>';
 const select=section.querySelector('[data-bishop238]');if(!select)return;
 const active=bishops.filter(p=>able(p)&&!p.identifyFatigue);
 if(active.some(p=>String(p.id)===String(bishopSelection238)))select.value=String(bishopSelection238);else if(active.length)select.value=String(active[0].id);
 select.onchange=()=>{bishopSelection238=select.value};
 for(const b of section.querySelectorAll('[data-appraise238]')){b.disabled=!active.length||saveBlocked;b.onclick=()=>{const [id,i]=b.dataset.appraise238.split(':').map(Number);bishopSelection238=select.value;const owner=hero(id),bishop=hero(select.value),it=owner?.inventory[i],before=itemName(it);const ok=bishopIdentifyParty238(bishop,owner,i);const msg=ok?R.message:'鑑定できませんでした。';adventureMenu();const n=$('identifyMessage');if(n)n.textContent=msg;showAppraisal252({owner,bishop,it,before,ok,msg,method:'司教'})}}
};

/* Ver.2.40: automatic loot only; Japanese display labels. */
/* Ver.2.54: no automatic item distribution. Gold distribution is unchanged. */
function autoLoot239(){return {ok:false,count:0}}

/* Ver.2.41: stealth and ambush for thief, ninja and bard. */
const stealthRates241={'盗賊':.80,'忍者':.85,'吟遊詩人':.65};
const stealthDetection241=.20;
const hideSkill241={id:'hide241',name:'隠れる',description:'成功すると隠密状態になり、通常攻撃・不意打ちの射程制限がなくなる。毎ターン終了時に20%で発見される。'};
const ambushSkill241={id:'ambush',name:'不意打ち',description:'隠密状態で敵1体を射程無視で攻撃。通常の物理攻撃ダメージの1.5倍。'};
const skills241=skillAvailable;
skillAvailable=function(p){const list=skills241(p);if(!(p.job in stealthRates241))return list;return [...list.filter(s=>s.id!=='ambush'&&s.id!=='hide241'),{...hideSkill241,description:hideSkill241.description+' 成功率 '+Math.round(stealthRates241[p.job]*100)+'%。'},ambushSkill241]};
const use241=useSkill;
useSkill=function(p,c){
 if(!(p.job in stealthRates241)||!['hide241','ambush'].includes(c.skill))return use241(p,c);
 if(!state.battle||!able(p))return false;
 if(c.skill==='hide241'){
  if(p.effects.hidden240){eventLog(p.name+'はすでに隠れている。');return true}
  if(!chance(stealthRates241[p.job])){eventLog(p.name+'は隠れることに失敗した。');return false}
  p.effects.hidden240={turns:1,value:1};eventLog(p.name+'は敵の目をくらませ、隠密状態になった。');return true;
 }
 if(!p.effects.hidden240){eventLog(p.name+'：不意打ちには隠密状態が必要です。');return false}
 const b=state.battle,g=b.groups[Number(c.group)],target=g?.members.find(enemyAlive)||battleEnemies()[0];
 if(!target)return false;
 const damage=Math.floor(physical(p,target)*1.5);target.hp=Math.max(0,target.hp-damage);
 eventLog(p.name+'の不意打ち → '+target.name+'：'+(damage?damage+'ダメージ':'攻撃を外した'));return true;
};
const tick241=tickEffects;
tickEffects=function(){tick241();if(!state.battle)return;for(const p of team()){if(!p.effects?.hidden240)continue;if(!able(p)||chance(stealthDetection241)){delete p.effects.hidden240;eventLog(p.name+(able(p)?'は敵に見つかり、隠密状態が解除された。':'は行動不能になり、隠密状態が解除された。'))}}};
const battle241=battleUI;
battleUI=function(){battle241();if(view!=='battle'||state.battle?.phase!=='commands'||pending191(state.battle))return;for(const p of team().filter(able)){if(!(p.job in stealthRates241))continue;const select=$('skill-'+p.id);if(!select)continue;const hidden=!!p.effects?.hidden240,hide=select.querySelector('option[value="hide241"]'),ambush=select.querySelector('option[value="ambush"]');if(hide){hide.textContent=hidden?'隠れる（隠密中）':'隠れる（成功率 '+Math.round(stealthRates241[p.job]*100)+'%）';hide.disabled=hidden}if(ambush){ambush.textContent=hidden?'不意打ち（射程無視・1.5倍）':'不意打ち（隠密が必要）';ambush.disabled=!hidden}if(select.selectedOptions[0]?.disabled){const first=Array.from(select.options).find(o=>!o.disabled);if(first)select.value=first.value}}};


/* Ver.2.42: one-handed and two-handed weapon classification. */
function weaponHands242(d){if(d?.slot!=='weapon')return 0;return /弓|杖|戦斧|大剣|大刀|槍|拳具/.test(d.name)||d.range===3?2:1}
for(const d of shopItems)if(d.slot==='weapon')d.hands=weaponHands242(d);
function weaponGrip242(d){return d?.slot==='weapon'?(d.hands===2?'両手持ち':'片手持ち'):''}
const name242=itemName;
itemName=function(it){const n=name242(it),d=itemDef(it);return it?.identified!==false&&d?.slot==='weapon'?n+'（'+weaponGrip242(d)+'）':n};
function gripConflict242(p,d){
 if(!p||!d)return '';
 const eq=p.equipment||{};
 if(d.slot==='weapon'&&d.hands===2){if(eq.offhand)return '両手武器を装備するには副武器を先に外してください。';if(eq.shield)return '両手武器を装備するには盾を先に外してください。'}
 if(d.slot==='shield'&&itemDef(eq.weapon)?.hands===2)return '両手武器を先に外してください。';
 return '';
}
const shopAction242=shopAction;
shopAction=function(s,p,op,index){if(op==='equip'&&p){const reason=gripConflict242(p,itemDef(p.inventory?.[index]));if(reason)return reason}return shopAction242(s,p,op,index)};
function repairGrip242(p){
 const eq=p.equipment;if(!eq||itemDef(eq.weapon)?.hands!==2||!eq.shield&&!eq.offhand)return false;
 const locked=it=>it&&(it.cursed||itemDef(it)?.cursed);
 // Keep cursed conflicting equipment equipped when possible; never delete an item.
 if(!locked(eq.weapon)&&[eq.shield,eq.offhand].some(locked)){p.inventory.push(eq.weapon);delete eq.weapon}
 else{for(const k of ['shield','offhand'])if(eq[k]){p.inventory.push(eq[k]);delete eq[k]}}
 return true;
}
const migrate242=migrate;
migrate=function(){migrate242();for(const p of state.roster)repairGrip242(p)};
const mark242=equipMark193;
equipMark193=function(p,d,it){const mark=mark242(p,d,it);if(!d?.slot||it?.identified===false)return mark;const reason=gripConflict242(p,d);return mark+(reason?' <small class="muted">'+esc(reason)+'</small>':'')};
const shop242=shop;
shop=function(id,mode='buy',message=''){shop242(id,mode,message);const p=hero($('shopHero')?.value);if(!p)return;for(const btn of app.querySelectorAll('[data-shop^="buy:"]')){const d=itemDef(btn.dataset.shop.split(':')[1]);if(d?.slot==='weapon'){const title=btn.closest('.entry')?.querySelector('strong');if(title){const link=title.querySelector('[data-item-detail246]');if(link)link.textContent=d.name+'（'+weaponGrip242(d)+'）';else title.textContent=d.name+'（'+weaponGrip242(d)+'）'}}}for(const btn of app.querySelectorAll('[data-shop^="equip:"]')){const it=p.inventory[Number(btn.dataset.shop.split(':')[1])];if(gripConflict242(p,itemDef(it)))btn.disabled=true}};
const inventory242=inventoryUI;
inventoryUI=function(message=''){inventory242(message);for(const btn of app.querySelectorAll('[data-equipfield]')){const [id,i]=btn.dataset.equipfield.split(':').map(Number),p=hero(id);if(gripConflict242(p,itemDef(p?.inventory[i])))btn.disabled=true}};


/* Ver.2.43: expanded equipment catalog; existing item IDs and stats unchanged. */
const gearJobs243={
 blade:'戦士 侍 君主 暗黒騎士 忍者',heavy:'戦士 君主 暗黒騎士',light:'戦士 盗賊 忍者 狩人 吟遊詩人',bow:'戦士 盗賊 狩人 忍者 吟遊詩人',staff:'魔術師 僧侶 司教 召喚士 錬金術師 吟遊詩人',holy:'戦士 僧侶 司教 君主 暗黒騎士',fist:'格闘家 忍者',shield:'戦士 僧侶 侍 君主 暗黒騎士 狩人',cloth:'*',medium:'戦士 僧侶 盗賊 司教 侍 君主 忍者 狩人 格闘家 吟遊詩人 暗黒騎士 錬金術師',plate:'戦士 侍 君主 暗黒騎士'
};
// id, name, jobs, grip, range, base power, progression, accuracy, attacks
const weaponFamilies243=[
 ['knife','短剣','light',1,1,4,1.8,8,1],
 ['sabre','曲剣','blade',1,1,7,2.5,5,1],
 ['rapier','細剣','light',1,1,5,2,12,1],
 ['katana','刀','blade',1,1,8,2.8,4,1],
 ['hatchet','手斧','heavy',1,1,8,2.5,0,1],
 ['hammer','戦槌','holy',1,1,7,2.5,0,1],
 ['greatsword','大剣','heavy',2,1,12,3.5,-4,1],
 ['greataxe','大戦斧','heavy',2,1,13,3.6,-6,1],
 ['spear','長槍','blade',2,2,9,2.8,2,1],
 ['halberd','斧槍','heavy',2,2,11,3.2,-2,1],
 ['crossbow','弩','bow',2,3,8,2.6,5,1],
 ['wand','魔法の小杖','staff',1,1,3,1.4,5,1],
 ['rod','魔術師の長杖','staff',2,2,5,2,3,1],
 ['claw','鉤爪','fist',2,1,4,1.8,6,2],
 ['whip','鞭','light',1,2,5,1.8,3,1],
 ['flail','鎖付き鉄球','holy',1,1,8,2.4,-2,1]
];
// id, name, slot, jobs, base AC reduction, progression
const armorFamilies243=[
 ['cloth','法衣','armor','cloth',1,.65],
 ['hide','軽鎧','armor','medium',2,.85],
 ['scale','鱗鎧','armor','medium',3,.95],
 ['heavy','重装鎧','armor','plate',4,1.05],
 ['buckler','円盾','shield','shield',1,.45],
 ['tower','大盾','shield','heavy',2,.55],
 ['hood','頭巾','head','cloth',1,.25],
 ['helm','戦兜','head','plate',2,.35],
 ['silkglove','手袋','hands','cloth',1,.20],
 ['gauntlet','籠手','hands','medium',1,.35],
 ['ring','護りの指輪','accessory','cloth',1,.25],
 ['amulet','護符','accessory','cloth',1,.30]
];
const gearTiers243=[
 [1,'青銅',1,'無'],[2,'鋼鉄',2,'無'],[4,'白銀',2,'光'],[6,'竜晶',3,'火'],[8,'星影',4,'無'],[10,'奈落',5,'闇']
];
const addedGear243=[];
for(const [floor,prefix,rarity,element] of gearTiers243){
 for(const [id,name,jobs,hands,range,base,growth,hit,attacks] of weaponFamilies243){
  const power=Math.round(base+(floor-1)*growth),price=Math.round((power*power*3+floor*25)/5)*5;
  addedGear243.push({id:'g243w_'+id+'_'+floor,name:prefix+'の'+name,type:'武器',slot:'weapon',jobs:gearJobs243[jobs],hands,range,power,hit:hit+Math.floor((floor-1)/2),attacks,element,price,stock:floor===1&&['knife','sabre','hatchet','hammer','spear','crossbow','wand','claw'].includes(id)?-1:0,rarity,floor,acBonus:0});
 }
 for(const [id,name,slot,jobs,base,growth] of armorFamilies243){
  const power=Math.max(1,Math.round(base+(floor-1)*growth)),price=Math.round((power*power*12+floor*25)/5)*5;
  addedGear243.push({id:'g243a_'+id+'_'+floor,name:prefix+'の'+name,type:slot==='accessory'?'装飾品':'防具',slot,jobs:gearJobs243[jobs],power,price,stock:floor===1&&['cloth','hide','buckler','hood','silkglove'].includes(id)?-1:0,rarity,floor,range:1,hit:0,attacks:1,element:'無',acBonus:-power});
 }
}
shopItems.push(...addedGear243);


/* Ver.2.44: special effects on selected equipment, no new save fields. */
const specialGear244={
 flameBlade:{undead:.0,bonusElement:'火',bonusRate:.15},
 spiderDagger:{inflict:'poison',chance:.25},
 boneBow:{undead:.35},
 minotaurAxe:{bonusRate:.20},
 vampireBlade:{drain:.20},
 iceDragonStaff:{magic:.20},
 demonBlade:{bonusRate:.25},
 lichStaff:{magic:.30},
 fireGiantArmor:{elementResist:{火:.50}},
 behemothArmor:{physicalResist:.20},
 basiliskRing:{statusResist:{stone:.80}},
 ancientCharm:{magicResist:.15},
 g243w_katana_4:{bonusRate:.15},
 g243w_rapier_6:{bonusRate:.20},
 g243w_greatsword_8:{undead:.40},
 g243w_claw_8:{inflict:'paralysis',chance:.15},
 g243w_knife_10:{inflict:'sleep',chance:.25},
 g243w_wand_6:{magic:.15},
 g243w_rod_10:{magic:.30},
 g243a_cloth_4:{magicResist:.15},
 g243a_cloth_8:{magicResist:.25},
 g243a_scale_6:{elementResist:{火:.30,氷:.30}},
 g243a_heavy_10:{physicalResist:.25},
 g243a_tower_8:{physicalResist:.15},
 g243a_hood_6:{statusResist:{silence:.60}},
 g243a_helm_8:{statusResist:{confuse:.70}},
 g243a_silkglove_4:{statusResist:{poison:.50}},
 g243a_gauntlet_6:{statusResist:{paralysis:.50}},
 g243a_ring_8:{regen: .05},
 g243a_amulet_10:{statusResist:{poison:.50,sleep:.50,paralysis:.50,stone:.50,silence:.50,confuse:.50,blind:.50}}
};
for(const [id,effect] of Object.entries(specialGear244)){const d=itemDef(id);if(d)d.special244=effect}
/* Ver.2.86: equipment magic resistance, preserving existing special effects. */
for(const d of addedGear243){
 const m=/^g243a_(.+)_(\d+)$/.exec(d.id);if(!m)continue;
 const f=Number(m[2]),kind=m[1];
 const rate=kind==='cloth'?Math.min(.30,.05+f*.025):/hood|helm|glove|gauntlet|boot/.test(kind)?Math.min(.15,f*.015):/ring|amulet/.test(kind)?Math.min(.25,f*.025):/shield|buckler|tower/.test(kind)?Math.min(.20,f*.02):Math.min(.15,f*.015);
 d.special244={...d.special244,magicResist:Math.max(d.special244?.magicResist||0,Math.round(rate*100)/100)};
}
for(const id of ['fireGiantArmor','behemothArmor']){const d=itemDef(id);if(d)d.special244={...d.special244,magicResist:Math.max(d.special244?.magicResist||0,.20)}}
/* Ver.2.45: weapon-based vital strikes, independent of ninja's innate skill. */
const vitalRates245={"spiderDagger":0.03,"vampireBlade":0.05,"demonBlade":0.08,"g243w_rapier_4":0.04,"g243w_katana_6":0.06,"g243w_knife_8":0.08,"g243w_katana_10":0.1,"g243w_knife_10":0.12,"g243w_claw_10":0.07};
for(const [id,rate] of Object.entries(vitalRates245)){const d=itemDef(id);if(d?.slot==='weapon')d.special244={...d.special244,vitalRate:rate}}
const statusNames244={poison:'毒',sleep:'睡眠',paralysis:'麻痺',stone:'石化',silence:'沈黙',confuse:'混乱',blind:'暗闇'};
const percent244=n=>Math.round(n*100)+'%';
function effectLabel244(d){const e=d?.special244;if(!e)return '';let out=[];
 if(e.bonusRate)out.push((e.bonusElement?e.bonusElement+'属性追加':'追加')+'ダメージ '+percent244(e.bonusRate));
 if(e.undead)out.push('不死系への威力 ＋'+percent244(e.undead));
 if(e.drain)out.push('与ダメージの'+percent244(e.drain)+'をHP吸収');
 if(e.inflict)out.push(statusNames244[e.inflict]+'付与 '+percent244(e.chance)+'（ボス無効）');
 if(e.vitalRate)out.push('急所突き '+percent244(e.vitalRate)+'（命中時・ボス無効）');
 if(e.magic)out.push('攻撃魔法威力 ＋'+percent244(e.magic));
 if(e.magicResist)out.push('敵の魔法被害 −'+percent244(e.magicResist));
 if(e.physicalResist)out.push('通常物理被害 −'+percent244(e.physicalResist));
 for(const [k,v] of Object.entries(e.elementResist||{}))out.push(k+'の息吹被害 −'+percent244(v));
 for(const [k,v] of Object.entries(e.statusResist||{}))out.push(statusNames244[k]+'付与阻止 '+percent244(v));
 if(e.regen)out.push('ターン終了時 最大HPの'+percent244(e.regen)+'回復');
 return out.join('／');
}
function equippedEffects244(p){return Object.values(p?.equipment||{}).filter(it=>it?.identified!==false&&it).map(it=>itemDef(it)?.special244).filter(Boolean)}
function resistance244(p,key,sub){return Math.min(.8,1-equippedEffects244(p).reduce((r,e)=>r*(1-(sub?e[key]?.[sub]||0:e[key]||0)),1))}
const physical244=physical;
physical=function(a,t,o={}){
 let n=physical244(a,t,o);if(n<=0)return n;
 if(o.enemy)return Math.max(1,Math.floor(n*(1-resistance244(t,'physicalResist'))));
 const e=itemDef(a.equipment?.weapon)?.special244;if(!e)return n;
 if(e.bonusRate)n+=Math.floor(n*e.bonusRate*(e.bonusElement?(t.resist?.[e.bonusElement]??1):1));
 if(e.undead&&t.undead)n+=Math.floor(n*e.undead);
 if(e.drain){const heal=Math.min(a.maxHp-a.hp,Math.floor(Math.min(n,t.hp)*e.drain));if(heal>0){a.hp+=heal;eventLog(a.name+'は生命吸収でHPを'+heal+'回復した。')}}
 if(e.vitalRate&&!t.boss&&enemyAlive(t)&&!state.roster.includes(t)&&t.hp>n&&chance(e.vitalRate)){eventLog(a.name+'の急所突きが発動！ '+t.name+'を急所撃破した。');return t.hp}
 if(e.inflict&&!t.boss&&t.hp>n&&chance(e.chance)){setEffect(t,e.inflict,3);eventLog(t.name+'に'+statusNames244[e.inflict]+'を付与した。')}
 return n;
};
const setEffect244=setEffect;
setEffect=function(p,name,turns=3){if(p?.hp>0&&statusNames244[name]){const rate=resistance244(p,'statusResist',name);if(rate>0&&chance(rate)){eventLog(p.name+'は装備の効果で'+statusNames244[name]+'を防いだ。');return false}}return setEffect244(p,name,turns)};
const tick244=tickEffects;
tickEffects=function(){tick244();if(!state.battle)return;for(const p of team()){if(!able(p)||p.hp>=p.maxHp)continue;const rate=Math.min(.15,equippedEffects244(p).reduce((n,e)=>n+(e.regen||0),0));if(rate){const heal=Math.min(p.maxHp-p.hp,Math.max(1,Math.floor(p.maxHp*rate)));p.hp+=heal;eventLog(p.name+'は装備の効果でHPを'+heal+'回復した。')}}};
const itemName244=itemName;
itemName=function(it){const n=itemName244(it),label=it?.identified!==false?effectLabel244(itemDef(it)):'';return label?n+'【'+label+'】':n};
const shop244=shop;
shop=function(id,mode='buy',message=''){shop244(id,mode,message);for(const btn of app.querySelectorAll('[data-shop^="buy:"]')){const d=itemDef(btn.dataset.shop.split(':')[1]),label=effectLabel244(d);if(label){const note=document.createElement('p');note.className='gold';note.textContent='特殊性能：'+label;btn.before(note)}}};


/* Ver.2.46: tavern navigation, selected adventurer equipment and shared item inspection. */
function itemButton246(it){
 if(!it||it.identified===false||!itemDef(it))return esc(itemName(it));
 return '<button type="button" class="item-link246" data-item-detail246="'+esc(itemDef(it).id)+'">'+esc(itemDef(it).name)+'</button>';
}
function inspectItem246(id){
 const d=itemDef(id);if(!d)return;
 document.getElementById('itemDialog246')?.remove();
 const dialog=document.createElement('dialog');dialog.id='itemDialog246';dialog.className='item-dialog246';
 const rows=[['種類',d.type],['希少度',rarity175[d.rarity||1]],['価格',d.price+' G'],['売却価格',Math.floor(d.price/2)+' G']];
 if(d.slot)rows.push(['装備部位',slotNames[d.slot]||d.slot],['装備可能職業',d.jobs==='*'?'全職業':d.jobs.split(' ').join('・')]);
 if(d.slot==='weapon')rows.push(['持ち方',weaponGrip242(d)],['攻撃威力',d.power],['射程',d.range],['基本攻撃回数',d.attacks||1],['命中補正',d.hit||0],['属性',d.element||'無']);
 else if(d.slot)rows.push(['AC低下',d.power]);
 if(d.cursed)rows.push(['呪い','装備すると通常の方法では外せません']);
 if(d.use){const names={heal:'HP回復',antidote:'毒解除',recovery:'状態異常回復',damage:'攻撃',escape:'逃走',return:'迷宮入口へ帰還'};rows.push(['効果',names[d.use]||'特殊効果'],['使用場所',(d.scenes||[]).map(k=>({battle:'戦闘中',explore:'探索中'}[k]||'その他')).join('・')]);if(d.power)rows.push(['威力',d.power]);if(d.element&&d.use==='damage')rows.push(['属性',d.element])}
 dialog.innerHTML='<h2>'+esc(d.name)+'</h2><dl>'+rows.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(String(v??'－'))+'</dd>').join('')+'</dl><h3>特殊性能</h3><p>'+esc(effectLabel244(d)||'なし')+'</p><button type="button" class="primary" data-close246>閉じる</button>';
 document.body.append(dialog);dialog.querySelector('[data-close246]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
document.addEventListener('click',e=>{const btn=e.target.closest?.('[data-item-detail246]');if(btn){e.preventDefault();inspectItem246(btn.dataset.itemDetail246)}});
function equipReason246(p,it){
 const d=itemDef(it);if(saveBlocked)return '保存が停止されています。';
 if(!state.roster.includes(p)||p.stranded||heroStatus(p)!=='正常'||state.battle||state.explore?.active)return '装備を変更できない状態です。';
 if(!d?.slot||it.identified===false||!canEquip(p,d))return '装備不可';
 const conflict=gripConflict242(p,d);if(conflict)return conflict;
 const old=p.equipment[d.slot];if(old&&(old.cursed||itemDef(old)?.cursed))return '現在の装備が呪われています。';
 if(p.equipment.offhand&&(d.slot==='shield'||d.slot==='weapon'&&!dualSword223(p,it)))return '副武器を先に外してください。';
 return '';
}
function equipTown246(p,i){
 const it=p.inventory[i],reason=equipReason246(p,it);if(reason)return reason;
 const d=itemDef(it),oldInv=p.inventory.slice(),oldEq={...p.equipment};
 const old=p.equipment[d.slot];p.inventory.splice(i,1);if(old)p.inventory.push(old);p.equipment[d.slot]=it;
 if(!save()){p.inventory=oldInv;p.equipment=oldEq;return '保存できませんでした。'}
 return d.name+'を装備しました。';
}
const oldTavern246=tavern;
tavern=function(){show('tavern','<section class="panel">'+title('酒場')+'<p class="gold">パーティー '+state.party.length+' / 6 人 ／ 登録冒険者 '+state.roster.length+' 人</p><div class="grid"><button id="party246" class="primary">パーティーを編成する</button><button id="heroes246" class="primary">冒険者を確認する</button></div><div class="royal-quest">'+classicPartyTable()+'</div></section>'+back());bindBack();$('party246').onclick=partyTavern246;$('heroes246').onclick=()=>tavernRoster222();goldPanel222(app.querySelector('.panel'),tavern)};
function partyTavern246(){
 oldTavern246();const panel=app.querySelector('.panel');if(!panel)return;
 panel.querySelector('.tavern-overview192')?.remove();panel.querySelector('.town-gold222')?.remove();
 for(const section of panel.querySelectorAll('section.royal-quest'))if(section.querySelector('h3')?.textContent==='冒険者管理')section.remove();
 const backBtn=$('back');if(backBtn){backBtn.textContent='← 酒場へ戻る';backBtn.onclick=tavern}
 for(const btn of panel.querySelectorAll('[data-add],[data-remove],[data-up],[data-down]')){const fn=btn.onclick;btn.onclick=e=>{fn?.call(btn,e);partyTavern246()}}
}
tavernRoster222=function(message='',selected=null){
 const p=hero(selected);
 if(!p){show('tavernRoster','<section class="panel">'+title('酒場・冒険者を選択')+'<p>確認する冒険者を選んでください。</p>'+state.roster.map(q=>'<button type="button" class="facility" data-hero246="'+q.id+'"><strong>'+esc(q.name)+'</strong><span>'+esc(q.job)+' Lv.'+q.lv+' ／ HP '+q.hp+'/'+q.maxHp+' ／ '+(state.party.includes(q.id)?'パーティー':'待機中')+' ／ '+condition(q)+(q.stranded?' ／ 救出待ち':'')+'</span></button>').join('')+(!state.roster.length?'<p>登録された冒険者がいません。</p>':'')+'<button id="tavernBack246">← 酒場へ戻る</button></section>');$('tavernBack246').onclick=tavern;for(const btn of app.querySelectorAll('[data-hero246]'))btn.onclick=()=>tavernRoster222('',Number(btn.dataset.hero246));return}
 const refresh=msg=>tavernRoster222(msg,p.id);
 show('tavernRoster','<section class="panel">'+title('酒場・'+esc(p.name))+'<p>'+esc(p.race)+' ／ '+esc(p.job)+' Lv.'+p.lv+' ／ '+condition(p)+'</p><p class="gold">HP '+p.hp+'/'+p.maxHp+' ／ AC '+armorClass(p)+' ／ '+p.gold+' G</p><p role="status" class="gold">'+esc(message)+'</p>'+memberDetails192(p)+'<h3>特殊技能</h3>'+skillAvailable(p).map(k=>'<p>'+esc(k.name)+'：'+esc(k.description)+'</p>').join('')+'<h3>所持品・装備変更</h3><p class="muted">装備を含む '+itemCount(p)+' / '+ITEM_LIMIT+' 個。鑑定済みの品名を押すと詳細を表示します。</p>'+p.inventory.map((it,i)=>{const d=itemDef(it),reason=equipReason246(p,it);return '<div class="entry">'+itemButton246(it)+(d?.slot&&it.identified!==false?' <small>'+esc(weaponGrip242(d)||slotNames[d.slot]||d.type)+'</small>':'')+'<div class="row">'+(d?.slot?'<button data-equip246="'+i+'" '+(reason?'disabled':'')+'>装備</button>':'')+'<button data-give246="'+i+'" '+(!availableTown222(p)||it.cursed||saveBlocked?'disabled':'')+'>渡す</button></div>'+(d?.slot&&reason?'<small class="muted">'+esc(reason)+'</small>':'')+'</div>'}).join('')+'<div id="gear246"></div><button id="heroBack246">← 冒険者の選択へ戻る</button><button id="tavernHome246">← 酒場へ戻る</button></section>');
 $('heroBack246').onclick=()=>tavernRoster222();$('tavernHome246').onclick=tavern;
 const gear=$('gear246');gear.append(equipmentPanel227(p,refresh));if(p.job==='侍'&&!p.stranded&&heroStatus(p)==='正常')gear.append(offhandPanel226(p,refresh));
 for(const btn of app.querySelectorAll('[data-equip246]'))btn.onclick=()=>refresh(equipTown246(p,Number(btn.dataset.equip246)));
 for(const btn of app.querySelectorAll('[data-give246]'))btn.onclick=()=>{const i=Number(btn.dataset.give246),it=p.inventory[i];if(!it)return;app.querySelector('#givePanel246')?.remove();const box=document.createElement('div');box.id='givePanel246';box.className='royal-quest';box.innerHTML='<label>受け取る冒険者<select><option value="">選択してください</option>'+state.roster.filter(q=>q!==p).map(q=>'<option value="'+q.id+'" '+(townTransferReason222(p,it,q)?'disabled':'')+'>'+esc(q.name)+'（'+itemCount(q)+'/'+ITEM_LIMIT+'）</option>').join('')+'</select></label><div class="handoff-comparison282" aria-live="polite"></div><button data-confirm246 disabled>渡す</button><button data-cancel246>キャンセル</button>';btn.closest('.entry').after(box);const select=box.querySelector('select'),ok=box.querySelector('[data-confirm246]');select.onchange=()=>{const q=hero(select.value);ok.disabled=!!townTransferReason222(p,it,q);box.querySelector('.handoff-comparison282').innerHTML=q?handoffEquipPreview282(q,it):''};box.querySelector('[data-cancel246]').onclick=()=>box.remove();ok.onclick=()=>{const q=hero(select.value);if(p.inventory[i]!==it||townTransferReason222(p,it,q))return;refresh(townTransfer222(p,i,q)?q.name+'に渡しました。':'受け渡しできませんでした。')}};
};


/* Ver.2.47: rendered orchestral soundtrack with graceful synth fallback. */
const fileMusic247=new Set(['town','castle','training','tavern','inn','temple','shop','entrance','dungeon1','dungeon2','dungeon3','dungeon4','dungeon5','dungeon6','dungeon7','dungeon8','dungeon9','dungeon10','battle','battle2','boss','finalboss','victory','chest','loot','puzzle','defeat']);
let audio247=null,track247='',fade247=new Map(),failed247=new Set(),battleRef247=null,battleTrack247='battle';
const synthStart247=musicStart,synthStop247=musicStop,scene247=musicSceneFor;
function release247(a,immediate=false){
 if(!a)return;clearInterval(fade247.get(a));fade247.delete(a);
 const stop=()=>{a.pause();a.removeAttribute('src');a.load()};
 if(immediate||a.paused){stop();return}
 const start=a.volume,begin=performance.now();
 fade247.set(a,setInterval(()=>{let f=Math.min(1,(performance.now()-begin)/450);a.volume=start*(1-f);if(f>=1){clearInterval(fade247.get(a));fade247.delete(a);stop()}},30));
}
function fadeIn247(a){clearInterval(fade247.get(a));const start=a.volume,begin=performance.now();fade247.set(a,setInterval(()=>{if(a!==audio247){clearInterval(fade247.get(a));fade247.delete(a);return}let f=Math.min(1,(performance.now()-begin)/650);a.volume=start+(musicPrefs.volume/100*.75-start)*f;if(f>=1){clearInterval(fade247.get(a));fade247.delete(a)}},30))}
function selectedMusic247(){
 if(musicScene==='boss'&&state.battle?.fixed==='boss10')return 'finalboss';
 if(musicScene==='battle'){if(state.battle!==battleRef247){battleRef247=state.battle;battleTrack247=Math.random()<.5?'battle':'battle2'}return battleTrack247}
 return musicScene;
}
musicSceneFor=function(name){if(name==='tavernRoster')return 'tavern';return scene247(name)};
musicStop=function(immediate=false){synthStop247(immediate);let a=audio247;audio247=null;track247='';release247(a,immediate||document.hidden||!musicPrefs.enabled);if(immediate||document.hidden||!musicPrefs.enabled)for(const old of [...fade247.keys()])release247(old,true)};
musicStart=function(){
 if(!musicPrefs.enabled||!musicScene||document.hidden)return;
 const track=selectedMusic247();
 if(audio247&&track247===track)return;
 if(!fileMusic247.has(track)||failed247.has(track)){synthStart247();return}
 if(!musicContext||musicContext.state!=='running')return;
 const old=audio247,a=new Audio();audio247=a;track247=track;
 a.preload='auto';a.loop=true;a.volume=0;
 const fail=()=>{if(audio247!==a)return;failed247.add(track);audio247=null;track247='';release247(a,true);synthStart247();if($('musicTrack'))$('musicTrack').textContent=(musicTracks[musicScene]?.name||'音楽')+'（予備音源）'};
 a.addEventListener('error',fail,{once:true});a.src='./bgm/'+track+'.mp3?v=247';
 a.play().then(()=>{if(audio247!==a)return;synthStop247();release247(old);fadeIn247(a);if($('musicTrack'))$('musicTrack').textContent=(musicTracks[musicScene]?.name||'音楽')+'（オーケストラ）'}).catch(fail);
};
const controls247=musicUpdateControls;
musicUpdateControls=function(){controls247();if(audio247&&!audio247.paused&&$('musicTrack'))$('musicTrack').textContent=(musicTracks[musicScene]?.name||'音楽')+'（オーケストラ）'};
const install247=installMusic;
installMusic=function(){install247();const volume=$('musicVolume');if(volume)volume.addEventListener('input',()=>{if(audio247&&!fade247.has(audio247))audio247.volume=musicPrefs.volume/100*.75});};


/* Ver.2.48 — repeatable training ghost, outside random encounters. */
const trainingGhost248={id:'trainingGhost248',name:'不滅の亡霊',floor:1,hp:65,power:2,ac:6,speed:3,xp:600,gold:0,sprite:6,max:1,weight:0,defense:0,undead:true,resist:{光:1.4,sleep:.15,paralysis:.2,death:0},training248:true};
enemies.push(trainingGhost248);
function trainingLocation248(){
 const m=maps[1],queue=[[1,1,0]],seen=new Set(['1,1']),reserved=new Set(['1,1','7,7','17,17','17,5','5,9','11,11','13,9',...(rooms180[1]||[]).map(r=>cellKey(r.x,r.y))]);
 const candidates=[];
 for(let i=0;i<queue.length;i++){const [x,y,dist]=queue[i],k=cellKey(x,y);
  if(dist>=4&&m[y][x]==='.'&&!reserved.has(k)&&!features184[1]?.[k])candidates.push({x,y,dist});
  for(const [dx,dy] of directions){const a=x+dx,b=y+dy,key=cellKey(a,b),edge=edgeKey184(x,y,a,b);if(seen.has(key)||!['.','E'].includes(m[b]?.[a])||walls236[1]?.has(edge)||oneWay184[1]?.[edge])continue;seen.add(key);queue.push([a,b,dist+1])}
 }
 return candidates[0]||{x:5,y:9};
}
const trainingPlace248=trainingLocation248();
const fixed248=fixedAt;
fixedAt=function(d,f=state.floor||1){if(f===1&&d.x===trainingPlace248.x&&d.y===trainingPlace248.y)return {id:'trainingGhost248',enemies:['trainingGhost248'],respawn:'repeat'};return fixed248(d,f)};
const explore248=exploreUI;
exploreUI=function(){explore248.apply(this,arguments);if(view!=='explore'||state.floor!==1)return;const d=dungeonState(),panel=app.querySelector('.panel');if(!panel)return;const note=document.createElement('p');note.className='gold';note.textContent='修練の亡霊：座標 '+(trainingPlace248.x+1)+','+(trainingPlace248.y+1)+'（再訪で復活・経験値600）';panel.appendChild(note)};
const map248=mazeMap;
mazeMap=function(d,f=state.floor||1,showPosition=true){const html=map248(d,f,showPosition);if(f!==1||!d.seen.includes(cellKey(trainingPlace248.x,trainingPlace248.y)))return html;return html.replace('</svg>','<circle cx="'+(trainingPlace248.x*10+5)+'" cy="'+(trainingPlace248.y*10+5)+'" r="3" fill="#bd83ed"><title>不滅の亡霊（修練）</title></circle></svg>')};


/* Ver.2.49 — readable dungeon lighting, configurable and saved locally. */
const explore249=exploreUI;
exploreUI=function(){explore249.apply(this,arguments);if(view!=='explore')return;const cv=$('mazeCanvas');if(!cv)return;
 const box=document.createElement('div');box.className='maze-light249';box.innerHTML='<label for="mazeLight249">迷宮の明るさ</label><select id="mazeLight249"><option value="dark">雰囲気重視</option><option value="clear">見やすい（標準）</option><option value="bright">さらに明るく</option></select><button type="button" id="mapLarge249">マップ拡大</button>';
 cv.after(box);const sel=$('mazeLight249');sel.value=mazeLight249;sel.onchange=()=>{mazeLight249=sel.value;try{localStorage.setItem('abyss-maze-light249',mazeLight249)}catch(e){}drawMaze(dungeonState())};
 $('mapLarge249').onclick=()=>{const old=$('mazeMapDialog249');if(old)old.remove();const dialog=document.createElement('dialog');dialog.id='mazeMapDialog249';dialog.className='map-dialog249';dialog.innerHTML='<h2>探索済みマップ</h2>'+mazeMap(dungeonState())+'<p>金：入口・階段 ／ 紫：階段・修練の亡霊 ／ 橙：扉 ／ 白い矢印：現在の向き</p><button type="button" class="primary">閉じる</button>';document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()};
};
const map249=mazeMap;
mazeMap=function(d,f=state.floor||1,showPosition=true){return map249(d,f,showPosition).replaceAll('#736453','#a89d88').replaceAll('#171922','#292b34').replaceAll('#efb663','#ffbf59').replaceAll('#f8d28b','#fce15d')};

const chest250=chestUI;
chestUI=function(){chest250();const c=state.chest,sel=$('chestHero');if(view!=='chest'||!c||c.opened||c.triggered||c.disarmed||!sel)return;const note=document.createElement('p');note.className='muted trap-evasion259';note.setAttribute('role','status');sel.closest('label').after(note);const refresh=()=>{const p=hero(sel.value);note.textContent='罠発動時の回避率：'+Math.round(trapEvasion250(p,c)*100)+'%（全体罠は各冒険者ごとに判定）'};sel.addEventListener('change',refresh);refresh()};

/* Ver.2.51 — declutter presentation only; retain live messages, constraints and story. */
const redundant251=new Set([
 '迷宮へ向かう前に、訓練場で冒険者を作り、酒場で仲間を集めよう。',
 '職業を選ぶと必要能力まで自動で振り分けます。残りのポイントは自由に割り振れます。',
 '職業の説明と魔法習得条件を確認できます。',
 '選択した職業の条件を満たし、ボーナスをすべて割り振ると登録できます。',
 '魔法の習得は実装済み（登録済み魔法のみ）。戦闘中の効果処理は今後実装します。',
 '城では現在の進行状況に合わせて次の目標を案内します。六人編成は推奨目標です。',
 '探索は自動保存されます。戦闘・宝箱・階層の進行も保存します。',
 '探索・戦闘・宝箱は自動保存されます。',
 '冒険の進行は自動保存されます。',
 '所持品の使用、受け渡し、装備変更ができます。',
 '正常なパーティーメンバーと街の預かり金を選択した冒険者に集めます。',
 '確認する冒険者を選んでください。',
 '① 主武器と副武器を選ぶ　② 装備を確定',
 '持ち主を変更せずに鑑定できます。失敗時は従来どおり司教が疲労します。',
 '空き枠のある冒険者へ自動配分します。',
 '戦利品は空き枠のある冒険者に自動配分されます。所持品を整理して空きができると、残りの品も自動で配分します。'
]);
const concise251=new Map([
 ['報酬は生存者に分配済み。レベルアップは宿屋・馬小屋で行います。','レベルアップ：宿屋・馬小屋'],
 ['レベルアップは宿屋・馬小屋で行います。','レベルアップ：宿屋・馬小屋'],
 ['麻痺・石化は確実に回復。死亡・灰化は生命力に応じて蘇生を判定します。失敗しても返金されません。','麻痺・石化：成功率100% ／ 蘇生：生命力依存 ／ 返金なし'],
 ['依頼報酬は街の預かり金へ入り、商店の「所持金を集める」で受け取れます。','依頼報酬：街の預かり金'],
 ['Lv.50で職業マスター。転職時に未継承の固有技能を1つ継承します。','職業マスター：Lv.50 ／ 固有技能継承：1つ'],
 ['片手持ちの剣・刀2本で通常攻撃2回、特殊技能3回。盾は二刀流確定時に所持品へ戻ります。','通常攻撃2回 ／ 技能3回 ／ 盾併用不可'],
 ['状態異常・所持金不足の冒険者は対象外となります。','対象外：状態異常・所持金不足'],
 ['深淵の迷宮 地下1階。街へ戻るには入口のハシゴを登ってください。','地下1階'],
 ['画面の行動結果をタップして進む','タップで次へ'],
 ['通常の扉は前進で自動的に開きます。',''],
 ['探索済みの部屋：緑印は固定敵の討伐済み地点。隠し扉は正面を調べて発見できます。','緑：討伐済み'],
 ['渡したい道具の「渡す」を押し、受け取る仲間を選んで確定してください。装備中の道具は先に外してください。','受け渡し：未装備品のみ']
]);
function simplify251(root){
 for(const p of root.querySelectorAll('p')){
  if(p.children.length||p.id||p.matches('[data-preview231],.handoff-preview205,.turn-action p,.battle-log p,.royal-quest:not(p) p[role="status"]'))continue;
  const t=p.textContent.trim();if(!t)continue;
  if(redundant251.has(t)&&!p.hasAttribute('role')){p.classList.add('redundant251');continue}
  if(concise251.has(t)){const next=concise251.get(t);if(t==='通常の扉は前進で自動的に開きます。'&&p.classList.contains('maze-message')){p.textContent='';continue}if(!p.hasAttribute('role'))p.textContent=next;continue}
  if(!p.hasAttribute('role')&&t.startsWith('装備を含む ')&&t.includes('。鑑定済みの品名'))p.textContent=t.split('。')[0];
  if(!p.hasAttribute('role')&&t.startsWith('外した装備は所持品へ戻ります（'))p.textContent=t.replace('外した装備は所持品へ戻ります（','').replace('）。','');
  if(!p.hasAttribute('role')&&t.startsWith('帰還ハシゴ：座標'))p.textContent='入口 2,2 ／ 橙：扉';
 }
}
let compactQueued251=false;
const observer251=new MutationObserver(()=>{if(compactQueued251)return;compactQueued251=true;queueMicrotask(()=>{compactQueued251=false;simplify251(app)})});
observer251.observe(app,{childList:true,subtree:true});


/* Ver.2.52: explicit appraisal result dialog, with unidentified details kept secret. */
function showAppraisal252({owner,bishop,it,before,ok,msg,fee,method}){
 const success=!!ok&&it?.identified===true&&!!itemDef(it),d=success?itemDef(it):null;
 document.getElementById('appraisal252')?.remove();
 const dialog=document.createElement('dialog');dialog.id='appraisal252';dialog.className='appraisal252';
 const row=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+esc(String(v??'－'))+'</dd>';
 const special=d?effectLabel244(d):'';
 let result='<div class="appraisal-banner252 '+(success?'appraisal-ok252':'appraisal-no252')+'">'+(success?'✓ 鑑定成功':ok?'× 鑑定失敗':'× 鑑定できませんでした')+'</div>';
 result+='<div class="appraisal-name252"><small>鑑定前</small><strong>'+esc(before||'未鑑定品')+'</strong>'+(success?'<span aria-hidden="true">↓</span><small>鑑定後</small><strong class="appraisal-reveal252">'+esc(d.name)+'</strong>':'')+'</div>';
 result+='<dl>'+row('持ち主',owner?.name)+row('鑑定',bishop?.name||method)+(typeof fee==='number'?row('鑑定料',fee+' G'):'');
 if(success){
 result+=row('種類',d.type)+row('希少度',rarity175[d.rarity||1]||'－')+(d.slot==='weapon'?row('攻撃威力',d.power)+row('持ち方',weaponGrip242(d)):d.slot?row('AC低下',d.power):'')+(d.slot?row('装備可否（持ち主）',canEquip(owner,d)?'装備可能':'装備不可'):'')+row('呪い',d.cursed||it.cursed?'あり':'なし');
 }
 result+='</dl>';
 if(success){result+='<div class="appraisal-special252"><strong>特殊性能</strong><p>'+esc(special||'なし')+'</p></div>';if(d.cursed||it.cursed)result+='<p class="appraisal-warning252">呪われた品です。装備に注意してください。</p>'}
 else result+='<p class="appraisal-warning252">'+esc(msg||'鑑定に失敗しました。')+'</p>';
 result+='<div class="row">'+(success?'<button type="button" data-detail252>アイテム詳細</button>':'')+'<button type="button" class="primary" data-close252>閉じる</button></div>';
 dialog.innerHTML=result;document.body.append(dialog);dialog.querySelector('[data-close252]').onclick=()=>dialog.close();
 const detail=dialog.querySelector('[data-detail252]');if(detail)detail.onclick=()=>{dialog.close();inspectItem246(d.id)};
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}


/* Ver.2.54 — player chooses the owner of each chest item. */
function receiveLoot254(c,it,p){
 if(saveBlocked||(!sandboxMode&&!guard213())||state.chest!==c||!c?.opened||state.battle||!lootRecipients238().includes(p))return false;
 const index=c.items.indexOf(it);if(index<0)return false;
 const receipt=c.receivedLoot,message=c.message,inv=p.inventory.slice();
 c.items.splice(index,1);p.inventory.push(it);
 c.receivedLoot=[...(receipt||[]),{name:itemName(it),hero:p.name}];
 c.message=p.name+'が'+itemName(it)+'を受け取りました。';
 if(!save()){c.items.splice(index,0,it);p.inventory=inv;c.receivedLoot=receipt;c.message=message;return false}return true;
}
const chest254=chestUI;
chestUI=function(){
 chest254();const c=state.chest,panel=app.querySelector('.chest-panel196')||app.querySelector('.panel');
 if(view!=='chest'||!c?.opened||!panel)return;
 const exit=$('abandonChest'),sorting=panel.querySelector('.loot-sort238');if(!exit)return;
 for(const p of panel.querySelectorAll('p'))if(p.textContent==='')p.hidden=true;
 const heading=Array.from(panel.querySelectorAll('h3')).find(n=>n.textContent==='戦利品の受け取り');if(heading)heading.hidden=true;
 if(sorting){const h=sorting.querySelector('h3');if(h)h.hidden=true;const p=sorting.querySelector('p');if(p)p.hidden=true}
 if(!c.items.length)return;
 const section=document.createElement('section');section.className='loot-select254';
 const members=team();
 section.innerHTML='<h3>アイテムの受け取り <small>残り '+c.items.length+'個</small></h3>'+c.items.map((it,i)=>'<div class="loot-row254"><strong>'+itemButton246(it)+'</strong><div class="loot-action254"><select aria-label="受け取る冒険者" data-owner254="'+i+'"><option value="">冒険者を選択</option>'+members.map(p=>{const free=Math.max(0,ITEM_LIMIT-itemCount(p)),ok=lootRecipients238().includes(p);return '<option value="'+p.id+'" '+(ok?'':'disabled')+'>'+esc(p.name)+' ／ 空き '+free+'個'+(!ok?(free?'（受取不可）':'（満杯）'):'')+'</option>'}).join('')+'</select><button type="button" class="primary" data-receive254="'+i+'" disabled>受け取る</button></div></div>').join('');
 (sorting||exit).before(section);
 for(const btn of section.querySelectorAll('[data-receive254]')){
 const i=Number(btn.dataset.receive254),it=c.items[i],sel=section.querySelector('[data-owner254="'+i+'"]');
 sel.onchange=()=>{btn.disabled=saveBlocked||!sel.value||!lootRecipients238().includes(hero(sel.value))};
 btn.onclick=()=>{if(btn.disabled||!sel.value)return;btn.disabled=true;if(receiveLoot254(c,it,hero(sel.value)))chestUI();else{btn.disabled=false;const msg=panel.querySelector('[role="status"]');if(msg)msg.textContent='受け取れませんでした。空き枠と保存状態を確認してください。'}};
 }
};


/* Ver.2.56: inspect spells without casting or spending uses. */
function spellLink256(s,p=null,label=s.name){return '<button type="button" class="spell-link256" data-spell-detail256="'+esc(s.id)+'"'+(p?' data-spell-owner256="'+esc(String(p.id))+'"':'')+'>'+esc(label)+'</button>'}
function spellDetail256(id,owner){
 const s=spellDefinitions.find(m=>m.id===id);if(!s)return;
 const p=owner!==undefined&&owner!==''?hero(owner):null;
 document.getElementById('spellDialog256')?.remove();
 const dialog=document.createElement('dialog');dialog.id='spellDialog256';dialog.className='spell-dialog256';
 const row=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+esc(String(v??'－'))+'</dd>';
 let rows=row('系統',s.school)+row('魔法レベル',s.level)+row('対象',spellTargetLabel204(s))+row('使用場所',(s.scenes||[]).map(k=>({battle:'戦闘中',explore:'探索中'}[k]||k)).join('・'))+row('消費回数',s.cost+'回');
 if(['damage','holy','drain'].includes(s.effect))rows+=row('属性',s.element||'無')+row('基本威力',s.power);
 if(s.expedition272)rows+=row('効果時間','街に帰還するまで')+row('効果',expeditionSpecs272[s.expedition272].label);
 if(s.effect==='heal')rows+=row('基本回復力',s.power);
 if(['sleep','blind','silence','paralysis','curse','death'].includes(s.effect))rows+=row('基本成功率',Math.round(s.success*100)+'%（耐性等で変動）');
 if(['ac','attack','haste','resist','blood','curse','sleep','blind','silence','paralysis','summon'].includes(s.effect))rows+=row('設定効果時間',s.duration+'ターン');
 if(p&&p.spells?.includes(s.id))rows+=row('使用者',p.name)+row('残り／最大',(p.magicRemaining?.[s.school]?.[s.level-1]??0)+' / '+(p.magicUses?.[s.school]?.[s.level-1]??0)+'回');
 dialog.innerHTML='<h2>'+esc(s.name)+'</h2><p class="spell-effect256">'+esc(s.description.replace(s.name+'：',''))+'</p><dl>'+rows+'</dl><button type="button" class="primary" data-close256>閉じる</button>';
 document.body.append(dialog);dialog.querySelector('[data-close256]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-spell-detail256]');if(!b)return;e.preventDefault();spellDetail256(b.dataset.spellDetail256,b.dataset.spellOwner256)});


/* Ver.2.57 — explicit target picker for camp consumables. */
function campUseReason257(p,it,q){
 const d=itemDef(it);
 if(saveBlocked||state.battle||!team().includes(p)||!able(p)||p.stranded||!it||it.identified===false||!d?.use||!d.scenes?.includes('explore'))return '使用不可';
 if(!q||!team().includes(q)||q.stranded)return '対象外';
 if(d.use==='return')return q===p?'':'パーティー全体';
 if(d.use==='heal'&&(q.hp<=0||['死亡','灰化','ロスト'].includes(q.status)))return '回復不可';
 if(d.use==='heal'&&q.hp>=q.maxHp)return 'HP満タン';
 if(d.use==='antidote'&&!q.effects?.poison)return '毒なし';
 if(d.use==='recovery'&&(q.hp<=0||['死亡','灰化','ロスト'].includes(q.status)))return '回復不可';
 if(d.use==='recovery'&&q.status==='正常'&&!Object.keys(q.effects||{}).length)return '異常なし';
 return '';
}
function campUse257(p,index,quick=false){
 const it=p?.inventory[index],d=itemDef(it);if(!it||!d)return;
 document.getElementById('campUse257')?.remove();
 const dialog=document.createElement('dialog');dialog.id='campUse257';dialog.className='camp-use257';
 const whole=d.use==='return',members=team();let target=whole?p:null;
 const effect={heal:'HP回復（最大 '+d.power+'）',antidote:'毒解除',recovery:'状態異常回復',return:'迷宮入口へ帰還'}[d.use]||'道具使用';
 dialog.innerHTML='<h2>'+esc(d.name)+'</h2><p class="gold">'+esc(effect)+'</p><p class="muted">使用者：'+esc(p.name)+'</p>'+(whole?'<h3>対象：パーティー全員</h3>':'<h3>使用する相手を選択</h3><div class="use-targets257">'+members.map(q=>{const reason=campUseReason257(p,it,q),hp=Math.max(0,q.hp),after=Math.min(q.maxHp,hp+(d.power||0));return '<button type="button" data-target257="'+q.id+'" aria-pressed="false" '+(reason?'disabled':'')+'><strong>'+esc(q.name)+'</strong><small>'+esc(q.job)+' Lv.'+q.lv+'</small><span>HP '+hp+' / '+q.maxHp+'</span><progress value="'+hp+'" max="'+Math.max(1,q.maxHp)+'"></progress><span class="use-state257">'+condition(q)+'</span><small>'+esc(reason||(d.use==='heal'?'使用後 HP '+after+' / '+q.maxHp:'使用可能'))+'</small></button>'}).join('')+'</div>')+'<p class="use-preview257" role="status">'+(whole?'パーティー全員で入口へ戻ります。':'')+'</p><div class="row"><button type="button" data-cancel257>キャンセル</button><button type="button" class="primary" data-confirm257 '+(!whole||campUseReason257(p,it,p)?'disabled':'')+'>使用する</button></div>';
 document.body.append(dialog);const confirm=dialog.querySelector('[data-confirm257]'),preview=dialog.querySelector('.use-preview257');
 for(const btn of dialog.querySelectorAll('[data-target257]'))btn.onclick=()=>{const q=hero(btn.dataset.target257);if(campUseReason257(p,it,q))return;target=q;for(const b of dialog.querySelectorAll('[data-target257]'))b.setAttribute('aria-pressed',String(b===btn));preview.textContent=q.name+'に'+d.name+'を使用';confirm.disabled=false};
 dialog.querySelector('[data-cancel257]').onclick=()=>dialog.close();
 confirm.onclick=()=>{if(confirm.disabled||p.inventory[index]!==it||campUseReason257(p,it,target)||(!sandboxMode&&!guard213())){preview.textContent='使用できません。道具・対象・保存状態を確認してください。';confirm.disabled=true;return}
 confirm.disabled=true;const hp=target.hp,ownerId=p.id,targetId=target.id;const tx=atomic260(()=>useItem(p,index,target,'explore'));if(!tx.ok){dialog.close();if(!saveBlocked){campUse257(hero(ownerId),index,quick);const retry=$('campUse257');retry?.querySelector('[data-target257="'+targetId+'"]')?.click();const note=retry?.querySelector('.use-preview257');if(note)note.textContent='使用を取り消しました。保存できませんでした。再試行してください。'}return}dialog.close();
 const message=whole?d.name+'を使用：入口へ帰還しました。':target.name+'に'+d.name+'を使用しました。'+(d.use==='heal'?' HP '+hp+' → '+target.hp:'');if(quick){adventureMenu();const status=$('quickHealStatus259');if(status)status.textContent=message}else inventoryUI(message);
 app.querySelector('.handoff-result205')?.scrollIntoView({block:'nearest'});
 };
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
const inventory257=inventoryUI;
inventoryUI=function(message=''){inventory257(message);if(view!=='inventory')return;const selector=$('inventoryTarget');if(selector)selector.closest('label').hidden=true;for(const btn of app.querySelectorAll('[data-use]')){const [id,i]=btn.dataset.use.split(':').map(Number),p=hero(id),it=p?.inventory[i];btn.textContent='使用する';btn.disabled=saveBlocked||!p||!able(p)||!!p.stranded;btn.onclick=()=>campUse257(p,i)}};


/* Ver.2.59 — shorter routine operations, without skipping combat results. */
function bossPlayback259(b){return /^boss|^testBoss/.test(b.fixed||'')||b.groups.some(g=>g.members.some(e=>e.boss))}
const playback259=playbackUI191;
playbackUI191=function(){
 playback259();const b=state.battle;if(!pending191(b)||bossPlayback259(b))return;
 const zone=$('actionTap191'),next=$('nextAction191');if(!zone||!next)return;
 const p=b.playback191,footer=next.parentElement;
 if(p.summary259){
  zone.classList.add('summary-zone259');zone.onclick=null;
  zone.innerHTML='<h3>第'+(b.reportRound||1)+'ターンの結果（全'+b.actionReport.length+'件）</h3><div class="summary-list259">'+b.actionReport.map((r,i)=>{const side=r.side==='enemy'?'enemy':r.side==='system'?'system':'ally',lines=actionLines189(r);return '<article class="turn-action '+side+'-action"><div class="action-head189"><span class="turn-number">'+(i+1)+'</span><strong>'+esc(r.actor)+'</strong><span class="action-name189">'+esc(r.action)+'</span></div><div class="action-body189">'+lines.main.map(line189).join('')+lines.detail.map(line189).join('')+'</div></article>'}).join('')+'</div>';
  return;
 }
 const all=document.createElement('button');all.type='button';all.className='summary-button259';all.textContent='まとめて表示（全'+b.actionReport.length+'件）';
 all.onclick=()=>{if(state.battle!==b||!pending191(b)||saveBlocked)return;const cursor=p.cursor;p.cursor=b.actionReport.length-1;p.summary259=true;if(!save()){p.cursor=cursor;delete p.summary259;return}playbackUI191()};
 footer.prepend(all);
};
function healItems259(){return team().filter(p=>able(p)&&!p.stranded).flatMap(p=>p.inventory.map((it,i)=>({p,it,i,d:itemDef(it)})).filter(x=>x.it.identified!==false&&x.d?.use==='heal'&&x.d.scenes?.includes('explore')))}
const chest259=chestUI;
chestUI=function(){
 chest259();const c=state.chest;if(view!=='chest'||!c||c.opened)return;
 const inspect=$('inspectChest'),disarm=$('disarmChest'),open=$('openChest'),guess=$('trapGuess'),sel=$('chestHero');if(!inspect||!disarm||!open||!guess||!sel)return;
 const active=c.triggered||c.disarmed||c.investigated&&c.diagnosis===0?open:!c.investigated?inspect:!c.disarmTried?disarm:open;
 const step=document.createElement('div');step.className='chest-step259';
 const title=document.createElement('strong');title.textContent=active===inspect?'未調査':active===disarm?(c.diagnosis===null?'罠不明':'発見：'+trapNames[c.diagnosis]):c.triggered?'罠発動済み':c.disarmed?'解除済み':c.diagnosis===0?'罠なし':'開封可能';
 step.append(title);const oldRow=inspect.parentElement;oldRow.before(step);
 for(const b of [inspect,disarm,open])b.classList.toggle('primary',b===active);
 inspect.textContent='調べる';disarm.textContent='解除する';open.textContent=active===open?'宝箱を開ける':'危険を承知で開ける';
 if(active===disarm){const label=guess.closest('label');step.append(label);if(c.diagnosis!==null)guess.value=String(c.diagnosis)}
 step.append(active);
 const extras=document.createElement('div');extras.className='chest-secondary259';
 if(active!==inspect&&!inspect.disabled)extras.append(inspect);
 if(active!==disarm&&!disarm.disabled){const label=guess.closest('label');extras.append(label,disarm)}
 if(active!==open)extras.append(open);
 if(extras.children.length)step.append(extras);
 oldRow.hidden=true;
 if(disarm.disabled&&guess.closest('label'))guess.closest('label').hidden=true;
 const notes=[...app.querySelectorAll('.chest-specialist-hint,.trap-evasion259')];
 if(notes.length){const details=document.createElement('details');details.className='trap-prob259';const summary=document.createElement('summary');summary.textContent='成功率・回避率の詳細';details.append(summary,...notes);sel.closest('label').after(details)}
};


/* Ver.2.60 — transactional camp/shop actions, known-route preview, equipment deltas. */
function atomic260(action){
 if(saveBlocked||(!sandboxMode&&!guard213()))return {ok:false};
 const before=JSON.stringify(state),oldMessage=R.message,realSave=save,realReport=reportStorageError;
 let value,ok=false,writeError=null;
 try{
  // Nested saves (e.g. return stone changing floors) are deferred to the single commit.
  save=()=>true;value=action();save=realSave;
  if(value===false)throw Error('操作不可');
  reportStorageError=e=>{writeError=e};
  ok=realSave()===true;
 }catch(e){writeError=writeError||e}
 finally{save=realSave;reportStorageError=realReport}
 if(ok)return {ok:true,value};
 state=JSON.parse(before);applyMap(state.floor||1);R.message=oldMessage;
 // Never retry across a conflicting tab update. Ordinary write failures can be retried.
 if(!sandboxMode&&!guard213())return {ok:false};
 const error=$('error');if(error)error.textContent='保存できなかったため操作を取り消しました。再試行してください。';
 return {ok:false};
}
const route260=returnRoute;
returnRoute=function(d){
 const start=cellKey(d.x,d.y),goal='1,1',known=new Set(d.seen),prev=new Map([[start,null]]),queue=[start];
 if(start===goal)return [];
 if(!known.has(goal))return null;
 for(let i=0;i<queue.length;i++){const k=queue[i];if(k===goal){const path=[];for(let a=k;a!==start;a=prev.get(a))path.unshift(a);return path}
 const [x,y]=k.split(',').map(Number);
 for(const [dx,dy] of directions){const a=x+dx,b=y+dy,n=cellKey(a,b),e=edgeDoor(x,y,a,b);if(!known.has(n)||prev.has(n)||tile(a,b)==='#'||tile(a,b)==='S'&&!d.discovered.includes(n)||e?.t==='S'&&!d.discovered.includes(e.k)||walls236[state.floor||1]?.has(edgeKey184(x,y,a,b))||!edgeAllowed(d,x,y,a,b))continue;prev.set(n,k);queue.push(n)}
 }return null;
};
function routeMap260(d,route){
 const html=mazeMap(d);if(!route?.length)return html;
 const points=[cellKey(d.x,d.y),...route].map(k=>k.split(',').map(n=>Number(n)*10+5).join(',')).join(' ');
 return html.replace('</svg>','<polyline points="'+points+'" fill="none" stroke="#171b20" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><polyline points="'+points+'" fill="none" stroke="#85e4df" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="3 2"/></svg>');
}
const explore260=exploreUI;
exploreUI=function(message=''){explore260(message);if(view!=='explore')return;const d=dungeonState(),route=returnRoute(d),ret=$('returnTown'),large=$('mapLarge249');
 if(ret){const info=document.createElement('small');info.className='route-info260';info.textContent=route===null?'入口までの探索済み経路なし':route.length?'入口まで '+route.length+'歩 ／ 遭遇の可能性あり':'入口に到着';ret.before(info)}
 if(large)large.onclick=()=>{const old=$('mazeMapDialog249');if(old)old.remove();const dialog=document.createElement('dialog');dialog.id='mazeMapDialog249';dialog.className='map-dialog249';dialog.innerHTML='<h2>探索済みマップ</h2><p class="route-info260">'+(route===null?'入口までの探索済み経路なし':route.length?'入口まで '+route.length+'歩 ／ 遭遇の可能性あり':'入口に到着')+'</p>'+routeMap260(d,route)+'<p>水色の点線：帰還経路 ／ 金：入口 ／ 紫：下り階段・亡霊 ／ 橙：扉</p><button type="button" class="primary">閉じる</button>';document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()};
};
function equipDiff260(p,d){
 if(!p||!d?.slot||!canEquip(p,d))return [];
 const old=itemDef(p.equipment?.[d.slot]),out=[],delta=(label,a,b,lower=false)=>{if(a===b)return;out.push(label+((lower?b<a:b>a)?'↑':'↓')+' '+a+'→'+b)};
 if(d.slot==='weapon'){
 const bare=p.job==='格闘家'?3+Math.floor(p.lv/2):1;
 delta('武器威力',old?.power||bare,d.power||1);delta('射程',old?.range||1,d.range||1);delta('命中補正',old?.hit||0,d.hit||0);delta('基本攻撃回数',old?.attacks||1,d.attacks||1);
 if((d.range||1)<2)out.push('後衛から届かない');
 if((d.range||1)<3)out.push('先頭グループのみ');
 if(d.hands===2&&p.equipment?.shield)out.push('盾を先に外す');
 if(d.hands===2&&p.equipment?.offhand)out.push('副武器を先に外す');
 }else{const ac=armorClass(p),next=ac+(old?.power||0)-(d.power||0);delta('AC',ac,next,true);if(d.slot==='shield'&&itemDef(p.equipment?.weapon)?.hands===2)out.push('両手武器を先に外す')}
 if(p.equipment?.[d.slot]&&(p.equipment[d.slot].cursed||old?.cursed))out.push('現在の装備は呪いで外せない');
 if(d.cursed)out.push('呪いあり');
 return out.length?out:['基本性能の差なし'];
}
function addEquipDiff260(btn,p,d){if(!d?.slot||!p)return;const entry=btn.closest('.entry');if(!entry||entry.querySelector('.equip-diff260'))return;const diff=equipDiff260(p,d);if(!diff.length)return;const box=document.createElement('div');box.className='equip-diff260';for(const t of diff){const span=document.createElement('span');span.className=t.includes('↑')?'better260':t.includes('↓')?'worse260':/外す|届かない|呪い|のみ/.test(t)?'warn260':'';span.textContent=t;box.append(span)}entry.append(box)}
const shop260=shop;
shop=function(id,mode='buy',message=''){shop260(id,mode,message);const p=hero($('shopHero')?.value);if(!p)return;for(const btn of app.querySelectorAll('[data-shop^="buy:"],[data-shop^="equip:"]')){const [op,k]=btn.dataset.shop.split(':'),it=op==='equip'?p.inventory[+k]:null;if(it?.identified===false)continue;addEquipDiff260(btn,p,itemDef(op==='buy'?k:it))}};
const inv260=inventoryUI;
inventoryUI=function(message=''){inv260(message);for(const btn of app.querySelectorAll('[data-equipfield]')){const [id,i]=btn.dataset.equipfield.split(':').map(Number),p=hero(id),it=p?.inventory[i];if(it?.identified!==false)addEquipDiff260(btn,p,itemDef(it))}};
const tavern260=tavernRoster222;
tavernRoster222=function(message='',selected=null){tavern260(message,selected);const p=hero(selected);if(!p)return;for(const btn of app.querySelectorAll('[data-equip246]')){const it=p.inventory[+btn.dataset.equip246];if(it?.identified!==false)addEquipDiff260(btn,p,itemDef(it))}};


/* Ver.2.61 — optional tavern quest, saved independently of inventory. */
const ringQuestTitle261='水音の先に消えた指輪';
const ringQuestReward261={id:'waterMemoryCharm261',name:'水滴のお守り',type:'装飾品',slot:'accessory',power:1,price:180,jobs:'*',stock:0,rarity:1,floor:99,signature200:true,range:1,hit:0,attacks:1,element:'無',acBonus:-1,special244:{statusResist:{poison:.10}}};
shopItems.push(ringQuestReward261);
const ringRumor261='地下2階では、古い墓所の奥で亡霊が隠された宝を守っているという。怪しい壁は正面から調べてみるといい。';
function ringQuest261(){return state.ringQuest261||{stage:'available'}}
function ringNeighbors261(x,y){
 const m=maps[1];return directions.map(([dx,dy])=>[x+dx,y+dy]).filter(([a,b])=>{const k=edgeKey184(x,y,a,b);return ['.','E','T','K','D'].includes(m[b]?.[a])&&!walls236[1]?.has(k)&&!oneWay184[1]?.[k]&&!edges184[1].some(e=>edgeKey184(...e)===k&&['S','L'].includes(m[e[1]]?.[e[0]]))});
}
function ringLocation261(){
 const m=maps[1],reserved=new Set(['1,1','7,7','17,17','17,5','5,9','11,11','13,9',cellKey(trainingPlace248.x,trainingPlace248.y),...(rooms180[1]||[]).map(r=>cellKey(r.x,r.y))]);
 const queue=[[1,1,0]],seen=new Set(['1,1']),choices=[];
 for(let i=0;i<queue.length;i++){const [x,y,dist]=queue[i],k=cellKey(x,y),neighbors=ringNeighbors261(x,y);
 if(dist>=5&&m[y][x]==='.'&&!reserved.has(k)&&!features184[1]?.[k]&&neighbors.length<=2)choices.push({x,y,dist,degree:neighbors.length});
 for(const [a,b] of neighbors){const n=cellKey(a,b);if(!seen.has(n)&&!features184[1]?.[n]){seen.add(n);queue.push([a,b,dist+1])}}
 }
 choices.sort((a,b)=>a.degree-b.degree||Math.abs(a.dist-18)-Math.abs(b.dist-18)||a.y-b.y||a.x-b.x);
 return choices[0]||null;
}
const ringPlace261=ringLocation261();
function ringQuestDistance261(d){
 if(!ringPlace261)return Infinity;
 const goal=cellKey(ringPlace261.x,ringPlace261.y),queue=[[d.x,d.y,0]],seen=new Set([cellKey(d.x,d.y)]);
 for(let i=0;i<queue.length;i++){const [x,y,n]=queue[i];if(cellKey(x,y)===goal)return n;if(n>=2)continue;for(const [a,b] of ringNeighbors261(x,y)){const k=cellKey(a,b);if(!seen.has(k)){seen.add(k);queue.push([a,b,n+1])}}}return Infinity;
}
function questRecipients261(){return team().filter(p=>!p.stranded&&able(p)&&itemCount(p)<ITEM_LIMIT)}
function ringQuestUI261(message=''){
 const q=ringQuest261(),stage=q.stage;
 show('tavernQuest261','<section class="panel quest261">'+title('冒険者の依頼')+'<h3>'+ringQuestTitle261+'</h3><p class="quest-stage261">'+({available:'未受注',active:'探索中',found:'指輪発見・報告待ち',done:'完了'}[stage]||'未受注')+'</p><p role="status">'+esc(message)+'</p>'+
 (stage==='available'?'<div class="royal-quest">老冒険者「水音のする行き止まりで、仲間の形見を落としてしまった。見つけたら届けてくれないか。」</div><p>地下1階 ／ 期限なし</p><button class="primary" id="accept261" '+(!ringPlace261||saveBlocked?'disabled':'')+'>依頼を受ける</button>':
 stage==='active'?'<p>地下1階・水音のする場所を探索する。</p><p>水滴の音が聞こえたら、行き止まり付近で「探索」。</p>':
 stage==='found'?'<p>形見の指輪を発見しました。</p><h3>報酬：水滴のお守り</h3><p>AC −1 ／ 毒付与阻止 10%</p><label>受け取る冒険者<select id="questOwner261"><option value="">選択してください</option>'+questRecipients261().map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ 空き '+(ITEM_LIMIT-itemCount(p))+'個</option>').join('')+'</select></label>'+(!questRecipients261().length?'<p>所持品に空きを作ってから報告してください。</p>':'')+'<button class="primary" id="claim261" disabled>指輪を届ける・報酬を受け取る</button>':
 '<p>老冒険者「ありがとう。仲間の形見が戻ったよ。」</p><h3>地下2階の噂</h3><p>'+ringRumor261+'</p><p>報酬受取済み</p>')+'<button id="questBack261">← 酒場へ戻る</button></section>');
 $('questBack261').onclick=tavern;
 const accept=$('accept261');if(accept)accept.onclick=()=>{if(ringQuest261().stage!=='available'||!ringPlace261)return;const tx=atomic260(()=>{state.ringQuest261={stage:'active'};return true});if(!saveBlocked)ringQuestUI261(tx.ok?'依頼を受けました。':'保存できませんでした。再試行してください。')};
 const claim=$('claim261'),select=$('questOwner261');if(claim&&select){select.onchange=()=>claim.disabled=!select.value||saveBlocked;claim.onclick=()=>{const p=hero(select.value);if(ringQuest261().stage!=='found'||!questRecipients261().includes(p))return;const tx=atomic260(()=>{p.inventory.push({id:ringQuestReward261.id,identified:true,cursed:false});state.ringQuest261={stage:'done',recipient:p.id};return true});if(!saveBlocked)ringQuestUI261(tx.ok?'依頼完了！ '+p.name+'が水滴のお守りを受け取りました。':'保存できませんでした。再試行してください。')}};
}
const tavern261=tavern;
tavern=function(){tavern261();if(view!=='tavern')return;const panel=app.querySelector('.panel'),grid=panel?.querySelector('.grid');if(!grid)return;const btn=document.createElement('button');btn.type='button';btn.className='primary';btn.textContent='冒険者の依頼'+(ringQuest261().stage==='found'?'（報告可能）':ringQuest261().stage==='active'?'（探索中）':ringQuest261().stage==='done'?'（完了）':'');btn.onclick=()=>ringQuestUI261();grid.append(btn)};
const questSearch261=mazeAction;
mazeAction=function(d,act){
 if(act==='search'&&state.floor===1&&ringQuest261().stage==='active'&&ringPlace261&&d.x===ringPlace261.x&&d.y===ringPlace261.y&&!state.battle&&!state.chest){
 const tx=atomic260(()=>{state.ringQuest261={stage:'found'};return true});return tx.ok?'水滴の落ちる壁際で形見の指輪を発見した！ 酒場へ届けよう。':'保存できませんでした。もう一度探索してください。';
 }return questSearch261(d,act);
};
const questExplore261=exploreUI;
exploreUI=function(message=''){questExplore261(message);if(view!=='explore'||state.floor!==1||ringQuest261().stage!=='active')return;const d=dungeonState(),distance=ringQuestDistance261(d);if(distance>2)return;const log=app.querySelector('.classic-message')||app.querySelector('.maze-message');if(!log)return;const hint=document.createElement('p');hint.className='quest-hint261';hint.textContent=distance===0?'すぐそばで水滴が落ちる音がする。':'壁の向こうから水滴の音がする。';log.append(hint)};


/* Ver.2.62 — tavern quest board, one-time rewards, persistent progress. */
const quests262=[
 {id:'rats',name:'地下牢の害獣退治',npc:'宿屋の主人',floor:1,kind:'hunt',enemy:'rat',goal:6,gold:300,story:'地下牢の大ネズミが物資を荒らしている。6体退治してくれ。',task:'地下1階で大ネズミを6体討伐'},
 {id:'bones',name:'墓守の最後の祈り',npc:'寺院の司祭',floor:2,kind:'hunt',enemy:'wraith',goal:4,gold:900,story:'墓地をさまよう亡霊を4体鎮めてほしい。',task:'地下2階で亡霊を4体討伐'},
 {id:'survey',name:'地底の測量記録',npc:'王国の測量士',floor:3,kind:'survey',goal:24,gold:1500,story:'神殿の通路を調べ、24マス分の測量記録を持ち帰ってくれ。',task:'地下3階で24マスを踏破（重複なし）'},
 {id:'medicine',name:'旅人の薬箱',npc:'旅の薬師',floor:1,kind:'delivery',item:'potion',goal:3,gold:220,story:'負傷した旅人のため、回復薬を3個譲ってほしい。',task:'鑑定済みの回復薬を3個届ける'},
 {id:'crystal',name:'水晶洞窟の護衛依頼',npc:'鉱石商人',floor:4,kind:'hunt',enemy:'deep4_1',goal:6,gold:3200,story:'洞窟蜘蛛が採掘隊を襲っている。6体を討伐してほしい。',task:'地下4階で洞窟蜘蛛を6体討伐'},
 {id:'embers',name:'灼熱の迷宮調査',npc:'魔術師ギルド',floor:6,kind:'survey',goal:36,gold:6500,story:'溶岩迷宮の安全な通路を記録してほしい。36マス分の踏査を頼む。',task:'地下6階で36マスを踏破（重複なし）'},
 {id:'lastWatch',name:'終末の番人',npc:'王国の騎士',floor:10,kind:'hunt',enemy:'deep10_0',goal:8,gold:14000,story:'深淵の騎士を8体退け、最後の遠征隊の道を開いてほしい。',task:'地下10階で深淵の騎士を8体討伐'}
];
function questState262(q){return state.sideQuests262?.[q.id]||{stage:'available',count:0}}
function deliveryItems262(q){return team().filter(p=>able(p)&&!p.stranded).flatMap(p=>p.inventory.filter(it=>it.id===q.item&&it.identified!==false&&!it.cursed).map(it=>({p,it})))}
function progress262(q){const a=questState262(q);return a.stage==='done'?q.goal:q.kind==='delivery'?Math.min(q.goal,deliveryItems262(q).length):q.kind==='survey'?Math.min(q.goal,(a.cells||[]).length):Math.min(q.goal,a.count||0)}
function questReady262(q){return questState262(q).stage==='active'&&progress262(q)>=q.goal}
function questBoard262(message=''){
 const stage=ringQuest261().stage,unlocked=state.story?.unlocked||1;
 show('tavernQuest261','<section class="panel quest261">'+title('冒険者の依頼')+'<p role="status">'+esc(message)+'</p><div class="quest-board262"><article class="quest-card262"><div class="quest-meta262">地下1階 ／ 探索</div><h3>'+ringQuestTitle261+'</h3><p class="quest-stage261">'+({available:'未受注',active:'探索中',found:'報告可能',done:'完了'}[stage]||'未受注')+'</p><button type="button" data-ring262>依頼詳細</button></article>'+quests262.map(q=>{const a=questState262(q),locked=q.floor>unlocked,ready=questReady262(q);return '<article class="quest-card262"><div class="quest-meta262">地下'+q.floor+'階 ／ '+({hunt:'討伐',survey:'探索',delivery:'納品'}[q.kind])+'</div><h3>'+esc(q.name)+'</h3><p class="quest-stage261">'+(a.stage==='done'?'完了':ready?'報告可能':a.stage==='active'?'進行中':locked?'未解放':'未受注')+'</p><p>'+esc(q.task)+'</p>'+(a.stage==='active'?'<progress max="'+q.goal+'" value="'+progress262(q)+'"></progress><small>'+progress262(q)+' / '+q.goal+'</small>':'')+'<p class="gold">報酬 '+q.gold.toLocaleString('ja-JP')+' G</p><button type="button" data-quest262="'+q.id+'">依頼詳細</button></article>'}).join('')+'</div><button id="boardBack262">← 酒場へ戻る</button></section>');
 $('boardBack262').onclick=tavern;app.querySelector('[data-ring262]').onclick=()=>ringQuestUI261();for(const b of app.querySelectorAll('[data-quest262]'))b.onclick=()=>questDetail262(quests262.find(q=>q.id===b.dataset.quest262));
}
function questDetail262(q,message=''){
 if(!q)return;const a=questState262(q),ready=questReady262(q),locked=q.floor>(state.story?.unlocked||1);
 show('tavernQuest261','<section class="panel quest261">'+title(esc(q.name))+'<p class="quest-stage261">'+(a.stage==='done'?'完了':ready?'報告可能':a.stage==='active'?'進行中':locked?'未解放':'未受注')+'</p><p role="status">'+esc(message)+'</p><div class="royal-quest"><strong>'+esc(q.npc)+'</strong><p>'+esc(q.story)+'</p></div><p>'+esc(q.task)+'</p><p>期限なし ／ 報酬 '+q.gold.toLocaleString('ja-JP')+' G（街の預かり金）</p>'+(a.stage==='active'?'<progress max="'+q.goal+'" value="'+progress262(q)+'"></progress><p>'+progress262(q)+' / '+q.goal+'</p>':'')+(a.stage==='done'?'<p>報酬受取済み</p>':a.stage==='available'?'<button id="questAccept262" class="primary" '+(locked||saveBlocked?'disabled':'')+'>依頼を受ける</button>':'<button id="questClaim262" class="primary" '+(!ready||saveBlocked?'disabled':'')+'>報告・報酬を受け取る</button>')+'<button id="questBack262">← 依頼一覧へ</button></section>');
 $('questBack262').onclick=()=>questBoard262();
 const accept=$('questAccept262');if(accept)accept.onclick=()=>{if(questState262(q).stage!=='available'||q.floor>(state.story?.unlocked||1))return;const tx=atomic260(()=>{state.sideQuests262??={};state.sideQuests262[q.id]={stage:'active',count:0,cells:[]};return true});if(!saveBlocked)questDetail262(q,tx.ok?'依頼を受けました。':'保存失敗：再試行してください。')};
 const claim=$('questClaim262');if(claim)claim.onclick=()=>{if(!questReady262(q))return;const tx=atomic260(()=>{if(q.kind==='delivery'){const items=deliveryItems262(q).slice(0,q.goal);if(items.length!==q.goal)return false;for(const {p,it} of items){const i=p.inventory.indexOf(it);if(i<0)return false;p.inventory.splice(i,1)}}state.gold=(state.gold||0)+q.gold;state.sideQuests262[q.id].stage='done';return true});if(!saveBlocked)questDetail262(q,tx.ok?'依頼完了！ 報酬を街の預かり金に追加しました。':'保存失敗：再試行してください。')};
}
const oldQuestRing262=ringQuestUI261;
ringQuestUI261=function(message=''){oldQuestRing262(message);const back=$('questBack261');if(back){back.textContent='← 依頼一覧へ';back.onclick=()=>questBoard262()}};
const tavern262=tavern;
tavern=function(){tavern262();if(view!=='tavern')return;const btn=Array.from(app.querySelectorAll('button')).find(b=>b.textContent.startsWith('冒険者の依頼'));if(btn){const ready=quests262.filter(questReady262).length+(ringQuest261().stage==='found'?1:0);btn.textContent='冒険者の依頼'+(ready?'（報告 '+ready+'件）':'');btn.onclick=()=>questBoard262()}};
const finish262=finishBattle;
finishBattle=function(){const b=state.battle;if(b&&!b.rewarded&&!/^testBoss/.test(b.fixed||'')){for(const q of quests262){const a=questState262(q);if(a.stage!=='active'||q.kind!=='hunt'||q.floor!==(b.floor||state.floor))continue;const n=b.groups.flatMap(g=>g.members).filter(e=>e.id===q.enemy&&!enemyAlive(e)).length;a.count=Math.min(q.goal,(a.count||0)+n)}}return finish262()};
const move262=afterMove;
afterMove=function(d,before){if(d.steps!==before){for(const q of quests262){const a=questState262(q);if(a.stage!=='active'||q.kind!=='survey'||q.floor!==state.floor)continue;a.cells??=[];const k=cellKey(d.x,d.y);if(a.cells.length<q.goal&&!a.cells.includes(k))a.cells.push(k)}}return move262(d,before)};
const camp262=adventureMenu;
adventureMenu=function(){camp262();if(view!=='menu')return;const active=quests262.filter(q=>questState262(q).stage==='active');if(!active.length)return;const tabs=app.querySelector('.camp-tabs192');if(!tabs)return;const section=document.createElement('details');section.className='quest-progress262';section.innerHTML='<summary>進行中の依頼（'+active.length+'件）</summary>'+active.map(q=>'<p>'+esc(q.name)+'：'+progress262(q)+' / '+q.goal+(questReady262(q)?'　報告可能':'')+'</p>').join('');tabs.before(section)};


/* Ver.2.63 — story quests, search events, choice and optional guardian. */
const storyQuests263=[
 {id:'ringRumor',name:'墓所に眠る形見',npc:'老冒険者',floor:2,kind:'secret',goal:1,gold:1200,need:'ring',story:'指輪を見つけてくれた君たちなら、地下2階の古い墓所の秘密も解けるだろう。亡霊が守る場所で、かつての仲間の記録を探してほしい。',task:'墓地の隠された宝の守護者を倒し、その場所を探索する'},
 {id:'lost',name:'消えた冒険者',npc:'心配する仲間',floor:2,kind:'event',goal:1,gold:1400,story:'地下2階で仲間が消息を絶った。壁際に残した印を探して、救出してほしい。',task:'地下2階の手掛かりを追って冒険者を救出'},
 {id:'curse',name:'呪われた剣',npc:'寺院の司祭',floor:2,kind:'event',goal:1,gold:1600,story:'地下2階の墓所に剣の呪いの由来を記した石板がある。真相を確かめてほしい。',task:'地下2階で石板を調べ、呪いの由来を解明'},
 {id:'smith',name:'伝説の鍛冶師',npc:'旅の鍛冶師',floor:4,kind:'craft',goal:3,gold:0,story:'地下4階の洞窟蜘蛛が守る水晶を3つ集めてくれ。特別な剣を鍛えよう。',task:'洞窟蜘蛛を3体討伐して水晶素材を集める',reward:'水晶の誓剣'},
 {id:'sealed',name:'封印された魔物',npc:'封印の研究者',floor:5,kind:'guardian',goal:1,gold:4500,story:'地下5階に封印の痕跡がある。調べると古い守護者が現れるだろう。',task:'地下5階で封印を調べ、隠し守護者を討伐'},
 {id:'kingdom',name:'古代王国の秘密',npc:'王国の歴史家',floor:3,kind:'chain',goal:3,gold:5000,need:'curse',story:'石板の記録を解読するには、地下3・4・5階の碑文を順番に調べる必要がある。',task:'地下3階→4階→5階の碑文を順番に調査'},
 {id:'promise',name:'亡き友との約束',npc:'老冒険者',floor:2,kind:'choice',goal:1,gold:1000,need:'ringRumor',story:'見つかった記録には亡き友の願いが書かれていた。形見を寺院に奉納するか、次の冒険者に託すか、君たちに決めてほしい。',task:'形見の行方を選ぶ',reward:'奉納：1,000 G／継承：友誓の護符'}
];
const questGear263=[
 {id:'questCrystalSword263',name:'水晶の誓剣',type:'武器',slot:'weapon',power:22,range:1,hit:5,attacks:1,element:'光',price:1200,jobs:'戦士 侍 君主 暗黒騎士 忍者',hands:1,stock:0,rarity:3,floor:99,signature200:true,special244:{bonusRate:.08}},
 {id:'questPromiseCharm263',name:'友誓の護符',type:'装飾品',slot:'accessory',power:2,price:600,jobs:'*',stock:0,rarity:2,floor:99,signature200:true,special244:{magicResist:.08}}
];shopItems.push(...questGear263);
enemies.push({id:'sealedGuardian263',name:'封印の守護者',floor:5,hp:340,power:21,ac:1,speed:14,xp:2800,gold:700,sprite:15,max:1,weight:0,boss:true,pattern:'heavy',resist:{光:1.3,sleep:.15,paralysis:.15},quest263:true});
/* Existing random encounter filters exclude bosses. */
function questUnlocked263(q){return q.floor<=(state.story?.unlocked||1)&&(!q.need||(q.need==='ring'?ringQuest261().stage==='done':questState262({id:q.need}).stage==='done'))}
function questNeighbors263(f,x,y){const m=maps[f];return directions.map(([dx,dy])=>[x+dx,y+dy]).filter(([a,b])=>{const k=edgeKey184(x,y,a,b);return ['.','E','D','T','K'].includes(m[b]?.[a])&&!walls236[f]?.has(k)&&!oneWay184[f]?.[k]&&!edges184[f].some(e=>edgeKey184(...e)===k&&['S','L'].includes(m[e[1]]?.[e[0]]))&&!features184[f]?.[cellKey(a,b)]})}
const spots263={};
function chooseSpot263(f,desired){
 const reserved=new Set(['1,1','17,17','7,7','13,9','5,9','11,11','17,5','5,17',...(rooms180[f]||[]).map(r=>cellKey(r.x,r.y)),...Object.values(spots263).filter(p=>p?.f===f).map(p=>cellKey(p.x,p.y))]);
 const queue=[[1,1,0]],seen=new Set(['1,1']),choices=[];
 for(let i=0;i<queue.length;i++){const [x,y,dist]=queue[i],k=cellKey(x,y),neighbors=questNeighbors263(f,x,y);if(dist>=4&&maps[f][y][x]==='.'&&!reserved.has(k))choices.push({f,x,y,dist,degree:neighbors.length});for(const [a,b] of neighbors){const n=cellKey(a,b);if(!seen.has(n)){seen.add(n);queue.push([a,b,dist+1])}}}
 choices.sort((a,b)=>Math.abs(a.dist-desired)-Math.abs(b.dist-desired)||a.degree-b.degree||a.y-b.y||a.x-b.x);return choices[0]||null;
}
for(const [key,f,dist] of [['lost',2,12],['curse',2,22],['sealed',5,24],['kingdom0',3,12],['kingdom1',4,20],['kingdom2',5,32]])spots263[key]=chooseSpot263(f,dist);
function storySpot263(q){const a=questState262(q);return spots263[q.kind==='chain'?q.id+(a.count||0):q.id]}
function storyReady263(q){return questState262(q).stage==='active'&&(q.kind==='choice'||progress262(q)>=q.goal)}
function storyStatus263(q){const a=questState262(q);return a.stage==='done'?'完了':storyReady263(q)?'報告可能':a.stage==='active'?'進行中':questUnlocked263(q)?'未受注':'未解放'}
const ready262old263=questReady262;
questReady262=function(q){return storyQuests263.includes(q)?storyReady263(q):ready262old263(q)};
function storyCard263(q){const a=questState262(q);return '<article class="quest-card262"><div class="quest-meta262">地下'+q.floor+'階 ／ '+({secret:'連続探索',event:'地点イベント',craft:'製作',guardian:'隠しボス',chain:'連続調査',choice:'選択'}[q.kind])+'</div><h3>'+esc(q.name)+'</h3><p class="quest-stage261">'+storyStatus263(q)+'</p><p>'+esc(q.task)+'</p>'+(a.stage==='active'&&q.kind!=='choice'?'<progress max="'+q.goal+'" value="'+progress262(q)+'"></progress><small>'+progress262(q)+' / '+q.goal+'</small>':'')+'<p class="gold">報酬 '+esc(q.reward||q.gold.toLocaleString('ja-JP')+' G')+'</p><button type="button" data-story263="'+q.id+'">依頼詳細</button></article>'}
const board263=questBoard262;
questBoard262=function(message=''){board263(message);const grid=app.querySelector('.quest-board262');if(!grid)return;grid.insertAdjacentHTML('beforeend',storyQuests263.map(storyCard263).join(''));for(const b of grid.querySelectorAll('[data-story263]'))b.onclick=()=>storyDetail263(storyQuests263.find(q=>q.id===b.dataset.story263))};
function storyDetail263(q,message=''){
 if(!q)return;const a=questState262(q),ready=storyReady263(q),locked=!questUnlocked263(q),gear=q.kind==='craft'||q.kind==='choice';
 let content='<p class="quest-stage261">'+storyStatus263(q)+'</p><p role="status">'+esc(message)+'</p><div class="royal-quest"><strong>'+esc(q.npc)+'</strong><p>'+esc(q.story)+'</p></div><p>'+esc(q.task)+'</p><p>期限なし ／ 報酬 '+esc(q.reward||q.gold.toLocaleString('ja-JP')+' G')+'</p>';
 if(a.stage==='available')content+=(locked?'<p>先行依頼の完了または対象階の解放が必要です。</p>':'')+'<button id="storyAccept263" class="primary" '+(locked||saveBlocked?'disabled':'')+'>依頼を受ける</button>';
 else if(a.stage==='done')content+='<p>報酬受取済み'+(a.choice?' ／ '+(a.choice==='offer'?'寺院に奉納した':'次の冒険者に託した'):'')+'</p>';
 else{if(q.kind!=='choice')content+='<p>進行 '+progress262(q)+' / '+q.goal+'</p>';if(q.kind==='chain'&&!ready)content+='<p>次の調査：地下'+(3+(a.count||0))+'階</p>';if(q.kind==='secret'&&!ready)content+='<p>墓所の守護者を倒した場所で「探索」。既に討伐済みでも調査できます。</p>';if(q.kind==='choice')content+='<label>形見の行方<select id="storyChoice263"><option value="offer">寺院へ奉納（1,000 G）</option><option value="inherit">冒険者へ託す（友誓の護符）</option></select></label>';if(gear)content+='<label id="storyOwnerLabel263" '+(q.kind==='choice'?'hidden':'')+'>装備品を受け取る冒険者<select id="storyOwner263"><option value="">選択してください</option>'+questRecipients261().map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ 空き '+(ITEM_LIMIT-itemCount(p))+'個</option>').join('')+'</select></label>';content+='<button class="primary" id="storyClaim263" '+(!ready||saveBlocked?'disabled':'')+'>報告・報酬を受け取る</button>'}
 show('tavernQuest261','<section class="panel quest261">'+title(esc(q.name))+content+'<button id="storyBack263">← 依頼一覧へ</button></section>');$('storyBack263').onclick=()=>questBoard262();
 const accept=$('storyAccept263');if(accept)accept.onclick=()=>{if(!questUnlocked263(q)||questState262(q).stage!=='available')return;const tx=atomic260(()=>{state.sideQuests262??={};state.sideQuests262[q.id]={stage:'active',count:0};return true});if(!saveBlocked)storyDetail263(q,tx.ok?'依頼を受けました。':'保存失敗：再試行してください。')};
 const claim=$('storyClaim263'),choice=$('storyChoice263'),owner=$('storyOwner263');if(claim){const needsGear=()=>q.kind==='craft'||choice?.value==='inherit';const refresh=()=>{const label=$('storyOwnerLabel263');if(label)label.hidden=!needsGear();claim.disabled=saveBlocked||!storyReady263(q)||needsGear()&&!owner?.value};if(choice)choice.onchange=refresh;if(owner)owner.onchange=refresh;refresh();claim.onclick=()=>{if(!storyReady263(q))return;const select=choice?.value||null,p=needsGear()?hero(owner.value):null;if(needsGear()&&!questRecipients261().includes(p))return;const tx=atomic260(()=>{if(needsGear())p.inventory.push({id:q.kind==='craft'?'questCrystalSword263':'questPromiseCharm263',identified:true,cursed:false});else state.gold=(state.gold||0)+q.gold;const a=state.sideQuests262[q.id];a.stage='done';if(select)a.choice=select;return true});if(!saveBlocked)storyDetail263(q,tx.ok?'依頼完了！ 報酬を受け取りました。':'保存失敗：再試行してください。')}};
}
const search263=mazeAction;
mazeAction=function(d,act){
 if(act!=='search'||state.battle||state.chest)return search263(d,act);
 for(const q of storyQuests263){const a=questState262(q);if(a.stage!=='active'||storyReady263(q))continue;
 if(q.kind==='secret'&&state.floor===2&&d.x===11&&d.y===11&&(state.story.secretChest||state.defeated.secretGuardian2)){const tx=atomic260(()=>{a.count=1;return true});return tx.ok?'墓所の奥で亡き冒険者の記録を発見した。酒場へ届けよう。':'保存失敗：再探索してください。'}
 const spot=storySpot263(q);if(!spot||spot.f!==state.floor||spot.x!==d.x||spot.y!==d.y)continue;
 if(q.kind==='guardian'){startBattle(['sealedGuardian263'],'questGuardian263');return '封印の守護者が現れた！'}
 const tx=atomic260(()=>{a.count=Math.min(q.goal,(a.count||0)+1);return true});
 return tx.ok?(q.id==='lost'?'行方不明の冒険者を救出した。街へ送り届けよう。':q.id==='curse'?'石板から呪いの由来を読み取った。':a.count>=q.goal?'最後の碑文を記録した。酒場へ報告しよう。':'碑文を記録した。次の階を調べよう。'):'保存失敗：再探索してください。';
 }return search263(d,act)
};
const finish263=finishBattle;
finishBattle=function(){const b=state.battle;if(b&&!b.rewarded){const q=storyQuests263.find(q=>q.id==='smith'),a=questState262(q);if(a.stage==='active'&&b.floor===4)a.count=Math.min(q.goal,(a.count||0)+b.groups.flatMap(g=>g.members).filter(e=>e.id==='deep4_1'&&!enemyAlive(e)).length);const sealed=questState262({id:'sealed'});if(sealed.stage==='active'&&b.fixed==='questGuardian263')sealed.count=1}return finish263()};
const explore263=exploreUI;
exploreUI=function(message=''){explore263(message);if(view!=='explore')return;const d=dungeonState(),hints=[];for(const q of storyQuests263){if(questState262(q).stage!=='active'||storyReady263(q))continue;const spot=q.kind==='secret'?{f:2,x:11,y:11}:storySpot263(q);if(spot?.f!==state.floor)continue;const distance=Math.abs(spot.x-d.x)+Math.abs(spot.y-d.y);if(distance<=2)hints.push(q.kind==='secret'?'古い墓所の気配がする。':q.id==='lost'?'壁際に冒険者の印が見える。':q.kind==='guardian'?'封印の気配を感じる。':'古い碑文の痕跡がある。')}
 if(hints.length){const log=app.querySelector('.classic-message')||app.querySelector('.maze-message')||app.querySelector('.panel');if(log){const note=document.createElement('div');note.className='quest-hint261';note.textContent=hints.join(' ／ ');log.append(note)}}};
const tavern263=tavern;
tavern=function(){tavern263();if(view!=='tavern')return;const btn=Array.from(app.querySelectorAll('button')).find(b=>b.textContent.startsWith('冒険者の依頼'));if(btn){const n=quests262.filter(questReady262).length+storyQuests263.filter(storyReady263).length+(ringQuest261().stage==='found'?1:0);btn.textContent='冒険者の依頼'+(n?'（報告 '+n+'件）':'')}};
const camp263=adventureMenu;
adventureMenu=function(){camp263();if(view!=='menu')return;const active=storyQuests263.filter(q=>questState262(q).stage==='active');if(!active.length&&ringQuest261().stage!=='active'&&ringQuest261().stage!=='found')return;const tabs=app.querySelector('.camp-tabs192');if(!tabs)return;const section=app.querySelector('.quest-progress262')||document.createElement('details');section.className='quest-progress262';if(!section.isConnected){section.innerHTML='<summary>進行中の依頼</summary>';tabs.before(section)}else section.querySelector('summary').textContent='進行中の依頼';section.insertAdjacentHTML('beforeend',active.map(q=>'<p>'+esc(q.name)+'：'+(storyReady263(q)?'報告可能':progress262(q)+' / '+q.goal)+'</p>').join('')+(['active','found'].includes(ringQuest261().stage)?'<p>'+ringQuestTitle261+'：'+(ringQuest261().stage==='found'?'報告可能':'探索中')+'</p>':''))};


/* Ver.2.64 — consistent navigation, visible priorities and task-oriented filters. */
Object.assign(uiLabels196,{tavernRoster:'酒場・冒険者管理',tavernQuest261:'酒場・冒険者の依頼',defeat:'全滅・救出準備'});
function label264(id,value){const b=$(id);if(b)b.textContent=value;return b}
function disclosure264(node,label){if(!node||node.closest('details'))return;const d=document.createElement('details');d.className='disclosure264';const sum=document.createElement('summary');sum.textContent=label;node.before(d);d.append(sum,node)}
const town264=town;
town=function(){town264();if(view!=='town')return;const grid=app.querySelector('.town-facilities196')||app.querySelector('.grid');if(!grid)return;
 const groups=[['冒険・依頼',['castle','dungeonPreview','tavern']],['冒険の準備',['training','shop']],['回復・治療',['inn','stable','temple']]];
 for(const [name,ids] of groups){const nodes=ids.map(id=>$(id)).filter(n=>n?.parentElement===grid);if(!nodes.length)continue;const title=document.createElement('h3');title.className='facility-heading264';title.textContent=name;grid.append(title,...nodes)}
 const tav=$('tavern')?.querySelector('span');if(tav)tav.textContent='仲間の編成・装備・冒険者の依頼';
 const dungeon=$('dungeonPreview')?.querySelector('span');if(dungeon)dungeon.textContent='迷宮探索を開始';
};
const tavern264=tavern;
tavern=function(){tavern264();if(view!=='tavern')return;const panel=app.querySelector('.panel'),grid=panel?.querySelector('.grid');if(!grid)return;const gold=panel.querySelector('.town-gold222');disclosure264(gold,'所持金を集める');const summary=grid.querySelector('[id="heroes246"]');if(summary)summary.textContent='冒険者の確認・装備';const party=$('party246');if(party)party.textContent='パーティー編成';const quest=Array.from(grid.querySelectorAll('button')).find(b=>b.textContent.startsWith('冒険者の依頼'));if(quest){quest.classList.add('quest-launch264');grid.prepend(quest)}};
let questFilter264='available';
const board264=questBoard262;
questBoard262=function(message=''){board264(message);const grid=app.querySelector('.quest-board262');if(!grid)return;
 const cards=Array.from(grid.querySelectorAll('.quest-card262'));
 const states=cards.map(card=>{const t=card.querySelector('.quest-stage261')?.textContent||'';return t==='完了'?'done':t==='未解放'?'locked':t==='報告可能'?'ready':['進行中','探索中'].includes(t)?'active':'available'});
 const priority={ready:0,active:1,available:2,done:3,locked:4};cards.map((card,i)=>({card,kind:states[i]})).sort((a,b)=>priority[a.kind]-priority[b.kind]).forEach(({card,kind})=>{card.dataset.questState264=kind;const btn=card.querySelector('button');if(btn){btn.textContent=kind==='ready'?'報告する':kind==='available'?'依頼を見る':kind==='active'?'進行状況を見る':'詳細を見る';btn.classList.toggle('primary',kind==='ready'||kind==='available')}grid.append(card)});
 const bar=document.createElement('nav');bar.className='quest-filter264';bar.setAttribute('aria-label','依頼の絞り込み');const empty=document.createElement('p');empty.className='muted';empty.textContent='該当する依頼はありません。';grid.after(empty);
 const filters=[['available','受注可能'],['active','進行中'],['ready','報告可能'],['done','完了'],['all','すべて']];
 const update=()=>{for(const btn of bar.children)btn.setAttribute('aria-pressed',String(btn.dataset.filter264===questFilter264));let shown=0;for(const card of cards){const k=card.dataset.questState264;card.hidden=!(questFilter264==='all'||k===questFilter264);if(!card.hidden)shown++}empty.hidden=shown>0};
 for(const [key,label] of filters){const btn=document.createElement('button');btn.type='button';btn.dataset.filter264=key;btn.textContent=label+' '+(key==='all'?cards.length:states.filter(k=>k===key).length);btn.onclick=()=>{questFilter264=key;update()};bar.append(btn)}grid.before(bar);
 if(!states.includes(questFilter264)&&questFilter264!=='all')questFilter264=states.includes('ready')?'ready':states.includes('active')?'active':states.includes('available')?'available':'all';update();
};
const explore264=exploreUI;
exploreUI=function(message=''){explore264(message);if(view!=='explore')return;
 const menu=label264('adventureMenu','キャンプ');if(menu)menu.classList.add('primary');
 const ret=$('returnTown');if(ret){if(tile(dungeonState().x,dungeonState().y)!=='E')ret.textContent=state.autoRoute?'自動移動を中断':'入口へ戻る（自動移動）'}
 const controls=app.querySelector('.maze-controls');if(controls){const labels={left:'↶ 左を向く',right:'右を向く ↷',backward:'↓ 後退',search:'調べる',open:'扉を開く'};for(const btn of controls.querySelectorAll('[data-move]')){const a=btn.dataset.move;if(labels[a])btn.textContent=labels[a];if(a==='search')btn.setAttribute('aria-label','周囲・壁・依頼の手掛かりを調べる')}}
 const route=app.querySelector('.route-info260');if(route)route.classList.add('route-highlight264');
};
const camp264=adventureMenu;
adventureMenu=function(){camp264();if(view!=='menu')return;const tabs=app.querySelector('.camp-tabs192');if(!tabs)return;
 const names={party:'仲間の状態',magic:'魔法',tools:'道具・鑑定',rescue:'救出・記録'};for(const btn of tabs.querySelectorAll('[data-camp192]'))if(names[btn.dataset.camp192])btn.textContent=names[btn.dataset.camp192];
 const bar=document.createElement('div');bar.className='quick-heal259';const inv=document.createElement('button');inv.type='button';inv.textContent='所持品・装備';inv.onclick=()=>inventoryUI();bar.append(inv);tabs.before(bar);
 const status=app.querySelector('.quest-progress262');if(status){status.open=!!Array.from(status.querySelectorAll('p')).find(p=>p.textContent.includes('報告可能'))}
 const spellNote=$('spellDescription192');if(spellNote)spellNote.hidden=true;
};
let inventoryOwner264='all';
const inventory264=inventoryUI;
inventoryUI=function(message=''){inventory264(message);if(view!=='inventory')return;const panel=app.querySelector('.camp-inventory192');if(!panel)return;const groups=Array.from(panel.querySelectorAll('.inventory-person192')),members=team();if(groups.length!==members.length)return;
 const tools=document.createElement('div');tools.className='inventory-tools264';tools.innerHTML='<label>表示する冒険者<select><option value="all">全員</option>'+members.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' ／ '+itemCount(p)+' / '+ITEM_LIMIT+'</option>').join('')+'</select></label>';
 const sel=tools.querySelector('select');sel.value=members.some(p=>String(p.id)===inventoryOwner264)?inventoryOwner264:'all';const update=()=>{inventoryOwner264=sel.value;groups.forEach((g,i)=>{g.hidden=sel.value!=='all'&&String(members[i].id)!==sel.value;if(!g.hidden&&sel.value!=='all')g.open=true})};sel.onchange=update;if(groups[0])groups[0].before(tools);update();
 for(const btn of panel.querySelectorAll('[data-use],[data-equipfield],[data-give]')){if(btn.hasAttribute('data-use'))btn.classList.add('primary');if(btn.hasAttribute('data-give'))btn.textContent='渡す';if(btn.hasAttribute('data-equipfield'))btn.textContent='装備する'}
};
const shop264=shop;
shop=function(id,mode='buy',message=''){shop264(id,mode,message);if(view!=='shop')return;const select=$('shopHero'),panel=select?.closest('.panel');if(!panel)return;const tabs=panel.querySelector('[data-tab]')?.parentElement;if(tabs){for(const b of tabs.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===mode))}for(const btn of panel.querySelectorAll('[data-shop]')){const op=btn.dataset.shop.split(':')[0];btn.classList.toggle('primary',['buy','equip','identify'].includes(op));if(op==='equip')btn.textContent='装備する';if(op==='identify')btn.textContent='鑑定する';if(op==='sell')btn.classList.add('caution264');if(op==='uncurse')btn.classList.add('caution264')}
 const filter=$('shopFilter');if(filter&&mode!=='buy'){const area=filter.closest('.shop-tools196');if(area)area.hidden=true}
};
const battle264=battleUI;
battleUI=function(){battle264();if(view!=='battle'||state.battle?.phase!=='commands'||pending191(state.battle))return;
 const execute=$('resolveRound');if(execute){execute.textContent='全員の行動を実行';execute.classList.add('primary')}
 for(const b of app.querySelectorAll('button'))if(b!==execute&&b.textContent==='選択した行動を実行'){b.textContent='全員の行動を実行'}
 for(const p of team().filter(able)){const cmd=$('cmd-'+p.id),row=cmd?.closest('.command-row');if(!row)continue;const name=row.querySelector('strong');if(name&&!name.querySelector('.command-hp264')){const small=document.createElement('small');small.className='command-hp264';small.textContent=' HP '+p.hp+'/'+p.maxHp+' ／ '+(living().slice(0,3).includes(p)?'前衛':'後衛');name.append(small)}}
};
const chest264=chestUI;
chestUI=function(){chest264();if(view!=='chest'||!state.chest)return;const c=state.chest,exit=$('abandonChest');if(exit){exit.classList.toggle('primary',c.opened&&!c.items.length);exit.classList.toggle('caution264',!c.opened||!!c.items.length);if(c.opened&&!c.items.length)exit.textContent='探索へ戻る'}
 const step=app.querySelector('.chest-step259'),inspect=$('inspectChest'),disarm=$('disarmChest'),open=$('openChest'),guess=$('trapGuess');
 if(step&&!c.opened){const active=step.querySelector(':scope > button.primary');if(active===inspect){const extra=step.querySelector('.chest-secondary259');if(extra&&disarm&&extra.contains(disarm)){disarm.hidden=true;guess?.closest('label')?.setAttribute('hidden','')}}if(active===open&&guess)guess.closest('label').hidden=true;
 if(active!==open&&open){open.classList.add('caution264');open.textContent='罠の危険を承知で開ける'}
 if(active===disarm&&c.diagnosis===null&&guess){const first=document.createElement('option');first.value='';first.textContent='解除する罠を選択';guess.prepend(first);guess.value='';disarm.disabled=true;guess.addEventListener('change',()=>disarm.disabled=!guess.value)}
 }
 if(c.opened&&c.items.length){const sorting=app.querySelector('.loot-sort238');if(sorting&&lootRecipients238().length)disclosure264(sorting,'所持品の整理');const list=app.querySelector('.chest-contents>ul');if(list)list.hidden=true}
};


/* Ver.2.65 — passive suspicion checks using existing trap-specialist jobs. */
function suspicionRate265(p){return trapSkill(p,{difficulty:0})}
function suspiciousSites265(d){
 const f=state.floor||1,sites=[];
 for(const [dx,dy] of directions){const x=d.x+dx,y=d.y+dy,e=edgeDoor(d.x,d.y,x,y);if(e?.t==='S'&&!d.discovered.includes(e.k))sites.push('secret:'+e.k)}
 if(f===1&&ringQuest261().stage==='active'&&ringQuestDistance261(d)<=1)sites.push('ring');
 for(const q of storyQuests263){if(questState262(q).stage!=='active'||storyReady263(q))continue;
 const spot=q.kind==='secret'?{f:2,x:11,y:11}:storySpot263(q);if(!spot||spot.f!==f)continue;
 const distance=Math.abs(d.x-spot.x)+Math.abs(d.y-spot.y);
 if(distance===0||distance===1&&questNeighbors263(f,d.x,d.y).some(([x,y])=>x===spot.x&&y===spot.y))sites.push('quest:'+q.id+':'+(questState262(q).count||0));
 }
 if(f===2&&!state.story.puzzle&&d.x===5&&d.y===9)sites.push('inscription');
 return [...new Set(sites)].sort();
}
let suspicionVisit265=null;
function suspicion265(d){
 const sites=suspiciousSites265(d),f=state.floor||1;
 if(!sites.length){suspicionVisit265=null;return null}
 const key=f+':'+d.x+','+d.y+':'+d.steps+':'+sites.join('|');
 if(suspicionVisit265?.key===key&&suspicionVisit265.state===state)return suspicionVisit265.hero;
 const candidates=team().filter(p=>trapProfiles229[p.job]&&able(p)&&!p.stranded).sort((a,b)=>suspicionRate265(b)-suspicionRate265(a));
 const detected=candidates.find(p=>chance(suspicionRate265(p)))||null;
 suspicionVisit265={key,state,hero:detected?.id??null};
 return suspicionVisit265.hero;
}
const explore265=exploreUI;
exploreUI=function(message=''){
 explore265(message);if(view!=='explore'||state.battle||state.chest||saveBlocked)return;
 const d=dungeonState(),id=suspicion265(d),p=id===null?null:hero(id);if(!p||!able(p)||p.stranded||!team().includes(p))return;
 const controls=app.querySelector('.maze-controls'),anchor=controls||app.querySelector('.maze-message');if(!anchor)return;
 const note=document.createElement('div');note.className='suspicion265';note.setAttribute('role','status');note.textContent=p.name+'は何かに気づいた。';anchor.before(note);
 const search=controls?.querySelector('[data-move="search"]');if(search){search.classList.add('suspicion-search265');search.setAttribute('aria-describedby','suspicionHint265');note.id='suspicionHint265'}
};


/* Ver.2.66 — emphasize real, visible junction geometry. */
function visiblePassage266(d,x,y,offset){
 const [dx,dy]=directions[(d.dir+offset+4)%4],a=x+dx,b=y+dy,e=edgeDoor(x,y,a,b);
 if(e||!passage(d,a,b)||tile(a,b)==='S'&&!d.discovered.includes(cellKey(a,b))||!edgeAllowed(d,x,y,a,b))return false;
 return true;
}
function junction266(d){
 const left=visiblePassage266(d,d.x,d.y,-1),front=visiblePassage266(d,d.x,d.y,0),right=visiblePassage266(d,d.x,d.y,1);
 const door=adjacentMaze(d,0).kind==='door';
 return {left,front,right,door,label:left&&right&&front?'十字・分岐路':left&&right?'T字路':left&&front?'左分岐':right&&front?'右分岐':left?'左への曲がり角':right?'右への曲がり角':front?'直進通路':door?'正面に扉・ハシゴ':'行き止まり'};
}
const draw266=drawMaze;
drawMaze=function(d){
 draw266(d);if(view!=='explore'||doorMotion||special175[state.floor]?.[cellKey(d.x,d.y)]==='dark')return;
 const cv=$('mazeCanvas'),ctx=cv?.getContext('2d');if(!ctx)return;
 const W=cv.width,H=cv.height,[fx,fy]=directions[d.dir],rx=-fy,ry=fx,scale=1.04;
 // Floor lighting is projected from real world coordinates, and clipped by the actual wall depth.
 const rays=Array.from({length:W},(_,x)=>{const cam=(2*(x+.5)/W-1)*scale;return rayMaze(d,fx+rx*cam,fy+ry*cam).dist});
 const j=junction266(d),image=ctx.getImageData(0,0,W,H),data=image.data;
 for(let y=Math.ceil(H/2)+1;y<H;y++){
  const depth=(H/2)/(y-H/2);
  for(let x=0;x<W;x++){
   if(depth>=rays[x]-.015)continue;
   const lateral=(2*(x+.5)/W-1)*scale*depth;
   const wx=d.x+.5+fx*depth+rx*lateral,wy=d.y+.5+fy*depth+ry*lateral;
   const cx=Math.floor(wx),cy=Math.floor(wy);
   if(!passage(d,cx,cy))continue;
   const localSide=(wx-d.x-.5)*rx+(wy-d.y-.5)*ry;
   const localForward=(wx-d.x-.5)*fx+(wy-d.y-.5)*fy;
   let light=0;
   if(localForward<.53&&localForward>=0&&(j.left&&localSide<-.30||j.right&&localSide>.30))light=.16;
   // Light only accessible visible side openings in the first two forward tiles.
   for(let n=1;n<=2;n++){
    if(localForward<n-.46||localForward>n+.46)continue;
    let reachable=true;for(let k=0;k<n;k++)if(!visiblePassage266(d,d.x+fx*k,d.y+fy*k,0)){reachable=false;break}
    if(!reachable)continue;
    const a=d.x+fx*n,b=d.y+fy*n;
    if(localSide<-.29&&visiblePassage266(d,a,b,-1)||localSide>.29&&visiblePassage266(d,a,b,1))light=Math.max(light,.19/(1+n*.25));
   }
   if(light){const i=(y*W+x)*4;data[i]=Math.min(255,data[i]+(255-data[i])*light);data[i+1]=Math.min(255,data[i+1]+(220-data[i+1])*light);data[i+2]=Math.min(255,data[i+2]+(170-data[i+2])*light)}
  }
 }
 ctx.putImageData(image,0,0);
};



/* Ver.2.70 — reserve the central notification for discoveries and consequential events. */
function importantMazeMessage270(text){
 return /発見した|救出し|結界|回転床|転移床|暗闇に包まれ|魔法を封じる領域|罠が|罠を|呪いの由来|碑文を記録|保存できませんでした|保存失敗|古びた鍵が必要|新たな階層へ降りた|深淵の玉座に到着|自動移動を中断|探索済み経路がありません|封印の守護者が現れた/.test(text);
}
let autoNotice269='',visibleHints270=new Set();
const explore269=exploreUI;
exploreUI=function(message=''){
 explore269(message);
 if(view!=='explore'||state.battle||state.chest||saveBlocked){autoNotice269='';visibleHints270.clear();return}
 const vision=app.querySelector('.explore-vision'),notice=app.querySelector('.maze-message');
 if(!vision||!$('mazeCanvas')||vision.querySelector('.scene-message269'))return;
 const rawLines=(notice?.textContent||'').split('\n').map(t=>t.trim()).filter(Boolean);
 const lines=rawLines.filter(t=>!/^(?:宝箱を発見した|宝箱の中身を確認した)[。！!]?$/u.test(t));
 if(notice&&lines.length!==rawLines.length)notice.textContent=lines.join('\n');
 const important=lines.filter(importantMazeMessage270),routine=lines.filter(t=>!importantMazeMessage270(t));
 const hasEvent=important.length>0;
 if(state.autoRoute){if(hasEvent)autoNotice269=important.join('\n')}
 else autoNotice269='';
 const allHints=[...app.querySelectorAll('.quest-hint261,.suspicion265')].filter(n=>n.textContent.trim());
 const hintKey=n=>(state.floor||1)+':'+n.textContent.trim();
 const hints=allHints.filter(n=>!visibleHints270.has(hintKey(n)));
 visibleHints270=new Set(allHints.map(hintKey));
 if(!hasEvent&&!autoNotice269&&!hints.length)return;
 const layer=document.createElement('div');layer.className='scene-message269';
 const card=document.createElement('div');card.className='scene-message-card269';
 const content=document.createElement('div');content.className='scene-message-content269';
 if(hasEvent||autoNotice269){
  const p=document.createElement('p');p.className='maze-message';p.setAttribute('role','status');p.textContent=hasEvent?important.join('\n'):autoNotice269;content.append(p);
  if(hasEvent&&notice)notice.textContent=routine.join('\n');
 }
 for(const hint of hints)content.append(hint);
 const close=document.createElement('button');close.type='button';close.className='scene-message-close269';close.textContent='閉じる';close.setAttribute('aria-label','探索メッセージを閉じる');
 close.onclick=()=>{autoNotice269='';layer.hidden=true};
 card.append(content,close);layer.append(card);vision.append(layer);
};

/* Ver.2.72: three level-four expedition spells, separate from turn-limited buffs. */
const expeditionSpecs272={
 ac:{id:'grandProtect272',name:'グランドプロテクト',school:'僧侶系',power:2,label:'AC −2',description:'迷宮滞在中、味方全員のACを2低下させる。'},
 attack:{id:'magicForce272',name:'マジックフォース',school:'魔術師系',power:3,label:'物理攻撃力 ＋3',description:'迷宮滞在中、味方全員の物理攻撃力を3上昇させる。'},
 evasion:{id:'mistVeil272',name:'ミストヴェール',school:'錬金系',power:.10,label:'物理回避率 ＋10ポイント',description:'迷宮滞在中、味方全員への敵の物理攻撃命中率を10ポイント低下させる（既存の命中率下限あり）。'}
};
for(const [kind,s] of Object.entries(expeditionSpecs272)){
 spellDefinitions.push({id:s.id,name:s.name,school:s.school,level:4,target:'party',effect:'expedition',expedition272:kind,power:s.power,success:1,scenes:['explore'],duration:0,cost:1,description:s.description+' 街に帰還するまで持続。同じ魔法は重複しない。'});
}
function expeditionMagicActive272(kind){
 return state.explore?.active===true&&Object.hasOwn(expeditionSpecs272,kind)&&state.expeditionMagic272?.[kind]===true;
}
function dungeonBuff272(p,kind){
 return p&&!p.stranded&&state.party?.includes(p.id)&&expeditionMagicActive272(kind)?expeditionSpecs272[kind].power:0;
}
function castExpedition272(p,s,scene){
 const kind=s.expedition272;
 if(scene!=='explore'||state.explore?.active!==true||state.battle||state.chest||!state.party.includes(p.id)||p.stranded||!Object.hasOwn(expeditionSpecs272,kind))return false;
 if(expeditionMagicActive272(kind)){eventLog(s.name+'はすでに有効です。');return false}
 state.expeditionMagic272??={};
 state.expeditionMagic272[kind]=true;
 p.magicRemaining[s.school][s.level-1]-=s.cost;
 eventLog(p.name+'は'+s.name+'を唱えた。街に帰還するまで'+expeditionSpecs272[kind].label+'の効果が続く。');
 return true;
}
const migrate272=migrate;
migrate=function(){
 migrate272();
 const previous=state.expeditionMagic272;
 state.expeditionMagic272={};
 if(state.explore?.active===true)for(const kind of Object.keys(expeditionSpecs272))if(previous?.[kind]===true)state.expeditionMagic272[kind]=true;
 // Retained fourth-level magic from a former profession can also learn the new spell.
 for(const p of state.roster)for(const s of Object.values(expeditionSpecs272)){
  if((p.magicUses?.[s.school]?.[3]||0)>0&&!p.spells.includes(s.id))p.spells.push(s.id);
 }
};
const save272=save;
save=function(){if(state.explore?.active!==true)state.expeditionMagic272={};return save272()};
const entry272=dungeonEntry;
dungeonEntry=function(){state.expeditionMagic272={};return entry272()};
const town272=town;
town=function(){
 if(Object.keys(state.expeditionMagic272||{}).length){state.expeditionMagic272={};save()}
 return town272();
};
function showExpedition272(anchor){
 if(!anchor||app.querySelector('.expedition-magic272'))return;
 const active=Object.entries(expeditionSpecs272).filter(([kind])=>expeditionMagicActive272(kind));
 if(!active.length)return;
 const bar=document.createElement('div');bar.className='expedition-magic272';
 bar.setAttribute('aria-label','有効な常駐魔法');
 const label=document.createElement('strong');label.textContent='常駐魔法';bar.append(label);
 for(const [,s] of active){const badge=document.createElement('span');badge.textContent=s.label;badge.title=s.name;bar.append(badge)}
 anchor.after(bar);
}
const explore272=exploreUI;
exploreUI=function(message=''){explore272(message);if(view==='explore')showExpedition272(app.querySelector('.explore-location,.explore-panel h2'))};
const camp272=adventureMenu;
adventureMenu=function(){camp272();if(view==='menu')showExpedition272(app.querySelector('.camp-heading192,.camp-panel192 h2'))};
const battle272=battleUI;
battleUI=function(){battle272();if(view==='battle')showExpedition272(app.querySelector('.classic-battle-panel h2,.panel h2'))};

/* Ver.2.76 — floor-aware teleport preview and atomic relocation. */
function teleportFloor276(f){
 const current=state.floor||1;
 if(!Number.isInteger(f)||f<1||f>10||!maps[f]||f!==current&&f>(state.story?.unlocked||1))return null;
 const d=f===current?state.explore:state.floors?.[f];
 return d&&Array.isArray(d.seen)&&d.seen.length?d:null;
}
function teleportAllowed276(f,k){
 const current=state.floor||1,d=teleportFloor276(f),origin=state.explore;
 if(!origin?.active||!d||typeof k!=='string'||!/^\d{1,2},\d{1,2}$/.test(k)||!d.seen.includes(k)||f===current&&k===cellKey(origin.x,origin.y))return false;
 const [x,y]=k.split(',').map(Number),t=maps[f]?.[y]?.[x]||'#';
 if(x<0||y<0||x>=20||y>=20||t==='#'||t==='S'&&!(d.discovered||[]).includes(k))return false;
 const fixed=fixedAt({...d,x,y},f);
 if(fixed&&(fixed.id==='trainingGhost248'||!state.defeated?.[fixed.id]))return false;
 const effect=special175[f]?.[k]||features184[f]?.[k];
 if(['warp','rotate','silence','dark'].includes(effect))return false;
 if(f===2&&x===11&&y===11&&!state.story?.secretChest&&!state.defeated?.secretGuardian2)return false;
 return true;
}
function moveTeleport276(f,k){
 if(state.battle||state.chest||!teleportAllowed276(f,k))return false;
 const current=state.floor||1,source=state.explore,target=teleportFloor276(f),[x,y]=k.split(',').map(Number),dir=source.dir;
 state.floors??={};source.opened=[];state.floors[current]=source;
 if(f!==current){
  // Use the saved map record, not changeFloor(), which places the party on a staircase.
  source.active=false;state.floor=f;applyMap(f);state.explore=target;
 }
 target.x=x;target.y=y;target.dir=dir;target.active=true;target.opened=[];
 if(!Array.isArray(target.discovered))target.discovered=[];
 if(!Array.isArray(target.unlocked))target.unlocked=[];
 state.floors[f]=target;state.autoRoute=null;markSeen(target);
 return true;
}
function openTeleport275(choice){
 if(view!=='menu'||saveBlocked||state.battle||state.chest)return;
 const d=dungeonState(),floor=state.floor||1,origin=cellKey(d.x,d.y),caster=hero(choice.caster),spell=spellDefinitions.find(s=>s.id==='teleport');
 if(!d.active||!caster||caster.stranded||!team().includes(caster)||!caster.spells.includes('teleport')||!spellUsable204(caster,spell))return;
 const old=$('teleportDialog275');if(old)return;
 const dialog=document.createElement('dialog');dialog.id='teleportDialog275';dialog.className='teleport-dialog275';dialog.setAttribute('aria-labelledby','teleportTitle275');
 const max=Math.min(10,Math.max(floor,state.story?.unlocked||1));
 const options=Array.from({length:max},(_,i)=>i+1).map(f=>'<option value="'+f+'" '+(f===floor?'selected':'')+' '+(!teleportFloor276(f)?'disabled':'')+'>地下'+f+'階・'+esc(floorNames[f])+(f===floor?'（現在地）':!teleportFloor276(f)?'（未探索）':'')+'</option>').join('');
 dialog.innerHTML='<h2 id="teleportTitle275">テレポート</h2><label class="teleport-floor276">転移先の階層<select id="teleportFloor276">'+options+'</select></label><p>探索済みの階層と、水色の枠のマスを選択してください。</p><div class="teleport-scroll275"><div class="teleport-map275"></div></div><div class="teleport-legend275"><span id="teleportPosition276">🟡 現在地</span><span>水色枠：転移可能</span><span>金：入口 ／ 紫：階段・亡霊</span></div><p id="teleportStatus275" role="status"></p><div class="row"><button type="button" id="teleportCancel275">キャンセル</button><button type="button" class="primary" id="teleportGo275" disabled>この場所へ転移（1回）</button></div>';
 const map=dialog.querySelector('.teleport-map275'),go=dialog.querySelector('#teleportGo275'),status=dialog.querySelector('#teleportStatus275'),select=dialog.querySelector('#teleportFloor276'),scroll=dialog.querySelector('.teleport-scroll275');
 let chosen=null;
 function render(){
  const f=Number(select.value),target=teleportFloor276(f);chosen=null;go.disabled=true;
  dialog.querySelector('#teleportPosition276').hidden=f!==floor;
  map.innerHTML=target?mazeMap(target,f,f===floor):'';
  if(!target){status.textContent='この階層は未探索です。';return}
  for(const k of new Set(target.seen)){
   if(!teleportAllowed276(f,k))continue;
   const [x,y]=k.split(',').map(Number),btn=document.createElement('button');
   btn.type='button';btn.className='teleport-cell275';btn.style.left=x*5+'%';btn.style.top=y*5+'%';
   const t=maps[f][y][x];btn.setAttribute('aria-label',(t==='E'?'入口・':t==='T'?'階段・':'通路・')+'地下'+f+'階の'+(x+1)+'列 '+(y+1)+'行');btn.setAttribute('aria-pressed','false');
   btn.onclick=()=>{chosen={floor:f,k};for(const n of map.querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===btn));go.disabled=false;status.textContent='地下'+f+'階の転移先を選択しました。確定すると魔法を1回使用します。'};map.append(btn);
  }
  status.textContent=map.querySelector('button')?'地下'+f+'階の転移先を選択してください。':'この階に転移可能な場所はありません。';
  scroll.scrollLeft=Math.max(0,(target.x+.5)*map.clientWidth/20-scroll.clientWidth/2);scroll.scrollTop=Math.max(0,(target.y+.5)*map.clientHeight/20-scroll.clientHeight/2);
 }
 select.onchange=render;
 dialog.querySelector('#teleportCancel275').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 go.onclick=()=>{
  const p=hero(choice.caster),now=dungeonState();
  if(view!=='menu'||saveBlocked||state.battle||state.chest||(state.floor||1)!==floor||cellKey(now.x,now.y)!==origin||!p||p.stranded||!team().includes(p)||!p.spells.includes('teleport')||!spellUsable204(p,spell)||!chosen||chosen.floor!==Number(select.value)||!teleportAllowed276(chosen.floor,chosen.k)){status.textContent='転移できません。キャンセルして選び直してください。';return}
  if(special175[floor]?.[cellKey(now.x,now.y)]==='silence'){status.textContent='魔法禁止区域のため魔法を使用できません。';return}
  go.disabled=true;const result=atomic260(()=>{state.fieldMagicSelection179=choice;return castSpell(p,'teleport',{floor:chosen.floor,destination:chosen.k},'explore')});
  if(!result.ok){go.disabled=false;status.textContent='転移できませんでした。魔法の使用回数は消費されていません。';return}
  R.message='';dialog.close();exploreUI('テレポートで地下'+chosen.floor+'階へ移動しました。');
 };
 document.body.append(dialog);dialog.showModal();render();select.focus();
}
const camp275=adventureMenu;
adventureMenu=function(){
 camp275();if(view!=='menu')return;
 const sel=$('fieldSpell'),caster=$('fieldCaster'),cast=$('fieldCast');if(!sel||!caster||!cast)return;
 const update=()=>{cast.textContent=sel.value==='teleport'?'階層・マップから転移先を選ぶ':'選択した魔法を使う'};
 sel.addEventListener('change',update);caster.addEventListener('change',update);update();
};
installMusic();boot145();
