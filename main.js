'use strict';
const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const action=(what,title,kind='action')=>'<button class="'+kind+'" data-act="'+what+'">'+title+'</button>';
const storageKey='poco.pinball.v1';
const home=$('#home'),arena=$('#arena'),dlg=$('#modal'),panel=$('.panel'),launch=$('#launch');
const machine=$('#machine'),canvas=$('#board'),ctx=canvas.getContext('2d');
const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)').matches;
let memoryOnly=false;
function getData(){
 try{return JSON.parse(localStorage.getItem(storageKey))}catch{memoryOnly=true;return null}
}
const randomID=()=>Array.from(crypto.getRandomValues(new Uint32Array(2)),n=>n.toString(36)).join('');
let data=getData()||{name:'',account:'',id:randomID(),credit:1,prizes:[],audio:true,best:0,unfinished:null};
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(data))}catch{memoryOnly=true}
}
save();
$('#language').addEventListener('click',()=>{
 const toEnglish=document.documentElement.lang!=='en';
 if(document.body.hasAttribute('data-offline')){
  location.hash=toEnglish?'en':'zh';
  location.reload();
  return;
 }
 const next=new URL(toEnglish?'./en/':'../',location.href);
 next.search=location.search;
 next.hash=location.hash;
 location.replace(next.href);
});
const fromFriend=new URLSearchParams(location.search).get('invite');
const invited=fromFriend&&fromFriend!==data.id;
const targetScore=invited?clamp(parseInt(new URLSearchParams(location.search).get('score'),10)||0,0,9999999):0;
const offlineLink='<a class="offline" download="POCO-Pinball.html" href="POCO-Pinball.html?v=3">下载离线试玩版发给好友</a>';
let game=null,paused=false,screen='',lastFrame=0,raf=0,toastTimer;
let audio,master;
function initSound(){
 if(!data.audio)return;
 try{
  if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.gain.value=.44;master.connect(audio.destination)}
  if(audio.state==='suspended')audio.resume();
 }catch{}
}
function tone(freq,len=.1,vol=.21,kind='sine',end=freq,delay=0){
 if(!audio||!data.audio||!master)return;
 const osc=audio.createOscillator(),amp=audio.createGain(),t=audio.currentTime+delay;
 osc.type=kind;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(end,t+len);
 amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(vol,t+.005);amp.gain.exponentialRampToValueAtTime(.0001,t+len);
 osc.connect(amp);amp.connect(master);osc.start(t);osc.stop(t+len+.01);
}
function chord(notes,d=.095){notes.forEach((n,i)=>tone(n,.38,.24,'triangle',n,d*i))}
function syncSounds(){
 $$('.audio').forEach(el=>{el.innerHTML=icon(data.audio?'sound':'mute');el.setAttribute('aria-label',data.audio?'关闭音效':'打开音效');el.setAttribute('aria-pressed',String(data.audio))})
}
function confetti(el,n,loop){
 if(reduceMotion)return;
 el.innerHTML=Array.from({length:n},(_,j)=>{
  const w=rand(4,10),speed=loop?rand(7,15):rand(1.3,3);
  return '<i style="left:'+rand(0,100)+'%;width:'+w+'px;height:'+w*rand(.45,1.8)+'px;--drift:'+rand(-15,14)+'vw;background:'+['#ffdb00','#fff2b3','#ffc319','#ffffffe0'][j%4]+';animation-duration:'+speed+'s;animation-delay:'+(loop?-rand(0,speed):rand(0,.8))+'s"></i>'
 }).join('')
}
function syncLobby(){
 const label=$('#start strong'),credit=$('#credit');
 if(data.unfinished){label.textContent='继续游戏';credit.textContent='上局挑战尚未结束'}
 else if(data.credit){label.textContent='弹珠挑战';credit.innerHTML=targetScore?'好友挑战 · 超过 <b>'+targetScore.toLocaleString()+'</b> 分':'剩余 <b>1</b> 次游戏机会'}
 else{label.textContent='分享再玩';credit.textContent='邀请好友，解锁下一局'}
 $('#start use').setAttribute('href',data.credit||data.unfinished?'#game':'#share');
}
function toast(s){
 const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>el.classList.remove('show'),2400);
}
function modal(id,title,body){
 screen=id;dlg.dataset.screen=id;
 panel.innerHTML='<button class="close" aria-label="关闭" data-act="close">'+icon('close')+'</button><h2 id="modalTitle">'+title+'</h2>'+body;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
 panel.querySelector(id==='price'?'.action':'input,.action,.close:last-child')?.focus({preventScroll:true});
}
function hideModal(){screen='';if(dlg.open)dlg.close()}
function closeModal(){
 if(screen==='pause')return resume();
 hideModal();
}
dlg.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
dlg.addEventListener('click',e=>{if(e.target===dlg)closeModal()});
function signup(){
 modal('signup',invited?'接受好友挑战':'弹珠挑战',
 (targetScore?'<p>好友向你发起挑战，目标是超过 <b>'+targetScore.toLocaleString()+'</b> 分。</p>':'<p>填写昵称和社媒账号，获得 <b>1 次</b>游戏机会。</p>')+
 '<form novalidate><label for="name">你的昵称</label><input id="name" name="nickname" maxlength="24" required placeholder="请输入昵称" autocomplete="nickname">'+
 '<label for="account">社媒账号</label><input id="account" name="social" maxlength="64" required placeholder="例如 @poco_player" autocapitalize="none" spellcheck="false" autocomplete="off">'+
 '<p class="error" role="alert"></p><button class="action" type="submit">'+icon('game')+' 进入弹珠台</button></form>'+
 '<p class="note">活动演示，请使用虚拟账号。填写的信息仅保存在本机。</p>');
 panel.querySelector('form').oninput=()=>{$('.error').textContent=''};
 panel.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const name=$('#name').value.trim(),account=$('#account').value.trim();
  if(!name||!account.replace(/^@+/, '').trim()){
   $('.error').textContent=!name?'请先填写昵称':'请填写社媒账号';
   $(!name?'#name':'#account').focus();return;
  }
  data.name=name;data.account=account;save();initSound();enter();
 };
}
const demo='<p class="note">演示抽奖，奖品和优惠券均不可兑换。</p>';
function rules(){
 modal('rules','活动规则','<p><b>POCO Carnival · 线上购物嘉年华</b></p>'+
 '<h3 class="subhead">弹珠挑战</h3><ol>'+
 '<li>首次填写昵称和社媒账号，即可参加一局。每局 45 秒，首次发射后开始计时。</li>'+
 '<li>按住蓄力，松开发射。轻点球台左右两侧或按方向键控制挡板，按空格键可发射或冲击救球。</li>'+
 '<li>蓄满力或从下方打入金色轨道，跑完一圈加 1,500 分。蓝色滑道将球送回挡板，击倒同侧三枚红靶再加 2,000 分。</li>'+
 '<li>连续碰撞可叠加至 9 倍。点亮三颗星开启双球，最后 10 秒碰撞得分翻倍。掉球后自动补球。</li>'+
 '<li>每局结算时随机抽奖一次，得分仅用于挑战个人纪录。一等奖为 POCO X8 Pro，二等奖为 POCO 九折券。</li>'+
 '<li>分享邀请或复制邀请链接，解锁下一局。机会用完后可再次分享。</li></ol>'+
 action('close','知道了')+demo);
}
const prizes=[
 {title:'POCO X8 Pro',rank:'一等奖',css:'device',desc:'黄色款手机一台'},
 {title:'POCO 9 折券',rank:'二等奖',css:'voucher',desc:'购买 POCO 手机享九折优惠'}
];
function prizeRow(p,desc){
 return '<div class="row"><i class="'+p.css+'"></i><div><span class="label">'+p.rank+'</span><h3>'+p.title+'</h3><small>'+(desc||p.desc)+'</small></div></div>'
}
function startAction(){return action('start',data.unfinished?'继续游戏':data.credit?'参加弹珠挑战':'分享再玩一次')}
function prizePool(){
 modal('pool','弹珠挑战奖品','<p>每局结束后，随机抽取以下奖品之一。</p>'+prizes.map(p=>prizeRow(p)).join('')+startAction()+demo)
}
function history(){
 const list=data.prizes.map(v=>prizeRow(prizes[v.type],new Date(v.time).toLocaleDateString('zh-CN')+' · '+v.score.toLocaleString()+' 分')).join('');
 modal('prizes','我的奖励',(list?'<div class="history">'+list+'</div>':'<div class="empty">'+icon('gift')+'<p>还没有弹珠奖品，来挑战第一局吧！</p></div>')+prizePriceAction()+startAction()+demo);
}
function draw(){
 const type=crypto.getRandomValues(new Uint32Array(1))[0]/4294967296<.10?0:1;
 const score=game.score,streak=game.streak,p=prizes[type];
 const record=score>data.best;
 data.best=Math.max(data.best,score);
 data.prizes.unshift({type,score,time:Date.now()});data.unfinished=null;data.credit=0;save();
 goHome();
 modal('result','恭喜获得'+p.rank,'<div class="shower"></div><div class="statline"><p>'+(record?'新纪录':'本局得分')+' <b>'+score.toLocaleString()+'</b></p><p>最高连击 <b>×'+streak+'</b></p></div>'+
 (targetScore?'<p class="vs">'+(score>targetScore?'已超过好友的 '+targetScore.toLocaleString()+' 分！':'再拿 '+(targetScore-score+1).toLocaleString()+' 分就能超越好友。')+'</p>':'')+
 '<div class="prize"><i class="'+p.css+'"></i><h3>'+p.title+'</h3></div>'+demo+
 action('share',icon('share')+'分享再玩一次')+action('prizes','查看我的奖励','link')+
 (type===1?prizePriceAction():''));
 confetti($('.shower'),56,false);chord([523,659,784,1047,1319,1568],.098);
}
function sharePanel(){
 if(data.credit||data.unfinished)return start();
 const base=location.protocol==='file:'?'https://yushui2022.github.io/poco-carnival/':new URL('./',location.href).href;
 const url=new URL(base);url.searchParams.set('invite',data.id);if(data.best)url.searchParams.set('score',String(data.best));
 modal('share','邀请好友再玩','<p>分享你的挑战，或复制邀请链接发给朋友，即可再玩 <b>1 局</b>。</p>'+
 '<label for="invite">专属邀请链接</label><input id="invite" readonly>'+
 (navigator.share?action('native',icon('share')+'分享邀请')+action('copy',icon('copy')+'复制邀请链接','link'):action('copy',icon('copy')+'复制邀请链接'))+
 '<p class="note" id="shareHint">好友可以直接打开链接试玩，无需登录。</p>'+offlineLink);
 $('#invite').value=url.href;
 $('#invite').onclick=e=>e.target.select();
 $('#invite').oncopy=()=>setTimeout(()=>{if(screen==='share')award('copy')},0);
}
async function share(method){
 if(screen!=='share')return;
 const url=$('#invite').value;
 if(method==='native'){
  try{await navigator.share({title:'POCO Carnival',text:'我在 POCO Carnival 弹珠挑战拿到了 '+data.best+' 分，来挑战我，看看谁的连击更高！',url})}
  catch(e){if(e.name!=='AbortError'&&$('#shareHint'))$('#shareHint').textContent='暂时无法分享，请复制邀请链接。';return}
 }else{
  let ok=false;
  try{await navigator.clipboard.writeText(url);ok=true}catch{
   if(!$('#invite'))return;$('#invite').select();
   try{ok=document.execCommand('copy')}catch{}
  }
  if(!ok){$('#shareHint').textContent='请选中上方链接并在系统菜单中复制。';$('#invite').oncopy=()=>setTimeout(()=>award('copy'),0);return}
 }
 award(method);
}
function award(method){
 if(data.credit||data.unfinished||game)return;
 data.credit=1;save();syncLobby();chord([659,988]);
 modal('again',method==='copy'?'邀请链接已复制':'邀请已分享','<p>'+(method==='copy'?'把链接发给朋友，邀请他们来挑战。':'')+'已获得 <b>1 次</b>游戏机会。</p>'+action('start',icon('game')+' 再玩一局')+action('close','返回首页','link')+offlineLink);
}
function start(){
 if(data.unfinished||data.credit&&data.name)enter();
 else if(data.credit)signup();
 else sharePanel();
}
const timeEl=$('#timer'),comboEl=$('#combo'),scoreEl=$('#points'),power=$('#power');
function settext(el,s){if(el.textContent!==s)el.textContent=s}
function updateHUD(){
 const g=game;
 settext(scoreEl,String(g.score).padStart(6,'0'));
 settext(comboEl,'×'+Math.max(1,g.combo));
 if(g.phase==='charge')settext($('#savetip'),g.charge>=.86?'蓄力已满 · 松开冲上金色环轨':g.charge>.42?'侧路发射 · 继续蓄力上环轨':'中路发射 · 继续蓄力切换路线');
 else if(g.phase==='ready')settext($('#savetip'),'点亮三颗星，开启双球模式');
 else if(g.phase==='play')settext($('#savetip'),'环轨 '+g.laps+' 圈 · 亮星 '+g.lit.filter(Boolean).length+' / 3');
 const left=Math.ceil(g.left);
 if(timeEl.dataset.left!==String(left)){
  timeEl.innerHTML=left+'<small>s</small>';timeEl.classList.toggle('danger',left<=10);timeEl.dataset.left=left;
  if(g.phase==='play'&&left>0)checkpoint();
 }
 const charging=g.phase==='charge';
 power.hidden=!charging;
 if(charging)power.firstElementChild.style.transform='scaleY('+g.charge+')';
 launch.style.setProperty('--gauge',charging?g.charge:g.cd/3.5);
 launch.classList.toggle('chill',g.cd>0);
 launch.classList.toggle('primed',g.phase==='ready'||charging);
 settext(launch.querySelector('span'),charging?(g.charge>=.86?'松开冲环轨':'松开发射'):g.phase==='ready'?'按住蓄力':g.cd>0?g.cd.toFixed(1)+'s':'冲击救球');
 $$('.flipper').forEach((el,i)=>el.classList.toggle('held',g.flips[i].down||g.flips[i].until>g.time));
 if(!reduceMotion)machine.style.transform=g.shake>.5?'translate('+rand(-1,1)*g.shake*.32+'px,'+rand(-1,1)*g.shake*.32+'px)':'';
}
function checkpoint(){
 if(game?.phase==='play'){
  data.credit=0;data.unfinished={left:game.left,score:game.score,streak:game.streak,lit:game.lit.slice(),lamps:game.lamps.slice(),bonus:game.bonus.slice(),laps:game.laps};save();
 }
}
function showText(s){
 const el=$('#callout');el.textContent=s;el.classList.remove('go');void el.offsetWidth;el.classList.add('go');
}
let railTime=-1,stage=0;
function gameEvent(e,n){
 switch(e){
  case 'flip':tone(175,.09,.24,'triangle',43);tone(720,.035,.09,'square',220);break;
  case 'wind':tone(165,.45,.09,'triangle',480);break;
  case 'launch':case 'relaunch':tone(150,.36,.25,'triangle',1120);if(e==='launch'){checkpoint();$('.playguide div').innerHTML='<kbd>空格</kbd> 冲击救球'}break;
  case 'rail':if(game.time-railTime>.07){tone(410,.066,.08,'sine',140);railTime=game.time}break;
  case 'bumper':case 'pin':case 'sling':{
   const f=[0,330,392,440,523,659,784,880,988,1046][n];
   tone(f,.2,.22,'sine',f*.99);tone(f*2,.08,.07,'triangle',f*1.9);tone(120,.13,.17,'triangle',42);
   if(n===5||n===9){
    comboEl.animate?.([{transform:'scale(1.35)',color:'#ffdd00'},{transform:'scale(1)'}],{duration:270});
   }
   break;
  }
  case 'bank':tone(850,.09,.16,'square',340);tone(1200,.2,.14,'triangle',700,.05);break;
  case 'rotor':tone(243,.18,.18,'triangle',750);tone(530,.16,.07,'sine',1400,.07);break;
  case 'ramp':tone(245,.52,.14,'triangle',960);tone(370,.42,.09,'sine',1140,.14);break;
  case 'lap':chord([784,1046,1318],.065);break;
  case 'jackpot':chord([392,523,784,1046,1318],.08);showText('三靶全中 +2000');break;
  case 'return':tone(980,.22,.11,'triangle',340);break;
  case 'save':tone(280,.15,.22,'triangle',650);break;
  case 'star':chord([988,1319],.07);break;
  case 'boost':tone(90,.29,.28,'sawtooth',340);tone(131,.4,.2,'triangle',1046);break;
  case 'multi':showText('双球模式 +1000');chord([523,784,1047,1568]);break;
  case 'lost':tone(390,.22,.14,'sine',90);break;
  case 'clock':if(n===10)showText('最后 10 秒 · 双倍得分');if(n<=5)tone(880,.15,.14);break;
  case 'over':draw();break;
 }
}
function repaint(t){
 if(!game||paused)return;
 const g=game;
 const delta=lastFrame?(t-lastFrame)/1000:0;lastFrame=t;
 g.tick(delta);
 if(!game)return;
 const newStage=Math.floor(game.charge*10);
 if(stage!==newStage&&game.phase==='charge')tone(332+newStage*44,.07,.09);
 stage=newStage;
 updateHUD();renderGame(ctx,g);raf=requestAnimationFrame(repaint)
}
function arrange(){
 if(!game)return;
 const compact=matchMedia('(max-aspect-ratio:23/20)').matches;
 $('.gameNav').style.top=compact?($('.leftHUD').offsetTop+$('.leftHUD').offsetHeight*.5-18)+'px':'';
 const width=Math.min(1280,Math.round(canvas.clientWidth*Math.max(1.6,window.devicePixelRatio)));
 if(width>0&&canvas.width!==width){canvas.width=width;canvas.height=Math.round(width*1.5);renderGame(ctx,game)}
}
function enter(){
 if(game)return;
 hideModal();home.hidden=true;arena.hidden=false;paused=false;railTime=-1;
 game=new Game(gameEvent);
 if(data.unfinished){
  const prev=data.unfinished;game.left=prev.left;game.score=prev.score;game.streak=prev.streak;game.lit=prev.lit.slice();
  if(prev.lamps){game.lamps=prev.lamps.slice();game.bonus=prev.bonus.slice();game.laps=prev.laps||0}
 }
 $('.playguide div').innerHTML='<kbd>空格</kbd> 蓄力发射';

 $('.points label').textContent=data.name.length<=8?data.name+' 的得分':'本局得分';
 $('#best').textContent=data.best.toLocaleString();$('#callout').classList.remove('go');
 lastFrame=0;arrange();chord([392,523,784]);raf=requestAnimationFrame(repaint);
}
function goHome(){
 cancelAnimationFrame(raf);clearInputs();game=null;paused=false;arena.hidden=true;home.hidden=false;hideModal();syncLobby()
}
function pause(){
 if(!game||paused)return;
 paused=true;cancelAnimationFrame(raf);clearInputs();checkpoint();
 modal('pause','游戏暂停','<p>打入金色环轨加 1,500 分，击倒同侧三枚红靶加 2,000 分。蓝色回球道通向两侧挡板，点亮三颗星即可开启双球模式。</p>'+
 action('resume','继续游戏')+(game.phase==='play'?action('finish','提前结算并抽奖','link'):'')+action('home',game.phase==='play'?'保存进度并退出':'返回首页','link'));
}
function resume(){
 hideModal();if(!paused||!game)return;
 paused=false;lastFrame=0;raf=requestAnimationFrame(repaint)
}
const actions={prizePrice,close:closeModal,start,rules,prizes:history,pool:prizePool,share:sharePanel,copy:()=>share('copy'),native:()=>share('native'),pause,resume,home:goHome,finish:()=>game?.end(),
 sound(){data.audio=!data.audio;save();initSound();if(master)master.gain.value=data.audio ? .44 : 0;syncSounds();if(data.audio)tone(700,.17)}};
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');if(!el)return;
 initSound();if(el.dataset.act!=='sound')tone(520,.085,.11,'triangle',800);
 actions[el.dataset.act]?.(el)
});
const pointers=new Map(),keys=new Set();
function clearInputs(){
 keys.clear();pointers.clear();if(!game)return;
 game.press(0,false);game.press(1,false);game.cancelCharge();
}
function releaseControl(id){
 if(!game||paused)return;
 if(id===2)game.release();
 else if(![...pointers.values()].includes(id)&&![...keys].some(key=>keyMap[key]===id))game.press(id,false);
}
function wirePress(el,which){
 el.addEventListener('pointerdown',e=>{
  if(!game||paused||e.button>0)return;
  const id=which(e);e.preventDefault();initSound();el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,id);
  if(id===2)game.chargeStart();else game.press(id,true);
 });
 el.addEventListener('lostpointercapture',e=>{
  if(!pointers.has(e.pointerId))return;
  const id=pointers.get(e.pointerId);pointers.delete(e.pointerId);releaseControl(id)
 });
 el.addEventListener('contextmenu',e=>e.preventDefault());
 if(el!==machine)el.addEventListener('click',e=>{
  if(e.detail||!game||paused)return;
  const id=which(e);
  if(id===2){game.chargeStart();game.release()}else{game.press(id,true);game.press(id,false)}
 })
}
wirePress(launch,()=>2);
$$('.flipper').forEach((el,i)=>wirePress(el,()=>i));
wirePress(machine,e=>game.phase==='ready'?2:Number(e.clientX-machine.getBoundingClientRect().left>machine.clientWidth/2));
const keyMap={ArrowLeft:0,KeyA:0,ArrowRight:1,KeyD:1,Space:2};
document.addEventListener('keydown',e=>{
 if(!game||paused||dlg.open||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause();return}
 const id=keyMap[e.code];if(id==null)return;
 e.preventDefault();if(e.repeat||keys.has(e.code))return;
 keys.add(e.code);initSound();if(id===2)game.chargeStart();else game.press(id,true)
});
document.addEventListener('keyup',e=>{if(keys.delete(e.code))releaseControl(keyMap[e.code])});
window.addEventListener('resize',arrange);window.addEventListener('blur',()=>{if(game?.phase==='play')pause();else clearInputs()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game)pause()});
window.addEventListener('pagehide',checkpoint);
window.addEventListener('storage',e=>{
 if(e.key!==storageKey||!e.newValue||game)return;
 Object.assign(data,getData());syncLobby();syncSounds()
});
syncSounds();syncLobby();confetti($('#confetti'),21,true);
if(memoryOnly)toast('当前仅在本次打开期间保留记录');
