import test from 'node:test';import assert from 'node:assert/strict';
import {mayChat,member,peerOf,unread,validText,validNonce,pair} from '../chat-worker/core.js';
const s={uid:'s',role:'student'},t={uid:'t',role:'teacher'},a={uid:'a',role:'admin'},s2={uid:'s2',role:'student'};
test('admin support and assigned teacher/student only',()=>{assert(mayChat(a,s));assert(mayChat(t,a));assert(mayChat(t,s,true));assert(mayChat(s,t,true));assert(!mayChat(t,s));assert(!mayChat(s,s2,true));assert(!mayChat(t,t,true));assert(!mayChat(s,null));assert(!mayChat(a,{uid:'x',role:'pending'}));});
test('membership and unread isolated by participant',()=>{const r={a:'a',b:'s',last_id:9,read_a:9,read_b:8};assert(member(r,'a'));assert(!member(r,'x'));assert.equal(peerOf(r,'x'),null);assert.equal(peerOf(r,'s'),'a');assert(!unread(r,'a'));assert(unread(r,'s'));assert(!unread(r,'x'));});
test('message limits and pair order',()=>{assert(validText('مرحبًا'));assert(!validText('  '));assert(!validText('a'.repeat(1501)));assert(validNonce('12345678-1234-1234-1234-123456789abc'));assert(!validNonce('abc'));assert.deepEqual(pair('s','a'),['a','s']);assert.throws(()=>pair('a','a'));});
