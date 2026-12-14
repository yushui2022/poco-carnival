'use strict';
// The only coupon is the second prize. Existing draw records also qualify.
function hasPrizeVoucher(){
 return data.prizes.some(p=>p.type===1);
}
function prizePriceAction(){
 return hasPrizeVoucher()?action('prizePrice',icon('ticket')+' Preview Your 10% Discount','awardLink'):'';
}
function prizePrice(){
 if(!hasPrizeVoucher())return;
 modal('price','Price Preview',
  '<div class="row"><i class="voucher"></i><div><span class="label">Pinball · Second Prize</span><h3>10% Off Coupon</h3><small>Save 10% on a POCO phone</small></div></div>'+
  '<label for="basket">Sample phone price (CNY)</label>'+
  '<input id="basket" type="text" inputmode="decimal" maxlength="9" autocomplete="off" aria-describedby="basketError" value="2699">'+
  '<p class="error" id="basketError" role="alert"></p>'+
  '<div class="receipt" aria-live="polite"><div>Final price<output for="basket" id="after"></output></div><div>You save<output for="basket" id="cut"></output></div></div>'+
  action('prizes',icon('gift')+' My Prizes')+
  '<a class="link" href="https://www.po.co/" rel="noopener noreferrer" target="_blank">Visit POCO ↗</a>'+
  '<p class="note">This preview won’t use your coupon. Demo coupons cannot be redeemed.</p>');
 const input=$('#basket');
 const money=cents=>'¥'+(cents/100).toLocaleString('en-US',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
 function update(){
  const raw=input.value.trim();
  const cents=/^\d{1,6}(\.\d{0,2})?$/.test(raw)?Math.round(Number(raw)*100):0;
  const off=Math.round(cents/10);
  $('#basketError').textContent=raw&&!cents?'Enter an amount between ¥0.01 and ¥999,999.99.':'';
  $('#after').textContent=cents?money(cents-off):'—';
  $('#cut').textContent=cents?money(off):'—';
 }
 input.oninput=update;update();
}
