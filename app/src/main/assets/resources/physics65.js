/* RallyRush 6.6 (stage 3): deterministic, allocation-free per-step four-contact arcade rally dynamics.
 * SI units. Fixed static axle loads (no dynamic weight transfer). Tire forces are
 * a bounded quasi-static approximation, not a full deformable tire simulator.
 */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const exp=(dt,k)=>1-Math.exp(-dt*k);
const mass=1260, g=9.81, radius=.37, wheelbase=2.6, inertia=1950, top=215/3.6;
// Effective rotational inertia per wheel (kg m^2), adjustable for game balance.
const wheelInertia=1.35, slipAtLimit=.10, slipFloor=2.2;
const ratios=[3.35,2.19,1.57,1.19,.95,.78], finalDrive=4.25;
const names=['wheel_FL','wheel_FR','wheel_RL','wheel_RR'];
const offsets=[[-.92,1.30],[.92,1.30],[-.92,-1.30],[.92,-1.30]];
function create(x=0,z=0,heading=0,ground=0){
 return {x,z,heading,u:0,w:0,yaw:0,steering:0,steerAngle:0,gear:1,rpm:1050,shift:0,reverseHold:0,reverse:false,
  boostTime:0,boostUsed:false,boostLatch:false,boostActive:false,abs:true,absActive:false,surface:0,slip:0,brakeSlip:0,
  y:ground,yVel:0,pitch:0,roll:0,ax:0,ay:0,
  wheels:offsets.map((p,i)=>({name:names[i],a:p[0],b:p[1],spin:0,omega:0,omegaReady:false,longSlip:0,steer:0,h:ground,h0:ground,contact:1,mu:1,off:0,limit:0,fx:0,fy:0,slip:0,lock:0,lateral:0,long:0,px:0,pz:0,cs:1,ss:0}))};
}
function reset(p,x,z,heading,ground,keepBoost=false){
 const used=p.boostUsed,time=p.boostTime,abs=p.abs;
 Object.assign(p,create(x,z,heading,ground));p.abs=abs;
 if(keepBoost){p.boostUsed=used;p.boostTime=time;}
 return p;
}
function torque(rpm){
 // 380 hp at ~6500 RPM, broad turbo torque plateau.
 if(rpm<2500)return mix(300,475,clamp((rpm-1000)/1500,0,1));
 if(rpm<4800)return mix(475,470,(rpm-2500)/2300);
 if(rpm<6500)return mix(470,416,(rpm-4800)/1700);
 return mix(416,305,clamp((rpm-6500)/900,0,1));
}
// Implicit wheel/tire coupling: solve F = clamp(k*(r*omegaNext - v), -cap, cap)
// together with I*(omegaNext-omegaOld)/dt = driveTorque - brakeTorque - r*F.
// This keeps the stiff low-speed tire stable at 120 Hz without substeps or allocations.
function wheelForce(free,v,k,cap,tireStep){
 return clamp(k*(radius*free-v)/(1+k*radius*tireStep),-cap,cap);
}
function advanceWheel(w,driveForce,brakeForce,cap,omegaLimit,dt){
 if(!w.omegaReady){w.omega=w.long/radius;w.omegaReady=true;}
 const tireStep=radius*dt/wheelInertia;
 const k=cap/(slipAtLimit*Math.max(slipFloor,Math.abs(w.long)));
 // Limit drive torque at the geared engine redline. The wheels are not forcibly
 // clamped: a freely rolling wheel may exceed that limit, and tire forces slow
 // existing overspin naturally. This is not a new differential/gearbox model.
 if(driveForce!==0){
  const dir=Math.sign(driveForce);
  const reaction=clamp(k*(radius*omegaLimit-dir*w.long),-cap,cap);
  const maxDrive=Math.max(0,reaction+(omegaLimit-dir*w.omega)/tireStep);
  driveForce=dir*Math.min(Math.abs(driveForce),maxDrive);
 }
 const free=w.omega+driveForce*tireStep;
 // First solve without brakes to establish the rotation direction after tire reaction.
 let force=wheelForce(free,w.long,k,cap,tireStep);
 let next=free-force*tireStep;
 if(brakeForce>0){
  const sign=Math.sign(next);
  const braked=free-sign*brakeForce*tireStep;
  force=wheelForce(braked,w.long,k,cap,tireStep);
  const candidate=braked-force*tireStep;
  // Static brake reaction: hold zero angular velocity rather than overshoot/reverse.
  if(sign*candidate<=0){next=0;force=clamp(-k*w.long,-cap,cap);}
  else next=candidate;
 }
 w.omega=next;
 const rim=radius*next;
 w.longSlip=clamp((rim-w.long)/Math.max(slipFloor,Math.abs(rim),Math.abs(w.long)),-2,2);
 return force;
}
function step(p,input,env,dt){
 const hb=!!input.handbrake,brake=!!input.brake,gas=!!input.gas;
 const speed=Math.abs(p.u), s=Math.sin(p.heading),c=Math.cos(p.heading);
 if(input.boost&&!p.boostLatch&&!p.boostUsed&&!brake&&!hb&&!p.reverse){p.boostTime=6;p.boostUsed=true;}
 p.boostLatch=!!input.boost;
 p.boostActive=p.boostTime>0&&!brake&&!hb&&!p.reverse;
 if(p.boostActive)p.boostTime=Math.max(0,p.boostTime-dt);
 // Brake held at rest for .45 s selects automatic reverse, gas cancels it.
 if(gas||hb||!brake){p.reverseHold=0;p.reverse=false;}
 else if(speed<.35&&Math.abs(p.w)<.45&&!p.reverse){p.reverseHold+=dt;if(p.reverseHold>=.45)p.reverse=true;}
 else if(!p.reverse)p.reverseHold=0;
 const reverse=p.reverse&&brake&&!gas&&!hb, service=(brake&&!reverse)||(gas&&p.u<-.4);
 const throttle=(gas||p.boostActive)&&!service&&!hb;
 const steer=(input.left?1:0)-(input.right?1:0);
 // Stage 1: speed-sensitive digital steering, separate return and reversal rates.
 const groundSpeed=Math.hypot(p.u,p.w);
 const blend=clamp(groundSpeed/45,0,1);
 const reversing=steer!==0&&steer*p.steering<0;
 const rate=steer===0?18:reversing?22:mix(14,17,blend);
 p.steering+=(steer-p.steering)*exp(dt,rate);
 const speedAngle=.53/(1+(groundSpeed/30)**1.48);
 const steeringGrip=(env.rough?.91:1.12)*(1-.28*p.surface);
 // Allow transient tire slip above the ideal bicycle-model curvature.
 const gripAngle=Math.atan(steeringGrip*g*wheelbase/(groundSpeed*groundSpeed+14))*(hb?2.20:mix(1.48,2.05,clamp((groundSpeed-12)/35,0,1)));
 p.steerAngle=p.steering*Math.min(speedAngle,gripAngle);
 let hSum=0, offSum=0,frontLimit=0,rearLimit=0;
 for(let i=0;i<4;i++){
  const q=p.wheels[i],a=q.a,b=q.b;
  q.px=p.x+c*a+s*b;q.pz=p.z-s*a+c*b;
  const edge=env.edge(q.px,q.pz),t=clamp((edge-env.half+.30)/2.6,0,1);
  q.off=t*t*(3-2*t);offSum+=q.off;
  q.h=env.height(q.px,q.pz);hSum+=q.h;
  // Damp grip on sharp terrain changes; no dynamic weight-transfer model.
  const dh=clamp(Math.abs(q.h-q.h0)/Math.max(dt,.001),0,12);q.h0=q.h;
  const target=clamp(1-.032*dh,.68,1);
  q.contact+=(target-q.contact)*exp(dt,14);
  const shoulder=clamp((edge-env.half-1.2)/5,0,1);
  // Distinct road, loose shoulder and grass, smoothly blended per contact.
  q.mu=mix(env.rough?.91:1.12,mix(.78,.60,shoulder),q.off);
  q.limit=q.mu*mass*g*.25*q.contact;
  if(i<2)frontLimit+=q.limit;else rearLimit+=q.limit;
  // Ackermann steering: inner front wheel steers more tightly.
  let delta=0;
  if(i<2&&Math.abs(p.steerAngle)>1e-5){
   const R=wheelbase/Math.tan(Math.abs(p.steerAngle));
   delta=Math.sign(p.steerAngle)*Math.atan(wheelbase/Math.max(.4,R-Math.sign(p.steerAngle)*a));
  }
  q.steer=delta;q.cs=Math.cos(delta);q.ss=Math.sin(delta);
  const vx=p.w+p.yaw*b,vz=p.u-p.yaw*a;
  q.long=vz*q.cs+vx*q.ss;q.lateral=vx*q.cs-vz*q.ss;
 }
 p.surface+=(offSum*.25-p.surface)*exp(dt,5);
 const avgGround=hSum*.25;
 // Suspension heave, pitch and roll follow contact heights, not acceleration/load transfer.
 p.yVel+=((avgGround-p.y)*94-p.yVel*17)*dt;p.y+=p.yVel*dt;
 const q=p.wheels;
 p.pitch+=(Math.atan2((q[0].h+q[1].h-q[2].h-q[3].h)*.5,wheelbase)-p.pitch)*exp(dt,12);
 p.roll+=(Math.atan2((q[1].h+q[3].h-q[0].h-q[2].h)*.5,1.84)-p.roll)*exp(dt,12);
 // Engine speed and wheel torque depend on gear, final drive and tire radius.
 p.shift=Math.max(0,p.shift-dt);
 const shaftScale=speed/radius*9.5493*finalDrive;
 if(!p.shift&&!reverse){if((shaftScale*ratios[p.gear-1])>7100&&p.gear<6){p.gear++;p.shift=.16;}
  else if((shaftScale*ratios[p.gear-1])<3050&&p.gear>1){p.gear--;p.shift=.16;}}
 const engineRPM=clamp(Math.max(throttle?2200:1050,(shaftScale*ratios[p.gear-1])),1050,7400);
 p.rpm+=(engineRPM-p.rpm)*exp(dt,12);
 const rpmFade=1-clamp(((shaftScale*ratios[p.gear-1])-7150)/500,0,1);
 const speedLimit=top*(p.boostActive?1.1:1);
 const boost=p.boostActive?1.30:1;
 let drive=throttle?torque(engineRPM)*ratios[p.gear-1]*finalDrive*.84/radius*boost*rpmFade:0;
 drive*= (p.shift>0?.27:1)*clamp((speedLimit-speed)/2.3,0,1);
 if(reverse)drive=-mass*2.8*clamp((5.5-speed)/1.1,0,1);
 // Center differential 45:55, limited-slip bias toward the axle/wheel with grip.
 const frontShare=clamp(.45+.30*(frontLimit/Math.max(1,frontLimit+rearLimit)-.5),.32,.58);
 const omegaLimit=reverse?6.2/radius:7400/(ratios[p.gear-1]*finalDrive*9.5493);
 let fx=0,fz=0,moment=0,slipSum=0,brakeSum=0;
 p.absActive=false;
 for(let i=0;i<4;i++){
  const w=q[i],front=i<2,axle=front?frontLimit:rearLimit;
  const share=(front?frontShare:1-frontShare)*mix(.5,w.limit/Math.max(1,axle),.58);
  const locked=hb&&!front&&speed>1.4;
  const cap=w.limit*(locked?.78:1);
  const angle=Math.atan2(w.lateral,Math.abs(w.long)+2.2);
  // Combined friction circle: longitudinal and lateral forces cannot each consume all grip.
  const slide=service&&!p.abs&&!locked?w.lock:0;
  const latCap=cap*(locked?.32:1)*(1-.38*slide);
  // Stage 2: lightweight Pacejka-inspired lateral curve, with progressive post-peak slip.
  // Stage 3 couples the remaining longitudinal budget to independent wheel inertia.
  const B=env.rough?4.8:6.4, C=1.45, E=.15;
  const ba=B*angle;
  const peak=Math.sin(C*Math.atan(ba-E*(ba-Math.atan(ba))));
  let lateral=-latCap*peak;
  // A locked rear axle has only sliding grip, enabling controlled rotation.
  const available=Math.sqrt(Math.max(0,cap*cap-lateral*lateral))*(1-.24*slide);
  let brakeDemand=service?mass*g*(front?.31:.21):0;
  if(hb)brakeDemand+=front?0:mass*g*.26;
  if(!throttle&&!reverse&&!service&&!hb)brakeDemand+=Math.abs(p.u)>.12?mass*.095:0;
  let appliedBrake=brakeDemand;
  // Retain the previous ABS force cap; closed-loop ABS is a later stage.
  if(service&&p.abs&&!locked&&appliedBrake>available*.96){appliedBrake=available*.96;p.absActive=true;}
  const longitudinal=advanceWheel(w,drive*share,appliedBrake,available,omegaLimit,dt);
  const roadSpeed=Math.abs(w.long),rimSpeed=Math.sign(w.long)*radius*w.omega;
  const brakingSlip=roadSpeed>1.4?clamp((1-rimSpeed/roadSpeed-.18)/.82,0,1):0;
  const lock=appliedBrake>0?brakingSlip:0;
  w.fx=longitudinal;w.fy=lateral;w.lock=lock;
  const forceX=lateral*w.cs+longitudinal*w.ss,forceZ=longitudinal*w.cs-lateral*w.ss;
  fx+=forceX;fz+=forceZ;moment+=w.b*forceX-w.a*forceZ;
  w.slip=clamp(Math.abs(angle)*1.35+Math.abs(w.longSlip)+lock*.72,0,1.5);
  slipSum+=w.slip;brakeSum+=lock;
  w.spin=(w.spin+w.omega*dt)%(2*Math.PI);
 }
 p.slip=slipSum*.25;p.brakeSlip=brakeSum*.25;
 // Ground slope, aerodynamic/rolling resistance. No abrupt off-track speed cap.
 const grade=clamp((env.height(p.x+s,p.z+c)-env.height(p.x-s,p.z-c))*.5,-.35,.35)*g;
 const loss=(.13+speed*.005+.00072*speed*speed+p.surface*(.45+.00049*speed*speed))*Math.sign(p.u);
 const ax=fz/mass-loss-grade,ay=fx/mass;
 p.ax=ax;p.ay=ay;
 // Integrate in old body axes, rotate conserved world velocity into new body axes.
 let u=p.u+ax*dt,w=p.w+ay*dt;
 if(!reverse&&p.u>=0&&u<0&&service)u=0;
 if(reverse&&p.u<=0&&u>0&&brake)u=0;
 if(!throttle&&!reverse&&Math.abs(u)<.06&&Math.abs(w)<.08){u=0;w=0;}
 if(hb&&Math.abs(u)<.3&&Math.abs(w)<.25){u=0;w=0;}
 p.yaw=clamp((p.yaw+moment/inertia*dt)*Math.exp(-dt*(speed<2?4.5:.38)),-2.4,2.4);
 if(Math.abs(u)+Math.abs(w)<.08)p.yaw*=Math.exp(-dt*15);
 const d=p.yaw*dt,cd=Math.cos(d),sd=Math.sin(d);
 p.heading=Math.atan2(Math.sin(p.heading+d),Math.cos(p.heading+d));
 p.u=clamp(u*cd+w*sd,-6,top*1.16);p.w=clamp(w*cd-u*sd,-35,35);
 p.x+=(s*u+c*w)*dt;p.z+=(c*u-s*w)*dt;
 return p;
}
function contact(p,ox,oz,r){
 // Three discs approximate the vehicle footprint and allow nose, tail and side hits.
 const s=Math.sin(p.heading),c=Math.cos(p.heading);
 let penetration=0,nx=0,nz=0,best=0;
 for(let b=-1.02;b<=1.03;b+=1.02){
  const dx=p.x+s*b-ox,dz=p.z+c*b-oz,d=Math.hypot(dx,dz),pen=r+.97-d;
  if(pen>penetration){penetration=pen;best=b;nx=d>1e-5?dx/d:-s;nz=d>1e-5?dz/d:-c;}
 }
 if(penetration<=0)return false;
 p.x+=nx*(penetration+.015);p.z+=nz*(penetration+.015);
 const localX=nx*c-nz*s,localZ=nx*s+nz*c;
 const vn=(p.w+p.yaw*best)*localX+p.u*localZ;
 if(vn<0){
  const lever=best*localX,impulse=-(1.07)*vn/(1/mass+lever*lever/inertia);
  p.u+=impulse*localZ/mass;p.w+=impulse*localX/mass;p.yaw+=impulse*lever/inertia;
  p.u*=.86;p.w*=.86;p.yaw=clamp(p.yaw*.65,-2.4,2.4);
 }
 return true;
}
const api={create,reset,step,contact,torque,constants:{mass,radius,top,wheelbase,ratios,finalDrive,wheelInertia,slipAtLimit,slipFloor}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RRPhysics65=api;
})(typeof globalThis!=='undefined'?globalThis:this);
