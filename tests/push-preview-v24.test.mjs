import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {deviceDetails} from '../assets/push-consent.js';
import {detailedMessage} from '../push-worker/core.js';
test('new device defaults to visible; prior hidden preference for the same account remains hidden',()=>{
 assert.equal(deviceDetails(null,'u1'),true);
 assert.equal(deviceDetails({uid:'u1'},'u1'),true);
 assert.equal(deviceDetails({uid:'u1',details:true},'u1'),true);
 assert.equal(deviceDetails({uid:'u1',details:false},'u1'),false);
 assert.equal(deviceDetails({uid:'u2',details:false},'u1'),true);
});
test('subscription uses the same preference as UI; hiding still strips message on server',async()=>{
 const s=await fs.readFile(new URL('../assets/push-settings.js',import.meta.url),'utf8');
 assert.ok(s.includes('checked=deviceDetails(d,user?.uid)'));
 assert.ok(s.includes('details:deviceDetails(existing,u.uid)'));
 assert.ok(s.includes('details:d.details===true'));
 assert.ok(s.includes('details:desired'));
 const c=await fs.readFile(new URL('../assets/push-consent.js',import.meta.url),'utf8');
 assert.ok(c.includes('يظهر عنوان الإشعار ومحتواه افتراضيًا'));
 const content={title:'رسالة',body:'محتوى',section:'chat'};
 const visible=detailedMessage('t','','zad-chat-test','student','chat',content,deviceDetails(null,'u1')).message.data;
 const hidden=detailedMessage('t','','zad-chat-test','student','chat',content,deviceDetails({uid:'u1',details:false},'u1')).message.data;
 assert.equal(visible.body,content.body);assert.equal(visible.details,'1');assert.equal(hidden.body,undefined);assert.equal(hidden.title,undefined);
});
