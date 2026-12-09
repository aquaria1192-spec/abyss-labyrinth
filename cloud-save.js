// Abyss Labyrinth 2.20. Firebase is loaded only after configuration.
import config from './firebase-config.js?v=2.20';
const bridge=window.abyssCloudBridge;
const META='abyss-cloud-meta-v213', REC='abyss-cloud-recovery-v213';
let sdk,auth,db,user=null,busy=false,ready=false,conflict=null,timer,retryTimer,retryCount=0,normalBefore=true,lastInspect=0,notice='端末内保存',last='',seen=null,session=0,queued=false;
const configured=!!(config.apiKey&&config.authDomain&&config.projectId&&config.appId);
const meta=()=>{try{return JSON.parse(localStorage.getItem(META)||'{}')}catch{return {}}};
const setMeta=m=>localStorage.setItem(META,JSON.stringify(m));
const fingerprint=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw||'')))).map(x=>x.toString(16).padStart(2,'0')).join('');
function status(t){notice=t;render()}
function ref(u=user){return sdk.doc(db,'players',u.uid,'saves','normal')}
function parseRemote(s){if(!s.exists())return null;let d=s.data();if(!Number.isSafeInteger(d.revision)||d.revision<1||typeof d.payload!=='string')throw Error('クラウドデータ形式が不正です');bridge.validate(d.payload);return d}
function validSession(u,n){return user?.uid===u.uid&&session===n&&bridge.normal()}
function timeText(d){return d?.updatedAt?.toDate?.().toLocaleString('ja-JP')||'未保存'}
function localRaw(){return bridge.read()}
function backup(raw){if(raw!==null)localStorage.setItem(REC,raw)}
const ownerMismatch=(m,u)=>!!(m.uid&&u&&m.uid!==u.uid);
function daily(raw,uid){if(!raw)return;try{const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'}),prefix='abyss-daily-v220-'+(uid||'guest')+'-',k=prefix+day;if(localStorage.getItem(k)===null)localStorage.setItem(k,raw);const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k&&k.startsWith(prefix)).sort().reverse();keys.slice(7).forEach(k=>localStorage.removeItem(k))}catch(e){console.warn('Daily backup unavailable',e)}}
function retry(e){clearTimeout(retryTimer);if(!user||!navigator.onLine||conflict||!bridge.normal()||!['unavailable','deadline-exceeded','aborted','resource-exhausted','internal','unknown','auth/network-request-failed'].includes(e.code))return;const delay=Math.min(60000,3000*2**Math.min(retryCount++,5));retryTimer=setTimeout(()=>{if(busy){queued=true;return}run(inspect)},delay)}
function requestInspect(){if(!user||!bridge.normal())return;if(busy){queued=true;return}run(inspect)}
function download(raw,name){if(!raw)return;const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function run(fn){if(busy||!bridge.normal())return;busy=true;render();try{await fn();retryCount=0;clearTimeout(retryTimer)}catch(e){status('同期できません：'+(e.code||e.message||'通信エラー')+'。端末データは保持されています。');retry(e)}finally{busy=false;render();if(queued){queued=false;if(user&&!conflict&&bridge.normal())setTimeout(requestInspect,250);else schedule()}}}
async function inspect(){
 if(!user||!bridge.normal())return;const u=user,n=session,raw=localRaw(),m=meta(),remote=parseRemote(await sdk.getDocFromServer(ref(u)));
 if(!validSession(u,n))return;const current=localRaw();if(current!==raw){queued=true;return}
 const hash=await fingerprint(raw);if(!validSession(u,n)||localRaw()!==raw){queued=true;return}
 seen=remote;last=timeText(remote);ready=false;conflict=null;lastInspect=Date.now();if(ownerMismatch(m,u)&&raw){conflict={remote,raw,foreign:true};status('別のGoogleアカウントの端末データです。自動保存を停止しました。');return}
 if(!remote){if(raw&&m.uid===u.uid&&m.rev>0){conflict={remote:null,raw};status('クラウドが見つかりません。端末データを確認して保存してください。')}else if(raw){conflict={remote:null,raw};status('初回同期：この端末のデータを登録してください。')}else{setMeta({uid:u.uid,rev:0,hash:await fingerprint(null)});ready=true;status('同期準備完了')}return}
 if(!raw){await applyRemote(remote,u,n,raw);return}
 if(hash===await fingerprint(remote.payload)){if(!validSession(u,n)||localRaw()!==raw){queued=true;return}setMeta({uid:u.uid,rev:remote.revision,hash});ready=true;status('同期済み');return}
 if(m.uid===u.uid&&m.rev===remote.revision){ready=true;status('端末の変更を保存します');await push(false,remote.revision);return}
 if(m.uid===u.uid&&m.hash===hash&&m.rev<remote.revision){await applyRemote(remote,u,n,raw);return}
 conflict={remote,raw};status('端末とクラウドのデータが異なります。使用するデータを選んでください。')
}
async function applyRemote(remote,u,n,expected){if(!remote||!validSession(u,n)||localRaw()!==expected)throw Error('端末データが変化しました。再確認してください');const hash=await fingerprint(remote.payload);if(!validSession(u,n)||localRaw()!==expected)throw Error('端末データが変化しました');backup(expected);bridge.apply(remote.payload);const applied=localRaw(),appliedHash=await fingerprint(applied);if(!validSession(u,n))return;setMeta({uid:u.uid,rev:remote.revision,hash:appliedHash});daily(applied,u.uid);seen=remote;last=timeText(remote);ready=true;conflict=null;status(localRaw()===applied?'同期済み':'未同期・保存待ち');if(localRaw()!==applied)queued=true}
async function push(explicit=false,expected){
 if(!user||!bridge.normal())return;const u=user,n=session,raw=localRaw(),m=meta();if(!raw)return;bridge.validate(raw);
 if(new TextEncoder().encode(raw).length>900000)throw Error('セーブ容量が上限に近づいています。JSONバックアップを保存してください');
 const hash=await fingerprint(raw);if(!validSession(u,n))return;
 if(ownerMismatch(m,u))throw Error('別アカウントのデータを送信できません');if(!explicit&&(!ready||m.uid!==u.uid&&m.rev!==undefined))return;
 const base=expected??(m.uid===u.uid?m.rev||0:0);
 if(!explicit&&m.uid===u.uid&&m.hash===hash){status(localRaw()===raw?'同期済み':'未同期・保存待ち');if(localRaw()!==raw)queued=true;return}status('同期中');
 let result;
 try{result=await sdk.runTransaction(db,async tx=>{const r=ref(u),snap=await tx.get(r),old=parseRemote(snap),rev=old?.revision||0;if(rev!==base)throw Error('CLOUD_CONFLICT');if(!validSession(u,n))throw Error('SESSION_CHANGED');if(old)tx.set(sdk.doc(db,'players',u.uid,'saves','previous'),{...old});tx.set(r,{revision:rev+1,payload:raw,updatedAt:sdk.serverTimestamp()});return rev+1})}catch(e){if(e.message==='CLOUD_CONFLICT'){ready=false;await inspect();return}throw e}
 if(!validSession(u,n))return;setMeta({uid:u.uid,rev:result,hash});ready=true;conflict=null;last=new Date().toLocaleString('ja-JP');daily(raw,u.uid);status(localRaw()===raw?'同期済み':'未同期・保存待ち');if(localRaw()!==raw)queued=true
}
function schedule(){clearTimeout(timer);if(!user||!ready||!bridge.normal())return;status('未同期・保存待ち');if(!navigator.onLine){status('オフライン：端末に保存済み');return}timer=setTimeout(()=>{if(busy){queued=true;return}run(()=>push())},2500)}
async function init(){if(sdk)return;const root='https://www.gstatic.com/firebasejs/12.11.0/';const [a,b,c]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js')]);sdk={...a,...b,...c};const app=sdk.initializeApp(config);auth=sdk.getAuth(app);db=sdk.getFirestore(app);sdk.onAuthStateChanged(auth,u=>{session++;clearTimeout(timer);clearTimeout(retryTimer);retryCount=0;user=u;ready=false;conflict=null;seen=null;last='';status(u?'クラウド確認中':'端末内保存');if(u)requestInspect()})}
async function login(){try{await init();await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider())}catch(e){status('ログインできません：'+(e.code||e.message))}}
function render(){let header=document.querySelector('main>header');if(!header)return;let button=document.getElementById('cloud213Button');if(!button){button=document.createElement('button');button.id='cloud213Button';button.type='button';button.onclick=openPanel;header.append(button)}const normal=bridge.normal();button.textContent=normal?'☁ '+notice:'☁ '+(bridge.blocked()?'保存停止・再読み込み':'検証モード（同期なし）');button.disabled=!normal;if(normal&&!normalBefore&&user)setTimeout(requestInspect,0);normalBefore=normal;button.title=last?'最終同期：'+last:'クラウドセーブ';let dialog=document.getElementById('cloud213Dialog');if(dialog?.open)fill(dialog)}
function fill(d){const content=d.querySelector('.cloud213Body');content.replaceChildren();const p=t=>{let n=document.createElement('p');n.textContent=t;content.append(n)};const btn=(t,f,disabled=false)=>{let n=document.createElement('button');n.type='button';n.textContent=t;n.disabled=disabled;n.onclick=f;content.append(n)};
 p(notice);if(last)p('最終同期：'+last);p('端末：'+summary(localRaw()));if(!configured){p('管理者によるFirebaseの初期設定が必要です。設定されるまで端末内保存を利用できます。')}else if(!user){btn('Googleでログイン',login,busy)}else{p(user.email||'Googleログイン済み');btn('同期状態を確認',()=>run(inspect),busy);if(ready)btn('今すぐ保存',()=>run(()=>push()),busy);if(conflict){p('端末：'+summary(localRaw()));p('クラウド：'+summary(conflict.remote?.payload));if(!conflict.foreign)btn('端末のデータをクラウドへ保存',()=>{if(confirm('端末のデータを採用しますか？ 既存のクラウドは前回バックアップに保存されます。'))run(()=>push(true,conflict.remote?.revision||0))},busy);if(conflict.remote)btn('クラウドのデータを読み込む',()=>{if(confirm('クラウドを採用しますか？ 現在の端末データはバックアップします。'))run(()=>applyRemote(conflict.remote,user,session,conflict.raw))},busy)}
 btn('前回のクラウド保存をJSONで取得',()=>run(async()=>{const u=user,n=session,r=parseRemote(await sdk.getDocFromServer(sdk.doc(db,'players',u.uid,'saves','previous')));if(validSession(u,n)){if(r)download(r.payload,'abyss-previous.json');else status('前回バックアップはありません')}}),busy);btn('ログアウト',()=>run(async()=>{const raw=localRaw(),m=meta();if(raw&&m.uid===user.uid&&m.hash!==await fingerprint(raw)){if(!confirm('未同期の変更があります。端末のJSONバックアップを保存してログアウトしますか？'))return;download(raw,'abyss-unsynced.json')}await sdk.signOut(auth)}),busy)}
 btn('現在の端末セーブをJSONで保存',()=>download(localRaw(),'abyss-local.json'),!localRaw());btn('同期前の端末バックアップをJSONで保存',()=>download(localStorage.getItem(REC)||bridge.recovery(),'abyss-recovery.json'),!(localStorage.getItem(REC)||bridge.recovery()));const prefix='abyss-daily-v220-'+(meta().uid||'guest')+'-';for(const k of Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k&&k.startsWith(prefix)).sort().reverse()){btn('端末バックアップ '+k.slice(-10),()=>download(localStorage.getItem(k),'abyss-'+k.slice(-10)+'.json'))}
 btn('JSONファイルから復元',()=>{let f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=()=>run(async()=>{let file=f.files?.[0];if(!file)return;if(file.size>900000)throw Error('ファイルが大きすぎます');let raw=await file.text();bridge.validate(raw);if(!bridge.normal())throw Error('通常モードで実行してください');if(!confirm('端末データを置き換えます。復元前のバックアップを保持し、自動同期は停止します。'))return;backup(localRaw());ready=false;clearTimeout(timer);bridge.apply(raw);if(user){const remote=parseRemote(await sdk.getDocFromServer(ref()));conflict={remote,raw:localRaw(),foreign:ownerMismatch(meta(),user)};status('復元済み・クラウドへ反映するデータを選択してください')}else status('端末に復元済み')});f.click()},busy);
 p('別端末へ移る前に「同期済み」を確認してください。通信できないときは端末に保存されます。日別バックアップはこの端末内に最大7日分保存します。')}
function summary(raw){if(!raw)return 'データなし';try{let s=bridge.validate(raw);return s.roster.length+'人／地下'+(s.floor||1)+'階／最高Lv.'+Math.max(0,...s.roster.map(p=>p.lv||1))}catch{return '形式不明'}}
function openPanel(){let d=document.getElementById('cloud213Dialog');if(!d){d=document.createElement('dialog');d.id='cloud213Dialog';d.innerHTML='<h2>クラウドセーブ</h2><div class="cloud213Body"></div><button type="button">閉じる</button>';d.lastElementChild.onclick=()=>d.close();document.body.append(d)}fill(d);if(!d.open)d.showModal()}
window.abyssCloud={changed(){daily(localRaw(),meta().uid);if(user&&!ready&&conflict){conflict.raw=localRaw();render()}else if(user&&!ready){status('未同期・確認待ち');requestInspect()}schedule()},render};
window.addEventListener('online',()=>{if(user)requestInspect()});window.addEventListener('offline',()=>{if(user)status('オフライン：端末内保存')});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user&&bridge.normal()&&Date.now()-lastInspect>3000)requestInspect()});window.addEventListener('storage',e=>{if(e.key===META){ready=false;if(user)status('別タブで同期されました。再読み込みしてください。')}});
render();if(configured)init().catch(e=>status('クラウド接続不可：'+(e.code||e.message)));
