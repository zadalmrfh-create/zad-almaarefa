import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url);
for(const role of ['admin','student','teacher']){
 const file=new URL(`dashboard/${role}/index.html`,root);let h=await fs.readFile(file,'utf8');
 if(!h.includes('assets/chat-panel.js')){if(!/<\/body>/i.test(h))throw Error('Missing body in '+role);h=h.replace(/<\/body>/i,'<script type="module" src="../../assets/chat-panel.js?v=1"></script>\n</body>');await fs.writeFile(file,h);}
}
console.log('Chat entry installed in all three dashboards. Existing changes preserved.');
