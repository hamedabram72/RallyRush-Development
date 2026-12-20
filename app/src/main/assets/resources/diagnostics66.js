/* RallyRush diagnostic recorder v1. Bounded in-memory telemetry. */
(function(){
"use strict";
const limit=1800, eventsLimit=200;
const samples=new Array(limit), events=new Array(eventsLimit);
let count=0,eventCount=0,frames=0,total=0,worst=0,slow=0,last=performance.now();
function event(type,detail){events[eventCount++%eventsLimit]={time:Date.now(),type,detail:String(detail).slice(0,2000)}}
function ordered(a,n){return Array.from({length:Math.min(a.length,n)},(_,i)=>a[(Math.max(0,n-a.length)+i)%a.length])}
function frame(raw,read){
 if(!Number.isFinite(raw)||raw<0)return;
 frames++;total+=raw;worst=Math.max(worst,raw);if(raw>.05)slow++;
 const now=performance.now();if(now-last<1000)return;
 try{const state=read();samples[count++%limit]={time:Date.now(),fps:total>0?frames/total:null,worstFrameMs:worst*1000,slowFrames:slow,jsHeapBytes:performance.memory?.usedJSHeapSize??null,...state};}
 catch(e){event("sampling",e.stack||e.message)}
 last=now;frames=0;total=0;worst=0;slow=0;
}
function report(){return JSON.stringify({schema:1,version:"6.6-diagnostic",generated:new Date().toISOString(),userAgent:navigator.userAgent,samples:ordered(samples,count),events:ordered(events,eventCount),limitations:["JS heap is not total Android RAM","Frame timing is not CPU utilization","No native crash capture in this module"]})}
window.addEventListener("error",e=>event("error",[e.message,e.filename,e.lineno,e.colno,e.error?.stack].join(" | ")));
window.addEventListener("unhandledrejection",e=>event("promise",e.reason?.stack||e.reason));
document.addEventListener("webglcontextlost",()=>event("webgl","context lost"),true);
window.RRDiagnostics={frame,event,report};
})();