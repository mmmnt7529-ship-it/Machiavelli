const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const name=process.argv[2];const fps=30;const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/reel.html?d='+(process.argv[3]||'')+'#'+name);await p.waitForTimeout(800);
const total=await p.evaluate(()=>TOTAL);const n=Math.round(total*fps);const dir=__dirname+'/f_'+name;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);
for(let i=0;i<n;i++){await p.evaluate(t=>render(t),i/fps);await p.screenshot({path:`${dir}/${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:88});}
await b.close();console.log(name,n)})();
