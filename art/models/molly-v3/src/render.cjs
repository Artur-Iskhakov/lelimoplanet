// usage: node render.cjs <glb> <out.png> '<json options>'   (see view.html for the options)
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../../../..');
const EXE=process.env.CHROME||(fs.existsSync('/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell')?'/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell':undefined);
(async()=>{const [glb,out,opt]=process.argv.slice(2);const o=JSON.parse(opt||'{}');
const n=(o.views||[1,2,3,4]).length,W=o.w||480,H=o.h||720;
const b=await chromium.launch({executablePath:EXE,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:W*n,height:H},deviceScaleFactor:1});
await p.route('http://x/**',rt=>{const u=new URL(rt.request().url());let f;
 if(u.pathname==='/m.glb')f=glb;else if(u.pathname.startsWith('/three/'))f=path.join(ROOT,'node_modules',u.pathname);else f=path.join(__dirname,'view.html');
 rt.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});});
p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text());});
await p.goto('http://x/view.html?o='+encodeURIComponent(JSON.stringify(o)));await p.waitForFunction(()=>window.done,null,{timeout:180000});
console.log(await p.evaluate(()=>window.done));await p.locator('canvas').screenshot({path:out});await b.close();})();
