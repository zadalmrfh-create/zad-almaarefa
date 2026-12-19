import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync('dashboard/meet/media.js','utf8');
function fixture(){
 let rtt=.1,options,offers=0,signals=0,settings;
 const source={getSettings:()=>({height:720}),applyConstraints:async v=>settings=v};
 const sender={track:source,getParameters:()=>({encodings:[{}]}),setParameters:async v=>options=v.encodings[0]};
 const pc={signalingState:'stable',connectionState:'connected',getStats:async()=>[{type:'candidate-pair',nominated:true,state:'succeeded',currentRoundTripTime:rtt}],createOffer:async o=>{assert.ok(o.iceRestart);offers++;return {}},setLocalDescription:async()=>{},localDescription:{toJSON:()=>({})}};
 const p={pc,video:sender,queue:Promise.resolve()},peers=new Map([['b',p]]);
 const controls={saveData:{},linkStatus:{},quality:{value:'720'}};
 const run=Function('fault','$','document','me','peers','tiles','track','display','send','navigator','localStorage',code.slice(code.indexOf(' const saver='),code.indexOf(' function peer(uid)'))+';return scanLinks')(()=>{},k=>controls[k],{addEventListener(){}},{uid:'a'},peers,new Map(),()=>source,null,()=>signals++,{},{getItem(){},setItem(){}});
 return {p,controls,async samples(n,t){rtt=t;while(n--)await run();await p.queue;return {options,offers,signals,settings}}}
}
test('brief spike, lower bitrate, audio only, stable recovery',async()=>{
 const f=fixture();
 assert.equal((await f.samples(1,1)).options.active,true);
 assert.equal((await f.samples(2,.45)).options.maxBitrate,190000);
 assert.equal((await f.samples(2,.95)).options.active,false);
 assert.equal((await f.samples(3,.1)).options.active,false);
 assert.equal((await f.samples(1,.1)).options.active,true)
});
test('saver lowers camera FPS and resolution',async()=>{
 const f=fixture();f.controls.saveData.checked=true;f.controls.saveData.onchange();
 const {settings}=await f.samples(2,.1);
 assert.equal(settings.frameRate.max,10);assert.equal(settings.height.max,240)
});
test('ICE restart uses one offer and respects cooldown',async()=>{
 const f=fixture();f.p.pc.connectionState='failed';f.p.failAt=Date.now()-6000;
 const r=await f.samples(3,.1);assert.equal(r.offers,1);assert.equal(r.signals,1)
});
