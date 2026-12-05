const { chromium } = require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const R='/home/user/Machiavelli/video3d', TL=JSON.parse(fs.readFileSync(R+'/timeline.json'));
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const s=http.createServer((q,r)=>{const p=path.join(R,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(r)}).listen(0,async()=>{
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2});
 await pg.addInitScript(tl=>{window.TL=tl},TL);
 await pg.goto(`http://127.0.0.1:${s.address().port}/index.html?pr=2`);
 await pg.waitForFunction(()=>window.READY===true,null,{timeout:180000});
 await pg.addStyleTag({content:'#ov{display:none!important}'});
 for (const t of process.argv.slice(2)) { await pg.evaluate(t=>{render(t);render(t)},+t); await pg.screenshot({path:`/tmp/claude-0/s/094280537613/scratchpad/th_${t}.png`}); console.log('ok',t); }
 await b.close(); s.close();
});
