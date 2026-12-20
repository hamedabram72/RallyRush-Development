'use strict';
const assert=require('node:assert/strict'), P=require('../app/src/main/assets/resources/physics65.js');
const dt=1/120;
const flat=(rough=1)=>({rough,half:8,edge:(x,z)=>Math.abs(x),height:()=>0});
const fresh=(v=0,x=0)=>{let p=P.create(x,0,0,0);p.u=v;return p;};
const run=(p,env,keys,seconds)=>{for(let i=0;i<Math.round(seconds/dt);i++)P.step(p,keys,env,dt);return p;};
const finite=p=>[p.x,p.z,p.u,p.w,p.yaw,p.heading,p.rpm,p.y,p.pitch,p.roll,...p.wheels.flatMap(w=>[w.spin,w.omega,w.longSlip,w.fx,w.fy,w.h,w.slip,w.lock])].every(Number.isFinite);
let out={};
for(let rough of [1,0]){
 const env=flat(rough), key=rough?'gravel':'tarmac';
 let p=fresh(), t100=null;
 for(let i=0;i<120*60;i++){P.step(p,{gas:true},env,dt);if(t100===null&&p.u*3.6>=100)t100=(i+1)*dt;assert(finite(p));}
 assert(t100!==null&&t100>2.5&&t100<8);assert(p.gear>=5);
 const top=p.u*3.6;
 p=fresh(100/3.6);let i=0;while(p.u>.1&&i<1000){P.step(p,{brake:true},env,dt);i++;}
 assert(p.z>15&&p.z<65);assert(p.u<.15);
 const stop={sec:i*dt,meters:p.z};
 const normal=run(fresh(100/3.6),env,{left:true},1);
 const hb=run(fresh(100/3.6),env,{left:true,handbrake:true},1);
 const right=run(fresh(100/3.6),env,{right:true},1);
 assert(normal.heading>0&&right.heading<0);
 assert(hb.wheels[2].lock===1&&hb.wheels[0].lock===0);
 assert(Math.abs(hb.w)>Math.abs(normal.w));
 assert(Math.abs(normal.wheels[0].spin-normal.wheels[1].spin)>.01);
 out[key]={t100,top,stop,steer:normal.heading,handbrakeYaw:hb.heading,normalSide:normal.w,hbSide:hb.w};
}
const env=flat();
let p=run(fresh(),env,{gas:true,handbrake:true},4);assert(Math.abs(p.u)<.1);out.handbrakeLaunch=p.u;
p=run(fresh(),env,{brake:true},1.5);assert(p.reverse&&p.u<-.5);out.reverseSpeed=p.u;
run(p,env,{gas:true},3);assert(!p.reverse&&p.u>0);
p=run(fresh(),env,{boost:true,brake:true},1);assert(!p.boostUsed);
run(p,env,{},.1);run(p,env,{boost:true},2);assert(p.boostUsed&&p.boostTime>3.9);
let remaining=p.boostTime;run(p,env,{brake:true},1);assert.equal(p.boostTime,remaining);
run(p,env,{},5);assert(p.boostTime===0);run(p,env,{boost:true},1);assert(p.boostTime===0);
let on=run(fresh(30),env,{gas:true},1),off=run(fresh(30,12),env,{gas:true},1);
assert(off.u<on.u&&off.u>20);out.offroad={on:on.u,off:off.u};
p=fresh(12,13);p.w=12;let before=Math.hypot(p.u,p.w);assert(P.contact(p,14,0,1));assert(Math.hypot(p.u,p.w)<before);out.sideCollision={before,after:Math.hypot(p.u,p.w)};
p=fresh(100/3.6);p.abs=false;run(p,env,{brake:true},.15);assert(p.brakeSlip>0);
let abs=run(fresh(100/3.6),env,{brake:true},.15);assert(abs.absActive&&abs.brakeSlip===0);
out.abs={off:p.brakeSlip,on:abs.brakeSlip};
// Stage 3: confirm persistent angular state, tire reaction, independent slip and
// gear redline with torque—not a visual wheel speed copied from body velocity.
const r=P.constants.radius,I=P.constants.wheelInertia;
p=fresh();p.wheels[0].omega=20;p.wheels[0].omegaReady=true;
P.step(p,{},env,dt);
assert(p.wheels[0].omega>0&&p.wheels[0].omega<20);
assert(p.wheels[0].fx>0&&p.wheels[0].longSlip>0);
assert(Math.abs(I*(20-p.wheels[0].omega)-r*p.wheels[0].fx*dt)<1e-8,'wheel torque balance');
assert(p.wheels.slice(1).every(w=>w.omega===0),'independent wheel states');
out.wheelReaction={before:20,after:p.wheels[0].omega,force:p.wheels[0].fx};
P.reset(p,0,0,0,0);assert(p.wheels.every(w=>w.omega===0&&w.longSlip===0&&!w.omegaReady));
run(p,env,{},1);assert(p.wheels.every(w=>w.omega===0)&&p.u===0);
p=fresh(20);run(p,env,{left:true},.6);
assert(Math.abs(p.wheels[0].omega-p.wheels[1].omega)>.1,'inner/outer wheel angular speeds');
out.cornerOmega=p.wheels.map(w=>w.omega);
p=fresh(20);run(p,env,{handbrake:true},.7);
assert(p.wheels[2].omega===0&&p.wheels[3].omega===0&&p.wheels[0].omega>0);
const locked=p.wheels[2].longSlip;
run(p,env,{},.6);
assert(p.wheels[2].omega>0&&Math.abs(p.wheels[2].longSlip)<.2,'wheel recovers after handbrake');
out.handbrakeRelease={lockedSlip:locked,recoveredSlip:p.wheels[2].longSlip};
let redline=0,splitDelta=0;
for(const x of [0,8,15]){
 p=fresh(0,x);
 for(let i=0;i<1200;i++){
  P.step(p,{gas:true},env,dt);assert(finite(p));
  for(const w of p.wheels)redline=Math.max(redline,Math.abs(w.omega)*P.constants.ratios[p.gear-1]*P.constants.finalDrive*9.5493);
  if(x===8)splitDelta=Math.max(splitDelta,Math.abs(p.wheels[0].omega-p.wheels[1].omega));
 }
}
assert(redline<=7400.001,'driven overspin must respect geared redline');
assert(splitDelta>1,'split grip wheel speeds differ');
out.angular={maxDrivenRPM:redline,splitGripDelta:splitDelta};
let rng=42,rand=()=>((rng=Math.imul(rng,1664525)+1013904223|0)>>>0)/4294967296;
let start=performance.now(),steps=0;
for(let stage=0;stage<4;stage++){
 let t={rough:stage===2?0:1,half:8,edge:(x,z)=>Math.abs(x-20*Math.sin(z*.023)),height:(x,z)=>1.4*Math.sin(z*.03)+.3*Math.cos(x*.15)};
 p=fresh();let keys={};
 for(let i=0;i<14400;i++){if(i%45===0)keys={gas:rand()<.77,brake:rand()<.14,left:rand()<.25,right:rand()<.25,handbrake:rand()<.10,boost:rand()<.02};
 P.step(p,keys,t,dt);assert(finite(p));for(let w of p.wheels){assert(Math.hypot(w.fx,w.fy)<=w.limit+1e-6,'friction circle');assert(Math.abs(w.longSlip)<=2&&w.lock>=0&&w.lock<=1);assert(Math.abs(w.omega)<400,'bounded wheel speed');}steps++;}
}
out.stress={steps,elapsedMs:Math.round(performance.now()-start)};
console.log(JSON.stringify(out,null,2));
