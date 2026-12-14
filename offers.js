'use strict';
// Illustrative Carnival offers. Values and eligibility thresholds use integer cents.
const Carnival=(()=>{
 const items=[
  {id:'phone',name:'手机专享券',class:'blue',category:'phone',min:149900,off:12000,label:'满 1,499 元可用'},
  {id:'all',name:'全场满减券',class:'coral',min:249900,off:20000,label:'满 2,499 元可用'},
  {id:'gear',name:'配件折扣券',class:'teal',category:'gear',rate:20,cap:10000,label:'不限金额，最高省 100 元'},
  {id:'prize',name:'弹珠专享券',class:'gold',category:'phone',rate:10,label:'购机无门槛 · 弹珠二等奖'}
 ];
 const standard=items.filter(o=>o.id!=='prize');
 const trialOnly='<p class="note">演示优惠仅供试算，不能在真实订单中使用。</p>';
 const won=()=>data.prizes.filter(p=>p.type===1).length;
 const owned=o=>o.id==='prize'?won()>0:data.claims?.includes(o.id);
 const total=()=>standard.filter(owned).length+won();
 const money=cents=>'¥'+(cents/100).toLocaleString('zh-CN',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
 function sync(){
  const count=standard.filter(o=>!owned(o)).length;
  $('#deals strong').textContent=count?'领优惠券':'我的券包';
  $('#dealBadge').textContent=count?count+' 张可领':total()+' 张已领';
  $('#deals').dataset.act=count?'offers':'wallet';
 }
 function summary(){
  const n=total();
  return '<button class="walletCard" data-act="'+(n?'wallet':'offers')+'">'+icon('ticket')+'我的券包<b>'+n+' 张</b><span>'+(n?'查看':'去领券')+' ›</span></button>';
 }
 function ticket(o){
  const has=owned(o),special=o.id==='prize';
  const value=o.off?'<small>¥</small>'+o.off/100:(100-o.rate)/10+'<small>折</small>';
  const button=has?'试算':special?(data.credit||data.unfinished?'去挑战':'去分享'):'领取';
  return '<div class="ticket '+o.class+(has?' taken':'')+'">'+
   '<div class="value">'+value+'</div><div class="terms"><strong>'+o.name+'</strong>'+
   (has?'<em>'+(special&&won()>1?won()+' 张':'已领')+'</em>':'')+
   '<span>'+o.label+'</span></div><button data-act="'+(has?'price':special?'start':'claim')+
   '" data-id="'+o.id+'" aria-label="'+button+o.name+'">'+button+'</button></div>';
 }
 let wallet=false;
 function shop(mine=false,focus='',message=''){
  wallet=mine;
  const list=mine?items.filter(owned):items,remaining=standard.filter(o=>!owned(o)).length;
  const top='<div class="shopTabs"><button data-act="offers" aria-pressed="'+!mine+'">全部优惠</button>'+
   '<button data-act="wallet" aria-pressed="'+mine+'">我的券包 <b>'+total()+'</b></button></div>';
  const foot=(!mine&&remaining)?action('claimAll',icon('ticket')+' 一键领取 '+remaining+' 张券'):
   (list.length?action('price','试算到手价'):action('offers','去领优惠券'));
  modal('offers','嘉年华线上优惠',top+'<div class="tickets">'+(list.length?list.map(ticket).join(''):
    '<div class="empty">'+icon('ticket')+'<p>还没有优惠券，先去领一张吧。</p></div>')+'</div>'+
    '<div class="offerStatus" role="status">'+message+'</div>'+foot+trialOnly);
  if(focus)panel.querySelector(focus)?.focus({preventScroll:true});
 }
 function claim(el){
  const add=standard.filter(o=>!owned(o)&&(el.dataset.act==='claimAll'||o.id===el.dataset.id));
  if(!add.length)return shop(false);
  data.claims=[...(data.claims||[]),...add.map(o=>o.id)];
  save();sync();chord([659,880,1047],.062);
  const all=el.dataset.act==='claimAll';
  shop(all,all?'.action':'[data-id="'+add[0].id+'"]',add.length+' 张新券已放入券包');
 }
 function saving(o,category,cents){
  if(!cents||(o.category&&category!==o.category)||cents<(o.min??0))return 0;
  return o.off||Math.min(o.cap??cents,Math.round(cents*o.rate/100));
 }
 function reason(o,category,cents){
  if(o.category&&category!==o.category)return o.category==='gear'?'仅限配件':'仅限手机';
  if(cents<o.min)return '还差 '+money(o.min-cents);
  return cents?'未达到优惠金额':'待输入金额';
 }
 function trial(id){
  const list=items.filter(owned);
  if(!list.length)return shop();
  const pref=list.find(o=>o.id===id);
  let category=(pref||list[0]).category||'phone',selected=pref?.id;
  const examples={phone:'2699',gear:'299'};
  const tabs='<div class="shopTabs"><button data-initial data-cat="phone">POCO 手机</button><button data-cat="gear">数码配件</button></div>';
  modal('price','试算到手价',tabs+
   '<label for="basket">示例订单金额（元）</label><input id="basket" type="text" inputmode="decimal" maxlength="9" autocomplete="off" aria-describedby="basketError">'+
   '<p class="error" id="basketError" role="alert"></p>'+
   '<div class="priceHead"><strong>选择一张优惠券</strong><button data-best>选最优惠</button></div>'+
   '<div id="available"></div><div class="receipt" aria-live="polite"><div>预计到手价<output id="after"></output></div><div>已优惠<output id="cut"></output></div></div>'+
   '<div class="more">'+action('backOffers',icon('ticket')+' 返回领券','link')+
   '<a href="https://www.po.co/" rel="noopener noreferrer" target="_blank">访问 POCO 官网 ↗</a></div>'+trialOnly);
  const input=$('#basket'),rows=$('#available'),best=$('[data-best]');
  input.value=examples[category];
  rows.innerHTML=list.map(o=>'<button data-pick="'+o.id+'"><span>'+o.name+'</span><b></b></button>').join('');
  function refresh(){
   const raw=input.value.trim();
   const cents=/^\d{1,6}(\.\d{0,2})?$/.test(raw)?Math.round(Number(raw)*100):0;
   const costs=list.map(o=>saving(o,category,cents));
   const max=Math.max(0,...costs);
   if(!costs[list.findIndex(o=>o.id===selected)])selected=max?list[costs.indexOf(max)].id:null;
   const off=costs[list.findIndex(o=>o.id===selected)]||0;
   $('#basketError').textContent=raw&&!cents?'请输入 0.01 至 999999.99 元的金额':'';
   $('#after').textContent=cents?money(cents-off):'—';
   $('#cut').textContent=money(off);
   best.disabled=off===max;best.textContent=max&&off===max?'已选最优券':'选最优券';
   for(const tab of $$('.shopTabs [data-cat]'))tab.setAttribute('aria-pressed',String(tab.dataset.cat===category));
   list.forEach((o,i)=>{
    const row=rows.children[i];
    row.disabled=!costs[i];row.setAttribute('aria-pressed',String(o.id===selected));
    row.querySelector('b').textContent=costs[i]?'−'+money(costs[i]):reason(o,category,cents)
   });
  }
  input.oninput=()=>{examples[category]=input.value;selected=null;refresh()};
  for(const tab of $$('.shopTabs [data-cat]'))tab.onclick=()=>{
   category=tab.dataset.cat;input.value=examples[category];selected=null;refresh()
  };
  for(const btn of rows.children)btn.onclick=()=>{selected=btn.dataset.pick;refresh()};
  best.onclick=()=>{selected=null;refresh()};
  refresh();panel.querySelector('[data-cat="'+category+'"]').focus({preventScroll:true});
 }
 return {sync,summary,actions:{
  offers:()=>shop(),wallet:()=>shop(true),claim,claimAll:claim,price:el=>trial(el.dataset.id),
  backOffers:()=>shop(wallet),prizePrice:()=>{wallet=true;trial('prize')}
 }};
})();
