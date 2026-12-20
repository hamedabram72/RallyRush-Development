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
function mount(){
 const panel=document.createElement("section");
 panel.hidden=true;
 panel.style.cssText="position:fixed;z-index:10001;top:50%;left:50%;transform:translate(-50%,-50%);width:min(360px,85vw);max-height:85vh;overflow:auto;background:#14221d;color:white;border:1px solid #ffffff66;border-radius:14px;padding:16px;box-sizing:border-box;touch-action:pan-y";
 panel.setAttribute("aria-label","Diagnostics");
 const title=document.createElement("h2");title.textContent="Diagnostics";panel.append(title);
 const status=document.createElement("p");panel.append(status);
 const note=document.createElement("textarea");note.placeholder="Describe the issue (optional)";note.maxLength=500;note.style.cssText="width:100%;box-sizing:border-box;touch-action:auto";panel.append(note);
 function button(label,fn,parent=panel){const b=document.createElement("button");b.type="button";b.textContent=label;b.style.cssText="margin:4px;padding:8px;font-size:14px";b.addEventListener("click",fn);parent.append(b);return b}
 function refresh(){status.textContent="Samples: "+Math.min(count,limit)+" | Events: "+Math.min(eventCount,eventsLimit)}
 button("Save issue marker",()=>{event("manual",note.value||"Issue observed");note.value="";refresh()});
 const saveInfo=document.createElement("p");saveInfo.style.cssText="overflow-wrap:anywhere;font-size:12px";panel.append(saveInfo);
 function folderInfo(){const f=window.RRNativeReports?.folder();saveInfo.textContent=f?"Selected folder: "+decodeURIComponent(f.split("/tree/").pop()):"No report folder selected";}
 window.RRDiagnostics.saveStatus=message=>{saveInfo.textContent=String(message)};
 button("Choose report folder",()=>{if(window.RRNativeReports)window.RRNativeReports.chooseFolder();else saveInfo.textContent="Folder selection requires Android app"});
 button("Save JSON report",()=>{if(window.RRNativeReports){if(!window.RRNativeReports.folder()){saveInfo.textContent="Choose a report folder first";return}saveInfo.textContent="Saving…";window.RRNativeReports.save(report())}else saveInfo.textContent="Export requires Android app"});
 folderInfo();
 button("Close",()=>{panel.hidden=true;toggle.focus()});
 const toggle=button("DIAG",()=>{if(panel.hidden){event("manual","Diagnostics opened");window.pauseRally?.();refresh();panel.hidden=false;note.focus()}else panel.hidden=true},document.body);
 toggle.style.cssText="position:fixed;z-index:10000;top:65px;right:15px;padding:7px;font-size:12px";
 document.body.append(panel);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();

})();