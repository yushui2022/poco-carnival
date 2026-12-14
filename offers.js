'use strict';
// The only coupon is the second prize. Existing draw records also qualify.
function hasPrizeVoucher(){
 return data.prizes.some(p=>p.type===1);
}
function prizePriceAction(){
 return hasPrizeVoucher()?action('prizePrice',icon('ticket')+' 用九折券试算到手价','awardLink'):'';
}
function prizePrice(){
 if(!hasPrizeVoucher())return;
 modal('price','九折券试算',
  '<div class="row"><i class="voucher"></i><div><span class="label">弹珠挑战 · 二等奖</span><h3>POCO 9 折券</h3><small>购机享九折优惠</small></div></div>'+
  '<label for="basket">示例手机价格（元）</label>'+
  '<input id="basket" type="text" inputmode="decimal" maxlength="9" autocomplete="off" aria-describedby="basketError" value="2699">'+
  '<p class="error" id="basketError" role="alert"></p>'+
  '<div class="receipt" aria-live="polite"><div>预计到手价<output for="basket" id="after"></output></div><div>已优惠<output for="basket" id="cut"></output></div></div>'+
  action('prizes',icon('gift')+' 我的奖励')+
  '<a class="link" href="https://www.po.co/" rel="noopener noreferrer" target="_blank">访问 POCO 官网 ↗</a>'+
  '<p class="note">仅供演示，试算不会消耗奖品，优惠不可兑换。</p>');
 const input=$('#basket');
 const money=cents=>'¥'+(cents/100).toLocaleString('zh-CN',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
 function update(){
  const raw=input.value.trim();
  const cents=/^\d{1,6}(\.\d{0,2})?$/.test(raw)?Math.round(Number(raw)*100):0;
  const off=Math.round(cents/10);
  $('#basketError').textContent=raw&&!cents?'请输入 0.01 至 999999.99 元的金额':'';
  $('#after').textContent=cents?money(cents-off):'—';
  $('#cut').textContent=cents?money(off):'—';
 }
 input.oninput=update;update();
}
