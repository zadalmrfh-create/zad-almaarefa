import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync('dashboard/meet/media.js','utf8');
function fixture(uid="a"){
 let now=Date.now();
 let rtt=.1,options,offers=0,signals=0,settings,last;
 const source={readyState:"live",getSettings:()=>({height:720}),applyConstraints:async v=>settings=v};
 const sender={track:source,async replaceTrack(track){this.track=track},getParameters:()=>({encodings:[{}]}),setParameters:async v=>options=v.encodings[0]};
 const pc={signalingState:'stable',connectionState:'connected',getStats:async()=>[{type:'candidate-pair',nominated:true,state:'succeeded',currentRoundTripTime:rtt}],createOffer:async o=>{assert.ok(o.iceRestart);offers++;return {}},setLocalDescription:async()=>{},localDescription:{toJSON:()=>({})}};
 const p={pc,created:now,video:sender,queue:Promise.resolve()},peers=new Map([['b',p]]);
 const controls={saveData:{},linkStatus:{},quality:{value:'720'}};
 const run=Function('Date','fault','$','document','me','peers','tiles','track','display','send','navigator','localStorage',code.slice(code.indexOf('export function audioPressure'),code.indexOf('export function media(')).replaceAll('export function','function')+code.slice(code.indexOf(' const saver='),code.indexOf(' function peer(uid)'))+';return scanLinks')({now:()=>now},()=>{},k=>controls[k],{addEventListener(){}},{uid},peers,new Map(),()=>source,null,(op,msg)=>{last=msg;signals++},{},{getItem(){},setItem(){}});
 return {p,controls,async samples(n,t){rtt=t;while(n--){now+=1000;await run()}await p.queue;return {video:sender.track===source,options,offers,signals,last,settings}}}
}
test('reduce bitrate, detach only video on high latency, then restore in stages',async()=>{
 const f=fixture();
 assert.equal((await f.samples(1,.1)).options.active,true);
 assert.equal((await f.samples(2,.45)).options.maxBitrate,85000);
 assert.equal((await f.samples(1,.95)).video,false);
 assert.equal((await f.samples(6,.1)).video,false);
 const restored=await f.samples(1,.1);
 assert.equal(restored.video,true);
 assert.equal(restored.options.maxBitrate,85000);
 assert.equal((await f.samples(7,.1)).options.maxBitrate,1150000)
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

test('answerer asks the offerer for recovery without glare or repeated requests',async()=>{
 const f=fixture('c');
 f.p.pc.connectionState='disconnected';
 assert.equal((await f.samples(3,.1)).signals,0);
 const r=await f.samples(4,.1);
 assert.equal(r.signals,1);assert.equal(r.offers,0);
 assert.equal(r.last.target,'b');assert.equal(r.last.data.restartRequest,true);
 f.p.pc.connectionState='connected';
 await f.samples(1,.1);assert.equal(f.p.failAt,0);
 assert.equal((await f.samples(12,.1)).signals,1)
});
test('missing answer or stalled ICE checking cannot wait indefinitely',async()=>{
 const f=fixture();
 f.p.pc.connectionState='connecting';f.p.pc.iceConnectionState='checking';
 assert.equal((await f.samples(9,.1)).offers,0);
 assert.equal((await f.samples(1,.1)).offers,1);
 assert.equal((await f.samples(6,.1)).offers,2);
 f.p.pc.connectionState='connected';f.p.pc.iceConnectionState='completed';
 await f.samples(1,.1);assert.equal(f.p.tries,0);assert.equal(f.p.next,0)
});
