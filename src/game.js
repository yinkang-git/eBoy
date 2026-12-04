"use strict";
/* ============================================================
 * 电击小子 · 像素大作战
 * ruleset_id: dianji-kid-v1
 * 单文件 Canvas 游戏：波次生存 + 电击射击 + 冲刺 + Boss
 * ============================================================ */
const CFG = {
  ruleset_id: "dianji-kid-v1",
  W: 960, H: 540,
  player: {
    radius: 17, speed: 235, maxHp: 5, maxEnergy: 100,
    fireCd: 0.16, boltSpeed: 560, boltDmg: 1, boltLife: 0.75,
    energyCost: 8, energyRegen: 16, invulnTime: 1.1,
    dashSpeed: 640, dashTime: 0.18, dashCd: 2.5, dashInvuln: 0.28,
    pickupRadius: 26,
  },
  enemy: {
    chaser: { r: 15, hp: 2, speed: 92, score: 10, touchDmg: 1, color: "#ff7a59" },
    runner: { r: 12, hp: 1, speed: 168, score: 15, touchDmg: 1, color: "#c77dff" },
    tank:   { r: 23, hp: 7, speed: 58, score: 30, touchDmg: 1, color: "#8d99ae" },
    boss:   { r: 40, hp: 60, speed: 62, score: 500, touchDmg: 2, color: "#ff5ea8" },
  },
  wave: { baseCount: 5, countPerWave: 2, bossEvery: 5, spawnInterval: 0.85, maxAlive: 14 },
  pickup: { energy: 34, dropChance: 0.22, healChance: 0.05, healAmount: 1 },
  shake: 7,
};

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

/* ---------------- 工具 ---------------- */
const rand = (a,b)=>a+Math.random()*(b-a);
const randi = (a,b)=>Math.floor(rand(a,b+1));
const clamp = (v,a,b)=>v<a?a:v>b?b:v;
const dist2 = (ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
const TAU = Math.PI*2;
function buzz(ms){ if(navigator.vibrate){ try{ navigator.vibrate(ms); }catch(e){} } }

/* ---------------- 音效（WebAudio 芯片音） ---------------- */
const MUTE_KEY="dianji_kid_muted";
const Sound = (()=>{
  let ac=null, muted=false;
  try{ muted=localStorage.getItem(MUTE_KEY)==="1"; }catch(e){}
  function ensure(){ if(!ac){ try{ ac=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
    if(ac && ac.state==="suspended") ac.resume(); return ac; }
  function tone(freq,dur,type="square",vol=0.05,slide=0){
    if(muted) return; const a=ensure(); if(!a) return;
    const o=a.createOscillator(), g=a.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,a.currentTime);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),a.currentTime+dur);
    g.gain.setValueAtTime(vol,a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+dur);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime+dur);
  }
  function noise(dur=0.12,vol=0.06){
    if(muted) return; const a=ensure(); if(!a) return;
    const n=Math.floor(a.sampleRate*dur), buf=a.createBuffer(1,n,a.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
    const src=a.createBufferSource(); src.buffer=buf; const g=a.createGain(); g.gain.value=vol;
    src.connect(g); g.connect(a.destination); src.start();
  }
  return {
    unlock(){ensure();},
    shoot(){tone(880,0.07,"square",0.035,-520);},
    hit(){tone(220,0.06,"sawtooth",0.04,-90);},
    kill(){tone(520,0.12,"square",0.05,-300);noise(0.08,0.04);},
    hurt(){tone(160,0.22,"sawtooth",0.07,-90);noise(0.15,0.05);},
    dash(){tone(300,0.14,"sine",0.05,420);},
    pickup(){tone(660,0.08,"square",0.05,220);setTimeout(()=>tone(990,0.1,"square",0.045,120),70);},
    wave(){tone(440,0.12,"square",0.05);setTimeout(()=>tone(660,0.16,"square",0.05),120);},
    boss(){tone(110,0.5,"sawtooth",0.07,40);},
    over(){tone(330,0.3,"sawtooth",0.07,-180);setTimeout(()=>tone(220,0.4,"sawtooth",0.07,-120),260);},
    isMuted(){return muted;},
    toggleMute(){muted=!muted;try{localStorage.setItem(MUTE_KEY,muted?"1":"0");}catch(e){}return muted;}
  };
})();

/* ---------------- 输入 ---------------- */
const keys = {};
const touch = {up:false,down:false,left:false,right:false,fire:false,dash:false};
let usingTouch = false;
window.addEventListener("keydown",e=>{
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code)) e.preventDefault();
  if(!keys[e.code]){
    if(e.code==="Enter"&&(!G||G.state==="start"||G.state==="over")){startGame();return;}
    if(e.code==="KeyP") togglePause();
    if(e.code==="KeyM"){Sound.toggleMute();updateMuteBtn();}
    if((e.code==="ShiftLeft"||e.code==="ShiftRight"||e.code==="KeyK")) tryDash();
  }
  keys[e.code]=true;
});
window.addEventListener("keyup",e=>{keys[e.code]=false;});
window.addEventListener("blur",()=>{for(const k in keys)keys[k]=false;});

function bindHold(id,prop){
  const el=document.getElementById(id);
  const on=e=>{e.preventDefault();usingTouch=true;touch[prop]=true;Sound.unlock();};
  const off=e=>{e.preventDefault();touch[prop]=false;};
  el.addEventListener("touchstart",on,{passive:false});
  el.addEventListener("touchend",off,{passive:false});
  el.addEventListener("touchcancel",off,{passive:false});
  el.addEventListener("mousedown",on); el.addEventListener("mouseup",off); el.addEventListener("mouseleave",off);
}
bindHold("tFire","fire");

/* 虚拟摇杆：按住拖动即可转向（比四键更细腻） */
const dpadEl=document.getElementById("dpad");
const stickEl=document.getElementById("stick");
const dirEls={up:document.getElementById("tUp"),down:document.getElementById("tDown"),
  left:document.getElementById("tLeft"),right:document.getElementById("tRight")};
let padId=null,padMax=60;
function padVector(e){
  const r=dpadEl.getBoundingClientRect();
  padMax=r.width/2;
  let vx=(e.clientX-(r.left+r.width/2))/padMax, vy=(e.clientY-(r.top+r.height/2))/padMax;
  const len=Math.hypot(vx,vy)||1;
  if(len>1){vx/=len;vy/=len;}
  return {vx,vy,len:Math.min(len,1)};
}
function padMove(e){
  const {vx,vy,len}=padVector(e);
  const travel=padMax*0.52;
  stickEl.style.transform="translate("+(vx*len*travel).toFixed(1)+"px,"+(vy*len*travel).toFixed(1)+"px)";
  for(const k in dirEls)dirEls[k].classList.remove("active");
  if(len>0.2){
    if(Math.abs(vx)>0.35)(vx>0?dirEls.right:dirEls.left).classList.add("active");
    if(Math.abs(vy)>0.35)(vy>0?dirEls.down:dirEls.up).classList.add("active");
    if(G&&G.state==="play"&&G.player.alive){
      G.player.face=Math.atan2(vy,vx);
      G.player.autoMove=true;
    }
  }
}
function padEnd(){padId=null;stickEl.style.transform="";for(const k in dirEls)dirEls[k].classList.remove("active");}
dpadEl.addEventListener("pointerdown",e=>{
  e.preventDefault();Sound.unlock();padId=e.pointerId;
  try{dpadEl.setPointerCapture(e.pointerId);}catch(_){}
  padMove(e);
},{passive:false});
dpadEl.addEventListener("pointermove",e=>{if(padId===e.pointerId)padMove(e);},{passive:false});
dpadEl.addEventListener("pointerup",e=>{if(padId===e.pointerId)padEnd();});
dpadEl.addEventListener("pointercancel",padEnd);
window.addEventListener("contextmenu",e=>{if(e.target===canvas||dpadEl.contains(e.target))e.preventDefault();});
document.addEventListener("dblclick",e=>e.preventDefault());
document.getElementById("tDash").addEventListener("touchstart",e=>{e.preventDefault();usingTouch=true;tryDash();},{passive:false});
document.getElementById("tDash").addEventListener("mousedown",e=>{e.preventDefault();tryDash();});
if("ontouchstart" in window || navigator.maxTouchPoints>0){
  document.getElementById("touch").classList.add("on");
}

/* ---------------- 指针转向（鼠标 / 触屏） ---------------- */
let steerId=null;
function canvasPoint(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)/r.width*CFG.W,y:(e.clientY-r.top)/r.height*CFG.H};
}
function steerTo(x,y){
  if(!G||G.state!=="play"||!G.player.alive)return;
  const p=G.player, dx=x-p.x, dy=y-p.y;
  // 点在小子身上（或极近）时保持当前朝向，直接起跑
  if(Math.hypot(dx,dy)>8) p.face=Math.atan2(dy,dx);
  p.autoMove=true;
  G.tapFx={x,y,life:0.5,maxLife:0.5};
}
canvas.addEventListener("pointerdown",e=>{
  if(!G||G.state!=="play")return;
  e.preventDefault();Sound.unlock();
  steerId=e.pointerId;
  try{canvas.setPointerCapture(e.pointerId);}catch(_){}
  const pt=canvasPoint(e);steerTo(pt.x,pt.y);
},{passive:false});
canvas.addEventListener("pointermove",e=>{
  if(steerId!==e.pointerId)return;
  const pt=canvasPoint(e);steerTo(pt.x,pt.y);
},{passive:false});
function endSteer(e){
  if(steerId!==e.pointerId)return;
  steerId=null;
  try{canvas.releasePointerCapture(e.pointerId);}catch(_){}
}
canvas.addEventListener("pointerup",endSteer);
canvas.addEventListener("pointercancel",endSteer);

/* ---------------- 游戏状态 ---------------- */
let G=null;
function newGame(){
  // 清空残留输入，避免按住键时点“再来一局”导致新局自动移动/开火
  for(const k in keys)keys[k]=false;
  for(const k in touch)touch[k]=false;
  G={
    state:"play", // play | pause | over
    time:0, score:0, kills:0, wave:0,
    waveActive:false, spawnQueue:0, spawnTimer:0, waveBreak:1.2,
    player:makePlayer(),
    enemies:[], bolts:[], ebolts:[], pickups:[], particles:[], floats:[],
    shake:0, flash:0, boss:null, tapFx:null,
    best:Number(localStorage.getItem("dianji_kid_best")||0),
  };
  startNextWave();
  if(G.wave===1) addFloat(CFG.W/2,CFG.H/2+88,"已自动奔跑 · 点击战场或方向键转向","#5ef2ff",14);
}
function makePlayer(){
  return {x:CFG.W/2,y:CFG.H/2,r:CFG.player.radius,hp:CFG.player.maxHp,energy:CFG.player.maxEnergy,
    face:0,fireCd:0,dashCd:0,dashT:0,dashDx:0,dashDy:0,invuln:0,walk:0,alive:true,autoMove:true};
}

/* ---------------- 波次 ---------------- */
function startNextWave(){
  G.wave++;
  const w=G.wave;
  if(w%CFG.wave.bossEvery===0){
    G.spawnQueue=0; spawnBoss();
    Sound.boss();
    addFloat(CFG.W/2,120,"⚠ BOSS 来袭 ⚠","#ff5ea8",26);
  }else{
    G.spawnQueue=CFG.wave.baseCount+(w-1)*CFG.wave.countPerWave;
    G.spawnTimer=0.6;
    Sound.wave();
    addFloat(CFG.W/2,120,"第 "+w+" 波","#5ef2ff",24);
  }
  G.waveActive=true;
}
function spawnEnemy(type){
  const side=randi(0,3); let x,y;
  const m=30;
  if(side===0){x=rand(m,CFG.W-m);y=-m;}
  else if(side===1){x=CFG.W+m;y=rand(m,CFG.H-m);}
  else if(side===2){x=rand(m,CFG.W-m);y=CFG.H+m;}
  else{x=-m;y=rand(m,CFG.H-m);}
  const base=CFG.enemy[type];
  const scale=1+(G.wave-1)*0.08;
  G.enemies.push({type,x,y,r:base.r,hp:Math.round(base.hp*scale),maxHp:Math.round(base.hp*scale),
    speed:base.speed*rand(0.9,1.1),score:base.score,touchDmg:base.touchDmg,color:base.color,
    t:rand(0,TAU),hitFlash:0,shootCd:rand(1.2,2.6),wob:rand(0,TAU)});
}
function spawnBoss(){
  const b=CFG.enemy.boss;
  const hp=Math.round(b.hp*(1+(G.wave/5-1)*0.35));
  const e={type:"boss",x:CFG.W/2,y:-60,r:b.r,hp,maxHp:hp,speed:b.speed,score:b.score,
    touchDmg:b.touchDmg,color:b.color,t:0,hitFlash:0,shootCd:2.2,wob:0,entering:true};
  G.enemies.push(e); G.boss=e;
}

/* ---------------- 玩家动作 ---------------- */
function tryDash(){
  if(!G||G.state!=="play")return;
  const p=G.player;
  if(p.dashCd>0||p.dashT>0||!p.alive)return;
  let dx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  let dy=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
  if(dx===0&&dy===0){dx=Math.cos(p.face);dy=Math.sin(p.face);}
  const l=Math.hypot(dx,dy)||1; dx/=l;dy/=l;
  p.dashDx=dx;p.dashDy=dy;p.dashT=CFG.player.dashTime;p.dashCd=CFG.player.dashCd;
  p.invuln=Math.max(p.invuln,CFG.player.dashInvuln);
  Sound.dash();buzz(12);
  for(let i=0;i<10;i++) G.particles.push(mkParticle(p.x,p.y,"#5ef2ff",rand(60,180),rand(.2,.45),3));
}
function fireBolt(){
  const p=G.player;
  if(p.fireCd>0||p.energy<CFG.player.energyCost)return;
  p.fireCd=CFG.player.fireCd; p.energy-=CFG.player.energyCost;
  const a=p.face;
  G.bolts.push({x:p.x+Math.cos(a)*p.r,y:p.y+Math.sin(a)*p.r,
    vx:Math.cos(a)*CFG.player.boltSpeed,vy:Math.sin(a)*CFG.player.boltSpeed,
    life:CFG.player.boltLife,dmg:CFG.player.boltDmg,r:5});
  Sound.shoot();
  for(let i=0;i<3;i++) G.particles.push(mkParticle(p.x+Math.cos(a)*p.r,p.y+Math.sin(a)*p.r,"#ffe14d",rand(40,120),.18,2));
}

/* ---------------- 粒子 / 浮字 ---------------- */
function mkParticle(x,y,color,spd,life,size){
  const a=rand(0,TAU);
  return {x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,life,maxLife:life,color,size};
}
function addFloat(x,y,text,color,size=16){G.floats.push({x,y,text,color,size,life:1.0,maxLife:1.0});}
function burst(x,y,color,n=12,spd=190){
  for(let i=0;i<n;i++)G.particles.push(mkParticle(x,y,color,rand(spd*.3,spd),rand(.25,.6),rand(2,4)));
}

/* ---------------- 更新 ---------------- */
function update(dt){
  G.time+=dt;
  const p=G.player;
  if(G.shake>0)G.shake=Math.max(0,G.shake-dt*22);
  if(G.flash>0)G.flash=Math.max(0,G.flash-dt*3);

  /* 玩家移动：方向键只改朝向，小子自动前进 */
  if(p.alive){
    p.fireCd-=dt;p.dashCd-=dt;p.invuln-=dt;
    let dx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
    let dy=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
    if(dx||dy){const l=Math.hypot(dx,dy);dx/=l;dy/=l;p.face=Math.atan2(dy,dx);p.autoMove=true;}
    if(p.autoMove)p.walk+=dt*10;
    if(p.dashT>0){
      p.dashT-=dt;
      p.x+=p.dashDx*CFG.player.dashSpeed*dt; p.y+=p.dashDy*CFG.player.dashSpeed*dt;
      if(Math.random()<.8)G.particles.push(mkParticle(p.x,p.y,"#5ef2ff",rand(10,50),.25,3));
    }else if(p.autoMove){
      p.x+=Math.cos(p.face)*CFG.player.speed*dt;
      p.y+=Math.sin(p.face)*CFG.player.speed*dt;
    }
    p.x=clamp(p.x,p.r,CFG.W-p.r);p.y=clamp(p.y,p.r,CFG.H-p.r);
    p.energy=Math.min(CFG.player.maxEnergy,p.energy+CFG.player.energyRegen*dt);
    if(keys.Space||keys.KeyJ||touch.fire)fireBolt();
  }
  if(G.tapFx){G.tapFx.life-=dt;if(G.tapFx.life<=0)G.tapFx=null;}

  /* 波次生成 */
  if(G.waveActive){
    if(G.spawnQueue>0){
      G.spawnTimer-=dt;
      if(G.spawnTimer<=0 && G.enemies.length<CFG.wave.maxAlive){
        const roll=Math.random();
        let type="chaser";
        if(G.wave>=2&&roll<.28)type="runner";
        else if(G.wave>=3&&roll<.42)type="tank";
        spawnEnemy(type); G.spawnQueue--; G.spawnTimer=CFG.wave.spawnInterval*rand(.7,1.25);
      }
    }else if(G.enemies.length===0){
      G.waveActive=false; G.waveBreak=1.6;
      addFloat(CFG.W/2,CFG.H/2-30,"波次清空！","#7dff8a",22);
      p.energy=CFG.player.maxEnergy;
    }
  }else{
    G.waveBreak-=dt;
    if(G.waveBreak<=0)startNextWave();
  }

  /* 敌人 */
  for(const e of G.enemies){
    e.t+=dt;e.hitFlash=Math.max(0,e.hitFlash-dt*6);e.wob+=dt*4;
    const ang=Math.atan2(p.y-e.y,p.x-e.x);
    if(e.type==="boss"){
      if(e.entering){e.y+=e.speed*dt;if(e.y>=96){e.entering=false;}}
      else{
        // 缓慢游走 + 保持距离
        const desired=230; const d=Math.hypot(p.x-e.x,p.y-e.y);
        const mv=d>desired?1:(d<desired-40?-0.6:0);
        e.x+=Math.cos(ang)*e.speed*mv*dt+Math.cos(e.wob)*18*dt;
        e.y+=Math.sin(ang)*e.speed*mv*dt+Math.sin(e.wob*1.3)*14*dt;
        e.x=clamp(e.x,e.r,CFG.W-e.r);e.y=clamp(e.y,e.r,CFG.H-e.r);
        e.shootCd-=dt;
        if(e.shootCd<=0){
          e.shootCd=rand(1.6,2.4);
          const n=G.wave>=10?5:3;
          for(let i=0;i<n;i++){
            const a=ang+(i-(n-1)/2)*0.28;
            G.ebolts.push({x:e.x,y:e.y,vx:Math.cos(a)*205,vy:Math.sin(a)*205,life:3,r:6});
          }
          Sound.hit();
        }
      }
    }else{
      const wobble=e.type==="runner"?Math.sin(e.wob)*0.5:0;
      const a=ang+wobble;
      e.x+=Math.cos(a)*e.speed*dt;e.y+=Math.sin(a)*e.speed*dt;
    }
  }

  /* 玩家闪电弹 */
  for(const b of G.bolts){
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
    if(Math.random()<.5)G.particles.push(mkParticle(b.x,b.y,"#ffe14d",rand(10,40),.15,2));
  }
  G.bolts=G.bolts.filter(b=>b.life>0&&b.x>-20&&b.x<CFG.W+20&&b.y>-20&&b.y<CFG.H+20);

  /* 敌方弹 */
  for(const b of G.ebolts){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;}
  G.ebolts=G.ebolts.filter(b=>b.life>0&&b.x>-20&&b.x<CFG.W+20&&b.y>-20&&b.y<CFG.H+20);

  /* 子弹命中敌人 */
  for(const b of G.bolts){
    for(const e of G.enemies){
      if(e.hp<=0)continue;
      if(dist2(b.x,b.y,e.x,e.y)<(e.r+b.r)*(e.r+b.r)){
        e.hp-=b.dmg;e.hitFlash=1;b.life=0;
        Sound.hit();burst(b.x,b.y,"#ffe14d",5,130);
        if(e.hp<=0)killEnemy(e);
        break;
      }
    }
  }
  G.enemies=G.enemies.filter(e=>e.hp>0);

  /* 敌方弹命中玩家 */
  if(p.alive&&p.invuln<=0){
    for(const b of G.ebolts){
      if(dist2(b.x,b.y,p.x,p.y)<(p.r+b.r)*(p.r+b.r)){
        b.life=0;hurtPlayer(1);break;
      }
    }
  }
  G.ebolts=G.ebolts.filter(b=>b.life>0);

  /* 敌人接触玩家 */
  if(p.alive&&p.invuln<=0){
    for(const e of G.enemies){
      if(dist2(e.x,e.y,p.x,p.y)<(e.r+p.r)*(e.r+p.r)){
        hurtPlayer(e.touchDmg);
        // 小怪被撞开一点，避免连续贴脸
        const a=Math.atan2(e.y-p.y,e.x-p.x);
        e.x+=Math.cos(a)*26;e.y+=Math.sin(a)*26;
        break;
      }
    }
  }

  /* 拾取物 */
  for(const k of G.pickups){
    k.t+=dt;k.life-=dt;
    const d=Math.hypot(p.x-k.x,p.y-k.y);
    if(d<CFG.player.pickupRadius+14){
      k.life=0;
      if(k.kind==="energy"){p.energy=Math.min(CFG.player.maxEnergy,p.energy+CFG.pickup.energy);addFloat(k.x,k.y,"+电能","#ffe14d",14);}
      else{p.hp=Math.min(CFG.player.maxHp,p.hp+CFG.pickup.healAmount);addFloat(k.x,k.y,"+生命","#7dff8a",14);}
      Sound.pickup();burst(k.x,k.y,k.kind==="energy"?"#ffe14d":"#7dff8a",10,150);
    }
  }
  G.pickups=G.pickups.filter(k=>k.life>0);

  /* 粒子 / 浮字 */
  for(const q of G.particles){q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.92;q.vy*=.92;q.life-=dt;}
  G.particles=G.particles.filter(q=>q.life>0);
  for(const f of G.floats){f.y-=34*dt;f.life-=dt;}
  G.floats=G.floats.filter(f=>f.life>0);

  /* 死亡判定 */
  if(!p.alive&&G.state==="play"){
    G.state="over";
    Sound.over();
    if(G.score>G.best){G.best=G.score;localStorage.setItem("dianji_kid_best",String(G.best));}
    document.getElementById("finalScore").textContent=G.score;
    document.getElementById("finalWave").textContent=G.wave;
    document.getElementById("finalKills").textContent=G.kills;
    document.getElementById("bestScore").textContent=G.best;
    setTimeout(()=>document.getElementById("ovOver").classList.remove("hidden"),650);
  }
}
function killEnemy(e){
  G.kills++;G.score+=e.score;
  Sound.kill();burst(e.x,e.y,e.color,e.type==="boss"?40:14,e.type==="boss"?320:200);
  addFloat(e.x,e.y-10,"+"+e.score,"#ffe14d",e.type==="boss"?24:14);
  G.shake=Math.max(G.shake,e.type==="boss"?14:4);
  if(e.type==="boss"){G.flash=.8;G.boss=null;
    for(let i=0;i<3;i++)G.pickups.push(makePickup(e.x+rand(-40,40),e.y+rand(-30,30),"energy"));
    G.pickups.push(makePickup(e.x,e.y,"heal"));
  }else{
    const r=Math.random();
    if(r<CFG.pickup.healChance)G.pickups.push(makePickup(e.x,e.y,"heal"));
    else if(r<CFG.pickup.healChance+CFG.pickup.dropChance)G.pickups.push(makePickup(e.x,e.y,"energy"));
  }
}
function makePickup(x,y,kind){return {x,y,kind,t:rand(0,TAU),life:12};}
function hurtPlayer(dmg){
  const p=G.player;
  p.hp-=dmg;p.invuln=CFG.player.invulnTime;G.shake=Math.max(G.shake,9);G.flash=.5;
  Sound.hurt();buzz(25);burst(p.x,p.y,"#ff5470",16,220);
  addFloat(p.x,p.y-22,"-"+dmg,"#ff5470",18);
  if(p.hp<=0){p.hp=0;p.alive=false;burst(p.x,p.y,"#5ef2ff",34,300);}
}

/* ---------------- 渲染 ---------------- */
function draw(){
  ctx.save();
  if(G.shake>0)ctx.translate(rand(-G.shake,G.shake),rand(-G.shake,G.shake));
  // 背景
  ctx.fillStyle="#0b0e1f";ctx.fillRect(-20,-20,CFG.W+40,CFG.H+40);
  drawGrid();
  // 点击/转向反馈
  if(G.tapFx){
    const a=clamp(G.tapFx.life/G.tapFx.maxLife,0,1);
    ctx.strokeStyle="rgba(94,242,255,"+(a*.75)+")";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(G.tapFx.x,G.tapFx.y,6+(1-a)*22,0,TAU);ctx.stroke();
  }
  // 拾取物
  for(const k of G.pickups)drawPickup(k);
  // 敌人
  for(const e of G.enemies)drawEnemy(e);
  // 敌方子弹
  for(const b of G.ebolts)drawEbolt(b);
  // 玩家
  if(G.player.alive)drawPlayer(G.player);
  // 玩家子弹
  for(const b of G.bolts)drawBolt(b);
  // 粒子
  for(const q of G.particles){
    ctx.globalAlpha=clamp(q.life/q.maxLife,0,1);ctx.fillStyle=q.color;
    ctx.fillRect(q.x-q.size/2,q.y-q.size/2,q.size,q.size);
  }
  ctx.globalAlpha=1;
  // 浮字（仅战斗中绘制，避免暂停/结算时与面板标题重叠）
  if(G.state==="play"){
    for(const f of G.floats){
      ctx.globalAlpha=clamp(f.life/f.maxLife,0,1);
      ctx.font="900 "+f.size+"px 'Courier New',monospace";ctx.textAlign="center";
      ctx.fillStyle="#000";ctx.fillText(f.text,f.x+2,f.y+2);
      ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y);
    }
  }
  ctx.globalAlpha=1;
  ctx.restore();
  // 受击红闪
  if(G.flash>0){ctx.fillStyle="rgba(255,60,90,"+(G.flash*.28)+")";ctx.fillRect(0,0,CFG.W,CFG.H);}
  drawHUD();
}
function drawGrid(){
  ctx.strokeStyle="rgba(94,242,255,.055)";ctx.lineWidth=1;
  const g=40;
  ctx.beginPath();
  for(let x=0;x<=CFG.W;x+=g){ctx.moveTo(x,0);ctx.lineTo(x,CFG.H);}
  for(let y=0;y<=CFG.H;y+=g){ctx.moveTo(0,y);ctx.lineTo(CFG.W,y);}
  ctx.stroke();
  // 边界霓虹框
  ctx.strokeStyle="rgba(94,242,255,.25)";ctx.lineWidth=3;ctx.strokeRect(3,3,CFG.W-6,CFG.H-6);
}
function drawPlayer(p){
  const blink=p.invuln>0&&Math.floor(G.time*18)%2===0;
  ctx.save();ctx.translate(p.x,p.y);
  if(blink)ctx.globalAlpha=.45;
  // 自动奔跑指示：朝向前方的双箭头
  if(p.autoMove){
    ctx.save();ctx.rotate(p.face);
    ctx.strokeStyle="rgba(94,242,255,.6)";ctx.lineWidth=2;ctx.lineCap="round";
    for(let i=0;i<2;i++){const d=p.r+7+i*6;
      ctx.beginPath();ctx.moveTo(d,-5);ctx.lineTo(d+5,0);ctx.lineTo(d,5);ctx.stroke();}
    ctx.restore();
  }else{
    ctx.strokeStyle="rgba(255,225,77,"+(.35+.3*Math.sin(G.time*4)).toFixed(2)+")";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,p.r+5,0,TAU);ctx.stroke();
    ctx.font="900 12px 'Courier New',monospace";ctx.textAlign="center";
    ctx.fillStyle="rgba(255,225,77,.92)";ctx.fillText("点击 / 方向键 开跑",0,-p.r-16);
  }
  // 冲刺残影圈
  if(p.dashT>0){ctx.strokeStyle="rgba(94,242,255,.6)";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,p.r+6,0,TAU);ctx.stroke();}
  // 影子
  ctx.fillStyle="rgba(0,0,0,.35)";ctx.beginPath();ctx.ellipse(0,p.r-2,p.r*.95,p.r*.35,0,0,TAU);ctx.fill();
  // 身体：萌萌大圆圈
  const bob=Math.sin(p.walk)*1.6;
  ctx.translate(0,bob);
  ctx.fillStyle="#ffd84d";ctx.strokeStyle="#7a4b00";ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(0,0,p.r,0,TAU);ctx.fill();ctx.stroke();
  // 肚皮
  ctx.fillStyle="#fff3b0";ctx.beginPath();ctx.arc(0,5,p.r*.55,0,TAU);ctx.fill();
  // 头顶闪电天线
  ctx.fillStyle="#5ef2ff";ctx.strokeStyle="#0b3a44";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(-3,-p.r-2);ctx.lineTo(3,-p.r-2);ctx.lineTo(0,-p.r-11);ctx.closePath();ctx.fill();ctx.stroke();
  // 眼睛（朝向）
  const ex=Math.cos(p.face)*3, ey=Math.sin(p.face)*2;
  ctx.fillStyle="#241a00";
  ctx.beginPath();ctx.arc(-6+ex,-3+ey,3.1,0,TAU);ctx.arc(6+ex,-3+ey,3.1,0,TAU);ctx.fill();
  ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(-5+ex,-4+ey,1.1,0,TAU);ctx.arc(7+ex,-4+ey,1.1,0,TAU);ctx.fill();
  // 腮红
  ctx.fillStyle="rgba(255,94,120,.55)";ctx.beginPath();ctx.arc(-10,3,2.6,0,TAU);ctx.arc(10,3,2.6,0,TAU);ctx.fill();
  // 小嘴
  ctx.strokeStyle="#7a4b00";ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,3,3,0.15*Math.PI,0.85*Math.PI);ctx.stroke();
  // 手里的电球
  const hx=Math.cos(p.face)*(p.r+4),hy=Math.sin(p.face)*(p.r+4);
  ctx.fillStyle="#ffe14d";ctx.shadowColor="#ffe14d";ctx.shadowBlur=10;
  ctx.beginPath();ctx.arc(hx,hy,4.5+Math.sin(G.time*14)*1.2,0,TAU);ctx.fill();
  ctx.shadowBlur=0;
  ctx.restore();
}
function drawEnemy(e){
  ctx.save();ctx.translate(e.x,e.y);
  // 影子
  ctx.fillStyle="rgba(0,0,0,.35)";ctx.beginPath();ctx.ellipse(0,e.r-2,e.r*.95,e.r*.32,0,0,TAU);ctx.fill();
  const flash=e.hitFlash>0;
  const col=flash?"#ffffff":e.color;
  if(e.type==="boss"){
    // Boss 机械大圆
    ctx.fillStyle=col;ctx.strokeStyle="#5a0d2c";ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,e.r,0,TAU);ctx.fill();ctx.stroke();
    ctx.fillStyle="#2a0a18";ctx.beginPath();ctx.arc(0,0,e.r*.62,0,TAU);ctx.fill();
    // 独眼
    const ea=Math.atan2(G.player.y-e.y,G.player.x-e.x);
    ctx.fillStyle="#ff5470";ctx.shadowColor="#ff5470";ctx.shadowBlur=14;
    ctx.beginPath();ctx.arc(Math.cos(ea)*6,Math.sin(ea)*6,e.r*.26,0,TAU);ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(Math.cos(ea)*6+2,Math.sin(ea)*6-2,4,0,TAU);ctx.fill();
    // 尖刺
    ctx.fillStyle=col;
    for(let i=0;i<8;i++){const a=i/8*TAU+e.t*.6;ctx.beginPath();
      ctx.moveTo(Math.cos(a-.12)*e.r,Math.sin(a-.12)*e.r);
      ctx.lineTo(Math.cos(a)* (e.r+10),Math.sin(a)*(e.r+10));
      ctx.lineTo(Math.cos(a+.12)*e.r,Math.sin(a+.12)*e.r);ctx.closePath();ctx.fill();}
  }else if(e.type==="tank"){
    ctx.fillStyle=col;ctx.strokeStyle="#2b3242";ctx.lineWidth=3;
    roundRect(-e.r,-e.r,e.r*2,e.r*2,7);ctx.fill();ctx.stroke();
    ctx.fillStyle="#2b3242";ctx.fillRect(-e.r*.5,-4,e.r,8);
    ctx.fillStyle="#ff5470";ctx.fillRect(-e.r*.32,-2,e.r*.64,4);
  }else{
    // 萌萌小怪：圆身 + 小角
    ctx.fillStyle=col;ctx.strokeStyle="rgba(0,0,0,.4)";ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(0,0,e.r,0,TAU);ctx.fill();ctx.stroke();
    ctx.fillStyle=col;
    ctx.beginPath();ctx.moveTo(-e.r*.6,-e.r*.7);ctx.lineTo(-e.r*.35,-e.r*1.25);ctx.lineTo(-e.r*.15,-e.r*.75);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(e.r*.6,-e.r*.7);ctx.lineTo(e.r*.35,-e.r*1.25);ctx.lineTo(e.r*.15,-e.r*.75);ctx.closePath();ctx.fill();
    // 眼睛
    ctx.fillStyle="#1a0b2e";
    ctx.beginPath();ctx.arc(-e.r*.32,-e.r*.12,e.r*.18,0,TAU);ctx.arc(e.r*.32,-e.r*.12,e.r*.18,0,TAU);ctx.fill();
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(-e.r*.27,-e.r*.17,e.r*.06,0,TAU);ctx.arc(e.r*.37,-e.r*.17,e.r*.06,0,TAU);ctx.fill();
    // 嘴
    ctx.strokeStyle="#1a0b2e";ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(0,e.r*.28,e.r*.28,0.1*Math.PI,0.9*Math.PI);ctx.stroke();
  }
  ctx.restore();
  // 血条（非 boss 小条，boss 走顶部大条）
  if(e.type!=="boss"&&e.hp<e.maxHp){
    const w=e.r*2;
    ctx.fillStyle="rgba(0,0,0,.55)";ctx.fillRect(e.x-w/2,e.y-e.r-9,w,4);
    ctx.fillStyle="#7dff8a";ctx.fillRect(e.x-w/2,e.y-e.r-9,w*clamp(e.hp/e.maxHp,0,1),4);
  }
}
function drawBolt(b){
  ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.vy,b.vx));
  ctx.shadowColor="#ffe14d";ctx.shadowBlur=12;
  ctx.fillStyle="#fff7c2";
  ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-4,-4);ctx.lineTo(-1,0);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();
  ctx.fillStyle="#ffe14d";ctx.fillRect(-8,-1.5,8,3);
  ctx.restore();
}
function drawEbolt(b){
  ctx.save();ctx.translate(b.x,b.y);
  ctx.shadowColor="#ff5ea8";ctx.shadowBlur=10;ctx.fillStyle="#ff8fc4";
  ctx.beginPath();ctx.arc(0,0,b.r,0,TAU);ctx.fill();
  ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(-1,-1,b.r*.4,0,TAU);ctx.fill();
  ctx.restore();
}
function drawPickup(k){
  const bob=Math.sin(k.t*5)*3;
  ctx.save();ctx.translate(k.x,k.y+bob);
  const blink=k.life<3&&Math.floor(k.life*8)%2===0;
  if(blink)ctx.globalAlpha=.4;
  if(k.kind==="energy"){
    ctx.shadowColor="#ffe14d";ctx.shadowBlur=14;
    ctx.fillStyle="#ffe14d";ctx.strokeStyle="#7a4b00";ctx.lineWidth=2;
    roundRect(-9,-12,18,24,4);ctx.fill();ctx.stroke();
    ctx.fillStyle="#7a4b00";ctx.fillRect(-3,-15,6,4);
    ctx.fillStyle="#fff7c2";ctx.beginPath();
    ctx.moveTo(2,-8);ctx.lineTo(-4,2);ctx.lineTo(0,2);ctx.lineTo(-2,9);ctx.lineTo(5,-2);ctx.lineTo(1,-2);ctx.closePath();ctx.fill();
  }else{
    ctx.shadowColor="#7dff8a";ctx.shadowBlur=14;
    ctx.fillStyle="#7dff8a";ctx.strokeStyle="#14532d";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,11,0,TAU);ctx.fill();ctx.stroke();
    ctx.fillStyle="#0b3a18";ctx.fillRect(-2,-7,4,14);ctx.fillRect(-7,-2,14,4);
  }
  ctx.restore();
}
function roundRect(x,y,w,h,r){
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function hudText(txt,x,y,color,size,align="left"){
  ctx.font="900 "+size+"px 'Courier New',monospace";ctx.textAlign=align;
  ctx.lineWidth=3.5;ctx.strokeStyle="rgba(0,0,0,.75)";ctx.lineJoin="round";
  ctx.strokeText(txt,x,y);ctx.fillStyle=color;ctx.fillText(txt,x,y);
}
function drawHUD(){
  if(G.state==="start")return; // 开始界面不显示战斗 HUD
  const p=G.player;
  // 顶部 HUD 渐变衬底，避免实体/掉落物与文字重叠
  const hg=ctx.createLinearGradient(0,0,0,68);
  hg.addColorStop(0,"rgba(5,8,20,.72)");hg.addColorStop(1,"rgba(5,8,20,0)");
  ctx.fillStyle=hg;ctx.fillRect(0,0,CFG.W,68);
  // 左上：生命
  hudText("生命",18,26,"#ff5470",15);
  for(let i=0;i<CFG.player.maxHp;i++){
    drawHeart(64+i*24,20,i<p.hp);
  }
  // 能量条
  ctx.fillStyle="#000";ctx.fillRect(18,36,180,12);
  ctx.fillStyle="#ffe14d";ctx.fillRect(19,37,178*clamp(p.energy/CFG.player.maxEnergy,0,1),10);
  ctx.strokeStyle="rgba(255,225,77,.6)";ctx.lineWidth=1.5;ctx.strokeRect(18,36,180,12);
  hudText("电能 "+Math.floor(p.energy),24,46,"#fff3b0",11);
  // 冲刺冷却
  const cd=clamp(1-p.dashCd/CFG.player.dashCd,0,1);
  ctx.fillStyle="#000";ctx.fillRect(206,36,70,12);
  ctx.fillStyle=cd>=1?"#ff5ea8":"#7a3355";ctx.fillRect(207,37,68*cd,10);
  ctx.strokeStyle="rgba(255,94,168,.6)";ctx.strokeRect(206,36,70,12);
  hudText(cd>=1?"冲刺就绪":"冲刺",212,46,"#ffd0e4",11);
  // 右上：分数 / 波次
  hudText("SCORE "+G.score,CFG.W-18,28,"#ffe14d",20,"right");
  hudText("第 "+G.wave+" 波 · 击败 "+G.kills,CFG.W-18,48,"#5ef2ff",14,"right");
  // Boss 血条（仅战斗中显示，结算界面隐藏）
  if(G.state==="play"&&G.boss&&G.boss.hp>0){
    const bw=420,bx=(CFG.W-bw)/2,by=CFG.H-26;
    ctx.fillStyle="rgba(0,0,0,.6)";ctx.fillRect(bx-2,by-2,bw+4,14);
    ctx.fillStyle="#ff5ea8";ctx.fillRect(bx,by,bw*clamp(G.boss.hp/G.boss.maxHp,0,1),10);
    ctx.strokeStyle="#ff9ecb";ctx.lineWidth=1.5;ctx.strokeRect(bx-2,by-2,bw+4,14);
    hudText("机械 Boss",CFG.W/2,by-6,"#ff9ecb",12,"center");
  }
}
function drawHeart(x,y,filled){
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle=filled?"#ff5470":"rgba(255,84,112,.22)";
  ctx.beginPath();
  ctx.moveTo(0,4);
  ctx.bezierCurveTo(-9,-4,-6,-10,0,-5);
  ctx.bezierCurveTo(6,-10,9,-4,0,4);
  ctx.fill();
  ctx.restore();
}

/* ---------------- 主循环（固定步长，防切标签巨量补帧） ---------------- */
let last=performance.now(),acc=0;const STEP=1/60;
function loop(now){
  requestAnimationFrame(loop);
  let dt=(now-last)/1000;last=now;
  if(dt>0.25)dt=0.25;
  if(G&&G.state==="play"){
    acc+=dt;
    while(acc>=STEP){update(STEP);acc-=STEP;}
  }
  if(G)draw();
}
requestAnimationFrame(loop);

/* ---------------- UI 控制 ---------------- */
function startGame(){
  Sound.unlock();
  document.getElementById("ovStart").classList.add("hidden");
  document.getElementById("ovOver").classList.add("hidden");
  document.getElementById("ovPause").classList.add("hidden");
  newGame();
}
function togglePause(){
  if(!G)return;
  if(G.state==="play"){G.state="pause";document.getElementById("ovPause").classList.remove("hidden");}
  else if(G.state==="pause"){G.state="play";document.getElementById("ovPause").classList.add("hidden");last=performance.now();}
}
function updateMuteBtn(){
  const b=document.getElementById("btnMute");
  const m=Sound.isMuted();
  b.textContent=m?"🔇":"🔊";
  b.classList.toggle("off",m);
  b.title=(m?"开启":"关闭")+"音效 (M)";
}

function makeIdleState(){
  return {state:"start",time:0,score:0,kills:0,wave:0,waveActive:false,spawnQueue:0,spawnTimer:0,waveBreak:99,
    player:makePlayer(),enemies:[],bolts:[],ebolts:[],pickups:[],particles:[],floats:[],shake:0,flash:0,boss:null,
    best:Number(localStorage.getItem("dianji_kid_best")||0)};
}
function updateBestLabel(){
  const el=document.getElementById("startBest");
  el.textContent=G.best>0?("历史最高分："+G.best):"";
}
function showStart(){
  G=makeIdleState();
  document.getElementById("ovOver").classList.add("hidden");
  document.getElementById("ovPause").classList.add("hidden");
  document.getElementById("ovStart").classList.remove("hidden");
  updateBestLabel();
  last=performance.now();
}

document.getElementById("btnStart").addEventListener("click",startGame);
document.getElementById("btnRestart2").addEventListener("click",startGame);
document.getElementById("btnRestart1").addEventListener("click",startGame);
document.getElementById("btnResume").addEventListener("click",togglePause);
document.getElementById("btnHome").addEventListener("click",showStart);
document.getElementById("btnPause").addEventListener("click",togglePause);
document.getElementById("btnMute").addEventListener("click",()=>{Sound.toggleMute();updateMuteBtn();});
document.addEventListener("pointerdown",()=>Sound.unlock(),{once:true});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&G&&G.state==="play")togglePause();});

/* ---------------- 移动端：横屏提示 / 全屏 ---------------- */
const rotateEl=document.getElementById("rotate");
let rotateSkipped=false,pausedByRotate=false;
function checkOrientation(){
  const portrait=window.innerHeight>window.innerWidth;
  const coarse=matchMedia("(pointer:coarse)").matches;
  const need=portrait&&coarse&&!rotateSkipped;
  rotateEl.classList.toggle("hidden",!need);
  if(need&&G&&G.state==="play"&&!pausedByRotate){pausedByRotate=true;togglePause();}
  else if(!need&&pausedByRotate){pausedByRotate=false;if(G&&G.state==="pause")togglePause();}
}
document.getElementById("btnRotateSkip").addEventListener("click",()=>{
  rotateSkipped=true;rotateEl.classList.add("hidden");
  if(pausedByRotate){pausedByRotate=false;if(G&&G.state==="pause")togglePause();}
});
window.addEventListener("resize",checkOrientation);
window.addEventListener("orientationchange",checkOrientation);

const fsBtn=document.getElementById("btnFullscreen");
if(!document.documentElement.requestFullscreen)fsBtn.classList.add("hidden");
fsBtn.addEventListener("click",async()=>{
  try{
    if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  }catch(e){}
});
document.addEventListener("fullscreenchange",()=>{
  fsBtn.textContent=document.fullscreenElement?"🗗":"⛶";
  fsBtn.title=document.fullscreenElement?"退出全屏":"全屏";
});

// 首次进入先画一帧背景（state=start 时不推进游戏逻辑）
G=makeIdleState();
updateBestLabel();
updateMuteBtn();
checkOrientation();
