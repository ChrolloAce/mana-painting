import puppeteer from 'puppeteer-core';
const pages=['residential.html','commercial.html','how-it-works.html','services.html'];
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--no-sandbox']});
const p = await b.newPage();
p.on('pageerror', e => console.log('JS ERROR:', e.message.slice(0,100)));
await p.setViewport({width:1600,height:1000});
for (const f of pages){
  await p.goto('http://localhost:8901/'+f,{waitUntil:'networkidle2'});
  const h = await p.evaluate(()=>document.body.scrollHeight);
  for(let y=0;y<h;y+=800){ await p.evaluate(yy=>window.scrollTo({top:yy,behavior:'instant'}),y); await new Promise(r=>setTimeout(r,180)); }
  await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await new Promise(r=>setTimeout(r,600));
  await p.screenshot({path:'c2-'+f.replace('.html','')+'.png',fullPage:true});
  console.log(f, 'ok | title:', (await p.title()).slice(0,60));
}
await b.close();
