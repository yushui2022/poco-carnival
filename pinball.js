'use strict';
// Playfield coordinates match the artwork. A fixed step keeps rebounds independent of the refresh rate.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+(b-a)*Math.random();
const R=29, ROUND=45, STEP=1/240, REST=.415, UP=-.45, LENGTH=244, TAU=Math.PI*2;
// The geometry used for both each travelling light and the actual guided ball.
// Sample once by arc length so tight bends do not change the speed of the shot.
function railCurve(nodes){
 const samples=[{x:nodes[0][0],y:nodes[0][1],s:0}];
 let length=0;
 for(let i=0;i<nodes.length-1;i++){
  const u=nodes[Math.max(i-1,0)],v=nodes[i],w=nodes[i+1],z=nodes[Math.min(i+2,nodes.length-1)];
  for(let j=1;j<=24;j++){
   const t=j/24;
   const interp=k=>v[k]+.5*t*((w[k]-u[k])+t*((2*u[k]-5*v[k]+4*w[k]-z[k])+t*(3*v[k]-u[k]-3*w[k]+z[k])));
   const x=interp(0),y=interp(1),last=samples[samples.length-1];length+=Math.hypot(x-last.x,y-last.y);
   samples.push({x,y,s:length});
  }
 }
 return {length,at(s){
  s=clamp(s,0,length);
  let a=0,b=samples.length-1;
  while(b-a>1){const m=(a+b)>>1;if(samples[m].s<s)a=m;else b=m}
  const p=samples[a],q=samples[b],t=(s-p.s)/(q.s-p.s);
  return [p.x+t*(q.x-p.x),p.y+t*(q.y-p.y)]
 }};
}

// One elevated loop, two bidirectional entrances. Blue guide lanes
// are below the bridge, releasing onto the flipper on the same side.
const goldNodes=[
 [120,716],[130,662],[154,615],[203,582],[282,554],[354,515],
 [381,466],[370,415],[325,371],[286,332],[276,282],[289,239],
 [321,203],[365,180],[411,176],[458,189],[507,199],[550,192],
 [605,174],[656,176],[710,196],[747,232],[758,283],[746,328],
 [707,365],[632,408],[590,445],[581,486],[601,528],[666,566],
 [752,605],[801,647],[816,701],[802,742],[747,782],[701,817],
 [684,855],[683,892]
];
const gold=railCurve(goldNodes);
const blue=[
 railCurve([[201,510],[121,527],[98,573],[129,645],[140,744],[173,790],[185,833],[174,866],[126,921],[105,973],[121,1030],[170,1074],[179,1102],[182,1141]]),
 railCurve([[780,475],[856,491],[896,551],[853,634],[823,738],[794,797],[797,858],[845,915],[870,964],[858,1026],[810,1071],[794,1105],[793,1142]])
];
const launchHead=[[955,350],[941,275],[886,192],[781,126],[651,79],[515,59]];
const longArc=[...launchHead,[379,76],[258,118],[166,180]];
const feeds=[
 railCurve([...launchHead,[476,81],[482,155],[506,237]]),
 railCurve([...longArc,[153,224],[214,309],[314,359]]),
 railCurve([...longArc,[109,253],[85,326],[95,385],[149,430],[182,467],[171,510],[128,536],[107,569],[113,598],[140,609],...goldNodes.slice(3)])
];
const rotor={x:482,y:758,scale:.748};
const targets=[[261,673],[291,657],[320,639],[695,520],[725,536],[754,551]];
const bumpers=[[409,288,36],[609,288,36],[508,373,36],[377,599,29],[614,612,29],[251,872,26],[272,786,19]];
const stars=[[360,951],[489,906],[609,951]];
const walls=[];
function path(points, type='rail', radius=4){
 points.slice(1).forEach(([x,y],i)=>{
  const [a,b]=points[i],dx=x-a,dy=y-b;
  walls.push({a,b,dx,dy,d2:dx*dx+dy*dy,type,radius});
 });
}
path([[370,1570],[365,1491],[47,1152],[47,1085],[116,989],[188,908],[230,826],[230,735],[204,646],[154,576],[185,506],[180,448],[108,361],[117,277],[180,211],[268,156],[390,123],[475,216],[546,216],[642,136],[762,168],[843,212],[887,291],[883,361],[788,450],[803,555],[857,604],[806,660],[807,747],[782,794],[792,888],[870,998],[917,1104],[917,1185],[625,1491],[620,1570]]);
// Slingshots redirect the ball to the opposite mouth. The gap below each
// one is wide enough for a ball even when the bat is fully raised.
path([[252,968],[342,1083]],'sling',17);
path([[716,966],[621,1083]],'sling',17);
path([[342,1083],[241,1078],[252,968]],'rail',16);
path([[621,1083],[729,1078],[716,966]],'rail',16);
path([[175,964],[175.1,964]],'pin',16);
path([[796,964],[796.1,964]],'pin',16);
function createBall(p){
 const route=p>=.86?2:p>.42?1:0;
 return {x:955,y:1360+48*p,vx:0,vy:0,
  ride:{curve:feeds[route],s:-1006-48*p,dir:1,kind:['center','bank','power'][route],speed:1880+680*p},
  p,cool:0,stalled:0,lock:0,topTime:0,trail:[],turn:0};
}
class Game {
 constructor(event=()=>{}){
  this.event=event;this.time=0;this.phase='ready';this.acc=0;this.left=ROUND;
  this.balls=[];this.angle=-Math.PI/2;this.omega=1.35;this.dir=1;this.rotorLight=0;
  this.gate=0;this.laps=0;this.lamps=targets.map(()=>false);this.bonus=[0,0];this.light=bumpers.map(()=>0);this.lit=[false,false,false];
  this.flips=[189,792].map((x,i)=>({x,y:1314,sign:i?-1:1,angle:REST,down:false,omega:0,until:0}));
  this.score=0;this.combo=0;this.streak=0;this.chain=0;this.charge=0;this.cd=0;
  this.extra=0;this.respawn=0;this.fx=[];this.words=[];this.shake=0;
 }
 tick(dt){
  this.acc+=Math.min(.1,dt);
  while(this.acc>=STEP){this.step(STEP);this.acc-=STEP}
 }
 press(i,on){
  const f=this.flips[i];
  if(on&&!f.down){this.event('flip');f.until=this.time+.105}
  f.down=on;
 }
 chargeStart(){
  if(this.phase==='ready'){this.phase='charge';this.event('wind')}
  else if(this.phase==='play'&&this.cd<=0&&this.balls.some(b=>b.ride===null)){
   this.cd=3.5;this.shake=13;this.event('boost');
   this.balls.forEach(b=>{
    if(b.ride!==null)return;
    b.vy=-Math.max(1500,Math.abs(b.vy)*.95);
    b.vx+=(b.x<495?1:-1)*rand(330,550);this.burst(b.x,b.y,'#44dfff',22)
   });
  }
 }
 cancelCharge(){if(this.phase==='charge'){this.phase='ready';this.charge=0}}
 release(){
  if(this.phase!=='charge')return;
  this.balls.push(createBall(this.charge));
  this.phase='play';this.event('launch');this.shake=4;
 }
 end(){if(this.phase!=='play')return;this.left=0;this.phase='over';this.event('over')}
 burst(x,y,color,n){
  for(let i=0;i<n;i++){
   const a=rand(0,TAU),s=rand(80,720),life=rand(.15,.48);
   this.fx.push({x,y,color,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life,age:0})
  }
 }
 multi(){
  if(this.extra>0||this.balls.length>1||this.left<1.5)return;
  this.balls.push(createBall(this.gate||this.balls.some(b=>b.ride)?rand(0,.82):Math.random()));this.extra=8;this.score+=1000;
  this.lit.fill(false);this.event('multi');
 }
 hit(b,base,x,y,color,kind){
  if(b.cool>0)return;
  b.cool=.126;
  this.combo= Math.min(9,this.chain>0?this.combo+1:1);this.chain=2.15;
  this.streak=Math.max(this.streak,this.combo);
  const gain=base*this.combo*(this.left<=10?2:1);this.score+=gain;
  this.burst(x,y,color,kind==='star'?14:22);
  this.words.push({x:clamp(x,133,858),y:Math.max(160,y-40),text:'+'+gain,age:0,color});
  this.shake=kind==='star'?1:4;this.event(kind,this.combo);
  if(this.lit.every(Boolean))this.multi();
 }
 step(h){
  this.gate=Math.max(0,this.gate-h);
  this.time+=h;this.shake*=.938;
  this.omega+=(this.dir*1.35-this.omega)*h*1.9;
  this.angle=(this.angle+this.omega*h)%TAU;
  this.rotorLight=Math.max(0,this.rotorLight-h*3);
  for(let k=0;k<2;k++)if(this.bonus[k]>0){
    this.bonus[k]=Math.max(0,this.bonus[k]-h*.42);
    if(!this.bonus[k])this.lamps.fill(false,k*3,k*3+3);
  }
  if(this.phase==='charge')this.charge=Math.min(1,this.charge+h*1.03);
  for(const f of this.flips){
   const target=f.down||f.until>this.time?UP:REST;
   const delta=clamp(target-f.angle,-h*13,h*9);
   f.omega=delta/h;f.angle+=delta;
  }
  if(this.phase!=='play')return;
  const before=Math.ceil(this.left);this.left=Math.max(0,this.left-h);
  if(this.left<=0){this.end();return}
  if(Math.ceil(this.left)!==before&&before<=11)this.event('clock',before-1);
  this.chain-=h;if(this.chain<=0)this.combo=0;
  this.cd=Math.max(0,this.cd-h);this.extra=Math.max(0,this.extra-h);
  for(let i=0;i<this.light.length;i++)this.light[i]=Math.max(0,this.light[i]-h*3.6);
  for(const p of this.fx){p.age+=h;p.x+=p.vx*h;p.y+=p.vy*h;p.vy+=730*h}
  for(const p of this.words)p.age+=h;
  if(this.fx.length)this.fx=this.fx.filter(p=>p.age<p.life);
  if(this.words.length)this.words=this.words.filter(p=>p.age<.68);
  if(this.respawn>0&&(this.respawn-=h)<=0){this.balls.push(createBall(rand(.23,1)));this.event('relaunch')}
  for(const b of this.balls)this.advance(b,h);
  const [b,c]=this.balls;
  if(c&&b.ride===null&&c.ride===null){
   let dx=b.x-c.x,dy=b.y-c.y,d=Math.hypot(dx,dy)||1;
   if(d<R*2){
    const nx=dx/d,ny=dy/d,u=Math.min(0,(b.vx-c.vx)*nx+(b.vy-c.vy)*ny)*.96;
    const fix=(2*R-d)/2;b.x+=nx*fix;b.y+=ny*fix;c.x-=nx*fix;c.y-=ny*fix;
    b.vx-=u*nx;b.vy-=u*ny;c.vx+=u*nx;c.vy+=u*ny;
   }
  }
  for(let i=this.balls.length-1;i>=0;i--){
   if(this.balls[i].y>1570){
    this.balls.splice(i,1);
    if(!this.balls.length){this.combo=0;this.chain=0;this.respawn=.48;this.event('lost')}
   }
  }
 }
 spin(b){
  const rx=b.x-rotor.x,ry=b.y-rotor.y,r=rotor.scale;
  if(rx*rx+ry*ry>(R+130*r)**2)return;
  for(let arm=0;arm<3;arm++){
   const a=this.angle+TAU*arm/3,ux=Math.cos(a),uy=Math.sin(a);
   const t=clamp(rx*ux+ry*uy,0,104*r);
   const x=rotor.x+t*ux,y=rotor.y+t*uy;
   const dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy)||.001;
   const radius=R+23*r;
   if(d>=radius)continue;
   const nx=dx/d,ny=dy/d,lever=t*(ux*ny-uy*nx);
   const normalSpeed=b.vx*nx+b.vy*ny-this.omega*lever;
   b.x+=(radius-d+.04)*nx;b.y+=(radius-d+.04)*ny;
   if(normalSpeed<0){
    // Impact torque changes speed and can reverse the spinner.
    const inertia=22000*r*r, impulse=(-1.79*normalSpeed+130)/(1+lever*lever/inertia);
    b.vx+=impulse*nx;b.vy+=impulse*ny;
    this.omega=clamp(this.omega-lever*impulse/inertia,-10,10);
    if(Math.abs(this.omega)>1.2)this.dir=Math.sign(this.omega);
    if(normalSpeed< -100){
     this.rotorLight=1;
     this.hit(b,120,x,y,'#58eeff','rotor');
    }
   }
   break;
  }
 }
 capture(b,curve,dir,kind){
  const from=dir>0?0:curve.length,[x,y]=curve.at(from);
  const approach=Math.max(44,Math.hypot(x-b.x,y-b.y));
  b.ride={curve,s:-approach,dir,kind,speed:kind==='loop'?2010:1180,
    x0:b.x,y0:b.y,approach};
  if(kind==='loop')this.event('ramp');
  else this.event('return');
 }
 guide(b,h){
  const p=b.ride;
  p.s+=h*p.speed;
  if(p.s<0){
   if(!p.approach)b.y=354-p.s;
   else{
    const f=1+p.s/p.approach;
    const [tx,ty]=p.curve.at(p.merge??(p.dir>0?0:p.curve.length));
    b.x=p.x0+f*(tx-p.x0);b.y=p.y0+f*(ty-p.y0);
   }
   return;
  }
  if(p.merge){p.s+=p.merge;p.merge=0}
  const s=p.dir>0?p.s:p.curve.length-p.s;
  [b.x,b.y]=p.curve.at(s);
  if(p.kind==='power'&&!p.entered&&p.s>1375){p.entered=true;p.speed=1740;this.event('ramp')}
  if(p.s<p.curve.length)return;
  b.ride=null;b.topTime=0;b.lock=.26;
  if(p.kind==='center'){b.vx=rand(-130,130);b.vy=835+400*b.p}
  else if(p.kind==='bank'){b.vx=rand(1090,1390);b.vy=rand(-405,205)}
  else if(p.kind==='left'||p.kind==='right'){
   b.vx=(p.kind==='left'?1:-1)*rand(590,820);b.vy=485;
   this.score+=200;this.burst(b.x,b.y,'#42dfff',10);
   this.words.push({x:b.x,y:b.y-68,text:'+200',age:0,color:'#64eaff'});
  }else{
   this.score+=1500;this.laps++;this.gate=1.46;
   this.burst(b.x,b.y,'#ffb522',30);
   this.words.push({x:b.x<300?160:682,y:b.y-40,text:'+1500',age:0,color:'#ffe931'});
   this.event('lap',this.laps);
   if(p.dir>0){b.vx=rand(-850,-620);b.vy=rand(470,710)}
   else{
    this.capture(b,blue[0],1,'left');
    b.ride.merge=233;b.ride.approach=52;b.ride.s=-52;
   }
  }
 }
 divert(b){
  if(b.lock>0)return false;
  const {x,y,vy}=b;
  const available=!this.gate&&!this.balls.some(other=>other.ride&&['power','loop'].includes(other.ride.kind));
  if(available&&vy< -475&&x>631&&x<738&&y>=851&&y<=910){
   this.capture(b,gold,-1,'loop');return true;
  }
  if(available&&vy< -180&&x<279&&y>=684&&y<=846){
   this.capture(b,gold,1,'loop');return true;
  }
  if(vy>80&&y>=510&&y<=980&&(x<(y<650?253:220)||x>(y<645?756:778))){
   const lane=Number(x>500);
   this.capture(b,blue[lane],1,lane?'right':'left');
   if(y>523){
    // A side entry merges at the nearest point instead of going backwards.
    const track=blue[lane];let s=0,best=Infinity;
    for(let k=0;k<track.length;k+=8){
     const [u,v]=track.at(k),d=(u-x)**2+(v-y)**2;if(d<best){s=k;best=d}
    }
    b.ride.merge=s;
    b.ride.approach=Math.max(20,Math.sqrt(best));b.ride.s=-b.ride.approach;
   }
   return true;
  }
  return false;
 }
 bank(b){
  for(let i=0;i<targets.length;i++){
   if(this.lamps[i])continue;
   const [x,y]=targets[i],dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy);
   if(d>=R+16||!d)continue;
   const nx=dx/d,ny=dy/d,u=b.vx*nx+b.vy*ny;
   b.x=x+nx*(R+16.25);b.y=y+ny*(R+16.25);
   if(u>=0)continue;
   b.vx-=nx*(1.73*u-160);b.vy-=ny*(1.73*u-160);
   if(u< -60){

    this.lamps[i]=true;this.hit(b,180,x,y,'#ff6943','bank');
    const k=i<3?0:3;
    if(this.lamps[k]&&this.lamps[k+1]&&this.lamps[k+2]){
     this.bonus[k/3]=1;
     this.score+=2000;this.burst(x,y,'#ff593b',30);this.event('jackpot');
     this.words.push({x,y:y-90,text:'+2000',age:0,color:'#ffca33'});
    }
   }
   break
  }
 }
 advance(b,h){
  b.cool-=h;b.lock-=h;
  b.topTime=b.y<658&&b.ride===null?(b.topTime||0)+h:0;
  if(b.ride!==null){this.guide(b,h);return}
  if(this.divert(b))return;
  if(b.topTime>2.05){
   // Turn the upper diverter towards the nearer bypass after a long rally.
   const side=Number(b.x>=507);
   this.capture(b,blue[side],1,side?'right':'left');
   return;
  }
  b.vy+=1630*h;
  const v=Math.hypot(b.vx,b.vy),drag=v>2360?2360/v:1-h*.105;
  b.vx*=drag;b.vy*=drag;b.x+=b.vx*h;b.y+=b.vy*h;b.turn+=b.vx*h/R;
  if(v<95)b.stalled+=h;else b.stalled=0;
  if(b.stalled>.48){
   b.vy=-990;b.vx=(b.x>492?-1:1)*rand(270,490);b.stalled=0;this.burst(b.x,b.y,'#69dfff',8)
  }
  for(const w of walls){
   const t=clamp(((b.x-w.a)*w.dx+(b.y-w.b)*w.dy)/w.d2,0,1);
   const x=w.a+w.dx*t,y=w.b+w.dy*t,dx=b.x-x,dy=b.y-y,dd=dx*dx+dy*dy;
   if(dd>=(R+w.radius)**2||!dd)continue;
   const d=Math.sqrt(dd),nx=dx/d,ny=dy/d,approach=b.vx*nx+b.vy*ny;
   b.x+=nx*(R+w.radius-d+.01);b.y+=ny*(R+w.radius-d+.01);
   if(approach>=0)continue;
   let impulse=-approach*1.76;
   if(w.type==='sling'&&approach< -80&&ny<0){
    impulse+=610;this.hit(b,65,x,y,'#ffd132','sling');
   }else if(w.type==='pin'&&approach< -100){
    impulse+=290;this.hit(b,50,x,y,'#5eedff','pin')
   }else if(approach< -380&&b.cool<.02){this.event('rail');this.burst(x,y,'#b1ebff',4)}
   b.vx+=nx*impulse;b.vy+=ny*impulse;
  }
  this.spin(b);this.bank(b);
  bumpers.forEach(([x,y,r],i)=>{
   const dx=b.x-x,dy=b.y-y,dd=dx*dx+dy*dy;if(dd>=(r+R)**2||!dd)return;
   const d=Math.sqrt(dd),nx=dx/d,ny=dy/d,approach=b.vx*nx+b.vy*ny;
   b.x=x+nx*(r+R+.5);b.y=y+ny*(r+R+.5);
   if(approach>=0)return;
   const force=Math.max(845,Math.abs(approach)*.72+320)-approach;
   b.vx+=force*nx+rand(-82,82);b.vy+=force*ny;
   // The outer jets deflect repeat hits toward the two return lanes.
   if(b.topTime>.47&&i<2&&Math.abs(nx)>.56){
    b.vx=nx*rand(350,610);b.vy=rand(810,1160);
   }else if(b.topTime>1&&i===2){
    b.vx=(nx<0?-1:1)*rand(950,1240);b.vy=Math.max(-160,b.vy);
   }
   this.light[i]=1;this.hit(b,i>=3?80:100,x+nx*r,y+ny*r,i>=3?'#48dbff':'#ffde35','bumper');
  });
  for(const f of this.flips){
   const cos=Math.cos(f.angle),sin=Math.sin(f.angle);
   const t=clamp((b.x-f.x)*cos*f.sign+(b.y-f.y)*sin,0,LENGTH);
   const x=f.x+cos*t*f.sign,y=f.y+sin*t,dx=b.x-x,dy=b.y-y;
   const r=R+39-13*t/LENGTH,d=Math.hypot(dx,dy);
   if(d>=r||!d)continue;
   const nx=dx/d,ny=dy/d,ux=-sin*t*f.sign*f.omega,uy=cos*t*f.omega;
   const approach=(b.vx-ux)*nx+(b.vy-uy)*ny;
   b.x+=nx*(r-d+.01);b.y+=ny*(r-d+.01);
   if(approach>=0)continue;
   if(f.omega<0&&ny<-.12){
    const power=1490+Math.min(540,t*2.4);
    // A deep return clears the inset slingshot. Tip shots aim up the middle.
    const across=f.sign>0?b.x:980-b.x;
    const aim=clamp((418-across)/Math.max(104,b.y-1080)+.19*sin+rand(-.29,.21),-.31,1.54);
    b.vy=-power/Math.sqrt(1+.74*aim*aim);b.vx=-f.sign*aim*b.vy;
    if(!b.lastSave||this.time-b.lastSave>.15){
     this.burst(x,y,'#ffdb70',11);this.event('save');b.lastSave=this.time;this.score+=250;
     this.words.push({x,y:y-56,text:'+250',age:0,color:'#fff'});
    }
   }else{b.vx-=1.39*approach*nx;b.vy-=1.39*approach*ny}
  }
  stars.forEach(([x,y],i)=>{
   if(!this.lit[i]&&(x-b.x)**2+(y-b.y)**2<60**2){
    this.lit[i]=true;this.hit(b,150,x,y,'#6feaff','star')
   }
  });
  if(this.extra<=0&&this.lit.every(Boolean))this.multi();
  // Prevent a ball getting stranded outside the decorative rails.
  if(b.y<0||b.x<0||b.x>1024){Object.assign(b,createBall(.8))}
 }
}

// Paint the moving assemblies separately from the textured playfield.
function surface(w,h,draw){
 const el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d'));return el;
}
function gradient(g,stops){stops.forEach(([n,c])=>g.addColorStop(n,c));return g}
function disc(c,x,y,r,fill){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();
}
function glow(c,x,y,r,color){
 disc(c,x,y,r,gradient(c.createRadialGradient(x,y,0,x,y,r),[[0,color],[1,color.slice(0,7)+'00']]))
}
const chrome=[[0,'#fbffff'],[.15,'#edf8ff'],[.32,'#96b9e7'],[.48,'#415781'],[.5,'#151526'],[.61,'#2a1d1b'],[.78,'#ffb440'],[.91,'#ebeaff'],[1,'#2e3c5b']];
const bat=surface(360,130,c=>{
 c.translate(53,51);
 const base=()=>{c.beginPath();c.moveTo(0,-40);c.lineTo(244,-27);c.arc(244,0,27,-Math.PI/2,Math.PI/2);c.lineTo(0,40);c.arc(0,0,40,Math.PI/2,Math.PI*1.5);c.closePath()};
 c.save();c.translate(0,19);base();c.fillStyle='#040612';c.shadowColor='#000';c.shadowBlur=16;c.shadowOffsetY=9;c.fill();c.restore();
 for(let i=17;i>=0;i-=8.5){
  c.save();c.translate(0,i);base();
  c.fillStyle=gradient(c.createLinearGradient(-40,0,270,0),[[0,'#161429'],[.06,'#757177'],[.16,'#25202b'],[.5,'#070914'],[.85,'#211611'],[.96,'#b15d00'],[1,'#20253a']]);c.fill();
  c.strokeStyle=i===0?'#fff1c6':i===17?'#896436':'#fa9715';c.lineWidth=2;c.stroke();c.restore()
 }
 base();c.fillStyle=gradient(c.createLinearGradient(0,-38,0,40),[[0,'#fffdac'],[.15,'#ffd722'],[.6,'#ffbd07'],[.98,'#df6902']]);c.fill();
 c.save();c.scale(.973,.86);c.translate(3,-1);base();
 c.fillStyle=gradient(c.createLinearGradient(0,-40,0,40),[[0,'#fffacd'],[.16,'#fff039'],[.8,'#ffba00'],[1,'#ffda0f']]);c.fill();c.strokeStyle='#ffef94';c.stroke();c.restore();
 c.fillStyle='#151721';
 for(let j=0;j<3;j++){
  let x=50+j*29;c.beginPath();c.moveTo(x,-21);c.lineTo(x+16,-21);c.lineTo(x+36,0);c.lineTo(x+16,21);c.lineTo(x,21);c.lineTo(x+19,0);c.closePath();c.fill()
 }
 disc(c,0,0,27,'#ae6400');disc(c,0,-2,25,gradient(c.createLinearGradient(5,-20,-8,23),chrome));
 disc(c,0,-3,16,'#1b1b28');disc(c,0,-3,13,gradient(c.createLinearGradient(-9,-11,9,11),chrome));
 c.fillStyle='#1a1b28';c.rotate(-.42);c.fillRect(-8,-5,19,4)
});
const sphere=surface(164,164,c=>{
 c.translate(82,82);disc(c,0,0,79,'#fff');
 c.save();c.beginPath();c.arc(0,0,76,0,TAU);c.clip();
 c.fillStyle=gradient(c.createLinearGradient(-28,-70,23,73),[[0,'#fff'],[.1,'#bae4ff'],[.3,'#5791dc'],[.43,'#224c95'],[.57,'#090e26'],[.71,'#6681a9'],[.95,'#bcdfff']]);c.fillRect(-80,-80,160,160);
 c.beginPath();c.moveTo(-78,-13);c.quadraticCurveTo(-16,25,78,-40);c.lineTo(85,17);c.quadraticCurveTo(-4,80,-79,25);c.closePath();
 c.fillStyle=gradient(c.createLinearGradient(-70,0,70,0),chrome);c.fill();
 c.beginPath();c.moveTo(-78,-13);c.quadraticCurveTo(-16,25,78,-40);c.strokeStyle='#fff1c4';c.lineWidth=4;c.stroke();
 c.beginPath();c.moveTo(-76,27);c.quadraticCurveTo(0,94,80,-8);c.strokeStyle='#ffb526';c.lineWidth=7;c.stroke();
 disc(c,0,0,78,gradient(c.createRadialGradient(-7,-6,16,0,0,76),[[0,'#ffffff03'],[.64,'#04001733'],[.87,'#140d2877'],[1,'#fff']]));
 c.rotate(-.55);c.beginPath();c.ellipse(-3,-49,42,16,0,0,TAU);c.fillStyle='#ffffffc9';c.fill();glow(c,-7,-41,42,'#ffffffed');c.restore();
});
function drawStar(c,x,y,lit,t){
 c.save();c.translate(x,y);const col=lit?'#ffdf38':'#44caff';
 if(lit)glow(c,0,0,78,'#ffab1bc4');
 disc(c,0,4,41,'#0008');disc(c,0,0,39,gradient(c.createLinearGradient(6,-41,-8,38),chrome));
 disc(c,0,0,35,'#070f24');disc(c,0,0,30,lit?'#ff9205':'#113866');
 c.shadowBlur=lit?23:6;c.shadowColor=col;c.strokeStyle=col;c.lineWidth=3;
 c.beginPath();c.arc(0,0,30,0,TAU);c.stroke();c.beginPath();
 for(let i=0;i<10;i++){
  let r=(i%2?11:23)*(lit?1:.95+.06*Math.sin(4*t)),a=i*TAU/10-Math.PI/2;
  c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
 }
 c.closePath();c.fillStyle=lit?'#fffbd6':'#6cceff';c.fill();c.restore()
}
// Layered forked vanes. The same three rotating capsules are used in the solver.
const impeller=surface(288,288,c=>{
 c.translate(144,144);
 for(let i=0;i<3;i++){
  c.rotate(TAU/3);c.save();
  const spar=(r,start,end)=>{
   c.beginPath();c.moveTo(start,-r);c.lineTo(end,-r);c.arc(end,0,r,-Math.PI/2,Math.PI/2);c.lineTo(start,r);c.closePath();
  };
  const barPaint=gradient(c.createLinearGradient(0,-22,0,23),[[0,'#fffefc'],[.14,'#8398af'],[.46,'#1d2539'],[.8,'#0a0d18'],[1,'#9eacc6']]);
  spar(24,0,103);c.fillStyle='#0a0c16';c.fill();c.strokeStyle='#02040c';c.lineWidth=6;c.stroke();
  spar(22,1,103);c.fillStyle=barPaint;c.fill();
  spar(17,10,103);c.fillStyle='#0b1725';c.fill();c.lineWidth=2;c.strokeStyle='#788597';c.stroke();
  c.shadowBlur=10;c.shadowColor='#00caff';spar(10,14,98);
  c.fillStyle=gradient(c.createLinearGradient(0,-11,0,11),[[0,'#0248ff'],[.44,'#cbffff'],[.7,'#31ceff'],[1,'#0a67d2']]);c.fill();
  c.shadowBlur=0;
  for(const t of [56,66,76]){
   c.fillStyle='#061226';c.beginPath();c.moveTo(t-4,-14);c.lineTo(t+2,0);c.lineTo(t-4,14);c.lineTo(t,14);c.lineTo(t+6,0);c.lineTo(t,-14);c.closePath();c.fill()
  }
  disc(c,104,0,22,gradient(c.createLinearGradient(104,-23,104,23),[[0,'#fff6b0'],[.21,'#ffb20b'],[.6,'#ffda42'],[1,'#8f3800']]));
  disc(c,104,0,15,'#221d25');disc(c,104,0,11,gradient(c.createLinearGradient(100,-9,108,14),chrome));
  c.fillStyle='#091226';c.fillRect(103,-7,3,14);c.restore();
 }
 disc(c,0,0,53,'#0d0f1a');disc(c,0,0,51,gradient(c.createLinearGradient(-40,-30,40,40),chrome));
 disc(c,0,0,46,'#0b101e');
 for(let j=0;j<14;j++){
  c.rotate(TAU/14);c.fillStyle=j%2?'#29bdff':'#c2e9fa';c.fillRect(35,-4,8,8);
 }
 disc(c,0,0,32,gradient(c.createLinearGradient(-10,-24,10,30),chrome));
 disc(c,0,0,27,'#060b21');disc(c,0,0,19,'#087be9');disc(c,0,0,15,'#60f7ff');
 glow(c,0,0,27,'#eafffffe');disc(c,-3,-4,8,'#fff');
});
function drawRotor(c,g){
 c.save();c.translate(rotor.x,rotor.y);c.scale(rotor.scale,rotor.scale);
 const lit=g.rotorLight, r=131;
 c.lineWidth=3;c.strokeStyle='#7edaff6c';c.setLineDash([8,10]);c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
 c.rotate(g.angle);c.shadowBlur=13;c.shadowOffsetY=9;c.shadowColor='#000d';
 c.drawImage(impeller,-144,-144);c.shadowBlur=0;c.shadowOffsetY=0;
 c.globalCompositeOperation='lighter';
 for(let j=0;j<3;j++){
  c.rotate(TAU/3);glow(c,84,0,65,'#0098ff50');
  if(lit>0){c.globalAlpha=lit;glow(c,92,0,95,'#39faffc2')}
 }
 c.restore();
}
function drawLanes(c,g){
 const t=g.time, trip=g.balls.find(b=>b.ride&&(b.ride.kind==='loop'||b.ride.entered));
 c.save();
 c.globalCompositeOperation='lighter';
 const direction=trip?.ride.dir||1;
 const active=!!trip||g.charge>=.86;
 for(let j=0;j<(active?9:4);j++){
  const f=(t*(active ? .82 : .36)+j/(active?9:4))%1;
  const [x,y]=gold.at(gold.length*(direction>0?f:1-f));
  glow(c,x,y,active?82:59,active?'#ffaa20b9':'#ffa10f73');
  glow(c,x,y,26,active?'#ffe166db':'#ffce3f73');
 }
 for(const [x,y] of [[115,708],[683,884]]){
  glow(c,x,y,56+12*Math.sin(t*6),g.gate?'#ff3c1668':'#ffb42478');
  if(g.gate&&!trip){
   c.save();c.translate(x,y);c.rotate(x<300?-.27:.27);
   c.fillStyle='#ff3211';c.fillRect(-34,-3,68,7);c.fillStyle='#ffad65';c.fillRect(-34,-1,68,2);c.restore()
  }
 }
 for(let lane=0;lane<2;lane++){
  const ch=blue[lane];
  const [x,y]=ch.at(ch.length*(.53+.47*((t*.95+lane*.5)%1)));
  glow(c,x,y,56,'#118affb5');glow(c,x,y,25,'#21ddffc3')
 }
 c.restore();
 targets.forEach(([x,y],i)=>{
  const p=g.bonus[+(i>2)],lit=g.lamps[i];
  c.save();c.translate(x,y);c.transform(1,i<3?-.48:.48,0,1,0,0);
  if(lit){
   c.fillStyle='#080e17';c.fillRect(-11,-21,22,42);
   c.fillStyle='#274151';c.fillRect(-8,-18,16,36);
   for(let j=-13;j<14;j+=8){c.fillStyle='#091226';c.fillRect(-8,j,16,4)}
   c.fillStyle='#ffda00';c.fillRect(-9,12,18,6);
   c.globalCompositeOperation='lighter';glow(c,0,14,20,'#ffc128aa');
   if(p>0){c.globalAlpha=.6+.4*Math.sin(t*22);glow(c,0,0,45,'#ffde11fa')}
  }else{
   c.globalAlpha=.63+.26*Math.cos(t*4-i*1.3);c.globalCompositeOperation='lighter';glow(c,0,-4,32,'#ff371677');
  }
  c.restore()
 });
}
function renderGame(c,g){
 const t=g.time;
 c.setTransform(c.canvas.width/1024,0,0,c.canvas.height/1536,0,0);
 c.clearRect(0,0,1024,1536);
 drawLanes(c,g);drawRotor(c,g);
 c.save();c.globalCompositeOperation='lighter';
 for(const [x,y] of [[349,332],[675,332],[511,164],[216,962],[754,962]]){
  glow(c,x,y,49+Math.sin(x+t*5)*19,'#077fff73');
 }
 for(let j=0;j<2;j++){
  const a=(t*2+j*1.58)%Math.PI;
  glow(c,514+441*Math.cos(a),354-299*Math.sin(a),57,'#ffb629b5');
 }
 bumpers.forEach(([x,y,r],i)=>{
  const p=g.light[i],k=Math.cos(t*3-i*1.9);
  glow(c,x,y,r*1.68,i<3?'#ff8e0044':'#1099fc55');
  c.strokeStyle=(i<3?'rgba(255,192,33,':'rgba(26,155,255,')+(.33+.27*k)+')';c.lineWidth=4;
  c.beginPath();c.arc(x,y,r+6,t*3+i*2,t*3+i*2+1.8);c.stroke();
  if(p>0){
   c.globalAlpha=p;c.strokeStyle=i<3?'#fff65f':'#87f4ff';c.lineWidth=8*p;
   c.beginPath();c.arc(x,y,r+(1-p)*80,0,TAU);c.stroke();glow(c,x,y,106,i<3?'#ffbd0cfa':'#26bdffda');c.globalAlpha=1;
  }
 });
 c.restore();
 stars.forEach(([x,y],i)=>drawStar(c,x,y,g.lit[i],t+i));
 // Illuminated approach arrows, inside the return lanes.
 for(let j=0;j<3;j++){
  c.save();c.translate(492,1214-j*44);c.globalAlpha=.17+.7*(.5+.5*Math.cos(t*7-j*1.55));
  c.fillStyle='#ffcf08';c.beginPath();c.moveTo(-48,17);c.lineTo(0,-9);c.lineTo(48,17);c.lineTo(48,-4);c.lineTo(0,-31);c.lineTo(-48,-4);c.fill();c.restore()
 }
 if(g.phase==='ready'||g.phase==='charge'){
  c.save();
  for(let i=0;i<5;i++){
   c.globalAlpha=.12+.8*(.5+.5*Math.cos(t*6-i*1.3));
   const y=1254-53*i;
   c.strokeStyle='#fff6db';c.lineWidth=10;c.beginPath();c.moveTo(939,y);c.lineTo(956,y-19);c.lineTo(973,y);c.stroke();
  }
  c.restore();
  const y=1360+48*g.charge;
  c.fillStyle='#1e1c28';c.fillRect(935,y+31,42,66);
  for(let i=0;i<6;i++){
   const base=y+36+i*(89-48*g.charge)/6;
   c.fillStyle=gradient(c.createLinearGradient(937,0,979,0),chrome);c.fillRect(935,base,43,7)
  }
  c.fillStyle='#ffb311';c.fillRect(929,y+29,55,9);
  glow(c,956,y,88+16*Math.sin(t*6),'#ffaa19cd');drawBall(c,{x:956,y,trail:[]},t);
 }
 for(const f of g.flips){
  c.save();c.translate(f.x,f.y);c.scale(f.sign,1);c.rotate(f.angle);c.drawImage(bat,-53,-51);c.restore()
 }
 for(const b of g.balls){
  b.trail.push([b.x,b.y,t]);while(b.trail.length>1&&b.trail[0][2]<t-.155)b.trail.shift();
  drawTrail(c,b)
 }
 c.save();c.globalCompositeOperation='lighter';
 for(const p of g.fx){
  c.globalAlpha=1-p.age/p.life;c.lineWidth=6*c.globalAlpha;c.strokeStyle=p.color;c.beginPath();
  c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.034,p.y-p.vy*.034);c.stroke();
 }
 c.restore();
 for(const word of g.words){
  c.save();c.translate(word.x,word.y-word.age*149);c.globalAlpha=Math.min(1,(.68-word.age)*4);
  c.font='bold 52px Russo, sans-serif';c.textAlign='center';c.transform(1,0,-.12,1,0,0);c.strokeStyle='#111327';c.lineWidth=10;c.strokeText(word.text,0,0);c.fillStyle=word.color;c.fillText(word.text,0,0);c.restore();
 }
 // Draw the silver balls last so pop-up scores never hide them.
 for(const b of g.balls)drawBall(c,b,t)
}
function coolTrail(b){
 return b.ride?['left','right'].includes(b.ride.kind):b.vy< -1080;
}
function drawTrail(c,b){
 c.save();
 const blue=coolTrail(b);
 const tr=b.trail;
 for(let i=1;i<tr.length;i++){
  const s=i/tr.length;c.strokeStyle=blue?'#0054ed':'#ff4821';c.globalAlpha=s*.76;c.lineWidth=R*1.78*s;c.lineCap='round';
  c.beginPath();c.moveTo(tr[i-1][0],tr[i-1][1]);c.lineTo(tr[i][0],tr[i][1]);c.stroke();
  c.lineWidth=R*.63*s;c.strokeStyle=blue?'#7effff':'#ffed4c';c.stroke()
 }
 c.restore();
}
function drawBall(c,b,t){
 c.save();c.translate(b.x,b.y);
 glow(c,0,0,82,coolTrail(b)?'#45caffd1':'#ff9f1ccc');
 disc(c,0,0,39,'#092853');disc(c,0,0,35,'#ffffff');
 c.shadowBlur=12;c.shadowOffsetY=10;c.shadowColor='#043c85e0';c.drawImage(sphere,-32,-32,64,64);c.shadowBlur=0;c.shadowOffsetY=0;
 c.globalCompositeOperation='lighter';glow(c,-14,-19,19,'#fffffffe');
 c.translate(-16,-18);c.rotate(t);c.fillStyle='#fff';c.fillRect(-21,-1,42,2);c.fillRect(-1,-21,2,42);
 c.restore();
}
