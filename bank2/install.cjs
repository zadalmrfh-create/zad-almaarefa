const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..'),dir=path.join(root,'sections','tests')
const page=path.join(dir,'code-exams.html'),js=path.join(dir,'zad-practice.js')
const next=fs.readFileSync(path.join(__dirname,'sections','tests','zad-practice.js'),'utf8')
const src=fs.readFileSync(page,'utf8'),previous=fs.existsSync(js)?fs.readFileSync(js,'utf8'):null
const marker=' <div class="highlights"',tag='<script type="module" src="./zad-practice.js?v=2"></script>'
if(previous!==null&&previous!==next&&crypto.createHash('sha256').update(previous.replace(/\r\n/g,'\n')).digest('hex')!=='198d265ece321b44d92335396364ab3d89e092632e5cd97f8e8c03b27ac065bf')throw Error('Custom practice module found. No changes made.')
if(!fs.existsSync(path.join(dir,'exam-auth-gate.js'))||!fs.existsSync(path.join(root,'firebase-config.js')))throw Error('Wrong project directory')
let html=src.replace('./zad-practice.js?v=1"','./zad-practice.js?v=2"')
if(!html.includes('id="zad-practice"')&&src.split(marker).length===2)html=html.replace(marker,' <div id="zad-practice"></div>\n '+tag+'\n'+marker)
if(html.split(tag).length!==2||html.split('id="zad-practice"').length!==2||html.split('zad-practice.js').length!==2)throw Error('Unexpected catalog structure. No changes made.')
if(src===html&&previous===next){console.log('Already installed');process.exit(0)}
const backup=path.join(__dirname,'backup-'+Date.now());fs.mkdirSync(backup);fs.copyFileSync(page,path.join(backup,'catalog.bak'));if(previous!==null)fs.copyFileSync(js,path.join(backup,'practice.bak'))
fs.writeFileSync(js,next);fs.writeFileSync(page,html)
console.log('Practice V2 installed. Backup:',backup)
