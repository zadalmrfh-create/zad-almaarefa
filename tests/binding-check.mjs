// Single standard STUN binding to our provider. Do not print mapped addresses.
import {createSocket} from 'node:dgram';
import {randomBytes} from 'node:crypto';
import {createConnection} from 'node:net';
const query=Buffer.concat([Buffer.from('000100002112a442','hex'),randomBytes(12)]);
const host='free.expressturn.com',port=3478;
await Promise.all(['udp','tcp'].map(proto=>new Promise(done=>{
 const udp=proto==='udp',sock=udp?createSocket('udp4'):createConnection({host,port,family:4});
 let ended=false;
 function finish(state){
  if(ended)return;
  ended=true;clearTimeout(timer);console.log('STUN',proto,state);
  if(udp)sock.close();else sock.destroy();
  done()
 }
 const timer=setTimeout(()=>finish('timeout'),7000);
 sock.on('error',e=>finish(e.code||'failed'));
 sock.on(udp?'message':'data',buf=>{if(buf.length>=20&&buf.readUInt16BE(0)===257&&buf.subarray(4,20).equals(query.subarray(4)))finish('binding OK')});
 if(udp)sock.send(query,port,host);else sock.on('connect',()=>sock.write(query))
})));
// An unauthenticated allocation challenge confirms that the TURN listener responds.
const request=Buffer.concat([Buffer.from('000300082112a442','hex'),randomBytes(12),Buffer.from('0019000411000000','hex')]);
await Promise.all(['udp','tcp'].map(proto=>new Promise(done=>{
 const udp=proto==='udp',sock=udp?createSocket('udp4'):createConnection({host,port,family:4});
 let ended=false;
 function finish(state){
  if(ended)return;
  ended=true;clearTimeout(timer);console.log('TURN',proto,state);
  if(udp)sock.close();else sock.destroy();
  done()
 }
 const timer=setTimeout(()=>finish('timeout'),7500);
 sock.on('error',e=>finish(e.code||'failed'));
 sock.on(udp?'message':'data',buf=>{
  if(buf.length<20||!buf.subarray(4,20).equals(request.subarray(4,20)))return;
  for(let at=20;at+8<=buf.length;at+=4+Math.ceil(buf.readUInt16BE(at+2)/4)*4){
   if(buf.readUInt16BE(at)===9)return finish('server response '+((buf[at+6]&7)*100+buf[at+7]))
  }
  finish('response')
 });
 if(udp)sock.send(request,port,host);else sock.on('connect',()=>sock.write(request))
})));
