// Abyss Labyrinth 2.13. Firebase is loaded only after configuration.
import config from './firebase-config.js?v=2.13';
const bridge=window.abyssCloudBridge;
const META='abyss-cloud-meta-v213', REC='abyss-cloud-recovery-v213';
let sdk,auth,db,user=null,busy=false,ready=false,conflict=null,timer,notice='端末内保存',last='',seen=null,session=0,queued=false;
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
function download(raw,name){if(!raw)return;const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function run(fn){if(busy||!bridge.normal())return;busy=true;render();try{await fn()}catch(e){status('同期できません：'+(e.code||e.message||'通信エラー')+'。端末データは保持されています。')}finally{busy=false;render();if(queued){queued=false;if(user&&!ready&&!conflict&&bridge.normal())setTimeout(()=>run(inspect),250);else schedule()}}}
async function inspect(){
 if(!user||!bridge.normal())return;const u=user,n=session,raw=localRaw(),m=meta(),remote=parseRemote(await sdk.getDocFromServer(ref(u)));
 if(!validSession(u,n))return;const current=localRaw();if(current!==raw){queued=true;return}
 const hash=await fingerprint(raw);if(!validSession(u,n)||localRaw()!==raw){queued=true;return}
 seen=remote;last=timeText(remote);ready=false;conflict=null;
 if(!remote){if(raw&&m.uid===u.uid&&m.rev>0){conflict={remote:null,raw};status('クラウドが見つかりません。端末データを確認して保存してください。')}else if(raw){conflict={remote:null,raw};status('初回同期：この端末のデータを登録してください。')}else{ready=true;status('同期準備完了')}return}
 if(!raw){await applyRemote(remote,u,n,raw);return}
 if(hash===await fingerprint(remote.payload)){if(!validSession(u,n)||localRaw()!==raw){queued=true;return}setMeta({uid:u.uid,rev:remote.revision,hash});ready=true;status('同期済み');return}
 if(m.uid===u.uid&&m.rev===remote.revision){ready=true;status('端末の変更を保存します');await push(false,remote.revision);return}
 if(m.uid===u.uid&&m.hash===hash&&m.rev<remote.revision){await applyRemote(remote,u,n,raw);return}
 conflict={remote,raw};status('端末とクラウドのデータが異なります。使用するデータを選んでください。')
}
async function applyRemote(remote,u,n,expected){if(!remote||!validSession(u,n)||localRaw()!==expected)throw Error('端末データが変化しました。再確認してください');const hash=await fingerprint(remote.payload);if(!validSession(u,n)||localRaw()!==expected)throw Error('端末データが変化しました');backup(expected);bridge.apply(remote.payload);const applied=localRaw();setMeta({uid:u.uid,rev:remote.revision,hash:await fingerprint(applied)});seen=remote;last=timeText(remote);ready=true;conflict=null;status('クラウドから読み込み済み');if(localRaw()!==applied)queued=true}
async function push(explicit=false,expected){
 if(!user||!bridge.normal())return;const u=user,n=session,raw=localRaw(),m=meta();if(!raw)return;bridge.validate(raw);
 if(new TextEncoder().encode(raw).length>900000)throw Error('セーブ容量が上限に近づいています。JSONバックアップを保存してください');
 const hash=await fingerprint(raw);if(!validSession(u,n))return;
 if(!explicit&&(!ready||m.uid!==u.uid&&m.rev!==undefined))return;
 const base=expected??(m.uid===u.uid?m.rev||0:0);
 if(!explicit&&m.uid===u.uid&&m.hash===hash)return;
 let result;
 try{result=await sdk.runTransaction(db,async tx=>{const r=ref(u),snap=await tx.get(r),old=parseRemote(snap),rev=old?.revision||0;if(rev!==base)throw Error('CLOUD_CONFLICT');if(!validSession(u,n))throw Error('SESSION_CHANGED');if(old)tx.set(sdk.doc(db,'players',u.uid,'saves','previous'),{...old});tx.set(r,{revision:rev+1,payload:raw,updatedAt:sdk.serverTimestamp()});return rev+1})}catch(e){if(e.message==='CLOUD_CONFLICT'){ready=false;await inspect();return}throw e}
 if(!validSession(u,n))return;setMeta({uid:u.uid,rev:result,hash});ready=true;conflict=null;last=new Date().toLocaleString('ja-JP');status('同期済み');if(localRaw()!==raw)queued=true
}
function schedule(){clearTimeout(timer);if(!user||!ready||!bridge.normal())return;if(!navigator.onLine){status('オフライン：端末に保存済み');return}timer=setTimeout(()=>{if(busy){queued=true;return}run(()=>push())},2500)}
async function init(){if(sdk)return;const root='https://www.gstatic.com/firebasejs/12.11.0/';const [a,b,c]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js')]);sdk={...a,...b,...c};const app=sdk.initializeApp(config);auth=sdk.getAuth(app);db=sdk.getFirestore(app);sdk.onAuthStateChanged(auth,u=>{session++;clearTimeout(timer);user=u;ready=false;conflict=null;seen=null;last='';status(u?'クラウド確認中':'端末内保存');if(u){if(busy)queued=true;else run(inspect)}})}
async function login(){try{await init();await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider())}catch(e){status('ログインできません：'+(e.code||e.message))}}
function render(){let header=document.querySelector('main>header');if(!header)return;let button=document.getElementById('cloud213Button');if(!button){button=document.createElement('button');button.id='cloud213Button';button.type='button';button.onclick=openPanel;header.append(button)}button.textContent=bridge.normal()?'☁ '+notice:'☁ 検証モード（同期なし）';button.disabled=!bridge.normal();button.title=last?'最終同期：'+last:'クラウドセーブ';let dialog=document.getElementById('cloud213Dialog');if(dialog?.open)fill(dialog)}
function fill(d){const content=d.querySelector('.cloud213Body');content.replaceChildren();const p=t=>{let n=document.createElement('p');n.textContent=t;content.append(n)};const btn=(t,f,disabled=false)=>{let n=document.createElement('button');n.type='button';n.textContent=t;n.disabled=disabled;n.onclick=f;content.append(n)};
 p(notice);if(last)p('最終同期：'+last);if(!configured){p('管理者によるFirebaseの初期設定が必要です。設定されるまで端末内保存を利用できます。')}else if(!user){btn('Googleでログイン',login,busy)}else{p(user.email||'Googleログイン済み');btn('同期状態を確認',()=>run(inspect),busy);if(ready)btn('今すぐ保存',()=>run(()=>push()),busy);if(conflict){p('端末：'+summary(localRaw()));p('クラウド：'+summary(conflict.remote?.payload));btn('端末のデータをクラウドへ保存',()=>{if(confirm('端末のデータを採用しますか？ 既存のクラウドは前回バックアップに保存されます。'))run(()=>push(true,conflict.remote?.revision||0))},busy);if(conflict.remote)btn('クラウドのデータを読み込む',()=>{if(confirm('クラウドを採用しますか？ 現在の端末データはバックアップします。'))run(()=>applyRemote(conflict.remote,user,session,conflict.raw))},busy)}
 btn('前回のクラウド保存をJSONで取得',()=>run(async()=>{const u=user,n=session,r=parseRemote(await sdk.getDocFromServer(sdk.doc(db,'players',u.uid,'saves','previous')));if(validSession(u,n)){if(r)download(r.payload,'abyss-previous.json');else status('前回バックアップはありません')}}),busy);btn('ログアウト',()=>run(async()=>{await sdk.signOut(auth)}),busy)}
 btn('現在の端末セーブをJSONで保存',()=>download(localRaw(),'abyss-local.json'),!localRaw());btn('同期前の端末バックアップをJSONで保存',()=>download(localStorage.getItem(REC)||bridge.recovery(),'abyss-recovery.json'),!(localStorage.getItem(REC)||bridge.recovery()));p('別端末へ移る前に「同期済み」を確認してください。通信できないときは端末に保存されます。')}
function summary(raw){if(!raw)return 'データなし';try{let s=bridge.validate(raw);return s.roster.length+'人／地下'+(s.floor||1)+'階／最高Lv.'+Math.max(0,...s.roster.map(p=>p.lv||1))}catch{return '形式不明'}}
function openPanel(){let d=document.getElementById('cloud213Dialog');if(!d){d=document.createElement('dialog');d.id='cloud213Dialog';d.innerHTML='<h2>クラウドセーブ</h2><div class="cloud213Body"></div><button type="button">閉じる</button>';d.lastElementChild.onclick=()=>d.close();document.body.append(d)}fill(d);if(!d.open)d.showModal()}
window.abyssCloud={changed(){if(user&&!ready&&conflict){conflict.raw=localRaw();render()}schedule()},render};
window.addEventListener('online',()=>{if(user)run(inspect)});window.addEventListener('offline',()=>{if(user)status('オフライン：端末内保存')});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user&&!busy&&bridge.normal())run(inspect)});window.addEventListener('storage',e=>{if(e.key===META){ready=false;if(user)status('別タブで同期されました。再読み込みしてください。')}});
render();if(configured)init().catch(e=>status('クラウド接続不可：'+(e.code||e.message)));
