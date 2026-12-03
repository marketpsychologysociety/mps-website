(()=>{'use strict';
const status=document.getElementById('nrNewsStatus'),grid=document.getElementById('nrNewsGrid');
const endpoint=window.MPS_CONFIG&&window.MPS_CONFIG.webApp&&window.MPS_CONFIG.webApp.endpoint;
const text=(value,max)=>String(value||'').slice(0,max||500);
const safeHttps=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:''}catch(_){return''}};
const dateLabel=value=>{const d=new Date(value);return isNaN(d.getTime())?'':d.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB'};
function render(items){
 grid.replaceChildren();
 if(!items.length){status.textContent='Belum ada teaser publik yang disetujui. Silakan kembali lagi nanti.';return}
 status.textContent=items.length+' teaser publik · Analisis lengkap hanya untuk member VIP.';const latestSummary=document.getElementById('nrLatestSummary');if(latestSummary){const first=items[0]||{};latestSummary.textContent=text(first.Summary||first.Title||'Ringkasan belum tersedia.',500)}
 items.forEach(item=>{
  const card=document.createElement('article');card.className='nr-news-card';
  const meta=document.createElement('div');meta.className='nr-news-meta';meta.textContent=text(item.Category||'MARKET NEWS',80)+' · '+text(item.Source||'MPS',100);
  const title=document.createElement('h3');title.textContent=text(item.Title||'Market update',160);
  const summary=document.createElement('p');summary.textContent=text(item.Summary||'Ringkasan belum tersedia.',280);const imageUrl=safeHttps(item.ImageURL||item.ThumbnailURL);if(imageUrl){const image=document.createElement('img');image.src=imageUrl;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.style.cssText='width:100%;max-height:150px;object-fit:cover;border-radius:8px;margin:0 0 10px';card.append(image)}
  const date=document.createElement('div');date.className='nr-news-meta';date.textContent=dateLabel(item.PublishedAt)||'Tanggal publikasi belum tersedia';
  card.append(meta,title,summary,date);
  const url=safeHttps(item.SourceURL);if(url){const a=document.createElement('a');a.className='nr-news-link';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='BACA SUMBER ASLI';card.append(a)}
  grid.append(card);
 });
}
async function load(){
 if(!endpoint){status.textContent='Endpoint berita publik belum dikonfigurasi.';return}
 try{
  const url=new URL(endpoint);url.searchParams.set('publicNews','1');url.searchParams.set('_',String(Date.now()));
  const response=await fetch(url.href,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'follow'});
  if(!response.ok)throw new Error('Feed tidak tersedia.');
  const data=JSON.parse(await response.text());
  if(!data||data.ok!==true||!Array.isArray(data.news))throw new Error('Format teaser tidak valid.');
  render(data.news);
 }catch(error){status.textContent='Teaser berita belum dapat dimuat saat ini. Coba muat ulang halaman atau periksa sumber resmi di bawah.';}
}
load();
})();