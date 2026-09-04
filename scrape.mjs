import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import https from 'https';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = path.resolve('assets/gmb');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const dl = (url, file) => new Promise((res) => {
  const f = fs.createWriteStream(file);
  https.get(url, (r) => { r.pipe(f); f.on('finish', () => f.close(() => res(true))); })
    .on('error', () => res(false));
});
const bump = (u) => u.replace(/=w\d+-h\d+.*$/, '=w1200-h1200').replace(/=s\d+-.*$/, '=s400');

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox','--disable-blink-features=AutomationControlled','--window-size=1400,1000','--lang=en-US'],
});
const page = await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36');
await page.setViewport({ width: 1400, height: 1000 });
// dismiss EU consent preemptively
await page.setCookie({ name: 'SOCS', value: 'CAISHAgBEhJnd3NfMjMwODA5LTBfUFYQ0N0MYAgaAmVu', domain: '.google.com' });

async function findPlace() {
  const q = 'https://www.google.com/maps/search/Mana+Painting+Services+Miami';
  await page.goto(q, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(4000);
  // If a results list appears, click first result
  const clicked = await page.evaluate(() => {
    const a = document.querySelector('a.hfpxzc');
    if (a) { a.click(); return true; }
    return false;
  });
  await sleep(4000);
  return clicked;
}

console.log('→ Opening Google Maps…');
await findPlace();
console.log('→ URL:', page.url());

// ---- REVIEWS ----
console.log('→ Opening reviews tab…');
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button, [role=tab]')];
  const r = btns.find(b => /review/i.test(b.getAttribute('aria-label')||'') || /review/i.test(b.textContent||''));
  if (r) r.click();
});
await sleep(4000);

// scroll the reviews panel until it stops growing
let prev = 0;
for (let i=0;i<25;i++){
  const n = await page.evaluate(() => {
    const cards = document.querySelectorAll('div.jftiEf');
    if (cards.length){
      // find scrollable ancestor and scroll last card into view
      let el = cards[cards.length-1];
      while (el && el !== document.body){
        const oy = getComputedStyle(el).overflowY;
        if ((oy==='auto'||oy==='scroll') && el.scrollHeight>el.clientHeight){ el.scrollTop = el.scrollHeight; break; }
        el = el.parentElement;
      }
      cards[cards.length-1].scrollIntoView({block:'end'});
    }
    return cards.length;
  });
  if (n === prev && i>4) break;
  prev = n;
  await sleep(1100);
}
// expand "More" buttons
await page.evaluate(() => document.querySelectorAll('button.w8nwRe').forEach(b=>b.click()));
await sleep(1200);

const reviews = await page.evaluate(() => {
  const out = [];
  document.querySelectorAll('div.jftiEf').forEach(card => {
    const name = card.querySelector('.d4r55')?.textContent?.trim();
    const text = card.querySelector('.wiI7pd')?.textContent?.trim() || '';
    const when = card.querySelector('.rsqaWe')?.textContent?.trim() || '';
    const stars = card.querySelectorAll('.kvMYJc [aria-hidden=true].elGi1d, .kvMYJc span.hCCjke.google-symbols.NhBTye.elGi1d').length
                  || (card.querySelector('.kvMYJc')?.getAttribute('aria-label')?.match(/\d/)?.[0]) || 5;
    const av = card.querySelector('img.NBa7we')?.src || '';
    if (name) out.push({ name, text, when, stars: +stars || 5, avatar: av });
  });
  return out;
});
console.log(`→ Found ${reviews.length} reviews`);

// ---- PHOTOS ----
console.log('→ Collecting photos…');
// go back to the place overview first, then open Photos
await page.evaluate(() => {
  const back = document.querySelector('button[aria-label*="Back"], button.hYBOP');
  if (back) back.click();
});
await sleep(2500);
await page.evaluate(() => {
  const cand = [...document.querySelectorAll('button, [role=tab], a')]
    .filter(x => { const l=(x.getAttribute('aria-label')||'')+' '+(x.textContent||''); return /photo|see all|all photos/i.test(l) && !/add|write/i.test(l); });
  if (cand[0]) cand[0].click();
});
await sleep(3500);
let photos = new Set();
for (let i=0;i<14;i++){
  await page.evaluate(() => {
    const cards = document.querySelectorAll('div[role=main] a, div[role=main] button');
    const last = cards[cards.length-1];
    if (last) last.scrollIntoView({block:'end'});
    (document.scrollingElement||document.body).scrollBy(0,1600);
  });
  const batch = await page.evaluate(() => {
    const urls = [];
    document.querySelectorAll('div[role=main] img, div[role=main] a, div[role=main] button').forEach(el => {
      const s = el.src || (getComputedStyle(el).backgroundImage.match(/url\("(.+?)"\)/)?.[1]);
      if (s && s.includes('googleusercontent') && !/=w\d{2}-|=s(32|40|48|60|72)-|a-\/|\/a\//.test(s)) urls.push(s);
    });
    return urls;
  });
  batch.forEach(u => photos.add(u));
  await sleep(900);
}
photos = [...photos];
console.log(`→ Found ${photos.length} candidate photos`);

// download avatars + photos
const revClean = [];
for (const r of reviews) {
  let avatarFile = '';
  if (r.avatar && r.avatar.includes('googleusercontent')) {
    const fn = `avatar-${revClean.length+1}.jpg`;
    if (await dl(bump(r.avatar), path.join(OUT, fn))) avatarFile = `assets/gmb/${fn}`;
  }
  revClean.push({ ...r, avatarFile });
}
let saved = [];
for (let i=0;i<Math.min(photos.length, 12); i++) {
  const fn = `photo-${i+1}.jpg`;
  if (await dl(bump(photos[i]), path.join(OUT, fn))) saved.push(`assets/gmb/${fn}`);
}

fs.writeFileSync(path.join(OUT,'data.json'), JSON.stringify({ reviews: revClean, photos: saved }, null, 2));
console.log(`✓ Saved ${revClean.length} reviews, ${saved.length} photos → assets/gmb/data.json`);
await browser.close();
