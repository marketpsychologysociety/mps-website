(()=>{'use strict';
/* News & Review — teaser berita publik + sentimen. Hanya data dari endpoint publik MPS (?publicNews=1).
   Sentimen: dipakai HANYA bila backend mengirim data.sentiment yang valid. Jika tidak, tampil "Data tidak tersedia". */
const status=document.getElementById('nrNewsStatus'),grid=document.getElementById('nrNewsGrid');
const endpoint=window.MPS_CONFIG&&window.MPS_CONFIG.webApp&&window.MPS_CONFIG.webApp.endpoint;
const text=(value,max)=>String(value||'').slice(0,max||500);
const safeHttps=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:''}catch(_){return''}};
const dateLabel=value=>{const d=new Date(value);return isNaN(d.getTime())?'':d.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB'};
const $=id=>document.getElementById(id);
const CATS=[
 {key:'all',label:'Semua Berita',re:null},
 {key:'eco',label:'Ekonomi',re:/ekonomi|econom|makro|macro|inflasi|inflation|cpi|pce|nfp|fomc|fed\b|gdp|pdb|suku bunga|interest|payroll|tenaga kerja/i},
 {key:'fx',label:'Forex',re:/forex|\bfx\b|currenc|mata uang|dolar|dollar|\busd\b|\beur\b|\bgbp\b|\bjpy\b|dxy/i},
 {key:'gold',label:'Gold/XAUUSD',re:/gold|xau|emas|bullion/i},
 {key:'crypto',label:'Crypto',re:/crypto|kripto|bitcoin|\bbtc\b|\beth\b|ethereum/i},
 {key:'analysis',label:'Analisis Pasar',re:/analisis|analysis|review|outlook|market analysis|ulasan/i}
];
const INIT=6;
let all=[],active='all',expanded=false;
const haystack=i=>text(i.Category,80)+' '+text(i.Title,160);
const inCat=(i,c)=>!c.re||c.re.test(haystack(i));

/* ---- Sentimen ---- */
function readSentiment(d){
 const s=d&&d.sentiment;if(!s||typeof s!=='object')return null;
 const b=Number(s.bullish),r=Number(s.bearish);
 if(!isFinite(b)||!isFinite(r)||b<0||r<0||b>100||r>100)return null;
 const sum=b+r;if(sum<99||sum>101)return null;
 return{b:b,r:r,asOf:text(s.asOf,40),source:text(s.source,80),summary:text(s.summary,300)};
}
function renderSentiment(s){
 const box=$('rdSent');if(!box)return;
 const set=(id,v)=>{const e=$(id);if(e)e.textContent=v};
 const bull=$('rdBull'),bear=$('rdBear');
 if(!s){
  box.classList.add('is-empty');box.classList.remove('is-live');
  set('rdBullVal','—');set('rdBearVal','—');set('rdBiasPos','—');set('rdBiasNeg','—');
  set('rdLiveTxt','Data tidak tersedia');
  set('rdSumTxt','Sumber data sentimen belum terhubung pada feed publik MPS, sehingga persentase tidak ditampilkan. Tidak ada angka perkiraan yang dipakai.');
  set('rdSrc','Persentase akan muncul otomatis setelah backend MPS menyediakan data sentimen terverifikasi.');
  return;
 }
 const f=n=>n.toFixed(1);
 box.classList.remove('is-empty');box.classList.add('is-live');
 if(bull)bull.style.setProperty('--pct',String(s.b));if(bear)bear.style.setProperty('--pct',String(s.r));
 set('rdBullVal',f(s.b));set('rdBearVal',f(s.r));set('rdBiasPos',f(s.b)+'%');set('rdBiasNeg',f(s.r)+'%');
 set('rdLiveTxt',s.asOf?('Data sentimen · '+(dateLabel(s.asOf)||s.asOf)):'Data sentimen tersedia');
 set('rdSumTxt',s.summary||'Ringkasan sentimen belum disertakan oleh sumber data.');
 set('rdSrc',s.source?('Sumber: '+s.source):'');
}
function candles(){
 const svg=$('rdCandles');if(!svg||svg.childNodes.length)return;
 const ns='http://www.w3.org/2000/svg',pat=[[40,30,60],[55,20,40],[35,45,55],[60,25,35],[30,50,65],[48,35,45],[62,20,30],[38,42,58]];
 for(let side=0;side<2;side++)pat.forEach((p,k)=>{
  const x=side?560+k*20:20+k*20,up=(k+side)%3!==0,col=up?'#22ff7a':'#ff3350';
  const w=document.createElementNS(ns,'line');w.setAttribute('x1',x+4);w.setAttribute('x2',x+4);w.setAttribute('y1',150-p[0]-p[1]);w.setAttribute('y2',150-p[0]+p[2]);w.setAttribute('stroke',col);w.setAttribute('stroke-width','1.5');
  const b=document.createElementNS(ns,'rect');b.setAttribute('x',x);b.setAttribute('width',8);b.setAttribute('y',150-p[0]-p[1]/2);b.setAttribute('height',p[1]);b.setAttribute('rx',1);b.setAttribute('fill',col);
  svg.append(w,b);
 });
}

/* ---- Thumbnail ilustratif per kategori (bukan foto berita) ---- */
function thumb(item){
 const ns='http://www.w3.org/2000/svg',h=haystack(item);
 const key=(CATS.find(c=>c.key!=='all'&&c.re.test(h))||{key:'all'}).key;
 const hue={all:'#27dfff',eco:'#6aa8ff',fx:'#8a5cff',gold:'#ffc83c',crypto:'#ff9a3c',analysis:'#ff4fd8'}[key];
 const glyph={all:'M10 40l14-14 10 8 16-20',eco:'M8 44V24m12 20V14m12 30V30m12 14V18',fx:'M12 18h30l-8-8m8 28H18l8 8',gold:'M10 38l8-14h24l8 14z',crypto:'M30 10v40m-10-30h16a7 7 0 010 14H20m0 0h18a7 7 0 010 14H20',analysis:'M10 44l12-16 10 8 18-24'}[key];
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 60 54');svg.setAttribute('class','rd-thumb');svg.setAttribute('preserveAspectRatio','xMidYMid slice');svg.setAttribute('aria-hidden','true');
 const bg=document.createElementNS(ns,'rect');bg.setAttribute('width','60');bg.setAttribute('height','54');bg.setAttribute('fill','#071026');
 const gl=document.createElementNS(ns,'circle');gl.setAttribute('cx','30');gl.setAttribute('cy','46');gl.setAttribute('r','34');gl.setAttribute('fill',hue);gl.setAttribute('opacity','.16');
 const p=document.createElementNS(ns,'path');p.setAttribute('d',glyph);p.setAttribute('fill','none');p.setAttribute('stroke',hue);p.setAttribute('stroke-width','3');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');
 svg.append(bg,gl,p);return svg;
}

/* ---- Daftar berita ---- */
function makeCard(item){
 const card=document.createElement('article');card.className='rd-ncard nr-news-card';
 const body=document.createElement('div');body.className='rd-nbody';
 const chips=document.createElement('div');chips.className='rd-chips';
 const c1=document.createElement('span');c1.className='rd-chip';c1.textContent=text(item.Category||'MARKET NEWS',80).toUpperCase();chips.append(c1);
 const ver=text(item.Verification,80);if(ver){const c2=document.createElement('span');c2.className='rd-chip ok';c2.textContent=ver.toUpperCase();chips.append(c2)}
 const title=document.createElement('h3');title.textContent=text(item.Title||'Market update',160);
 const summary=document.createElement('p');summary.textContent=text(item.Summary||'Ringkasan belum tersedia.',280);
 const meta=document.createElement('div');meta.className='rd-meta';
 const src=document.createElement('span');src.textContent=text(item.Source||'MPS',100);
 const dt=document.createElement('span');dt.textContent=dateLabel(item.PublishedAt)||'Tanggal publikasi belum tersedia';
 meta.append(src,dt);body.append(chips,title,summary,meta);
 const url=safeHttps(item.SourceURL);
 if(url){const a=document.createElement('a');a.className='rd-link nr-news-link';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='BACA SUMBER ASLI ↗';body.append(a)}
 card.append(thumb(item),body);return card;
}
function render(){
 const cat=CATS.find(c=>c.key===active)||CATS[0];
 const list=all.filter(i=>inCat(i,cat));
 grid.replaceChildren();
 const btn=$('rdAllBtn');
 if(!all.length){status.textContent='Belum ada teaser publik yang disetujui. Silakan kembali lagi nanti.';if(btn)btn.hidden=true;return}
 if(!list.length){const e=document.createElement('div');e.className='rd-empty';e.textContent='Belum ada berita pada kategori "'+cat.label+'". Coba kategori lain atau Semua Berita.';grid.append(e);status.textContent=all.length+' teaser publik · kategori ini kosong.';if(btn)btn.hidden=true;return}
 const shown=expanded?list:list.slice(0,INIT);
 shown.forEach(i=>grid.append(makeCard(i)));
 status.textContent=list.length+' teaser publik'+(cat.key==='all'?'':' · '+cat.label)+' · Analisis lengkap hanya untuk member VIP.';
 if(btn){btn.hidden=list.length<=INIT;btn.textContent=expanded?'Tampilkan Lebih Sedikit':'Lihat Semua Berita ('+list.length+')';btn.setAttribute('aria-expanded',expanded?'true':'false')}
}
function buildTabs(){
 const bar=$('rdTabs');if(!bar)return;bar.replaceChildren();
 CATS.forEach((c,idx)=>{
  const b=document.createElement('button');b.type='button';b.className='rd-tab';b.setAttribute('role','tab');b.dataset.cat=c.key;
  b.setAttribute('aria-selected',c.key===active?'true':'false');b.tabIndex=c.key===active?0:-1;
  const n=all.filter(i=>inCat(i,c)).length;b.textContent=c.label;const em=document.createElement('em');em.textContent=String(n);b.append(em);
  b.addEventListener('click',()=>{active=c.key;expanded=false;buildTabs();render()});
  b.addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;const d=e.key==='ArrowRight'?1:-1,nx=CATS[(idx+d+CATS.length)%CATS.length];active=nx.key;expanded=false;buildTabs();render();const t=bar.querySelector('[data-cat="'+nx.key+'"]');if(t)t.focus()});
  bar.append(b);
 });
}
async function load(){
 candles();
 const allBtn=$('rdAllBtn');if(allBtn)allBtn.addEventListener('click',()=>{expanded=!expanded;render()});
 renderSentiment(null);buildTabs();
 if(!endpoint){status.textContent='Endpoint berita publik belum dikonfigurasi.';return}
 try{
  const url=new URL(endpoint);url.searchParams.set('publicNews','1');url.searchParams.set('_',String(Date.now()));
  const response=await fetch(url.href,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'follow'});
  if(!response.ok)throw new Error('Feed tidak tersedia.');
  const data=JSON.parse(await response.text());
  if(!data||data.ok!==true||!Array.isArray(data.news))throw new Error('Format teaser tidak valid.');
  all=data.news;renderSentiment(readSentiment(data));buildTabs();render();
 }catch(error){status.textContent='Teaser berita belum dapat dimuat saat ini. Coba muat ulang halaman atau periksa sumber resmi di bawah.';}
}
load();
})();
