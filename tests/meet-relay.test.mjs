import test from 'node:test';
import assert from 'node:assert/strict';
import {withRelay} from '../meet-worker/relay.mjs';
const data={type:'room',id:'a',selfId:'teacher-2'},client={live:true,room:'a',uid:'teacher',peerId:'teacher-2'};
const env={MEET_TURN_HOST:'turn:example.expressturn.com:3478',MEET_TURN_USER:'fixture',MEET_TURN_PASSWORD:'fixture'};
test('only the admitted socket receives relay settings, without modifying room state',()=>{
 const result=withRelay(data,client,env);
 assert.deepEqual(result.relay.urls,['turn:example.expressturn.com:3478?transport=udp','turn:example.expressturn.com:3478?transport=tcp']);
 assert.equal(data.relay,undefined);
 for(const change of [{live:false},{room:'b'},{peerId:'other'}])assert.equal(withRelay(data,{...client,...change},env),data);
 for(const type of ['waiting','list','history','signal'])assert.equal(withRelay({...data,type},client,env).relay,undefined)
});
test('absent or invalid configuration keeps the original direct path',()=>{
 for(const e of [{},{...env,MEET_TURN_PASSWORD:''},{...env,MEET_TURN_HOST:'example.expressturn.com.invalid'}])assert.equal(withRelay(data,client,e),data)
});
