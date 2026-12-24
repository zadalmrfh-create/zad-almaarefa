import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['dashboard/meet','plus8/assets','plus10/assets'])test(dir+' voice interval metrics and history',()=>{
 const apk='Zad-Meet-Plus'+dir.split('/')[0].slice(4)+'-0.24.apk';
 const text=dir==='dashboard/meet'||(!existsSync('dashboard/meet/'+apk)&&!existsSync(apk))?readFileSync(dir+'/media.js','utf8'):execFileSync('unzip',['-p',existsSync('dashboard/meet/'+apk)?'dashboard/meet/'+apk:apk,'assets/media.js'],{encoding:'utf8'});
 const run=Function(text.slice(text.indexOf(' function voiceStats('),text.indexOf(' function qualityPanel('))+';return voiceStats')();
 const p={},sample=(n,l,id='x')=>{run(p,[{type:'inbound-rtp',kind:'audio',id,packetsReceived:n,packetsLost:l,jitter:.012,jitterBufferDelay:n*.03,jitterBufferEmittedCount:n},{type:'remote-inbound-rtp',kind:'audio',fractionLost:.02,roundTripTime:.15}]);return p.voiceHistory.at(-1)};
 assert.equal(sample(100,1).loss,undefined);
 const x=sample(190,11);assert.equal(x.loss,10);assert.equal(x.rtt,150);assert.equal(x.sentLoss,2);assert.equal(x.jitter,12);assert.ok(Math.abs(x.buffer-30)<.01);assert.ok(x.problem);
 assert.equal(sample(1,0,'y').loss,undefined);
 for(let i=2;i<40;i++)sample(i,0,'y');
 assert.equal(p.voiceHistory.length,30);assert.equal(p.voiceHistory.at(-1).problem,'')
})
