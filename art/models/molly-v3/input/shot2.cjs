const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
(async()=>{const [glb,out,yaw]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1920,height:+(process.env.HH||720)}});
await p.route('http://x/**',rt=>{const u=new URL(rt.request().url());let f;
 if(u.pathname==='/m.glb')f=glb;else if(u.pathname.startsWith('/three/'))f=path.join('/home/user/lelimoplanet/node_modules',u.pathname);else f=path.join(__dirname,process.env.PAGE||'index.html');
 rt.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'});});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://x/index.html?yaw='+(yaw||'[0,45,90,180]'));await p.waitForFunction(()=>window.done,null,{timeout:120000});
console.log(await p.evaluate(()=>window.done));await p.locator('canvas').screenshot({path:out});await b.close();})();
