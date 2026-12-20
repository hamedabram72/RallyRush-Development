const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
let now=0;const listeners={};const window={addEventListener:(k,f)=>listeners[k]=f};
const document={readyState:'loading',addEventListener:(k,f)=>listeners[k]=f};
vm.runInNewContext(fs.readFileSync('app/src/main/assets/resources/diagnostics66.js','utf8'),{window,document,performance:{now:()=>now},navigator:{userAgent:'test'}});
const d=window.RRDiagnostics;
for(let i=0;i<1900;i++){now+=1000;d.frame(1/60,()=>({speedKmh:i}));}
for(let i=0;i<250;i++)d.event('manual',i);
listeners.error({message:'test',filename:'game.js',lineno:12});
const r=JSON.parse(d.report());assert.equal(r.samples.length,1800);assert.equal(r.samples[0].speedKmh,100);assert.equal(r.samples.at(-1).speedKmh,1899);assert.equal(r.samples[0].fps,60);assert.equal(r.events.length,200);assert.match(r.events.at(-1).detail,/game.js/);
console.log('Diagnostic recorder: bounded samples, events, FPS, error capture passed');
