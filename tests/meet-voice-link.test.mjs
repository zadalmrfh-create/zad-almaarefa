import test from 'node:test';
import assert from 'node:assert/strict';
import {audioPressure,linkPressure} from '../dashboard/meet/media.js';
test('voice degradation is acted on immediately for the affected peer',()=>{
 const a={},b={};
 assert.equal(linkPressure(a,audioPressure(.02,12),0,760,120,0,0),1);
 assert.equal(linkPressure(a,audioPressure(.065,12),0,760,120,0,1000),2);
 assert.equal(linkPressure(b,0,0,760,120,0,1000),0);
 assert.equal(audioPressure(0,70),2);
 assert.equal(audioPressure(0,5,.1),2);
 assert.equal(audioPressure(0,5),0)
});
test('recovery requires six stable seconds per step and a new drop resets the timer',()=>{
 const a={level:2};
 const tick=(t,k=900)=>linkPressure(a,0,0,k,50,0,t);
 assert.equal(tick(0),2);assert.equal(tick(5000),2);assert.equal(tick(5500,100),2);
 assert.equal(tick(6000),2);assert.equal(tick(11999),2);assert.equal(tick(12000),1);
 assert.equal(tick(13000),1);assert.equal(tick(19000),0)
});
test('remote requests expire, and remote loss and capacity work without incoming RTP',()=>{
 const a={request:2,requestUntil:4000};
 const tick=t=>linkPressure(a,0,0,Infinity,0,0,t);
 assert.equal(tick(1),2);assert.equal(tick(4000),2);assert.equal(tick(10000),1);
 assert.equal(linkPressure({},0,2,Infinity,0,0,0),2);
 assert.equal(linkPressure({},0,0,160,0,0,0),2);
 assert.equal(linkPressure({},0,0,300,0,0,0),1)
});
