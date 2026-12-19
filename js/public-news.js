(()=>{'use strict';
const status=document.getElementById('nrNewsStatus'),grid=document.getElementById('nrNewsGrid');
const endpoint=window.MPS_CONFIG&&window.MPS_CONFIG.webApp&&window.MPS_CONFIG.webApp.endpoint;
const text=(value,max)=>String(value||'').slice(0,max||500);
const safeHttps=value=>{try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:''}catch(_){return''}};
const dateLabel=value=>{const d=new Date(value);return isNaN(d.getTime())?'':d.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB'};
function render(items){
 grid.replaceChildren();
 const hiGrid=document.getElementById('nrHighImpactGrid'),hiStatus=document.getElementById('nrHighImpactStatus');
 const isHighImpact=item=>{const v=String(item.ImpactLevel||item.Impact||item.Importance||item.Priority||item.NewsImpact||'').toLowerCase();return item.HighImpact===true||item.HighImpact==='true'||/high|tinggi|merah|3/.test(v)};
 const pct=value=>{const n=Number(value);return value!==null&&value!==''&&Number.isFinite(n)&&n>=0&&n<=100?n:null};
 const bullOf=item=>pct(item.BullishPercent??item.BullishPct??item.SentimentBullishPercent??item.bullishPercent);
 const bearOf=item=>pct(item.BearishPercent??item.BearishPct??item.SentimentBearishPercent??item.bearishPercent);
 const high=items.filter(isHighImpact);hiGrid?.replaceChildren();
 if(hiStatus)hiStatus.hidden=high.length>0;
 const validPairs=high.map(item=>({bull:bullOf(item),bear:bearOf(item)})).filter(x=>x.bull!==null&&x.bear!==null);
 if(window.nrStage)window.nrStage.update(items);
 high.forEach(item=>{
  const card=document.createElement('article');card.className='nr-hi-card';
  const tag=document.createElement('div');tag.className='nr-hi-tag';tag.textContent='⚠ HIGH IMPACT · '+text(item.Category||'MARKET',50).toUpperCase();
  const title=document.createElement('h3');title.textContent=text(item.Title||'High impact market update',180);
  const summary=document.createElement('p');summary.textContent=text(item.Summary||'Ringkasan belum tersedia.',320);
  const ratio=document.createElement('div');ratio.className='nr-hi-ratio';
  const bull=bullOf(item),bear=bearOf(item);
  const b1=document.createElement('div');b1.className='bull';b1.innerHTML='<b>'+(bull===null?'—':bull+'%')+'</b><span>BULLISH</span>';
  const b2=document.createElement('div');b2.className='bear';b2.innerHTML='<b>'+(bear===null?'—':bear+'%')+'</b><span>BEARISH</span>';
  ratio.append(b1,b2);card.append(tag,title,summary,ratio);
  const meta=document.createElement('p');meta.textContent=bull===null||bear===null?'Persentase sentimen belum disediakan oleh sumber data.':'Rasio sentimen sesuai data feed publik.';card.append(meta);
  const url=safeHttps(item.SourceURL);if(url){const a=document.createElement('a');a.className='nr-news-link';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='BUKA SUMBER BERITA';card.append(a)}
  hiGrid?.append(card);
 });
 if(!high.length&&hiStatus)hiStatus.textContent='Belum ada berita berlabel High Impact pada feed publik. Berita berdampak tinggi akan muncul otomatis setelah ditandai pada data feed.';
 if(high.length&&validPairs.length===0&&hiStatus){hiStatus.hidden=false;hiStatus.textContent='Berita High Impact tersedia, tetapi persentase bullish/bearish belum disertakan oleh sumber data. Tidak ada angka rekaan.'}
 if(!items.length){status.textContent='Belum ada teaser publik yang disetujui. Silakan kembali lagi nanti.';return}
 status.textContent=items.length+' teaser publik · Analisis lengkap hanya untuk member VIP.';const latestSummary=document.getElementById('nrLatestSummary');if(latestSummary){const first=items[0]||{};latestSummary.textContent=text(first.Summary||first.Title||'Ringkasan belum tersedia.',500)}
 items.forEach(item=>{
  const card=document.createElement('article');card.className='nr-news-card';
  const meta=document.createElement('div');meta.className='nr-news-meta';meta.textContent=text(item.Category||'MARKET NEWS',80)+' · '+text(item.Source||'GARUDA-X',100);
  const title=document.createElement('h3');title.textContent=text(item.Title||'Market update',160);
  const summary=document.createElement('p');summary.textContent=text(item.Summary||'Ringkasan belum tersedia.',280);const imageUrl=safeHttps(item.ImageURL||item.ThumbnailURL);if(imageUrl){const image=document.createElement('img');image.src=imageUrl;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.style.cssText='width:100%;max-height:150px;object-fit:cover;border-radius:8px;margin:0 0 10px';card.append(image)}
  const date=document.createElement('div');date.className='nr-news-meta';date.textContent=dateLabel(item.PublishedAt)||'Tanggal publikasi belum tersedia';
  card.append(meta,title,summary,date);
  const url=safeHttps(item.SourceURL);if(url){const a=document.createElement('a');a.className='nr-news-link';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='BACA SUMBER ASLI';card.append(a)}
  grid.append(card);
 });
}
let loading=false,lastLoadedAt=null;
const refreshBtn=document.getElementById('nrRefreshBtn'),refreshTime=document.getElementById('nrRefreshTime');
function setRefreshState(active,label){
 if(refreshBtn){refreshBtn.disabled=active;refreshBtn.textContent=active?'↻ MEMUAT BERITA…':'↻ REFRESH BERITA';refreshBtn.style.opacity=active?'.65':'1';refreshBtn.setAttribute('aria-busy',active?'true':'false')}
 if(label&&refreshTime)refreshTime.textContent=label;
}
async function load(){
 if(loading)return;loading=true;setRefreshState(true,'Menghubungi sumber berita publik…');
 if(!endpoint){status.textContent='Endpoint berita publik belum dikonfigurasi.';setRefreshState(false,'Feed belum dikonfigurasi');loading=false;return}
 try{
  const url=new URL(endpoint);url.searchParams.set('publicNews','1');url.searchParams.set('_',String(Date.now()));
  const response=await fetch(url.href,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'follow'});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const data=JSON.parse(await response.text());
  if(!data||data.ok!==true||!Array.isArray(data.news))throw new Error('Format teaser tidak valid.');
  render(data.news);
  lastLoadedAt=new Date();
  setRefreshState(false,'Diperbarui: '+lastLoadedAt.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'})+' WIB');
 }catch(error){
  status.textContent='Berita belum dapat dimuat. Periksa koneksi atau coba Refresh Berita kembali.';
  setRefreshState(false,lastLoadedAt?'Gagal refresh · data terakhir '+lastLoadedAt.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jakarta'})+' WIB':'Sumber berita belum tersedia');
 }finally{loading=false}
}
refreshBtn?.addEventListener('click',load);

load();
})();