import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
const source=readFileSync('dashboard/meet/noise-worklet.js','utf8');
const policy=source.slice(source.indexOf('export function createFocusGate'),source.indexOf('var e=/*'));
const create=Function(policy.replace('export function','function')+';return createFocusGate')();
function run(g,p,raw,clean,frames=100){let answer;for(let i=0;i<frames;i++){g.frame(p,raw,clean);for(let n=0;n<480;n++)answer=g.sample()}return answer}
test('voice focus attenuates loud non-speech without hard muting or extra frame delay',()=>{
 const strong=create(),gentle=create();gentle.mode('natural');
 assert.ok(run(strong,.01,.20,.045)<.075);
 assert.ok(run(gentle,.01,.20,.045)>.39);
 const onset=run(strong,.8,.015,.013,1);assert.ok(onset>.99);
 assert.ok(run(strong,.04,.02,.015,20)>.99,'hold protects quiet consonants');
 assert.ok(run(strong,.01,.20,.045,120)<.075);
 assert.ok(run(strong,.8,.003,.0025,1)>.99,'quiet confident speech remains intact');
 strong.mode('natural');assert.ok(run(strong,.01,.20,.045,120)>.39);
});
test('voice focus mode controls are wired, change without replacing the microphone, and fallback remains available',()=>{
 for(const name of ['media.js','index.html'])assert.ok(existsSync('dashboard/meet/'+name));
 const page=readFileSync('dashboard/meet/index.html','utf8'),media=readFileSync('dashboard/meet/media.js','utf8');
 assert.match(page,/id="noiseMode"/);assert.match(page,/id="testNoiseMode"/);
 assert.match(media,/filter\?\.node\.port\.postMessage\(\{mode:focusMode\}\)/);
 assert.match(media,/processorOptions:\{maxChannels:1,wasmBinary,mode:focusMode\}/);
 assert.match(media,/clearFilter\(\);local.addTrack\(raw\);update\(\)/);
});
const binary=[process.env.MEET_CHROME,'/usr/bin/google-chrome','/usr/lib/chromium/chromium','/tmp/zad-chrome/chrome-headless-shell-linux64/chrome-headless-shell'].filter(Boolean).find(existsSync);
const wasm=existsSync('dashboard/meet/rnnoise.wasm')?'dashboard/meet/rnnoise.wasm':existsSync('work55/rnnoise.wasm')?'work55/rnnoise.wasm':null;
async function browserTest(){
 const ctx=new AudioContext({sampleRate:48000,latencyHint:'interactive'});
 await ctx.resume();
 await ctx.audioWorklet.addModule('./noise-worklet.js');
 const wasmBinary=await (await fetch('./rnnoise.wasm')).arrayBuffer();
 const make=async mode=>{
  const n=new AudioWorkletNode(ctx,'@sapphi-red/web-noise-suppressor/rnnoise',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{maxChannels:1,wasmBinary,mode}});
  await new Promise((ok,fail)=>{const timeout=setTimeout(()=>fail(Error('processor init timeout')),5000);n.port.onmessage=e=>{clearTimeout(timeout);e.data==='ready'?ok():fail(Error('processor init '+e.data))};n.onprocessorerror=()=>fail(Error('processor error'))});
  return n
 };
 const focus=await make('focus'),natural=await make('natural');
 const input=ctx.createBuffer(1,6*48000,48000),v=input.getChannelData(0);
 let seed=5432;
 for(let i=0;i<v.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const t=i/48000;
  const noise=.085*(seed/4294967296*2-1)+.022*Math.sin(2*Math.PI*150*t)+.011*Math.sin(2*Math.PI*2380*t);
  const active=t>=1.65&&t<3.9;
  const wobble=.7+.3*Math.sin(2*Math.PI*3*t);
  let voice=0;
  if(active)for(let h=1;h<=18;h++)voice+=.085*Math.sin(2*Math.PI*h*145*t)*wobble/h*(.55+Math.exp(-(((h*145-700)/300)**2)));
  v[i]=noise+voice
 }
 let actualSpeech=false;
 try{const r=await fetch('./sample.wav');if(r.ok){
  const wav=await ctx.decodeAudioData(await r.arrayBuffer()),s=wav.getChannelData(0);
  for(let i=0;i<2.5*48000;i++){const x=79200+i;if(x<v.length)v[x]=v[x]*.6+(s[i]||0)*.7}
  actualSpeech=true
 }}catch{}
 const source=ctx.createBufferSource();source.buffer=input;
 const at=ctx.currentTime+.18;
 const out=[];
 for(const node of [focus,natural]){
  const result=new Float32Array(v.length),tap=ctx.createScriptProcessor(1024,1,1),sink=ctx.createGain();sink.gain.value=0;
  // Input timing is aligned to the source clock; ignore the 10ms frame delay
  // by excluding boundaries from the RMS windows.
  tap.onaudioprocess=ev=>{const pos=Math.round((ev.playbackTime-1024/ctx.sampleRate-at)*ctx.sampleRate),data=ev.inputBuffer.getChannelData(0);for(let i=0;i<data.length;i++){const j=pos+i;if(j>=0&&j<result.length)result[j]=data[i]}};
  source.connect(node);node.connect(tap);tap.connect(sink);sink.connect(ctx.destination);out.push(result);
 }
 source.start(at);
 await new Promise(r=>setTimeout(r,6500));
 const rms=(a,from,to)=>Math.sqrt(a.slice(from*48000,to*48000).reduce((n,x)=>n+x*x,0)/((to-from)*48000));
 const [f,n]=out.map(a=>({noise:rms(a,.9,1.45),speech:rms(a,2.2,3.5),tail:rms(a,5,5.8)}));
 const raw={noise:rms(v,.9,1.45),speech:rms(v,2.2,3.5)};
 const result={focus:f,natural:n,raw,actualSpeech};
 await ctx.close();
 if(!(f.noise<raw.noise*.40&&f.tail<raw.noise*.40&&f.speech>raw.speech*.06&&f.speech>n.speech*.40&&n.speech>.002))throw Error('unexpected audio metrics '+JSON.stringify(result));
 return result
}
test('actual RNNoise AudioWorklet reduces background and retains speech-like signal',{skip:!binary||!wasm,timeout:25000},async()=>{
 const key=randomUUID();let done,fail;const result=new Promise((a,b)=>{done=a;fail=b});
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if(!u.pathname.startsWith('/'+key+'/')){res.writeHead(404);return res.end()}
  const f=u.pathname.split('/').pop();
  if(f==='result'){let body='';for await(const chunk of req)body+=chunk;try{const data=JSON.parse(body);data.error?fail(Error(data.error)):done(data)}catch(e){fail(e)}return res.end()}
  if(f==='noise-worklet.js'){res.setHeader('Content-Type','text/javascript');return res.end(source)}
  if(f==='rnnoise.wasm'){res.setHeader('Content-Type','application/wasm');return res.end(readFileSync(wasm))}
  if(f==='sample.wav'&&process.env.MEET_SPEECH_WAV&&existsSync(process.env.MEET_SPEECH_WAV)){res.setHeader('Content-Type','audio/wav');return res.end(readFileSync(process.env.MEET_SPEECH_WAV))}
  if(f==='index.html'){res.setHeader('Content-Type','text/html');return res.end('<script>('+browserTest.toString()+')().then(x=>fetch("result",{method:"POST",body:JSON.stringify(x)}),e=>fetch("result",{method:"POST",body:JSON.stringify({error:e.message})}))</script>')}
  res.writeHead(404);res.end()
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const child=spawn(binary,['--no-sandbox','--headless','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','http://127.0.0.1:'+server.address().port+'/'+key+'/index.html'],{stdio:'ignore'});
 child.on('error',fail);child.on('exit',c=>fail(Error('browser exited '+c)));
 const timer=setTimeout(()=>fail(Error('audio processing timed out')),20000);
 try{console.log(JSON.stringify(await result))}finally{clearTimeout(timer);child.kill();server.closeAllConnections();server.close()}
});
