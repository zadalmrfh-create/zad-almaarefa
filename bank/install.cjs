const fs=require("node:fs"), path=require("node:path")
const folder=path.join(__dirname,'sections','tests'),dst=path.resolve(__dirname,'..','sections','tests')
const target=path.join(dst,'code-exams.html'),moduleFile=path.join(dst,'zad-practice.js')
const data=fs.readFileSync(path.join(folder,'zad-practice.js')),src=fs.readFileSync(target,'utf8')
const marker=' <div class="highlights"',insertion=' <div id="zad-practice"></div>\n <script type="module" src="./zad-practice.js?v=1"></script>\n'
if(fs.existsSync(moduleFile)&&!fs.readFileSync(moduleFile).equals(data))throw Error("Existing practice module differs. No changes made.")
if(!src.includes('id="zad-practice"')){
 if(src.split(marker).length!==2||!fs.existsSync(path.join(dst,'exam-auth-gate.js')))throw Error('Incompatible catalog. No changes made.')
 fs.copyFileSync(target,path.join(__dirname,'catalog-'+Date.now()+'.bak'))
 fs.writeFileSync(moduleFile,data)
 fs.writeFileSync(target,src.replace(marker,insertion+marker))
}else if(!fs.existsSync(moduleFile))fs.writeFileSync(moduleFile,data)
console.log('Practice bank ready')
