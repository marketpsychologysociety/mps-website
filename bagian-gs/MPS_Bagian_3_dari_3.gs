function apiAdminSaveCalendarEvent(session, payload) {
  requireSuperAdmin_(session); payload = payload || {};
  const name = clean_(payload.eventName,140), date = parseOptionalDate_(payload.eventDate);
  const time = clean_(payload.eventTime,20), impact = String(payload.impact||'Medium');
  if (!name || !date || !/^\d{2}:\d{2}$/.test(time) || ['Low','Medium','High'].indexOf(impact)<0) throw new Error('Nama event, tanggal, waktu WIB, atau dampak tidak valid.');
  const source = String(payload.sourceUrl||'').trim(),status=String(payload.status||'Draft');
  if (source && !validHttpsUrl_(source)) throw new Error('URL sumber harus menggunakan HTTPS.');
  if(!['Draft','Published','Hidden'].includes(status))throw new Error('Status event tidak valid.');
  if(status==='Published'&&!validHttpsUrl_(source))throw new Error('Event kalender harus memiliki URL sumber HTTPS sebelum dipublikasikan.');
  const sh = getMpsContentSheet_(MPS_CONTENT.calendarSheet,MPS_CONTENT.calendarHeaders);
  const id = clean_(payload.id,60) || ('E-'+Utilities.getUuid().slice(0,12).toUpperCase());
  const row = [id,date,time,sheetText_(clean_(payload.country||'United States',50)),sheetText_(name),impact,sheetText_(clean_(payload.forecast,80)),sheetText_(clean_(payload.previous,80)),sheetText_(clean_(payload.actual,80)),sheetText_(source),status,new Date()];
  upsertMpsContentRow_(sh,id,row);
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');recordMpsAudit_(adminRole_(session),adminActorRef_(session),'CALENDAR_EVENT_SAVED',id,'SUCCESS','Jadwal ekonomi diperbarui.');
  return {ok:true,id:id,message:'Event kalender berhasil disimpan.'};
}

function apiAdminSavePartnerAd(session, payload) {
  requireSuperAdmin_(session); payload = payload || {};
  const brand = clean_(payload.brand,100), title = clean_(payload.title,140), target = String(payload.targetUrl||'').trim();
  const image = String(payload.imageUrl||'').trim();
  if (!brand || !title || !validHttpsUrl_(target)) throw new Error('Nama brand, judul, dan tautan HTTPS wajib diisi.');
  if (image && !validHttpsUrl_(image)) throw new Error('URL gambar harus menggunakan HTTPS.');
  const startAt = parseOptionalDate_(payload.startAt), endAt = parseOptionalDate_(payload.endAt);
  if (startAt && endAt && endAt.getTime() < startAt.getTime()) throw new Error('Akhir tayang iklan tidak boleh lebih awal dari mulai tayang.');
  const sh = getMpsContentSheet_(MPS_CONTENT.adsSheet,MPS_CONTENT.adsHeaders);
  const id = clean_(payload.id,60) || ('AD-'+Utilities.getUuid().slice(0,12).toUpperCase());
  const existing = findMpsContentRow_(sh,id), created = existing ? sh.getRange(existing,2).getValue() : new Date();
  const row = [id,created,sheetText_(brand),sheetText_(title),sheetText_(clean_(payload.description,500)),sheetText_(image),sheetText_(target),sheetText_(clean_(payload.placement||'Main',30)),startAt,endAt,String(payload.status||'Active')==='Hidden'?'Hidden':'Active',existing?Number(sh.getRange(existing,12).getValue()||0):0,new Date()];
  upsertMpsContentRow_(sh,id,row);
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
  return {ok:true,id:id,message:'Partner ad berhasil disimpan.'};
}

function apiAdminSaveVipBriefing(session, payload) {
  requireSuperAdmin_(session); payload = payload || {};
  const title = clean_(payload.title,140), body = cleanNewsText_(payload.body,5000);
  if (!title || !body) throw new Error('Judul dan isi briefing wajib diisi.');
  const source = String(payload.sourceUrl||'').trim(),status=String(payload.status||'Draft');
  if (source && !validHttpsUrl_(source)) throw new Error('URL sumber harus menggunakan HTTPS.');
  if(!['Draft','Published','Hidden'].includes(status))throw new Error('Status briefing tidak valid.');
  if(status==='Published'&&!source)throw new Error('VIP briefing Published wajib memiliki sumber atau referensi HTTPS.');
  const sh = getMpsContentSheet_(MPS_CONTENT.briefingSheet,MPS_CONTENT.briefingHeaders);
  const id = clean_(payload.id,60) || ('VIP-'+Utilities.getUuid().slice(0,12).toUpperCase());
  const existing = findMpsContentRow_(sh,id), created = existing ? sh.getRange(existing,2).getValue() : new Date();
  upsertMpsContentRow_(sh,id,[id,created,sheetText_(title),sheetText_(clean_(payload.category||'Market Intelligence',50)),sheetText_(cleanNewsText_(payload.summary,500)),sheetText_(body),sheetText_(source),status,new Date()]);
  recordMpsAudit_(adminRole_(session),adminActorRef_(session),'VIP_BRIEFING_SAVED',id,'SUCCESS','VIP briefing diperbarui.');
  return {ok:true,id:id,message:'Briefing VIP berhasil disimpan.'};
}

function apiAdminUpdateApprovedAd(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const id=clean_(payload.adId,60),title=clean_(payload.title,140),description=cleanNewsText_(payload.description,500),image=String(payload.imageUrl||'').trim(),target=String(payload.targetUrl||'').trim();
  if(!id||!title||!validHttpsUrl_(target)||(image&&!validHttpsUrl_(image)))throw new Error('Data iklan tidak valid.');
  const start=parseOptionalDate_(payload.startAt),end=parseOptionalDate_(payload.endAt);if(start&&end&&end.getTime()<start.getTime())throw new Error('Akhir tayang tidak boleh lebih awal dari mulai tayang.');
  const placement=clean_(payload.placement||'Public Home',40);if(!['Public Home','Website publik','Member Area','VIP Community'].includes(placement))throw new Error('Placement iklan tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=getMpsContentSheet_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers),row=sh?findMpsContentRow_(sh,id):0;if(!row)throw new Error('Iklan tidak ditemukan.');
    const v=sh.getRange(row,1,1,MPS_APPROVED_ADS.headers.length).getValues()[0];if(String(v[12])!=='Paid')throw new Error('Iklan yang belum lunas tidak dapat diperbarui atau ditayangkan.');
    const values=[sheetText_(title),sheetText_(description),sheetText_(image),sheetText_(target),placement,start,end,v[11],v[12],v[13],new Date()];
    sh.getRange(row,5,1,11).setValues([values]);removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'AD_UPDATED',id,'SUCCESS','Materi, placement, atau jadwal iklan diperbarui.');return {ok:true,message:'Materi, placement, atau jadwal iklan diperbarui.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
  }finally{lock.releaseLock();}
}

function apiAdminSetContentStatus(session,type,id,status) {
  requireSuperAdmin_(session);
  const map={news:[MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders,8],announcement:[MPS_ANNOUNCEMENTS.sheet,MPS_ANNOUNCEMENTS.headers,10],calendar:[MPS_CONTENT.calendarSheet,MPS_CONTENT.calendarHeaders,11],ad:[MPS_CONTENT.adsSheet,MPS_CONTENT.adsHeaders,11],approvedAd:[MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers,12],vipTickerEvent:[MPS_VIP_TICKER_EVENTS.sheet,MPS_VIP_TICKER_EVENTS.headers,6],briefing:[MPS_CONTENT.briefingSheet,MPS_CONTENT.briefingHeaders,8]};
  const cfg=map[String(type||'')];if(!cfg)throw new Error('Jenis konten tidak valid.');
  const allowed=type==='ad'?['Active','Hidden']:type==='approvedAd'?['Approved','Hidden']:type==='vipTickerEvent'?['Visible','Hidden']:type==='briefing'||type==='calendar'||type==='announcement'?['Draft','Published','Hidden']:['Hidden','Review'];
  if(allowed.indexOf(String(status))<0)throw new Error(type==='news'&&status==='Published'?'Publikasi berita harus melalui News Review agar analisis, sumber, dan verifikasi diperiksa.':'Status konten tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=getMpsContentSheet_(cfg[0],cfg[1]),row=sh?findMpsContentRow_(sh,id):0;if(!row)throw new Error('Konten tidak ditemukan.');
    const values=sh.getRange(row,1,1,cfg[1].length).getDisplayValues()[0];
    if(status==='Published'&&type==='calendar'){
      if(!String(values[4]||'').trim()||!['High','Medium','Low'].includes(String(values[5]||''))||!dateMs_(values[1]))throw new Error('Event kalender wajib memiliki tanggal, nama event, dan tingkat dampak yang valid.');
      if(!validHttpsUrl_(values[9]))throw new Error('Event kalender harus memiliki sumber HTTPS sebelum dipublikasikan.');
    }
    if(status==='Published'&&type==='briefing'){
      if(!String(values[2]||'').trim()||!String(values[4]||'').trim()||!String(values[5]||'').trim())throw new Error('VIP briefing wajib memiliki judul, ringkasan, dan isi.');
      if(!validHttpsUrl_(values[6]))throw new Error('VIP briefing harus memiliki sumber HTTPS sebelum dipublikasikan.');
    }
    if(status==='Published'&&type==='announcement'){
      if(!String(values[2]||'').trim()||!String(values[4]||'').trim()||!['PUBLIC','VIP','BOTH'].includes(String(values[5]||'')))throw new Error('Pengumuman harus memiliki judul, isi, dan audience yang valid sebelum dipublikasikan.');
    }
    if(status==='Active'&&type==='ad'){
      if(!String(values[2]||'').trim()||!String(values[3]||'').trim()||!validHttpsUrl_(values[6]))throw new Error('Partner ad wajib memiliki brand, judul, dan URL tujuan HTTPS yang valid.');
      if(values[5]&&!validHttpsUrl_(values[5]))throw new Error('URL gambar partner ad harus HTTPS.');
    }
    if(status==='Approved'&&type==='approvedAd'){
      if(String(values[12]||'')!=='Paid')throw new Error('Iklan hanya dapat diaktifkan jika pembayaran berstatus Paid.');
      if(!validHttpsUrl_(values[7]))throw new Error('Iklan harus memiliki URL tujuan HTTPS yang valid.');
      if(!['Public Home','Website publik','Member Area','VIP Community'].includes(String(values[8]||'')))throw new Error('Placement iklan tidak valid.');
    }
    sh.getRange(row, cfg[2]).setValue(status);removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
    recordMpsAudit_(adminRole_(session),adminActorRef_(session),'CONTENT_STATUS_CHANGED',String(type)+':'+String(id),'SUCCESS','Status konten diubah menjadi '+status+'.');
    return {ok:true,message:'Status konten diperbarui.'};
  }finally{lock.releaseLock();}
}

function apiTrackPartnerClick(id,session) {
  const adId=clean_(id,60);if(!/^AD-[A-F0-9-]{8,}$/i.test(adId))return {ok:false};
  // Bound public traffic before any Spreadsheet read, including syntactically valid unknown IDs.
  consumeRateLimit_('mps_ad_click_global',1200,60,'Terlalu banyak klik iklan.');
  const sh=getMpsContentSheet_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers),row=sh?findMpsContentRow_(sh,adId):0;
  if(!row)return {ok:false};
  const v=sh.getRange(row,1,1,MPS_APPROVED_ADS.headers.length).getValues()[0],placement=String(v[8]||'');
  if(String(v[11])!=='Approved'||String(v[12])!=='Paid'||!isWithinWindow_(v[9],v[10]))return {ok:false};
  if(['Member Area','VIP Community'].includes(placement)){
    let allowed=false;
    try { if(placement==='VIP Community') requireVipMember_(session); else requireMember_(session); allowed=true; }
    catch(e) { try { requireAdmin_(session); allowed=true; } catch(ignore) {} }
    if(!allowed)throw new Error(placement==='VIP Community'?'Iklan ini khusus member MPS VIP yang sudah terverifikasi.':'Iklan ini hanya dapat dibuka oleh member MPS.');
  }
  if(!['Public Home','Website publik','Member Area','VIP Community'].includes(placement))return {ok:false};
  consumeRateLimit_('mps_ad_click_'+sha256_(adId).slice(0,20),600,60,'Terlalu banyak klik.');

  const lock=LockService.getScriptLock();lock.waitLock(5000);
  try{sh.getRange(row,14).setValue(Number(sh.getRange(row,14).getValue()||0)+1);}finally{lock.releaseLock();}
  return {ok:true};
}

/**
 * Read-only lookup for optional content sheets. Missing and existing-but-empty
 * tabs are both treated as an empty dataset. This function MUST NOT create tabs,
 * write headers, format cells, or acquire locks; schema creation belongs only
 * to the explicit Super Admin provisioning endpoints.
 */
/* ========================================================================
 * MPS TRADING JOURNAL — kontrak API untuk Index.html (halaman "journal").
 * Hanya member aktif (requireMember_). Setiap baris terikat ke Member ID sesi;
 * member tidak pernah dapat membaca/mengubah/menghapus jurnal member lain.
 * Penghapusan bersifat soft-delete (Status=Dihapus). Sheet dibuat oleh
 * apiAdminInitializeContent (aditif; tidak mengubah sheet yang sudah ada).
 * ====================================================================== */
const MPS_TRADING_JOURNAL = Object.freeze({
  sheet: 'MPS Trading Journal',
  headers: ['Journal ID','Member ID','Client Request ID','Created At','Updated At','Trade Date','Instrument','Direction','Session','Entry Price','Stop Loss','Take Profit','Risk Percent','Setup Reason','Emotion','Result','Lesson','Status'],
  maxList: 200,
  maxActivePerMember: 5000,
  sessions: ['Asia','London','New York','Overlap','Lainnya'],
  results: ['Profit','Loss','Break Even','Belum ditutup']
});

function getMpsTradingJournalSheet_() {
  const sh=getMpsContentSheet_(MPS_TRADING_JOURNAL.sheet,MPS_TRADING_JOURNAL.headers);
  if(!sh)throw new Error('Jurnal Trading belum diaktifkan. Super Admin perlu menjalankan Inisialisasi Konten MPS.');
  return sh;
}

function cleanJournalText_(value,max) {
  return String(value==null?'':value).replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,' ').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim().slice(0,max);
}

function parseJournalNumber_(value,label,required,allowZero) {
  const raw=String(value==null?'':value).trim().replace(',','.');
  if(!raw){if(required)throw new Error(label+' wajib diisi.');return '';}
  if(!/^\d{1,12}(\.\d{1,8})?$/.test(raw))throw new Error(label+' harus berupa angka desimal yang valid.');
  const n=Number(raw);
  if(!Number.isFinite(n)||n<0||(!allowZero&&n===0))throw new Error(label+' harus lebih besar dari 0.');
  return n;
}

function journalEntryFromRow_(r) {
  const d=r[5] instanceof Date?Utilities.formatDate(r[5],'Asia/Jakarta','yyyy-MM-dd'):String(r[5]||'');
  return {journalId:String(r[0]||''),tradeDate:d,instrument:String(r[6]||''),direction:String(r[7]||''),session:String(r[8]||''),
    entryPrice:r[9]===''?'':Number(r[9]),stopLoss:r[10]===''?'':Number(r[10]),takeProfit:r[11]===''?'':Number(r[11]),riskPercent:r[12]===''?'':Number(r[12]),
    setupReason:String(r[13]||''),emotion:String(r[14]||''),result:String(r[15]||''),lesson:String(r[16]||'')};
}

function apiGetTradingJournal(session) {
  const member=requireMember_(session);
  consumeRateLimit_('mps_journal_get_'+sha256_(member.memberId).slice(0,24),30,60,'Jurnal dimuat terlalu sering. Tunggu satu menit lalu coba lagi.');
  const sh=getMpsTradingJournalSheet_();
  if(sh.getLastRow()<2)return {ok:true,entries:[],total:0,truncated:false};
  const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_TRADING_JOURNAL.headers.length).getValues();
  const mine=rows.filter(function(r){return String(r[1]||'')===member.memberId&&String(r[17]||'')==='Aktif';});
  mine.sort(function(a,b){const ta=a[3] instanceof Date?a[3].getTime():0,tb=b[3] instanceof Date?b[3].getTime():0;return tb-ta;});
  const shown=mine.slice(0,MPS_TRADING_JOURNAL.maxList);
  return {ok:true,entries:shown.map(journalEntryFromRow_),total:mine.length,truncated:mine.length>shown.length};
}

function apiSaveTradingJournal(session,data) {
  const member=requireMember_(session);
  consumeRateLimit_('mps_journal_save_'+sha256_(member.memberId).slice(0,24),20,60,'Jurnal disimpan terlalu sering. Tunggu satu menit lalu coba lagi.');
  data=data&&typeof data==='object'?data:{};
  const journalId=clean_(data.journalId,40).toUpperCase(),clientRequestId=clean_(data.clientRequestId,40).toUpperCase();
  const tradeDate=clean_(data.tradeDate,10);
  if(!validDate_(tradeDate))throw new Error('Tanggal transaksi tidak valid.');
  if(tradeDate>Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd'))throw new Error('Tanggal transaksi tidak boleh berada di masa depan.');
  const instrument=clean_(data.instrument,20).toUpperCase();
  if(!/^[A-Z0-9._-]{2,20}$/.test(instrument))throw new Error('Instrumen tidak valid. Gunakan huruf/angka, contoh XAUUSD.');
  const direction=clean_(data.direction,10).toUpperCase();
  if(!['BUY','SELL'].includes(direction))throw new Error('Arah posisi harus BUY atau SELL.');
  const sessionName=clean_(data.session,20);
  if(!MPS_TRADING_JOURNAL.sessions.includes(sessionName))throw new Error('Sesi pasar tidak valid.');
  const entry=parseJournalNumber_(data.entryPrice,'Harga masuk',true,false),stop=parseJournalNumber_(data.stopLoss,'Stop Loss',false,false),target=parseJournalNumber_(data.takeProfit,'Take Profit',false,false);
  const riskRaw=String(data.riskPercent==null?'':data.riskPercent).trim().replace(',','.');
  if(!/^\d{1,3}(\.\d{1,2})?$/.test(riskRaw)||Number(riskRaw)<0.01||Number(riskRaw)>100)throw new Error('Risiko rencana harus antara 0,01% dan 100%.');
  const risk=Number(riskRaw);
  const reason=cleanJournalText_(data.setupReason,2000);if(!reason)throw new Error('Alasan dan konfirmasi setup wajib diisi.');
  const emotion=clean_(data.emotion,80);if(!emotion)throw new Error('Kondisi emosi wajib dipilih.');
  const result=clean_(data.result,20);if(!MPS_TRADING_JOURNAL.results.includes(result))throw new Error('Hasil transaksi tidak valid.');
  const lesson=cleanJournalText_(data.lesson,3000);
  if(journalId&&!/^JRN-[A-F0-9]{20}$/.test(journalId))throw new Error('ID jurnal tidak valid.');
  if(!journalId&&!/^[A-F0-9]{32}$/.test(clientRequestId))throw new Error('Kunci permintaan jurnal tidak valid. Muat ulang halaman lalu coba lagi.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const sh=getMpsTradingJournalSheet_(),width=MPS_TRADING_JOURNAL.headers.length,now=new Date();
    const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,width).getValues():[];
    if(journalId){
      let rowIndex=-1;for(let i=0;i<rows.length;i++){if(String(rows[i][0])===journalId){rowIndex=i;break;}}
      if(rowIndex<0||String(rows[rowIndex][1])!==member.memberId||String(rows[rowIndex][17])!=='Aktif')throw new Error('Catatan jurnal tidak ditemukan.');
      const old=rows[rowIndex],updated=[journalId,member.memberId,old[2],old[3],now,tradeDate,sheetText_(instrument),direction,sessionName,entry,stop,target,risk,sheetText_(reason),sheetText_(emotion),result,sheetText_(lesson),'Aktif'];
      sh.getRange(rowIndex+2,1,1,width).setValues([updated]);
      return {ok:true,journalId:journalId,message:'Perubahan jurnal tersimpan.'};
    }
    for(let i=0;i<rows.length;i++){if(String(rows[i][1])===member.memberId&&String(rows[i][2])===clientRequestId)return {ok:true,journalId:String(rows[i][0]),replayed:true,message:'Jurnal sudah tersimpan.'};}
    const active=rows.filter(function(r){return String(r[1])===member.memberId&&String(r[17])==='Aktif';}).length;
    if(active>=MPS_TRADING_JOURNAL.maxActivePerMember)throw new Error('Batas catatan jurnal aktif tercapai. Hapus catatan lama terlebih dahulu.');
    const newId='JRN-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase();
    sh.appendRow([newId,member.memberId,clientRequestId,now,now,tradeDate,sheetText_(instrument),direction,sessionName,entry,stop,target,risk,sheetText_(reason),sheetText_(emotion),result,sheetText_(lesson),'Aktif']);
    return {ok:true,journalId:newId,message:'Jurnal tersimpan.'};
  }finally{try{lock.releaseLock();}catch(ignored){}}
}

function apiDeleteTradingJournal(session,journalId) {
  const member=requireMember_(session);
  consumeRateLimit_('mps_journal_delete_'+sha256_(member.memberId).slice(0,24),20,60,'Penghapusan jurnal terlalu sering. Tunggu satu menit lalu coba lagi.');
  const id=clean_(journalId,40).toUpperCase();
  if(!/^JRN-[A-F0-9]{20}$/.test(id))throw new Error('ID jurnal tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const sh=getMpsTradingJournalSheet_();
    if(sh.getLastRow()<2)throw new Error('Catatan jurnal tidak ditemukan.');
    const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_TRADING_JOURNAL.headers.length).getValues();
    for(let i=0;i<rows.length;i++){
      if(String(rows[i][0])===id){
        if(String(rows[i][1])!==member.memberId||String(rows[i][17])!=='Aktif')throw new Error('Catatan jurnal tidak ditemukan.');
        sh.getRange(i+2,5).setValue(new Date());sh.getRange(i+2,18).setValue('Dihapus');
        return {ok:true,message:'Jurnal dihapus dari daftar Anda.'};
      }
    }
    throw new Error('Catatan jurnal tidak ditemukan.');
  }finally{try{lock.releaseLock();}catch(ignored){}}
}

function getMpsContentSheet_(name, headers) {
  const ss=openDatabase_(),sh=ss.getSheetByName(name);
  if(!sh||sh.getLastRow()<1)return null;
  const actual=sh.getRange(1,1,1,headers.length).getDisplayValues()[0];
  headers.forEach(function(h,i){if(String(actual[i]||'').trim()!==h)throw new Error('Header sheet '+name+' tidak sesuai pada kolom '+(i+1)+'. Tidak ada data yang diubah.');});
  return sh;
}

function readMpsContentRows_(name, headers) {
  const sh = getMpsContentSheet_(name,headers); if (!sh || sh.getLastRow()<2) return [];
  const values = sh.getRange(2,1,sh.getLastRow()-1,headers.length).getValues();
  return values.filter(function(row){return String(row[0]||'').trim()!=='';}).map(function(row){const o={};headers.forEach(function(h,i){o[h]=row[i] instanceof Date ? row[i].toISOString() : row[i];});return o;});
}
function findMpsContentRow_(sh,id) { const key=String(id||''); if(!key||sh.getLastRow()<2)return 0; const vals=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues(); for(let i=0;i<vals.length;i++)if(String(vals[i][0])===key)return i+2; return 0; }
function upsertMpsContentRow_(sh,id,row) {
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{const existing=findMpsContentRow_(sh,id);if(existing)sh.getRange(existing,1,1,row.length).setValues([row]);else sh.appendRow(row);}
  finally{lock.releaseLock();}
}

function xmlChildText_(el,name) { const child=el.getChildren().filter(function(x){return x.getName().toLowerCase()===String(name).toLowerCase();})[0]; return child ? child.getText() : ''; }
function cleanNewsText_(value,max) { return String(value||'').replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/\s+/g,' ').trim().slice(0,max||500); }
function validHttpsUrl_(value) { const v=String(value||'').trim(); return /^https:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::[0-9]{1,5})?(?:[/?#]|$)/i.test(v) && !/^https:\/\/[^/]*@/i.test(v); }
function getHostFromUrl_(url) { const m=String(url||'').match(/^https:\/\/([^/:?#]+)/i); return m?m[1]:''; }
function parseFeedDate_(value) { if(!value)return null; const d=new Date(value); return isNaN(d.getTime())?null:d; }
function parseGdeltDate_(value) {
  const m=String(value||'').match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);if(!m)return null;
  const p=m.slice(1).map(Number);if(p[1]<1||p[1]>12||p[2]<1||p[2]>31||p[3]>23||p[4]>59||p[5]>59)return null;
  const d=new Date(Date.UTC(p[0],p[1]-1,p[2],p[3],p[4],p[5]));
  if(d.getUTCFullYear()!==p[0]||d.getUTCMonth()!==p[1]-1||d.getUTCDate()!==p[2]||d.getUTCHours()!==p[3]||d.getUTCMinutes()!==p[4]||d.getUTCSeconds()!==p[5])return null;
  return d;
}

function classifyMpsNews_(title,fallback) { const t=String(title||'').toLowerCase(); if(/fomc|federal reserve|interest rate|powell|monetary policy/.test(t))return 'Bank Sentral'; if(/employment|payroll|unemployment|jobs report|job openings|wages/.test(t))return 'Tenaga Kerja'; if(/inflation|consumer price|cpi|producer price|pce/.test(t))return 'Inflasi'; if(/oil|crude|opec|energy|petroleum/.test(t))return 'Energi'; if(/war|conflict|missile|sanction|iran|iraq|israel|ukraine|geopolit/.test(t))return 'Geopolitik'; if(/gdp|gross domestic|economic growth/.test(t))return 'Pertumbuhan'; return fallback||'Global Market'; }
function parseOptionalDate_(value) {
  if(value==null||value==='')return '';
  const text=String(value);let d;
  if(/^\d{4}-\d{2}-\d{2}$/.test(text)){
    const p=text.split('-').map(Number);if(p[1]<1||p[1]>12||p[2]<1||p[2]>31)throw new Error('Tanggal konten tidak valid.');
    d=new Date(text+'T00:00:00+07:00');
    if(Utilities.formatDate(d,'Asia/Jakarta','yyyy-MM-dd')!==text)throw new Error('Tanggal konten tidak valid.');
  }else if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)){
    const m=text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/),p=m.slice(1).map(Number);
    if(p[1]<1||p[1]>12||p[2]<1||p[2]>31||p[3]>23||p[4]>59)throw new Error('Waktu konten tidak valid.');
    d=new Date(text+':00+07:00');if(Utilities.formatDate(d,'Asia/Jakarta','yyyy-MM-dd HH:mm')!==text.replace('T',' '))throw new Error('Tanggal atau waktu konten tidak valid.');
  }else{d=new Date(text);if(isNaN(d.getTime()))throw new Error('Format tanggal konten tidak valid.');}
  if(isNaN(d.getTime()))throw new Error('Format tanggal konten tidak valid.');return d;
}

function dateMs_(value) { const d=value instanceof Date?value:new Date(value); return isNaN(d.getTime())?0:d.getTime(); }
function startOfTodayMs_() { const day=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd'); return new Date(day+'T00:00:00+07:00').getTime(); }
function isWithinWindow_(start,end) { const now=Date.now(),s=dateMs_(start),e=dateMs_(end); return (!s||s<=now)&&(!e||e>=now); }

/* Isolated durable Telegram VIP transition adapters. */
/**
 * Isolated MPS append-only effect ledger adapter.
 * Explicit spreadsheet ID only; no tab/spreadsheet creation, Script Properties,
 * webhook wiring, or implicit production resource selection.
 */
function createMpsGasEffectLedger_(config) {
  config=config||{};
  var spreadsheetId=String(config.spreadsheetId||'').trim();
  var lockWaitMs=Number(config.lockWaitMs||10000);
  if(!spreadsheetId) throw new Error('EFFECT_SPREADSHEET_ID_REQUIRED');
  if(!(lockWaitMs>0&&lockWaitMs<=30000)) throw new Error('INVALID_EFFECT_LOCK_WAIT');
  var schemas={
    audit:{sheetName:'MPS Audit Logs',headers:['Timestamp','Actor Role','Actor Ref','Action','Target Ref','Result','Details']},
    ticker:{sheetName:'MPS VIP Ticker Events',headers:['Event ID','Created At','Member ID','Member Name','Event Text','Status']}
  };
  var keyHeader='Effect Key';
  function withLock_(fn){var lock=LockService.getScriptLock();lock.waitLock(lockWaitMs);try{return fn();}finally{lock.releaseLock();}}
  function schema_(kind){var s=schemas[kind];if(!s)throw new Error('UNKNOWN_EFFECT_SHEET');return s;}
  function sheet_(s){var ss=SpreadsheetApp.openById(spreadsheetId),sh=ss&&ss.getSheetByName(s.sheetName);if(!sh)throw new Error('EFFECT_SHEET_MISSING');return sh;}
  function readHeaders_(sh){var width=sh.getLastColumn();if(width<1)return [];return sh.getRange(1,1,1,width).getDisplayValues()[0].map(function(v){return String(v==null?'':v);});}
  function validateSchema_(kind,sh,requireMigrated){
    var s=schema_(kind),actual=readHeaders_(sh),expected=s.headers;
    for(var i=0;i<expected.length;i++)if(actual[i]!==expected[i])throw new Error('EFFECT_LEGACY_SCHEMA_MISMATCH');
    if(actual.length===expected.length){if(requireMigrated)throw new Error('EFFECT_MIGRATION_REQUIRED');return{migrated:false,keyColumn:expected.length+1};}
    if(actual.length===expected.length+1&&actual[expected.length]===keyHeader)return{migrated:true,keyColumn:expected.length+1};
    throw new Error('EFFECT_UNKNOWN_EXTRA_COLUMNS');
  }
  function validateKeys_(sh,keyColumn){
    var last=sh.getLastRow(),seen=Object.create(null);if(last<2)return;
    sh.getRange(2,keyColumn,last-1,1).getDisplayValues().forEach(function(line){
      var key=String(line[0]==null?'':line[0]);if(!key)return;
      if(!/^[A-Za-z0-9:_-]{1,160}$/.test(key))throw new Error('EFFECT_INVALID_EXISTING_KEY');
      if(seen[key])throw new Error('EFFECT_DUPLICATE_EXISTING_KEY');seen[key]=true;
    });
  }
  function migrateLocked_(kind){
    var s=schema_(kind),sh=sheet_(s),state=validateSchema_(kind,sh,false);
    if(state.migrated){validateKeys_(sh,state.keyColumn);return{outcome:'ALREADY_MIGRATED',keyColumn:state.keyColumn};}
    var last=sh.getLastRow();
    if(last>1){var stray=sh.getRange(2,state.keyColumn,last-1,1).getDisplayValues();if(stray.some(function(line){return String(line[0]==null?'':line[0]).trim()!=='';}))throw new Error('EFFECT_UNLABELLED_COLUMN_HAS_DATA');}
    sh.getRange(1,state.keyColumn).setValue(keyHeader);SpreadsheetApp.flush();
    var confirmed=validateSchema_(kind,sh,true);validateKeys_(sh,confirmed.keyColumn);
    return{outcome:'MIGRATED',keyColumn:confirmed.keyColumn};
  }
  function canonical_(v){if(Array.isArray(v))return v.map(canonical_);if(v&&typeof v==='object'){var o={};Object.keys(v).sort().forEach(function(k){o[k]=canonical_(v[k]);});return o;}return v;}
  function appendOnceLocked_(kind,effectKey,rowValues){
    var s=schema_(kind),sh=sheet_(s),state=validateSchema_(kind,sh,true);validateKeys_(sh,state.keyColumn);
    var key=String(effectKey==null?'':effectKey);
    if(!/^[A-Za-z0-9:_-]{1,160}$/.test(key))throw new Error('INVALID_EFFECT_KEY');
    if(!Array.isArray(rowValues)||rowValues.length!==s.headers.length)throw new Error('INVALID_EFFECT_ROW');
    var expected=JSON.stringify(canonical_(rowValues)),last=sh.getLastRow();
    if(last>=2){var existing=sh.getRange(2,1,last-1,state.keyColumn).getValues();
      for(var i=0;i<existing.length;i++)if(String(existing[i][state.keyColumn-1]||'')===key){
        var prior=JSON.stringify(canonical_(existing[i].slice(0,s.headers.length)));
        return prior===expected?{outcome:'ALREADY_APPENDED',row:i+2}:{outcome:'REVIEW_KEY_COLLISION',row:i+2};
      }
    }
    var values=rowValues.slice();values.push(key);var target=last+1;
    sh.getRange(target,state.keyColumn).setNumberFormat('@');
    sh.getRange(target,1,1,state.keyColumn).setValues([values]);SpreadsheetApp.flush();
    return{outcome:'APPENDED',row:target};
  }
  var scopeActive_=false;
  function migrate_(kind){
    if(scopeActive_)throw new Error('NESTED_EFFECT_LOCK_ACQUISITION');
    return withLock_(function(){return migrateLocked_(kind);});
  }
  function appendOnce_(kind,effectKey,rowValues){
    if(scopeActive_)throw new Error('NESTED_EFFECT_LOCK_ACQUISITION');
    return withLock_(function(){return appendOnceLocked_(kind,effectKey,rowValues);});
  }
  function runExclusive_(callback){
    if(typeof callback!=='function')throw new Error('EFFECT_SCOPE_CALLBACK_REQUIRED');
    if(scopeActive_)throw new Error('NESTED_EFFECT_LOCK_ACQUISITION');
    return withLock_(function(){
      scopeActive_=true;
      var active=true;
      var scoped=Object.freeze({
        assertActive:function(){if(!active)throw new Error('EFFECT_SCOPE_CLOSED');return true;},
        migrate:function(kind){if(!active)throw new Error('EFFECT_SCOPE_CLOSED');return migrateLocked_(kind);},
        appendOnce:function(kind,effectKey,rowValues){if(!active)throw new Error('EFFECT_SCOPE_CLOSED');return appendOnceLocked_(kind,effectKey,rowValues);}
      });
      try{
        var result=callback(scoped);
        if(result&&typeof result.then==='function')throw new Error('ASYNC_EFFECT_SCOPE_NOT_SUPPORTED');
        return result;
      }finally{active=false;scopeActive_=false;}
    });
  }
  return{migrate:migrate_,appendOnce:appendOnce_,runExclusive:runExclusive_};
}


/**
 * Durable VIP transition intent/cursor sheet repository.
 * Every public operation requires the scoped capability from the effect
 * ledger's runExclusive(tx => ...) callback. This module never takes a lock.
 * Both tabs must be provisioned explicitly in an isolated spreadsheet.
 */
function createMpsGasVipTransitionStore_(config) {
  config=config||{};
  var spreadsheetId=String(config.spreadsheetId||'').trim();
  if(!spreadsheetId)throw new Error('VIP_TRANSITION_SPREADSHEET_ID_REQUIRED');
  var intentName='MPS Telegram VIP Transition Intents';
  var cursorName='MPS Telegram VIP Member Cursor';
  var intentHeaders=['Intent Key','Update Epoch','Update ID','Member ID','Member Name','Telegram User ID','Target State','Source Type','Source Date','Payload SHA-256','Ticker Allowed','State','Ticker Effect Key','Audit Effect Key','Created At','Updated At','Last Error Code'];
  var cursorHeaders=['Member ID','Last Update Epoch','Last Source Date','Last Update ID','Last Transition Key','Updated At'];
  var intentFields=['Update Epoch','Update ID','Member ID','Member Name','Telegram User ID','Target State','Source Type','Source Date','Payload SHA-256','Ticker Allowed','State','Ticker Effect Key','Audit Effect Key','Created At','Updated At','Last Error Code'];
  function active_(tx){if(!tx||typeof tx.assertActive!=='function')throw new Error('VIP_TRANSITION_SCOPE_REQUIRED');tx.assertActive();}
  function sheet_(name,headers,tx){
    active_(tx);
    var ss=SpreadsheetApp.openById(spreadsheetId),sh=ss&&ss.getSheetByName(name);
    if(!sh)throw new Error('VIP_TRANSITION_SHEET_MISSING');
    var width=sh.getLastColumn(),actual=width?sh.getRange(1,1,1,width).getDisplayValues()[0].map(String):[];
    if(actual.length!==headers.length||headers.some(function(h,i){return actual[i]!==h;}))throw new Error('VIP_TRANSITION_SCHEMA_MISMATCH');
    return sh;
  }
  function rows_(sh,width){var last=sh.getLastRow();return last<2?[]:sh.getRange(2,1,last-1,width).getValues();}
  function uniqueRow_(rows,index,value,code){
    var found=-1;for(var i=0;i<rows.length;i++)if(String(rows[i][index])===String(value)){if(found>=0)throw new Error(code||'VIP_TRANSITION_DUPLICATE_ROW');found=i;}
    return found;
  }
  function key_(value){var s=String(value==null?'':value);if(!/^[A-Za-z0-9:_-]{1,160}$/.test(s))throw new Error('VIP_TRANSITION_INVALID_KEY');return s;}
  function member_(value){var s=String(value==null?'':value).trim();if(!s||s.length>128)throw new Error('VIP_TRANSITION_INVALID_MEMBER');return s;}
  function intentObject_(row){var o={};intentHeaders.forEach(function(h,i){o[h]=row[i];});return o;}
  function validateIntent_(o){
    if(!o||key_(o['Intent Key'])!==String(o['Intent Key']))throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    var epoch=Number(o['Update Epoch']),sourceDate=Number(o['Source Date']),updateId=String(o['Update ID']||'');
    if(!Number.isSafeInteger(epoch)||epoch<0||!Number.isSafeInteger(sourceDate)||sourceDate<=0||!/^(0|[1-9]\d{0,19})$/.test(updateId))throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    member_(o['Member ID']);
    if(!/^[0-9]{1,20}$/.test(String(o['Telegram User ID']||''))||!['ACTIVE','LEFT','DENIED'].includes(String(o['Target State']))||o['Source Type']!=='CHAT_MEMBER')throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    if(!/^[a-f0-9]{64}$/.test(String(o['Payload SHA-256']||''))||typeof o['Ticker Allowed']!=='boolean')throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    if(['INTENT','STATUS_APPLIED','COMPLETED','SUPERSEDED'].indexOf(String(o.State))<0)throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    key_(o['Ticker Effect Key']);key_(o['Audit Effect Key']);
    if(String(o['Member Name']||'').length>128)throw new Error('VIP_TRANSITION_INTENT_CORRUPT');
    return o;
  }
  function readIntent(tx,intentKey){
    var key=key_(intentKey),sh=sheet_(intentName,intentHeaders,tx),rows=rows_(sh,intentHeaders.length),i=uniqueRow_(rows,0,key);
    return i<0?null:validateIntent_(intentObject_(rows[i]));
  }
  function insertIntent(tx,record){
    active_(tx);if(!record||typeof record!=='object')throw new Error('VIP_TRANSITION_INVALID_INTENT');
    var key=key_(record['Intent Key']),sh=sheet_(intentName,intentHeaders,tx),rows=rows_(sh,intentHeaders.length);
    var epoch=Number(record['Update Epoch']),updateId=String(record['Update ID']==null?'':record['Update ID']);
    var sourceDate=Number(record['Source Date']),memberId=member_(record['Member ID']);
    if(!Number.isSafeInteger(epoch)||epoch<0)throw new Error('VIP_TRANSITION_INVALID_EPOCH');
    if(!/^(0|[1-9]\d{0,19})$/.test(updateId))throw new Error('VIP_TRANSITION_INVALID_UPDATE_ID');
    if(!Number.isSafeInteger(sourceDate)||sourceDate<=0)throw new Error('VIP_TRANSITION_INVALID_SOURCE_DATE');
    if(!['ACTIVE','LEFT','DENIED'].includes(record['Target State']))throw new Error('VIP_TRANSITION_INVALID_TARGET_STATE');
    if(record['Source Type']!=='CHAT_MEMBER')throw new Error('VIP_TRANSITION_UNSUPPORTED_SOURCE_TYPE');
    if(!/^[a-f0-9]{64}$/.test(String(record['Payload SHA-256']||'')))throw new Error('VIP_TRANSITION_INVALID_PAYLOAD_HASH');
    if(String(record['Member Name']||memberId).length>128)throw new Error('VIP_TRANSITION_INVALID_MEMBER_NAME');
    if(!/^[0-9]{1,20}$/.test(String(record['Telegram User ID']||'')))throw new Error('VIP_TRANSITION_INVALID_TELEGRAM_USER_ID');
    if(typeof record['Ticker Allowed']!=='boolean')throw new Error('VIP_TRANSITION_INVALID_TICKER_POLICY');
    if(record.State!=='INTENT')throw new Error('VIP_TRANSITION_INVALID_INITIAL_STATE');
    key_(record['Ticker Effect Key']);key_(record['Audit Effect Key']);
    var existingIndex=uniqueRow_(rows,0,key);
    var values=[key].concat(intentFields.map(function(h){return record[h]===undefined?'':record[h];}));
    if(existingIndex>=0){var prior=rows[existingIndex];validateIntent_(intentObject_(prior));var same=prior.length===values.length&&prior.every(function(v,i){return String(v==null?'':v)===String(values[i]==null?'':values[i]);});return{outcome:same?'EXISTS':'REVIEW_COLLISION',record:intentObject_(prior)};}
    sh.getRange(sh.getLastRow()+1,1,1,intentHeaders.length).setValues([values]);SpreadsheetApp.flush();
    return{outcome:'INSERTED',row:sh.getLastRow(),record:intentObject_(values)};
  }
  function updateIntent(tx,intentKey,patch){
    active_(tx);var key=key_(intentKey),sh=sheet_(intentName,intentHeaders,tx),rows=rows_(sh,intentHeaders.length),i=uniqueRow_(rows,0,key);
    if(i<0)throw new Error('VIP_TRANSITION_INTENT_NOT_FOUND');
    var current=validateIntent_(intentObject_(rows[i]));
    var currentState=String(current.State),nextState=patch&&patch.State;
    if(nextState!==undefined){var allowed={INTENT:['INTENT','STATUS_APPLIED','SUPERSEDED'],STATUS_APPLIED:['STATUS_APPLIED','COMPLETED'],COMPLETED:['COMPLETED'],SUPERSEDED:['SUPERSEDED']};if(!allowed[currentState]||allowed[currentState].indexOf(String(nextState))<0)throw new Error('VIP_TRANSITION_INVALID_STATE_CHANGE');}
    Object.keys(patch||{}).forEach(function(field){var col=intentHeaders.indexOf(field);if(col<=0)throw new Error('VIP_TRANSITION_FIELD_NOT_WRITABLE');rows[i][col]=patch[field];});
    sh.getRange(i+2,1,1,intentHeaders.length).setValues([rows[i]]);SpreadsheetApp.flush();
    return intentObject_(rows[i]);
  }
  function readCursor(tx,memberId){
    var id=member_(memberId),sh=sheet_(cursorName,cursorHeaders,tx),rows=rows_(sh,cursorHeaders.length),i=uniqueRow_(rows,0,id);
    if(i<0)return null;var row=rows[i],epoch=Number(row[1]),sourceDate=Number(row[2]),updateId=String(row[3]||''),transitionKey=key_(row[4]);
    if(!Number.isSafeInteger(epoch)||epoch<0||!Number.isSafeInteger(sourceDate)||sourceDate<=0||!/^(0|[1-9]\d{0,19})$/.test(updateId))throw new Error('VIP_TRANSITION_CURSOR_CORRUPT');
    return{memberId:row[0],epoch:epoch,sourceDate:sourceDate,updateId:updateId,transitionKey:transitionKey,updatedAt:row[5]};
  }
  function writeCursor(tx,record){
    active_(tx);if(!record||typeof record!=='object')throw new Error('VIP_TRANSITION_INVALID_CURSOR');
    var id=member_(record.memberId),epoch=Number(record.epoch),sourceDate=Number(record.sourceDate),updateId=String(record.updateId==null?'':record.updateId);
    if(!Number.isSafeInteger(epoch)||epoch<0)throw new Error('VIP_TRANSITION_INVALID_EPOCH');
    if(!Number.isSafeInteger(sourceDate)||sourceDate<=0)throw new Error('VIP_TRANSITION_INVALID_SOURCE_DATE');
    if(!/^(0|[1-9]\d{0,19})$/.test(updateId))throw new Error('VIP_TRANSITION_INVALID_UPDATE_ID');
    var sh=sheet_(cursorName,cursorHeaders,tx),rows=rows_(sh,cursorHeaders.length),i=uniqueRow_(rows,0,id);
    var transitionKey=key_(record.transitionKey);
    var values=[id,epoch,sourceDate,updateId,transitionKey,record.updatedAt];
    if(i<0){sh.getRange(sh.getLastRow()+1,1,1,cursorHeaders.length).setValues([values]);SpreadsheetApp.flush();return{outcome:'INSERTED'};}
    var prior=rows[i],priorEpoch=Number(prior[1]),priorDate=Number(prior[2]),priorId=String(prior[3]);
    if(!Number.isSafeInteger(priorEpoch)||priorEpoch<0||!Number.isSafeInteger(priorDate)||priorDate<=0||!/^(0|[1-9]\d{0,19})$/.test(priorId))throw new Error('VIP_TRANSITION_CURSOR_CORRUPT');
    key_(prior[4]);
    function cmpId(a,b){return a.length!==b.length?(a.length>b.length?1:-1):(a===b?0:(a>b?1:-1));}
    var order=sourceDate!==priorDate?(sourceDate>priorDate?1:-1):(epoch!==priorEpoch?(epoch>priorEpoch?1:-1):cmpId(updateId,priorId));
    if(order<0)throw new Error('VIP_TRANSITION_CURSOR_REGRESSION');
    if(order===0&&String(prior[4])!==transitionKey)throw new Error('VIP_TRANSITION_CURSOR_COLLISION');
    if(order===0)return{outcome:'ALREADY_CURRENT'};
    sh.getRange(i+2,1,1,cursorHeaders.length).setValues([values]);SpreadsheetApp.flush();return{outcome:'UPDATED'};
  }
  function findPending(tx,memberId){
    var id=member_(memberId),sh=sheet_(intentName,intentHeaders,tx),rows=rows_(sh,intentHeaders.length);
    var found=[];rows.forEach(function(row){if(String(row[3])===id){var intent=validateIntent_(intentObject_(row));if(['INTENT','STATUS_APPLIED'].indexOf(String(intent.State))>=0)found.push(intent);}});
    if(found.length>1)throw new Error('VIP_TRANSITION_MULTIPLE_PENDING');
    return found.length?found[0]:null;
  }
  return Object.freeze({readIntent:readIntent,insertIntent:insertIntent,updateIntent:updateIntent,readCursor:readCursor,writeCursor:writeCursor,findPending:findPending,
    headers:Object.freeze({intents:intentHeaders.slice(),cursor:cursorHeaders.slice()})});
}


/**
 * Synchronous VIP transition orchestrator for isolated Apps Script integration.
 * All Sheets/status/effect work shares one effect-ledger runExclusive scope.
 * Only original chat_member events are accepted: join-request reconciliation
 * needs a separately timestamped observation policy before it can be admitted.
 * No Telegram/network calls are permitted in this critical section.
 */
function createMpsGasVipTransitionOrchestrator_(config) {
  config=config||{};
  var ledger=config.ledger,store=config.store,statusWriter=config.statusWriter,resolveTransition=config.resolveTransition;
  if(!ledger||typeof ledger.runExclusive!=='function')throw new Error('VIP_ORCHESTRATOR_LEDGER_REQUIRED');
  if(!store||typeof store.findPending!=='function')throw new Error('VIP_ORCHESTRATOR_STORE_REQUIRED');
  if(!statusWriter||typeof statusWriter.applyAccessStatus!=='function'||typeof statusWriter.applyMemberStatus!=='function')throw new Error('VIP_STATUS_WRITER_REQUIRED');

  function decimal_(v){
    if(typeof v==='number'){if(!Number.isSafeInteger(v)||v<0)throw new Error('VIP_INVALID_UPDATE_ID');return String(v);}
    var s=String(v==null?'':v);if(!/^(0|[1-9]\d{0,19})$/.test(s))throw new Error('VIP_INVALID_UPDATE_ID');return s;
  }
  function compareDecimal_(a,b){a=String(a);b=String(b);return a.length!==b.length?(a.length>b.length?1:-1):(a===b?0:(a>b?1:-1));}
  function compare_(a,b){
    if(!b)return 1;
    // Telegram chat_member.date is the primary source-event clock. update_id
    // is the deterministic tie-break for events within the same second.
    if(Number(a.sourceDate)!==Number(b.sourceDate))return Number(a.sourceDate)>Number(b.sourceDate)?1:-1;
    if(Number(a.epoch)!==Number(b.epoch))return Number(a.epoch)>Number(b.epoch)?1:-1;
    return compareDecimal_(a.updateId,b.updateId);
  }
  function key_(epoch,id){return 'telegram:'+epoch+':'+id+':vip_transition';}
  function callWriter_(fn,tx,record){
    tx.assertActive();var result=fn(tx,record);
    if(result&&typeof result.then==='function')throw new Error('VIP_STATUS_WRITER_MUST_BE_SYNCHRONOUS');
  }
  function checkEffect_(result,kind){
    if(result&&result.outcome==='REVIEW_KEY_COLLISION')throw new Error('VIP_'+kind+'_EFFECT_COLLISION');
  }
  function finish_(tx,intent,nowIso){
    var key=String(intent['Intent Key']),state=String(intent.State);
    if(state==='COMPLETED'||state==='SUPERSEDED')return state;
    var memberId=String(intent['Member ID']),target=String(intent['Target State']);
    var epoch=Number(intent['Update Epoch']),sourceDate=Number(intent['Source Date']);
    var updateId=String(intent['Update ID']);
    if(state==='INTENT'){
      var cursor=store.readCursor(tx,memberId);
      if(cursor&&compare_({epoch:epoch,sourceDate:sourceDate,updateId:updateId},
        {epoch:Number(cursor.epoch),sourceDate:Number(cursor.sourceDate),updateId:String(cursor.updateId)})<=0){
        if(Number(cursor.epoch)===epoch&&Number(cursor.sourceDate)===sourceDate&&String(cursor.updateId)===updateId&&String(cursor.transitionKey)===key){
          throw new Error('VIP_CURSOR_ADVANCED_BEFORE_STATUS_APPLIED');
        }
        store.updateIntent(tx,key,{'State':'SUPERSEDED','Updated At':nowIso,'Last Error Code':'STALE_BEFORE_STATUS'});
        return 'SUPERSEDED';
      }
      var statusRecord={memberId:memberId,telegramUserId:String(intent['Telegram User ID']),targetState:target,sourceDate:sourceDate,updateId:updateId,transitionKey:key};
      callWriter_(statusWriter.applyAccessStatus,tx,statusRecord);
      callWriter_(statusWriter.applyMemberStatus,tx,statusRecord);
      intent=store.updateIntent(tx,key,{'State':'STATUS_APPLIED','Updated At':nowIso,'Last Error Code':''});
      state='STATUS_APPLIED';
    }
    if(state!=='STATUS_APPLIED')throw new Error('VIP_INTENT_UNKNOWN_STATE');
    var cursorNow=store.readCursor(tx,memberId);
    if(cursorNow){
      var cursorOrder=compare_({epoch:Number(cursorNow.epoch),sourceDate:Number(cursorNow.sourceDate),updateId:String(cursorNow.updateId)},
        {epoch:epoch,sourceDate:sourceDate,updateId:updateId});
      if(cursorOrder>0)throw new Error('VIP_TRANSITION_CURSOR_AHEAD');
      if(cursorOrder===0&&String(cursorNow.transitionKey)!==key)throw new Error('VIP_TRANSITION_CURSOR_COLLISION');
    }
    if(!cursorNow||compare_({epoch:epoch,sourceDate:sourceDate,updateId:updateId},
      {epoch:Number(cursorNow.epoch),sourceDate:Number(cursorNow.sourceDate),updateId:String(cursorNow.updateId)})>0){
      store.writeCursor(tx,{memberId:memberId,epoch:epoch,sourceDate:sourceDate,updateId:updateId,transitionKey:key,updatedAt:nowIso});
    }
    var timestamp=new Date(sourceDate*1000),tickerKey=String(intent['Ticker Effect Key']),auditKey=String(intent['Audit Effect Key']);
    if(target==='ACTIVE'&&intent['Ticker Allowed']===true){
      checkEffect_(tx.appendOnce('ticker',tickerKey,[
        'VIP-'+key,timestamp,memberId,String(intent['Member Name']||memberId),
        'telah bergabung ke MPS VIP Community','Visible'
      ]),'TICKER');
    }
    var action=target==='ACTIVE'?'VIP_JOIN_CONFIRMED':(target==='LEFT'?'VIP_LEFT_CONFIRMED':'VIP_JOIN_DENIED');
    var result=target==='DENIED'?'WARNING':'SUCCESS';
    checkEffect_(tx.appendOnce('audit',auditKey,[
      timestamp,'TELEGRAM',memberId,action,memberId,result,'Transition '+key+' applied from Telegram chat_member event.'
    ]),'AUDIT');
    store.updateIntent(tx,key,{'State':'COMPLETED','Updated At':nowIso,'Last Error Code':''});
    return 'COMPLETED';
  }
  function process(input,resolveOverride){
    input=input||{};
    var updateId=decimal_(input.updateId),epoch=Number(input.epoch);
    var sourceDate=Number(input.sourceDate),memberId=String(input.memberId||'').trim();
    var target=String(input.targetState||'');
    if(!Number.isSafeInteger(epoch)||epoch<0)throw new Error('VIP_INVALID_EPOCH');
    if(!Number.isSafeInteger(sourceDate)||sourceDate<=0)throw new Error('VIP_INVALID_SOURCE_DATE');
    if(!memberId&&typeof resolveTransition!=='function'&&typeof resolveOverride!=='function')throw new Error('VIP_INVALID_MEMBER');
    if(memberId.length>128)throw new Error('VIP_INVALID_MEMBER');
    if(target&&!['ACTIVE','LEFT','DENIED'].includes(target))throw new Error('VIP_INVALID_TARGET_STATE');
    if(input.sourceType!=='CHAT_MEMBER')throw new Error('VIP_UNSUPPORTED_SOURCE_TYPE');
    var payloadHash=String(input.payloadSha256||'').toLowerCase();
    if(!/^[a-f0-9]{64}$/.test(payloadHash))throw new Error('VIP_INVALID_PAYLOAD_HASH');
    var intentKey=key_(epoch,updateId),timestampIso=new Date(sourceDate*1000).toISOString();
    return ledger.runExclusive(function(tx){
      tx.assertActive();
      var resolver=typeof resolveOverride==='function'?resolveOverride:resolveTransition;
      var resolved=typeof resolver==='function'?resolver(tx,input):input;
      if(!resolved||resolved.ignored===true)return 'IGNORED';
      var effectiveMemberId=String(resolved.memberId||memberId).trim();
      var effectiveTarget=String(resolved.targetState||target);
      var effectiveName=String(resolved.memberName||input.memberName||effectiveMemberId);
      var telegramUserId=String(resolved.telegramUserId||input.telegramUserId||'');
      var tickerAllowed=resolved.tickerAllowed===true;
      if(!effectiveMemberId||effectiveMemberId.length>128)throw new Error('VIP_INVALID_MEMBER');
      if(!['ACTIVE','LEFT','DENIED'].includes(effectiveTarget))throw new Error('VIP_INVALID_TARGET_STATE');
      if(!/^[0-9]{1,20}$/.test(telegramUserId))throw new Error('VIP_INVALID_TELEGRAM_USER_ID');
      var pending=store.findPending(tx,effectiveMemberId);
      if(pending)finish_(tx,pending,timestampIso);
      memberId=effectiveMemberId;target=effectiveTarget;
      var existing=store.readIntent(tx,intentKey);
      if(existing){
        // The immutable Telegram update identifies the original transition. Eligibility
        // may change before a webhook redelivery; do not reinterpret that same event.
        if(String(existing['Payload SHA-256'])!==payloadHash||String(existing['Member ID'])!==memberId||
          Number(existing['Source Date'])!==sourceDate||String(existing['Telegram User ID'])!==telegramUserId){
          throw new Error('VIP_TRANSITION_INTENT_COLLISION');
        }
        if(resolved._originalSnapshot){
          resolved._originalSnapshot.currentTargetState=target;
          resolved._originalSnapshot.targetState=String(existing['Target State']);
        }
        target=String(existing['Target State']);
        if(String(existing.State)==='COMPLETED')return 'DUPLICATE';
        if(String(existing.State)==='SUPERSEDED')return 'STALE';
        finish_(tx,existing,timestampIso);return target;
      }
      var cursor=store.readCursor(tx,memberId);
      if(cursor&&compare_({epoch:epoch,sourceDate:sourceDate,updateId:updateId},
        {epoch:Number(cursor.epoch),sourceDate:Number(cursor.sourceDate),updateId:String(cursor.updateId)})<=0)return 'STALE';
      var record={
        'Intent Key':intentKey,'Update Epoch':epoch,'Update ID':updateId,'Member ID':memberId,
        'Member Name':effectiveName,'Telegram User ID':telegramUserId,'Target State':target,'Source Type':'CHAT_MEMBER','Source Date':sourceDate,
        'Payload SHA-256':payloadHash,'Ticker Allowed':tickerAllowed,'State':'INTENT','Ticker Effect Key':intentKey+':ticker',
        'Audit Effect Key':intentKey+':audit','Created At':timestampIso,'Updated At':timestampIso,
        'Last Error Code':''
      };
      var inserted=store.insertIntent(tx,record);
      if(inserted.outcome==='REVIEW_COLLISION')throw new Error('VIP_TRANSITION_INTENT_COLLISION');
      if(inserted.outcome!=='INSERTED'&&inserted.outcome!=='EXISTS')throw new Error('VIP_TRANSITION_INTENT_WRITE_FAILED');
      var durable=store.readIntent(tx,intentKey);
      if(!durable)throw new Error('VIP_TRANSITION_INTENT_NOT_DURABLE');
      if(String(durable['Payload SHA-256'])!==payloadHash)throw new Error('VIP_TRANSITION_INTENT_COLLISION');
      finish_(tx,durable,timestampIso);
      return target;
    });
  }
  function isCurrent(input,resolved){
    input=input||{};resolved=resolved||{};
    var memberId=String(resolved.memberId||input.memberId||'').trim();
    if(!memberId)return false;
    var updateId=decimal_(input.updateId),epoch=Number(input.epoch),sourceDate=Number(input.sourceDate);
    if(!Number.isSafeInteger(epoch)||epoch<0||!Number.isSafeInteger(sourceDate)||sourceDate<=0)return false;
    var intentKey=key_(epoch,updateId);
    return ledger.runExclusive(function(tx){
      tx.assertActive();
      var intent=store.readIntent(tx,intentKey);
      if(!intent||String(intent.State)!=='COMPLETED'||String(intent['Member ID'])!==memberId)return false;
      var cursor=store.readCursor(tx,memberId);
      return !!cursor&&String(cursor.transitionKey)===intentKey&&
        compare_({epoch:epoch,sourceDate:sourceDate,updateId:updateId},
          {epoch:Number(cursor.epoch),sourceDate:Number(cursor.sourceDate),updateId:String(cursor.updateId)})===0;
    });
  }
  return Object.freeze({process:process,isCurrent:isCurrent});
}


/**
 * Telegram chat_member ingress adapter.
 * It preserves update_id and Telegram's original chat_member.date, delegates
 * identity/eligibility resolution under the orchestrator's one lock, then runs
 * optional external follow-up only after the lock has been released.
 */
function createMpsGasVipChatMemberHandler_(config) {
  config=config||{};
  var orchestrator=config.orchestrator,resolveTransition=config.resolveTransition;
  if(!orchestrator||typeof orchestrator.process!=='function')throw new Error('VIP_CHAT_MEMBER_ORCHESTRATOR_REQUIRED');
  if(typeof resolveTransition!=='function')throw new Error('VIP_CHAT_MEMBER_RESOLVER_REQUIRED');
  if(typeof config.hashEvent!=='function')throw new Error('VIP_CHAT_MEMBER_HASH_REQUIRED');
  function process(update) {
    if(!update||typeof update!=='object'||!update.chat_member)return 'IGNORED';
    var event=update.chat_member,chat=event.chat||{},user=event.new_chat_member&&event.new_chat_member.user;
    var chatId=String(chat.id==null?'':chat.id),userId=String(user&&user.id!=null?user.id:'');
    if(!chatId||!userId||!/^\d{1,20}$/.test(userId))throw new Error('VIP_CHAT_MEMBER_ID_INVALID');
    if(config.vipChatId&&chatId!==String(config.vipChatId))return 'IGNORED';
    var updateId=update.update_id;
    if(updateId==null)throw new Error('VIP_CHAT_MEMBER_UPDATE_ID_REQUIRED');
    var sourceDate=Number(event.date);
    if(!Number.isSafeInteger(sourceDate)||sourceDate<=0)throw new Error('VIP_CHAT_MEMBER_SOURCE_DATE_REQUIRED');
    var status=String(event.new_chat_member.status||'');
    var isMember=event.new_chat_member.is_member===true;
    function membership_(member){if(!member)return null;var s=String(member.status||'');if(s==='member'||s==='administrator'||s==='creator')return true;if(s==='left'||s==='kicked')return false;if(s==='restricted')return member.is_member===true?true:(member.is_member===false?false:null);return null;}
    var active=membership_(event.new_chat_member)===true;
    var left=membership_(event.new_chat_member)===false;
    var oldMember=membership_(event.old_chat_member);
    if(!active&&!left)return 'IGNORED';
    if(oldMember!==null&&oldMember===active)return 'IGNORED';
    var snapshot=null;
    var input={
      updateId:updateId,epoch:Math.floor(sourceDate/604800),sourceDate:sourceDate,
      memberId:'',memberName:'',telegramUserId:userId,targetState:'',
      sourceType:'CHAT_MEMBER',payloadSha256:String(config.hashEvent(event)),
      telegramStatus:status,isMember:isMember,wasMember:oldMember,groupChatId:chatId
    };
    var result=orchestrator.process(input,function(tx,raw){
      tx.assertActive();
      snapshot=resolveTransition(tx,raw);
      if(!snapshot||snapshot.ignored===true)return snapshot;
      var resolved=Object.assign({},snapshot);
      resolved._originalSnapshot=snapshot;
      if(!resolved.targetState)resolved.targetState=active?'ACTIVE':'LEFT';
      if(!resolved.telegramUserId)resolved.telegramUserId=userId;
      return resolved;
    });
    var followupEligible=['ACTIVE','LEFT','DENIED'].indexOf(result)>=0;
    if(result==='DUPLICATE'&&snapshot&&snapshot.ignored!==true&&typeof orchestrator.isCurrent==='function')followupEligible=orchestrator.isCurrent(input,snapshot);
    if(snapshot&&snapshot.ignored!==true&&typeof config.afterTransition==='function'&&followupEligible){
      var followup=config.afterTransition({result:result,targetState:String(snapshot.targetState||''),input:input,resolved:snapshot});
      if(followup&&typeof followup.then==='function')throw new Error('VIP_CHAT_MEMBER_FOLLOWUP_MUST_BE_SYNCHRONOUS');
    }
    return result;
  }
  return Object.freeze({process:process});
}


/** Embedded VIP calculator source; kept in this file so the deployment needs only Code.gs and Index.html. */
const MPS_VIP_CALCULATOR_HTML = "<!DOCTYPE html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#050b14\">\n<meta name=\"description\" content=\"MPS Trading Calculator untuk perencanaan lot, risiko, risk-to-reward, biaya, margin, dan risiko akun.\">\n<title>MPS Trading Calculator · Market Psychology Society</title>\n<style>\n:root{--bg:#050b14;--bg2:#08111d;--cd:#0b1626;--ln:rgba(0,217,255,.22);--fg:#f4f1e8;--mut:#a9b4c2;--bl:#00d9ff;--pk:#ff2fb9;--on:#04050d;--gl:.55;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n:root[data-theme=\"dark\"]{--bg:#050b14;--bg2:#08111d;--cd:#0b1626;--ln:rgba(0,217,255,.22);--fg:#f4f1e8;--mut:#a9b4c2;--bl:#00d9ff;--pk:#ff2fb9;--on:#04050d;--gl:.55}\n*{box-sizing:border-box}html{scroll-padding-top:env(safe-area-inset-top,0px)}\nbody{margin:0;background:radial-gradient(90% 40% at 15% -5%,rgba(255,47,185,calc(var(--gl)*.5)),transparent 60%),radial-gradient(90% 40% at 90% 0,rgba(0,217,255,calc(var(--gl)*.45)),transparent 60%),var(--bg);color:var(--fg);font:15px/1.45 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;padding:18px 12px 40px;max-width:720px;margin:0 auto}\nheader{text-align:center;margin:6px 0 18px}.logo{font:900 56px/1 ui-monospace,\"SF Mono\",Menlo,Consolas,monospace;letter-spacing:.06em;color:var(--bl);text-shadow:0 0 14px var(--bl),0 0 38px rgba(0,217,255,calc(var(--gl)*.9)),4px 3px 0 rgba(255,47,185,.75)}\n.org{margin-top:6px;font:700 13px ui-monospace,Menlo,monospace;letter-spacing:.32em;color:var(--pk);text-shadow:0 0 12px rgba(255,47,185,calc(var(--gl)*1.2))}.tag{margin-top:4px;color:var(--mut);font-size:13px}\n.card{background:var(--cd);border:1px solid var(--ln);border-radius:16px;padding:14px;margin:12px 0;box-shadow:0 0 22px rgba(0,217,255,calc(var(--gl)*.12))}\nh2{margin:0 0 8px;font:800 15px ui-monospace,Menlo,monospace;color:var(--bl);letter-spacing:.02em}\nlabel{display:block;color:var(--mut);font-size:12.5px;margin:10px 0 4px}\ninput,select{width:100%;min-width:0;background:var(--bg2);border:1px solid var(--ln);color:var(--fg);border-radius:10px;padding:11px 12px;font:600 16px ui-monospace,Menlo,monospace}\ninput:focus,select:focus,button:focus-visible{outline:none;border-color:var(--bl);box-shadow:0 0 0 2px rgba(0,217,255,.45),0 0 14px rgba(0,217,255,.5)}\ninput[type=checkbox]{width:20px;height:20px;padding:0;accent-color:var(--pk);flex:0 0 auto}\n.g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}\n.dir{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:2px}.dir button{padding:12px;border-radius:12px;border:1px solid var(--ln);background:transparent;color:var(--mut);font:800 15px ui-monospace,monospace;cursor:pointer}\n.dir button.on.buy{color:var(--on);background:var(--bl);border-color:var(--bl);box-shadow:0 0 18px rgba(0,217,255,.45)}.dir button.on.sell{color:var(--on);background:var(--pk);border-color:var(--pk);box-shadow:0 0 18px rgba(255,47,185,.45)}\n.kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}.kpi div{background:var(--cd);border:1px solid var(--ln);border-radius:14px;padding:12px 6px;text-align:center;min-width:0}.kpi small{display:block;color:var(--mut);font-size:12px}.kpi b{font:800 19px ui-monospace,monospace;color:var(--bl);overflow-wrap:anywhere}.kpi div:nth-child(2) b{color:var(--pk)}\n.tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs button{flex:none;padding:10px 16px;border-radius:99px;border:1px solid var(--ln);background:transparent;color:var(--mut);font:700 14px system-ui,sans-serif;cursor:pointer}.tabs button.on{color:var(--pk);border-color:var(--pk);box-shadow:0 0 14px rgba(255,47,185,.35)}\n.r{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--ln);font-size:14px}.r:last-child{border:0}.r span:first-child{color:var(--mut)}.r span:last-child{font:700 14px ui-monospace,Menlo,monospace;text-align:right;overflow-wrap:anywhere}\n.bl{color:var(--bl)}.pk{color:var(--pk)}.mut{color:var(--mut)}.note{color:var(--mut);font-size:12.5px;line-height:1.6;margin-top:8px}.note b{color:var(--fg)}\n.msg{border:1px solid var(--pk);border-radius:12px;padding:10px 12px;color:var(--pk);font-size:14px;margin:8px 0}.warn{border:1px solid rgba(255,180,60,.7);border-radius:12px;padding:10px 12px;color:#d99a35;font-size:13px;margin:8px 0}\n.btn{padding:11px 14px;border-radius:12px;border:1px solid var(--bl);background:transparent;color:var(--bl);font:800 14px ui-monospace,monospace;cursor:pointer}.btn.f{background:var(--bl);color:var(--on);box-shadow:0 0 18px rgba(0,217,255,.4)}.btn.p{border-color:var(--pk);color:var(--pk)}\n.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}table{width:100%;border-collapse:collapse;font:600 13px ui-monospace,Menlo,monospace;margin-top:6px;table-layout:auto}td,th{padding:7px 4px;border-bottom:1px solid var(--ln);text-align:right}th{color:var(--mut);font-weight:600}td:first-child,th:first-child{text-align:left}\n.chk{display:flex;gap:10px;align-items:flex-start;padding:5px 0;font-size:14px}.chk i{font-style:normal;font-weight:800;width:18px;flex:0 0 18px}.ok{color:var(--bl)}.no{color:var(--pk)}\ndetails.howto{background:var(--cd);border:1px solid var(--ln);border-radius:14px;padding:10px 14px;margin:0 0 12px}details summary{cursor:pointer;font:700 13.5px ui-monospace,monospace;color:var(--bl)}.tip{cursor:pointer;color:var(--mut);font-size:13.5px;text-align:center;padding:14px 8px;border:1px dashed var(--ln);border-radius:14px}\n.checkline{display:flex;gap:10px;align-items:center;color:var(--fg);font-size:13px;margin:10px 0}.checkline label{margin:0;color:var(--fg);font-size:13px}\n@media(max-width:420px){body{padding-left:10px;padding-right:10px}.g3{gap:7px}.g3 input{padding:10px 8px;font-size:14px}.kpi{gap:6px}.kpi b{font-size:16px}.card{padding:12px}.org{letter-spacing:.2em}}\n</style>\n</head>\n<body>\n<header><div class=\"logo\">MPS</div><div class=\"org\">Market Psychology Society</div><div class=\"tag\">Trading Calculator · lot, risk to reward, biaya, margin, risiko akun</div></header>\n\n<details class=\"howto\" open><summary>ℹ CARA PAKAI &amp; CARA MEMBACA</summary>\n<div class=\"note\"><b>Cara pakai:</b><br>1. Pilih instrumen dan arah (BUY/SELL).<br>2. Isi saldo akun dalam Rupiah. Titik ribuan muncul otomatis, contoh 15.000.000.<br>3. Isi risiko per trade (%), umumnya 0,5% sampai 2%.<br>4. Isi harga Entry dan Stop Loss (wajib), Take Profit (opsional).<br>5. Lot yang aman langsung muncul di kotak ringkasan. Buka \"Pengaturan lanjutan\" untuk spread, komisi, leverage, dan lot broker.<br><br><b>Cara membaca hasil:</b><br>• <b>Lot</b>: ukuran posisi agar rugi di Stop Loss tidak melebihi risiko yang kamu tetapkan.<br>• <b>Estimasi rugi di SL</b>: uang (Rp) yang hilang bila harga menyentuh Stop Loss, sudah termasuk biaya.<br>• <b>Risk-to-reward 1:2</b>: potensi untung dua kali lipat risikonya.<br>• <b>Cek disiplin</b>: tanda ✓ berarti lolos batas yang kamu atur, ✗ berarti perlu diperbaiki.<br>• Tab Lot, Risk to reward, Biaya, Margin, dan Risiko akun menampilkan detail tiap bagian.<br><br>Semua angka uang memakai titik pemisah ribuan. Ini alat edukasi, bukan saran trading.</div></details>\n<section class=\"card\">\n<h2>Trade yang direncanakan</h2>\n<label for=\"inst\">Instrumen</label>\n<select id=\"inst\" data-k=\"inst\"><option value=\"XAUUSD\">XAUUSD</option><option value=\"EURUSD\">EURUSD</option><option value=\"GBPUSD\">GBPUSD</option><option value=\"USDJPY\">USDJPY</option><option value=\"CUSTOM\">Kustom</option></select>\n<label>Arah</label><div class=\"dir\"><button type=\"button\" class=\"buy\" data-d=\"BUY\" aria-pressed=\"true\">BUY</button><button type=\"button\" class=\"sell\" data-d=\"SELL\" aria-pressed=\"false\">SELL</button></div>\n<div class=\"g2\"><div><label for=\"bal\">Saldo akun (Rp)</label><input id=\"bal\" data-k=\"bal\" data-rp=\"1\" inputmode=\"numeric\" autocomplete=\"off\"></div><div><label for=\"riskp\">Risiko per trade (%)</label><input id=\"riskp\" data-k=\"riskp\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n<div class=\"g2\"><div><label for=\"kurs\">Kurs konversi (Rp per 1 USD)</label><input id=\"kurs\" data-k=\"kurs\" data-rp=\"1\" inputmode=\"numeric\" autocomplete=\"off\"></div><div class=\"note\" style=\"margin:0;align-self:end\">Harga pasar (emas, forex) dihitung dalam USD, jadi kalkulator memakai kurs ini untuk menampilkan semua hasil dalam Rupiah. Samakan dengan kurs di akun broker kamu.</div></div>\n<div class=\"g3\"><div><label for=\"entry\">Entry</label><input id=\"entry\" data-k=\"entry\" inputmode=\"decimal\" placeholder=\"harga\" autocomplete=\"off\"></div><div><label for=\"sl\">Stop loss</label><input id=\"sl\" data-k=\"sl\" inputmode=\"decimal\" placeholder=\"harga\" autocomplete=\"off\"></div><div><label for=\"tp\">Take profit</label><input id=\"tp\" data-k=\"tp\" inputmode=\"decimal\" placeholder=\"harga\" autocomplete=\"off\"></div></div>\n<details style=\"margin-top:12px\"><summary>Pengaturan lanjutan</summary>\n<div class=\"g2\"><div><label for=\"riskd\">Atau risiko tetap (Rp)</label><input id=\"riskd\" data-k=\"riskd\" data-rp=\"1\" inputmode=\"numeric\" placeholder=\"kosong = pakai %\" autocomplete=\"off\"></div><div><label for=\"lotm\">Lot manual</label><input id=\"lotm\" data-k=\"lotm\" inputmode=\"decimal\" placeholder=\"kosong = otomatis\" autocomplete=\"off\"></div></div>\n<div class=\"g3\"><div><label for=\"tp2\">TP kedua</label><input id=\"tp2\" data-k=\"tp2\" inputmode=\"decimal\" placeholder=\"opsional\" autocomplete=\"off\"></div><div><label for=\"sh\">Porsi TP1 (%)</label><input id=\"sh\" data-k=\"sh\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"wr\">Win rate (%)</label><input id=\"wr\" data-k=\"wr\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n<div class=\"g3\"><div><label for=\"spr\">Spread (pip)</label><input id=\"spr\" data-k=\"spr\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"com\">Komisi round-turn (Rp/lot)</label><input id=\"com\" data-k=\"com\" data-rp=\"1\" inputmode=\"numeric\" autocomplete=\"off\"></div><div><label for=\"swp\">Swap (Rp/lot/malam)</label><input id=\"swp\" data-k=\"swp\" data-rp=\"1\" inputmode=\"numeric\" autocomplete=\"off\"></div></div>\n<div class=\"g3\"><div><label for=\"ngt\">Lama tahan (malam)</label><input id=\"ngt\" data-k=\"ngt\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"lev\">Leverage 1:</label><input id=\"lev\" data-k=\"lev\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"so\">Stop-out (%)</label><input id=\"so\" data-k=\"so\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n<div class=\"g3\"><div><label for=\"cs\">Ukuran kontrak</label><input id=\"cs\" data-k=\"cs\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"pip\">Ukuran 1 pip</label><input id=\"pip\" data-k=\"pip\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"cap\">Margin maks (% saldo)</label><input id=\"cap\" data-k=\"cap\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n<div class=\"g2\"><div><label for=\"minLot\">Lot minimum broker</label><input id=\"minLot\" data-k=\"minLot\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"lotStep\">Langkah lot broker</label><input id=\"lotStep\" data-k=\"lotStep\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n<div class=\"checkline\"><input type=\"checkbox\" id=\"incl\" data-k=\"incl\"><label for=\"incl\">Masukkan spread dan komisi ke anggaran sizing lot</label></div>\n<div class=\"checkline\"><input type=\"checkbox\" id=\"q\" data-k=\"q\"><label for=\"q\">Mata uang kuotasi = USD (nonaktifkan untuk USDJPY)</label></div>\n<div class=\"checkline\"><input type=\"checkbox\" id=\"b\" data-k=\"b\"><label for=\"b\">Mata uang dasar = USD (untuk hitung margin)</label></div>\n<div class=\"note\">Isi ukuran kontrak, spread, komisi, swap, leverage, minimum lot, dan langkah lot sesuai spesifikasi broker serta jenis akun. Komisi di atas dimasukkan sebagai total pulang-pergi (round-turn) per lot. Jika broker menampilkan komisi per sisi, jumlahkan biaya buka dan tutup.</div>\n<div class=\"g3\"><div><label for=\"dRisk\">Disiplin: risiko maks (%)</label><input id=\"dRisk\" data-k=\"dRisk\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"dRR\">Disiplin: RR min</label><input id=\"dRR\" data-k=\"dRR\" inputmode=\"decimal\" autocomplete=\"off\"></div><div><label for=\"dCost\">Disiplin: biaya maks (% SL)</label><input id=\"dCost\" data-k=\"dCost\" inputmode=\"decimal\" autocomplete=\"off\"></div></div>\n</details>\n</section>\n\n<div class=\"kpi\" id=\"kpi\" aria-live=\"polite\"></div>\n<section class=\"card\" id=\"disc\" aria-live=\"polite\"></section>\n<nav class=\"tabs\" id=\"tabs\" aria-label=\"Bagian kalkulator\"></nav>\n<section class=\"card\" id=\"res\" aria-live=\"polite\"></section>\n<div class=\"row\"><button type=\"button\" class=\"btn f\" id=\"copy\">Salin ringkasan</button><button type=\"button\" class=\"btn p\" id=\"reset\">Atur ulang</button></div>\n<div class=\"note\" id=\"cmsg\" role=\"status\" aria-live=\"polite\"></div>\n<div class=\"tip\" id=\"tip\" role=\"button\" tabindex=\"0\" aria-label=\"Tampilkan tips berikutnya\"></div>\n<div class=\"note\" style=\"text-align:center;margin-top:16px\">Alat hitung edukasi, bukan saran keuangan atau ajakan trading. Hasil bergantung pada data dan spesifikasi broker yang kamu masukkan. Semua nilai uang ditampilkan dalam Rupiah (Rp) dengan titik pemisah ribuan, dikonversi memakai kurs yang kamu isi, dengan model kontrak linear. Forex/CFD berisiko tinggi; kerugian dapat melebihi estimasi karena slippage, gap, perubahan spread, konversi mata uang, dan aturan broker.</div>\n<div class=\"note\" style=\"text-align:center\">Data input disimpan lokal di browser perangkat ini. Hindari menyimpan data akun pada perangkat bersama dan gunakan tombol Atur ulang setelah selesai.</div>\n\n<script>\n'use strict';\nconst INST={\n XAUUSD:{cs:100,pip:.1,q:1,b:0,dec:2,spr:2.5},\n EURUSD:{cs:100000,pip:.0001,q:1,b:0,dec:5,spr:1.2},\n GBPUSD:{cs:100000,pip:.0001,q:1,b:0,dec:5,spr:1.5},\n USDJPY:{cs:100000,pip:.01,q:0,b:1,dec:3,spr:1.2},\n CUSTOM:{cs:100,pip:.1,q:1,b:0,dec:2,spr:2}\n};\nconst DEF={\n inst:'XAUUSD',cs:100,pip:.1,q:1,b:0,bal:15000000,kurs:16500,cur:'IDR',riskp:1,riskd:'',lotm:'',\n dir:'BUY',entry:'',sl:'',tp:'',tp2:'',sh:100,wr:50,spr:2.5,com:0,swp:0,ngt:0,\n lev:500,so:20,cap:20,minLot:.01,lotStep:.01,incl:1,dRisk:2,dRR:1.5,dCost:15,\n tab:'lot',nt:200,rd:30,sn:5\n};\nconst KEY='mps_calc_v2';\nconst TABS=[['lot','Lot'],['rr','Risk to reward'],['biaya','Biaya'],['margin','Margin'],['risiko','Risiko akun']];\nconst TIPS=[\n 'Rencanakan tradenya, lalu tradingkan rencananya.',\n 'SL ditentukan sebelum entry, bukan sesudah harga bergerak melawan.',\n 'Satu trade buruk tidak merusak akun. Menaikkan lot untuk membalas yang merusaknya.',\n 'Tidak masuk pasar juga sebuah keputusan trading.',\n 'Win rate bagus tidak berarti untung. Lihat hasil rata-rata setelah biaya.',\n 'Kalau lot terasa terlalu besar buat tidurmu, lot itu memang terlalu besar.',\n 'Catat alasan sebelum masuk, bukan sesudah hasilnya keluar.',\n 'Spread dan komisi dibayar di setiap trade, menang atau kalah.'\n];\nconst $=id=>document.getElementById(id);\nconst NUM_KEYS=['cs','pip','kurs','bal','riskp','riskd','lotm','entry','sl','tp','tp2','sh','wr','spr','com','swp','ngt','lev','so','cap','minLot','lotStep','dRisk','dRR','dCost','nt','rd','sn'];\nconst N=v=>{if(v===null||v===undefined||String(v).trim()==='')return NaN;const x=Number(String(v).trim().replace(',','.'));return Number.isFinite(x)?x:NaN};\nconst clamp=(x,a,b)=>Math.min(b,Math.max(a,x));\nconst dotRp=v=>String(v==null?'':v).replace(/\\D/g,'').replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.');\nconst KURS=()=>{const x=N(G.kurs);return x>0?x:16500};\nconst usd=v=>{const x=Math.round(Math.abs(v)*KURS());return(v<0&&x>0?'-Rp ':'Rp ')+dotRp(x)};\nconst toUsdG=()=>{const k=KURS(),c=v=>{const x=N(v);return Number.isFinite(x)?String(x/k):v};return{bal:c(G.bal),riskd:c(G.riskd),com:c(G.com),swp:c(G.swp)}};\nconst pc=(v,d=1)=>Number.isFinite(v)?v.toFixed(d)+'%':'—';\nconst esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nlet G={...DEF},SIMR=null,SEED=7,tipIndex=0;\nconst EMBEDDED=window.parent!==window;\nlet bridgeReadResolve=null;\nconst BRIDGE_NONCE='__MPS_CALC_BRIDGE_NONCE__';\nwindow.addEventListener('message',e=>{\n if(e.source!==window.parent||!e.data||e.data.nonce!==BRIDGE_NONCE||e.data.type!=='mps-calc-storage-value'||!bridgeReadResolve)return;\n const resolve=bridgeReadResolve;bridgeReadResolve=null;resolve(e.data.value||null);\n});\nfunction loadSavedState(){\n if(!EMBEDDED){try{return Promise.resolve(JSON.parse(localStorage.getItem(KEY)||'null'))}catch(_){return Promise.resolve(null)}}\n return new Promise(resolve=>{let settled=false;const finish=value=>{if(settled)return;settled=true;bridgeReadResolve=null;resolve(value)};bridgeReadResolve=finish;window.setTimeout(()=>finish(null),1200);try{window.parent.postMessage({type:'mps-calc-storage-get',nonce:BRIDGE_NONCE},'*')}catch(_){finish(null)}});\n}\nfunction applySavedState(saved){\n if(saved&&typeof saved==='object'&&!Array.isArray(saved)){const legacy=saved.cur!=='IDR';for(const k of Object.keys(DEF)){if(legacy&&['bal','riskd','com','swp','kurs'].includes(k))continue;if(Object.prototype.hasOwnProperty.call(saved,k))G[k]=saved[k]}}\n if(!INST[G.inst])G.inst=DEF.inst;\n if(!['BUY','SELL'].includes(G.dir))G.dir=DEF.dir;\n if(!TABS.some(t=>t[0]===G.tab))G.tab=DEF.tab;\n}\nfunction save(){\n const value=JSON.stringify(G);\n if(!EMBEDDED){try{localStorage.setItem(KEY,value)}catch(_){}return}\n try{window.parent.postMessage({type:'mps-calc-storage-set',value:value,nonce:BRIDGE_NONCE},'*')}catch(_){}\n}\nfunction num(g,k,fallback){const x=N(g[k]);return Number.isFinite(x)?x:fallback}\nfunction fmt(v,d){return Number.isFinite(v)?v.toFixed(d):'—'}\nfunction roundDownStep(value,step){if(!(value>0&&step>0))return 0;return Math.floor((value+step*1e-9)/step)*step}\nfunction validate(){\n const errors=[];\n const requiredPositive=['bal','kurs','cs','pip','lev','minLot','lotStep'];\n for(const k of requiredPositive){const v=N(G[k]);if(!(v>0))errors.push(`${({kurs:'Kurs Rupiah harus lebih dari 0.',bal:'Saldo harus lebih dari 0.',cs:'Ukuran kontrak harus lebih dari 0.',pip:'Ukuran pip harus lebih dari 0.',lev:'Leverage harus lebih dari 0.',minLot:'Lot minimum broker harus lebih dari 0.',lotStep:'Langkah lot broker harus lebih dari 0.'})[k]}`)}\n const nonnegative=['spr','com','ngt','cap','so'];\n for(const k of nonnegative){const v=N(G[k]);if(!Number.isFinite(v)||v<0)errors.push(`${({spr:'Spread tidak boleh negatif.',com:'Komisi tidak boleh negatif.',ngt:'Lama tahan tidak boleh negatif.',cap:'Batas margin tidak boleh negatif.',so:'Stop-out tidak boleh negatif.'})[k]}`)}\n if(String(G.swp).trim()!==''&&!Number.isFinite(N(G.swp)))errors.push('Swap harus berupa angka; gunakan 0 jika tidak ada.');\n if(N(G.so)>100)errors.push('Stop-out tidak boleh lebih dari 100%.');\n if(N(G.cap)>100)errors.push('Batas margin tidak boleh lebih dari 100%.');\n const fixedRisk=N(G.riskd)>0;\n if(String(G.riskp).trim()!==''&&(!Number.isFinite(N(G.riskp))||N(G.riskp)<0))errors.push('Risiko persentase harus berupa angka 0 atau lebih.');\n if(!fixedRisk&&!(N(G.riskp)>0))errors.push('Isi risiko persentase atau risiko tetap yang lebih dari 0.');\n if(String(G.riskd).trim()!==''&&!Number.isFinite(N(G.riskd)))errors.push('Risiko tetap harus berupa angka.');\n if(Number.isFinite(N(G.riskd))&&N(G.riskd)<0)errors.push('Risiko tetap tidak boleh negatif.');\n if(String(G.lotm).trim()!==''&&!Number.isFinite(N(G.lotm)))errors.push('Lot manual harus berupa angka.');\n if(Number.isFinite(N(G.lotm))&&N(G.lotm)<0)errors.push('Lot manual tidak boleh negatif.');\n if(String(G.tp2).trim()!==''&&!Number.isFinite(N(G.tp2)))errors.push('TP kedua harus berupa angka.');\n if(!Number.isFinite(N(G.sh))||N(G.sh)<0||N(G.sh)>100)errors.push('Porsi TP1 harus berupa angka 0–100%.');\n if(!Number.isFinite(N(G.wr))||N(G.wr)<0||N(G.wr)>100)errors.push('Win rate harus berupa angka 0–100%.');\n if(!Number.isFinite(N(G.dRisk))||N(G.dRisk)<=0||!Number.isFinite(N(G.dRR))||N(G.dRR)<=0||!Number.isFinite(N(G.dCost))||N(G.dCost)<0)errors.push('Batas disiplin harus valid dan tidak negatif.');\n if(!Number.isFinite(N(G.nt))||N(G.nt)<10||N(G.nt)>1000)errors.push('Jumlah trade simulasi harus 10–1.000.');\n if(!Number.isFinite(N(G.sn))||N(G.sn)<1||N(G.sn)>50)errors.push('Panjang rentetan rugi harus 1–50.');\n if(!Number.isFinite(N(G.rd))||N(G.rd)<=0||N(G.rd)>=100)errors.push('Batas drawdown harus di atas 0% dan di bawah 100%.');\n return errors;\n}\nfunction calc(){\n const g=Object.assign({},G,toUsdG()),e=N(g.entry),sl=N(g.sl),tp=N(g.tp),tp2=N(g.tp2),bal=N(g.bal),cs=N(g.cs),pip=N(g.pip),lev=N(g.lev);\n const R={ok:false,errors:validate(),dec:(INST[g.inst]&&INST[g.inst].dec)||(pip>0&&pip<.001?5:2)};\n if(R.errors.length)return R;\n if(!(e>0&&sl>0))return R;\n const dist=Math.abs(e-sl),uv=cs*(+g.q?1:1/e),spp=N(g.spr)*pip,com=N(g.com),swp=String(g.swp).trim()===''?0:N(g.swp),ng=N(g.ngt);\n Object.assign(R,{e,sl,dist,uv,bal,spp,pip});\n R.dirOK=g.dir==='BUY'?sl<e:sl>e;\n if(!R.dirOK||dist===0)return R;\n const riskUSD=N(g.riskd)>0?N(g.riskd):bal*N(g.riskp)/100;\n const perLot=dist*uv+(+g.incl?spp*uv+com:0);\n if(!(riskUSD>0&&perLot>0&&Number.isFinite(perLot)))return R;\n const lotExact=riskUSD/perLot,lotMin=N(g.minLot),lotStep=N(g.lotStep);\n const lotAuto=roundDownStep(lotExact,lotStep);\n const manual=N(g.lotm)>0,lot=manual?N(g.lotm):Math.max(lotAuto,lotMin);\n const lossSL=lot*dist*uv,costSpread=lot*spp*uv,costCom=lot*com,costSwap=lot*swp*ng;\n const costOpen=costSpread+costCom,costAll=costOpen+costSwap,lossAll=lossSL+costAll;\n const budgetOver=lossAll>riskUSD+Math.max(.01,riskUSD*1e-6);\n const lotBelowMin=!manual&&lotAuto<lotMin;\n const stepMismatch=manual&&Math.abs(lot/lotStep-Math.round(lot/lotStep))>1e-7;\n Object.assign(R,{ok:true,riskUSD,lotExact,lotAuto,lotMin,lotStep,lot,manual,lotBelowMin,stepMismatch,budgetOver,lossSL,costSpread,costCom,costOpen,costSwap,costAll,lossAll,riskPct:lossAll/bal*100,baseRiskPct:lossSL/bal*100,costPct:costAll/lossSL*100,valPip:pip*uv,distPips:dist/pip});\n R.tpOK=tp>0&&(g.dir==='BUY'?tp>e:tp<e);\n if(R.tpOK){\n  const d1=Math.abs(tp-e),t2=tp2>0&&(g.dir==='BUY'?tp2>e:tp2<e);\n  const share=clamp(N(g.sh)/100,0,1);\n  const dWeighted=t2?share*d1+(1-share)*Math.abs(tp2-e):d1;\n  R.RR=dWeighted/dist;R.profitGross=lot*dWeighted*uv;R.profitNet=R.profitGross-costAll;\n  R.costR=costAll/lossSL;R.be=(1+R.costR)/(1+R.RR)*100;\n  const w=N(g.wr)/100;R.EVR=w*(R.RR+1)-1-R.costR;R.EV=R.EVR*lossSL;\n  R.tpCostPct=R.profitGross>0?costAll/R.profitGross*100:NaN;R.t2=t2;R.tp1Share=share;\n }\n const marginPerLot=(+g.b?cs:cs*e)/lev,margin=lot*marginPerLot;\n const stopOut=N(g.so),equityAtStopOut=stopOut/100*margin,lossCapacity=bal-equityAtStopOut;\n const distStop=lossCapacity/(lot*uv);\n Object.assign(R,{marginPerLot,margin,free:bal-margin,ml0:margin>0?bal/margin*100:Infinity,mlSL:margin>0?(bal-lossAll)/margin*100:Infinity,distStop,stopRatio:dist>0?distStop/dist:NaN,marginPct:margin/bal*100,maxLot:roundDownStep((bal*N(g.cap)/100)/marginPerLot,lotStep),beP:g.dir==='BUY'?e+costAll/(lot*uv):e-costAll/(lot*uv)});\n return R;\n}\nfunction streakProb(lossProb,trades,streak){\n let states=Array(streak).fill(0);states[0]=1;let hit=0;\n for(let t=0;t<trades;t++){\n  const next=Array(streak).fill(0);\n  for(let k=0;k<streak;k++){const p=states[k];if(!p)continue;next[0]+=p*(1-lossProb);if(k+1>=streak)hit+=p*lossProb;else next[k+1]+=p*lossProb}\n  states=next;\n }\n return clamp(hit,0,1);\n}\nfunction simulate(wr,rr,costR,baseRisk,trades,ddLimit,runs,seed){\n let s=seed|0;const rnd=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};\n let ddHit=0,prof=0,mdSum=0;const finals=[];\n for(let i=0;i<runs;i++){\n  let equity=1,peak=1,maxDD=0,hit=false;\n  for(let j=0;j<trades;j++){\n   const netR=rnd()<wr?rr-costR:-(1+costR);\n   equity*=Math.max(.0001,1+baseRisk*netR);\n   if(equity>peak)peak=equity;\n   const dd=1-equity/peak;if(dd>maxDD)maxDD=dd;\n   if(!hit&&dd>=ddLimit/100)hit=true;\n  }\n  if(hit)ddHit++;if(equity>1)prof++;mdSum+=maxDD;finals.push(equity);\n }\n finals.sort((a,b)=>a-b);\n const quantile=p=>finals[Math.min(runs-1,Math.floor(p*(runs-1)))];\n return{ddHit:ddHit/runs,prof:prof/runs,md:mdSum/runs,p5:quantile(.05),p50:quantile(.5),p95:quantile(.95)};\n}\nfunction msg(R){\n if(R.errors&&R.errors.length)return`<div class=\"msg\"><b>Periksa input:</b><ul>${R.errors.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`;\n if(!R.e||!R.sl)return'<div class=\"note\">Isi saldo, entry, dan stop loss untuk mulai menghitung.</div>';\n if(!R.dirOK)return`<div class=\"msg\">Untuk ${esc(G.dir)}, stop loss harus ${G.dir==='BUY'?'di bawah':'di atas'} entry.</div>`;\n return'<div class=\"note\">Perhitungan belum tersedia. Periksa kembali nilai input.</div>';\n}\nfunction tLot(R){\n if(!R.ok)return msg(R);\n return`${R.lotBelowMin?'<div class=\"msg\">Lot hasil sizing berada di bawah minimum broker. Kalkulator menampilkan lot minimum, tetapi risikonya dapat melebihi anggaran.</div>':''}\n ${R.budgetOver?'<div class=\"warn\">Risiko aktual termasuk biaya melebihi anggaran risiko yang ditetapkan. Kurangi lot atau sesuaikan parameter.</div>':''}\n ${R.stepMismatch?'<div class=\"warn\">Lot manual tidak sesuai kelipatan langkah lot broker.</div>':''}\n <div class=\"r\"><span>Anggaran risiko</span><span class=\"pk\">${usd(R.riskUSD)}</span></div>\n <div class=\"r\"><span>Jarak SL</span><span>${fmt(R.dist,R.dec)} (${fmt(R.distPips,1)} pip)</span></div>\n <div class=\"r\"><span>Lot ideal sebelum pembulatan</span><span>${fmt(R.lotExact,4)}</span></div>\n <div class=\"r\"><span>Lot otomatis sesuai langkah</span><span>${fmt(R.lotAuto,3)}</span></div>\n <div class=\"r\"><span>Lot yang dihitung${R.manual?' (manual)':''}</span><span class=\"bl\">${fmt(R.lot,3)}</span></div>\n <div class=\"r\"><span>Rugi harga di SL</span><span>${usd(-R.lossSL)}</span></div>\n <div class=\"r\"><span>Biaya total termasuk swap</span><span>${usd(-R.costAll)}</span></div>\n <div class=\"r\"><span>Total estimasi rugi di SL</span><span class=\"pk\">${usd(-R.lossAll)} (${pc(R.riskPct,2)} saldo)</span></div>\n <div class=\"r\"><span>Nilai 1 pip per 1 lot</span><span>${usd(R.valPip)}</span></div>\n <div class=\"note\">Sizing otomatis membulatkan lot ke bawah sesuai langkah broker. Jika lot minimum lebih besar dari hasil sizing, angka minimum ditampilkan dengan peringatan risiko.</div>`;\n}\nfunction rrButtons(){return[1,2,3].map(x=>`<button type=\"button\" class=\"btn\" data-qrr=\"${x}\">TP 1:${x}</button>`).join('')}\nfunction tRR(R){\n if(!R.ok)return msg(R);\n if(!R.tpOK)return`<div class=\"note\">Isi take profit atau pilih rasio target di bawah untuk menghitung risk-to-reward.</div><div class=\"row\">${rrButtons()}</div>`;\n return`<div class=\"r\"><span>Risk-to-reward kotor${R.t2?' (gabungan TP1 + TP2)':''}</span><span class=\"bl\">1 : ${fmt(R.RR,2)}</span></div>\n <div class=\"r\"><span>Untung kotor di target</span><span>${usd(R.profitGross)}</span></div>\n <div class=\"r\"><span>Untung bersih estimasi setelah biaya</span><span class=\"bl\">${usd(R.profitNet)}</span></div>\n <div class=\"r\"><span>Rugi estimasi jika SL kena</span><span class=\"pk\">${usd(-R.lossAll)}</span></div>\n <div class=\"r\"><span>Win rate impas setelah biaya</span><span>${pc(R.be,2)}</span></div>\n <div class=\"r\"><span>Ekspektasi per trade pada win rate ${fmt(N(G.wr),1)}%</span><span class=\"${R.EVR>=0?'bl':'pk'}\">${R.EVR>=0?'+':''}${fmt(R.EVR,2)}R (${usd(R.EV)})</span></div>\n <div class=\"note\">1R di sini adalah rugi harga pada SL sebelum biaya (${usd(R.lossSL)}). Ekspektasi memakai biaya sebagai bagian dari hasil menang maupun kalah. Angka win rate harus berasal dari catatan trading yang representatif.</div>\n <div class=\"row\">${rrButtons()}</div>`;\n}\nfunction tBiaya(R){\n if(!R.ok)return msg(R);\n const cl=R.costPct<=10?'bl':R.costPct<=20?'':'pk';\n return`<div class=\"r\"><span>Spread (${fmt(N(G.spr),2)} pip)</span><span>${usd(R.costSpread)}</span></div>\n <div class=\"r\"><span>Komisi round-turn</span><span>${usd(R.costCom)}</span></div>\n <div class=\"r\"><span>Swap (${fmt(N(G.ngt),1)} malam)</span><span>${usd(R.costSwap)}</span></div>\n <div class=\"r\"><span>Total biaya estimasi</span><span class=\"pk\">${usd(R.costAll)}</span></div>\n <div class=\"r\"><span>Biaya sebagai % dari rugi harga SL</span><span class=\"${cl}\">${pc(R.costPct,2)}</span></div>\n ${R.tpOK?`<div class=\"r\"><span>Biaya sebagai % dari target kotor</span><span>${pc(R.tpCostPct,2)}</span></div>`:''}\n <div class=\"r\"><span>Harga impas estimasi setelah biaya</span><span>${fmt(R.beP,R.dec)}</span></div>\n <div class=\"note\">Spread/komisi/swap adalah estimasi berdasarkan input. Swap aktual dapat berbeda menurut arah, hari rollover, simbol, dan kebijakan broker. Swap negatif berarti biaya; swap positif berarti kredit.</div>`;\n}\nfunction tMargin(R){\n if(!R.ok)return msg(R);\n const ratio=R.stopRatio;\n return`<div class=\"r\"><span>Margin terpakai</span><span>${usd(R.margin)} (${pc(R.marginPct,2)} saldo)</span></div>\n <div class=\"r\"><span>Margin bebas estimasi</span><span>${usd(R.free)}</span></div>\n <div class=\"r\"><span>Margin level saat entry</span><span>${fmt(R.ml0,1)}%</span></div>\n <div class=\"r\"><span>Margin level jika SL kena</span><span class=\"${R.mlSL<N(G.so)*2?'pk':''}\">${fmt(R.mlSL,1)}%</span></div>\n <div class=\"r\"><span>Jarak harga teoritis ke stop-out</span><span>${fmt(R.distStop,R.dec)} (${fmt(R.distStop/R.pip,1)} pip)</span></div>\n <div class=\"r\"><span>Jarak stop-out dibanding jarak SL</span><span class=\"${ratio>=3?'bl':'pk'}\">${fmt(ratio,2)}×</span></div>\n <div class=\"r\"><span>Lot maksimum pada batas margin ${fmt(N(G.cap),1)}%</span><span>${fmt(R.maxLot,3)}</span></div>\n <div class=\"note\">Estimasi margin memakai leverage dan nilai kontrak yang dimasukkan, dengan nilai uang dikonversi memakai kurs Rupiah yang diisi. Jarak stop-out mengabaikan posisi lain, perubahan margin, spread yang melebar, komisi, swap, slippage, dan aturan broker. Ini bukan prediksi harga likuidasi.</div>`;\n}\nfunction tRisiko(R){\n const baseRisk=R.ok?R.baseRiskPct/100:(Number.isFinite(N(G.riskp))?N(G.riskp)/100:0);\n const wr=clamp(Number.isFinite(N(G.wr))?N(G.wr)/100:0.5,0,1),n=clamp(Math.round(Number.isFinite(N(G.sn))?N(G.sn):5),1,50),M=clamp(Math.round(Number.isFinite(N(G.nt))?N(G.nt):200),10,1000);\n const recovery=[5,10,20,30,40,50].map(d=>`<tr><td>-${d}%</td><td>+${(d/(100-d)*100).toFixed(1)}%</td></tr>`).join('');\n const streak=[3,5,8,10,15,20].map(k=>`<tr><td>${k} rugi beruntun</td><td>${pc(Math.pow(1-baseRisk,k)*100,2)}</td></tr>`).join('');\n const probability=streakProb(1-wr,M,n);\n const sim=SIMR?`<div class=\"r\"><span>Peluang drawdown menyentuh ${fmt(N(G.rd),1)}%</span><span class=\"pk\">${pc(SIMR.ddHit*100,2)}</span></div>\n <div class=\"r\"><span>Peluang modal akhir di atas awal</span><span>${pc(SIMR.prof*100,2)}</span></div>\n <div class=\"r\"><span>Rata-rata drawdown maksimum</span><span>${pc(SIMR.md*100,2)}</span></div>\n <div class=\"r\"><span>Modal akhir (persentil 5 / 50 / 95)</span><span>${fmt(SIMR.p5*100,1)}% / ${fmt(SIMR.p50*100,1)}% / ${fmt(SIMR.p95*100,1)}%</span></div>`:'';\n return`<h2>Pemulihan drawdown</h2><table><tr><th>Penurunan</th><th>Kenaikan untuk pulih</th></tr>${recovery}</table>\n <h2 style=\"margin-top:16px\">Dampak rugi beruntun (risiko harga ${pc(baseRisk*100,2)} per trade)</h2><table><tr><th>Kejadian</th><th>Sisa saldo</th></tr>${streak}</table>\n <h2 style=\"margin-top:16px\">Peluang rentetan rugi</h2><div class=\"g2\"><div><label for=\"sn\">Panjang rentetan</label><input id=\"sn\" data-k=\"sn\" inputmode=\"numeric\" value=\"${esc(G.sn)}\"></div><div><label for=\"nt\">Jumlah trade</label><input id=\"nt\" data-k=\"nt\" inputmode=\"numeric\" value=\"${esc(G.nt)}\"></div></div>\n <div class=\"r\"><span>Peluang minimal sekali ${n} rugi beruntun dalam ${M} trade (win rate ${fmt(wr*100,1)}%)</span><span class=\"pk\">${pc(probability*100,2)}</span></div>\n <h2 style=\"margin-top:16px\">Simulasi Monte Carlo · 5.000 jalur</h2><div class=\"g2\"><div><label for=\"rd\">Ambang drawdown (%)</label><input id=\"rd\" data-k=\"rd\" inputmode=\"decimal\" value=\"${esc(G.rd)}\"></div><div><label>RR yang dipakai</label><input value=\"${R&&R.tpOK?'1 : '+fmt(R.RR,2):'isi TP dulu'}\" readonly></div></div>\n <div class=\"row\"><button type=\"button\" class=\"btn f\" id=\"runsim\">Jalankan simulasi</button></div>${sim}\n <div class=\"note\">Simulasi menggunakan persentase risiko harga terhadap ekuitas berjalan, RR kotor, biaya relatif terhadap risiko harga, dan hasil trade independen. Ini model matematis sederhana, bukan ramalan; tidak memodelkan perubahan win rate, korelasi, slippage, gap, atau perubahan kondisi pasar.</div>`;\n}\nfunction discipline(R){\n if(!R.ok)return'<h2>Cek disiplin</h2><div class=\"note\">Lengkapi input yang diperlukan untuk melihat pemeriksaan disiplin.</div>';\n const riskLimit=N(G.dRisk),rrLimit=N(G.dRR),costLimit=N(G.dCost),cap=N(G.cap);\n const checks=[\n  [R.riskPct<=riskLimit,`Risiko aktual ${pc(R.riskPct,2)} (batas ${fmt(riskLimit,2)}%)`],\n  [R.tpOK&&R.RR>=rrLimit,R.tpOK?`Risk-to-reward 1:${fmt(R.RR,2)} (minimal 1:${fmt(rrLimit,2)})`:'Take profit belum valid'],\n  [R.costPct<=costLimit,`Biaya ${pc(R.costPct,2)} dari rugi harga SL (batas ${fmt(costLimit,2)}%)`],\n  [R.marginPct<=cap,`Margin ${pc(R.marginPct,2)} saldo (batas ${fmt(cap,2)}%)`],\n  [!R.budgetOver,'Risiko aktual tidak melebihi anggaran risiko'],\n  [!R.lotBelowMin&&!R.stepMismatch,'Lot memenuhi minimum dan langkah broker'],\n  [R.stopRatio>=3,`Jarak stop-out teoritis ${fmt(R.stopRatio,2)}× jarak SL (acuan 3×)`]\n ];\n const passed=checks.filter(x=>x[0]).length;\n return`<h2>Cek disiplin · lolos ${passed} dari ${checks.length}</h2>${checks.map(x=>`<div class=\"chk\"><i class=\"${x[0]?'ok':'no'}\">${x[0]?'✓':'✗'}</i><span>${esc(x[1])}</span></div>`).join('')}<div class=\"note\">Lolos seluruh pemeriksaan bukan jaminan profit atau keamanan akun. Ini hanya checklist berdasarkan batas yang kamu masukkan.</div>`;\n}\nfunction render(){\n const R=calc();\n $('kpi').innerHTML=`<div><small>Lot</small><b>${R.ok?fmt(R.lot,3):'–'}</b></div><div><small>Estimasi rugi di SL</small><b>${R.ok?usd(-R.lossAll):'–'}</b></div><div><small>Risk-to-reward</small><b>${R.ok&&R.tpOK?'1:'+fmt(R.RR,1):'–'}</b></div>`;\n $('disc').innerHTML=discipline(R);\n $('tabs').innerHTML=TABS.map(t=>`<button type=\"button\" data-t=\"${t[0]}\" class=\"${G.tab===t[0]?'on':''}\" aria-pressed=\"${G.tab===t[0]}\">${t[1]}</button>`).join('');\n renderRes(R);\n document.querySelectorAll('[data-d]').forEach(b=>{const active=b.dataset.d===G.dir;b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active))});\n}\nfunction renderRes(R=calc()){\n const views={lot:tLot,rr:tRR,biaya:tBiaya,margin:tMargin,risiko:tRisiko};\n $('res').innerHTML=views[G.tab](R);\n}\nfunction runSim(){\n const R=calc();\n if(!(R.ok&&R.tpOK)){$('cmsg').textContent='Lengkapi trade dan take profit yang valid sebelum menjalankan simulasi.';return}\n $('cmsg').textContent='Simulasi sedang dihitung…';\n const trades=clamp(Math.round(N(G.nt)),10,1000);\n SIMR=simulate(N(G.wr)/100,R.RR,R.costR,R.lossSL/R.bal,trades,N(G.rd),5000,++SEED);\n $('cmsg').textContent='Simulasi selesai. Hasil bersifat ilustratif.';\n renderRes(R);\n}\nfunction fill(){\n document.querySelectorAll('[data-k]').forEach(el=>{\n  if(el.closest('#res'))return;\n  const v=G[el.dataset.k];\n  if(el.type==='checkbox')el.checked=!!Number(v);\n  else el.value=el.dataset.rp?dotRp(v):(v??'');\n });\n}\nfunction resetAll(){\n G={...DEF};SIMR=null;save();fill();$('cmsg').textContent='Pengaturan dikembalikan ke nilai awal.';render();\n}\ndocument.addEventListener('input',e=>{\n const el=e.target;if(!el.dataset||!el.dataset.k)return;\n if(el.dataset.rp){const d=el.value.replace(/\\D/g,'');el.value=dotRp(d);G[el.dataset.k]=d}else G[el.dataset.k]=el.type==='checkbox'?(el.checked?1:0):el.value;\n if(el.dataset.k==='inst'){\n  const p=INST[el.value]||INST.CUSTOM;\n  Object.assign(G,{cs:p.cs,pip:p.pip,q:p.q,b:p.b,spr:p.spr});\n  fill();\n }\n save();SIMR=null;render();\n});\ndocument.addEventListener('click',e=>{\n const target=e.target.closest('button');\n if(!target)return;\n if(target.dataset.d){G.dir=target.dataset.d;save();SIMR=null;render();return}\n if(target.dataset.t){G.tab=target.dataset.t;save();render();return}\n if(target.dataset.qrr){\n  const R=calc();if(!R.ok)return;\n  const multiple=Number(target.dataset.qrr),targetPrice=G.dir==='BUY'?R.e+multiple*R.dist:R.e-multiple*R.dist;\n  G.tp=targetPrice.toFixed(R.dec);$('tp').value=G.tp;save();SIMR=null;render();return;\n }\n if(target.id==='runsim'){runSim();return}\n});\n$('copy').addEventListener('click',async()=>{\n const R=calc();if(!R.ok){$('cmsg').textContent='Lengkapi input trade sebelum menyalin.';return}\n const summary=`MPS Trading Calculator\\n${G.inst} ${G.dir}\\nEntry ${R.e} · SL ${R.sl}${R.tpOK?' · TP '+G.tp:''}\\nLot ${fmt(R.lot,3)} · Estimasi rugi di SL ${usd(R.lossAll)} (${fmt(R.riskPct,2)}%)${R.tpOK?'\\nRR 1:'+fmt(R.RR,2)+' · Untung bersih estimasi '+usd(R.profitNet):''}\\nBiaya ${usd(R.costAll)} · Margin estimasi ${usd(R.margin)}\\nCatatan: estimasi edukasi; hasil aktual tergantung broker dan eksekusi.`;\n try{if(!navigator.clipboard||!window.isSecureContext)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(summary);$('cmsg').textContent='Ringkasan tersalin.'}\n catch(_){$('cmsg').textContent='Clipboard tidak tersedia. Buka melalui HTTPS dan izinkan akses clipboard.'}\n});\n$('reset').addEventListener('click',resetAll);\nfunction nextTip(){tipIndex=(tipIndex+1)%TIPS.length;$('tip').textContent=TIPS[tipIndex]}\n$('tip').addEventListener('click',nextTip);\n$('tip').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();nextTip()}});\n(async()=>{applySavedState(await loadSavedState());fill();$('tip').textContent=TIPS[0];render()})();\n</script>\n</body>\n</html>";



/* MPS Trading Signals — isolated bot-to-backend pipeline.
 * Secrets are Script Properties only. Signal data uses a dedicated private spreadsheet.
 * The setup function is manual-only (trailing underscore) and is not invoked by web requests.
 */
const MPS_TRADING_SIGNALS = Object.freeze({
  spreadsheetProperty: 'MPS_TRADING_SIGNALS_SPREADSHEET_ID',
  sheets: {
    signals: 'Signals',
    events: 'Signal Events',
    bots: 'Bot Registry'
  },
  headers: {
    signals: ['Signal ID','Bot ID','Instrument','Side','Timeframe','Entry','Stop Loss','Take Profit 1','Take Profit 2','Status','Signal Time','Updated At','Last Event ID'],
    events: ['Event ID','Signal ID','Bot ID','Event Type','Previous Status','New Status','Instrument','Side','Timeframe','Entry','Stop Loss','Take Profit 1','Take Profit 2','Signal Time','Received At','Payload Fingerprint'],
    bots: ['Bot ID','Display Name','Enabled','Allowed Instruments','Allowed Timeframes','Last Seen At','Last Event ID']
  },
  botIds: ['BOT_01','BOT_02','BOT_03','BOT_04'],
  statuses: ['ACTIVE','TP1_HIT','TP2_HIT','SL_HIT','TIMEOUT'],
  terminal: ['TP2_HIT','SL_HIT','TIMEOUT']
});

function assertTradingSignalsDriveResourcePrivate_(resource,label) {
  const name=String(label||'Drive resource');
  if(!resource||typeof resource.getSharingAccess!=='function'||String(resource.getSharingAccess())!==String(DriveApp.Access.PRIVATE)) {
    throw new Error(name+' tidak PRIVATE. Akses Trading Signals dihentikan.');
  }
  if(typeof resource.getEditors!=='function'||typeof resource.getViewers!=='function') {
    throw new Error('ACL kolaborator '+name+' tidak dapat diverifikasi. Akses Trading Signals dihentikan.');
  }
  const editors=resource.getEditors()||[],viewers=resource.getViewers()||[];
  if(editors.length+viewers.length>0) {
    throw new Error(name+' memiliki akses kolaborator bernama. Cabut atau audit akses Drive sebelum Trading Signals digunakan.');
  }
  return true;
}

function assertTradingSignalsDriveResourceTreePrivate_(file,label) {
  if(!file||typeof file.getParents!=='function'||typeof file.getId!=='function')throw new Error('Struktur folder '+String(label||'database')+' tidak dapat diverifikasi. Akses Trading Signals dihentikan.');
  const seen={},stack=[file];
  while(stack.length) {
    const resource=stack.pop(),id=String(resource.getId()||'');
    if(!id)throw new Error('ID resource Drive tidak dapat diverifikasi. Akses Trading Signals dihentikan.');
    if(seen[id])continue;
    seen[id]=true;
    assertTradingSignalsDriveResourcePrivate_(resource,String(label||'Database Trading Signals')+(resource===file?'':' / folder induk'));
    const parents=resource.getParents();
    while(parents.hasNext())stack.push(parents.next());
  }
  return true;
}

function setupTradingSignalsDatabase_() {
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty(MPS_TRADING_SIGNALS.spreadsheetProperty))throw new Error('Database Trading Signals sudah dikonfigurasi. Setup dibatalkan agar tidak membuat database duplikat.');
  const mainId=String(props.getProperty('MPS_SPREADSHEET_ID')||'').trim();
  const ss=SpreadsheetApp.create('MPS Trading Signals DB — PRIVATE');
  const file=DriveApp.getFileById(ss.getId());
  file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
  try {
    assertTradingSignalsDriveResourceTreePrivate_(file,'Database Trading Signals');
  } catch(privacyErr) {
    let cleanup='';try{file.setTrashed(true);}catch(cleanupErr){cleanup=' File database sementara gagal dipindahkan ke Trash; Super Admin wajib memeriksa Drive.';}
    throw new Error('Database Trading Signals tidak lolos pemeriksaan ACL: '+safeErrorMessage_(privacyErr)+cleanup);
  }
  if(ss.getId()===mainId)throw new Error('Database Trading Signals tidak boleh memakai spreadsheet member.');
  const first=ss.getSheets()[0];first.setName(MPS_TRADING_SIGNALS.sheets.signals);
  const events=ss.insertSheet(MPS_TRADING_SIGNALS.sheets.events);
  const bots=ss.insertSheet(MPS_TRADING_SIGNALS.sheets.bots);
  first.getRange(1,1,1,MPS_TRADING_SIGNALS.headers.signals.length).setValues([MPS_TRADING_SIGNALS.headers.signals]);
  events.getRange(1,1,1,MPS_TRADING_SIGNALS.headers.events.length).setValues([MPS_TRADING_SIGNALS.headers.events]);
  bots.getRange(1,1,1,MPS_TRADING_SIGNALS.headers.bots.length).setValues([MPS_TRADING_SIGNALS.headers.bots]);
  const botRows=MPS_TRADING_SIGNALS.botIds.map(function(id){return[id,id.replace('_',' '),false,'','', '', ''];});
  bots.getRange(2,1,botRows.length,MPS_TRADING_SIGNALS.headers.bots.length).setValues(botRows);
  [first,events,bots].forEach(function(sh){sh.setFrozenRows(1);});
  props.setProperty(MPS_TRADING_SIGNALS.spreadsheetProperty,ss.getId());
  return {ok:true,spreadsheetId:ss.getId(),message:'Database Trading Signals dibuat PRIVATE. Keempat bot masih DISABLED sampai Super Admin mengatur allowlist dan kredensial.'};
}

function getTradingSignalsSheets_() {
  const props=PropertiesService.getScriptProperties();
  const id=String(props.getProperty(MPS_TRADING_SIGNALS.spreadsheetProperty)||'').trim();
  const mainId=String(props.getProperty('MPS_SPREADSHEET_ID')||'').trim();
  if(!id)throw new Error('Database Trading Signals belum dikonfigurasi.');
  if(id===mainId)throw new Error('Database Trading Signals wajib terpisah dari database member.');
  const file=DriveApp.getFileById(id);
  assertTradingSignalsDriveResourceTreePrivate_(file,'Database Trading Signals');
  const ss=SpreadsheetApp.openById(id);
  const out={};
  Object.keys(MPS_TRADING_SIGNALS.sheets).forEach(function(key){
    const name=MPS_TRADING_SIGNALS.sheets[key],sh=ss.getSheetByName(name),expected=MPS_TRADING_SIGNALS.headers[key];
    if(!sh||sh.getLastRow()<1)throw new Error('Tab Trading Signals '+name+' belum tersedia.');
    const actual=sh.getRange(1,1,1,expected.length).getDisplayValues()[0];
    if(expected.some(function(v,i){return String(actual[i]||'').trim()!==v;}))throw new Error('Header tab Trading Signals '+name+' tidak sesuai. Akses dihentikan.');
    out[key]=sh;
  });
  return out;
}

function tradingSignalBotSecretProperty_(botId) {
  const index=MPS_TRADING_SIGNALS.botIds.indexOf(String(botId||'').toUpperCase());
  return index<0?'':'MPS_SIGNAL_BOT_0'+(index+1)+'_SECRET';
}

function tradingSignalPayloadFingerprint_(p) {
  const canonical=[
    p.eventId,p.signalId,p.botId,p.eventType,p.instrument,p.side,p.timeframe,
    String(p.entry),String(p.stopLoss),String(p.takeProfit1),String(p.takeProfit2),
    p.status,p.signalTime
  ].join('|');
  return sha256_(canonical);
}

function normalizeTradingSignalPayload_(input) {
  const p=input||{},botId=String(p.botId||'').trim().toUpperCase();
  if(!tradingSignalBotSecretProperty_(botId))throw new Error('BOT_ID_TIDAK_DIKENAL.');
  const eventId=String(p.eventId||'').trim(),signalId=String(p.signalId||'').trim();
  if(!/^[A-Za-z0-9_-]{16,80}$/.test(eventId))throw new Error('EVENT_ID_TIDAK_VALID.');
  if(!/^[A-Za-z0-9_-]{8,80}$/.test(signalId))throw new Error('SIGNAL_ID_TIDAK_VALID.');
  const eventType=String(p.eventType||'').trim().toUpperCase();
  if(!['CREATE','UPDATE'].includes(eventType))throw new Error('EVENT_TYPE_TIDAK_VALID.');
  const instrument=String(p.instrument||'').trim().toUpperCase();
  const side=String(p.side||'').trim().toUpperCase();
  const timeframe=String(p.timeframe||'').trim().toUpperCase();
  if(!/^[A-Z0-9._-]{2,20}$/.test(instrument))throw new Error('INSTRUMENT_TIDAK_VALID.');
  if(!['BUY','SELL'].includes(side))throw new Error('SIDE_TIDAK_VALID.');
  if(!/^(M1|M5|M15|M30|H1|H4|D1)$/.test(timeframe))throw new Error('TIMEFRAME_TIDAK_DIDUKUNG.');
  const rawPrices=[p.entry,p.stopLoss,p.takeProfit1,p.takeProfit2];
  if(rawPrices.some(function(v){return typeof v!=='number'||!Number.isFinite(v)||v<=0;}))throw new Error('HARGA_HARUS_NUMBER_FINITE_DAN_POSITIF.');
  const entry=p.entry,stopLoss=p.stopLoss,takeProfit1=p.takeProfit1,takeProfit2=p.takeProfit2;
  if(side==='BUY'&&!(stopLoss<entry&&entry<takeProfit1&&takeProfit1<takeProfit2))throw new Error('URUTAN_HARGA_BUY_TIDAK_VALID.');
  if(side==='SELL'&&!(takeProfit2<takeProfit1&&takeProfit1<entry&&entry<stopLoss))throw new Error('URUTAN_HARGA_SELL_TIDAK_VALID.');
  const status=String(p.status||'').trim().toUpperCase();
  if(!MPS_TRADING_SIGNALS.statuses.includes(status))throw new Error('STATUS_TIDAK_DIDUKUNG.');
  if(eventType==='CREATE'&&status!=='ACTIVE')throw new Error('CREATE_HARUS_STATUS_ACTIVE.');
  const suppliedSignalTime=String(p.signalTime||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(suppliedSignalTime)||!Number.isFinite(Date.parse(suppliedSignalTime)))throw new Error('SIGNAL_TIME_WAJIB_ISO8601_DENGAN_ZONA_WAKTU.');
  const signalTime=new Date(Date.parse(suppliedSignalTime)).toISOString();
  const botSecret=String(p.botSecret||'');
  if(!botSecret||botSecret.length>256)throw new Error('KREDENSIAL_BOT_TIDAK_VALID.');
  return {eventId:eventId,signalId:signalId,botId:botId,eventType:eventType,instrument:instrument,side:side,timeframe:timeframe,entry:entry,stopLoss:stopLoss,takeProfit1:takeProfit1,takeProfit2:takeProfit2,status:status,signalTime:signalTime,botSecret:botSecret};
}

function findTradingSignalRow_(sheet,signalId) {
  const last=sheet.getLastRow();if(last<2)return 0;
  const values=sheet.getRange(2,1,last-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0]||'')===signalId)return i+2;
  return 0;
}

function findTradingSignalEventRow_(sheet,eventId) {
  const last=sheet.getLastRow();if(last<2)return 0;
  const values=sheet.getRange(2,1,last-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0]||'')===eventId)return i+2;
  return 0;
}

function getTradingSignalBotRow_(sheet,botId) {
  const last=sheet.getLastRow();if(last<2)throw new Error('BOT_REGISTRY_KOSONG.');
  const rows=sheet.getRange(2,1,last-1,MPS_TRADING_SIGNALS.headers.bots.length).getValues();
  for(let i=0;i<rows.length;i++)if(String(rows[i][0]||'').toUpperCase()===botId)return {row:i+2,values:rows[i]};
  throw new Error('BOT_TIDAK_TERDAFTAR.');
}

function tradingSignalTransitionAllowed_(previous,next) {
  const transitions={
    ACTIVE:['TP1_HIT','SL_HIT','TIMEOUT'],
    TP1_HIT:['TP2_HIT','SL_HIT','TIMEOUT']
  };
  return (transitions[previous]||[]).includes(next);
}

function tradingSignalRowFromEvent_(eventValues,updatedAt) {
  return [
    eventValues[1],eventValues[2],eventValues[6],eventValues[7],eventValues[8],
    eventValues[9],eventValues[10],eventValues[11],eventValues[12],eventValues[5],
    eventValues[13],updatedAt,eventValues[0]
  ];
}

function reconcileTradingSignalEvent_(sheets,eventRow) {
  const e=sheets.events.getRange(eventRow,1,1,MPS_TRADING_SIGNALS.headers.events.length).getValues()[0];
  const signalId=String(e[1]||''),botId=String(e[2]||''),currentRow=findTradingSignalRow_(sheets.signals,signalId);
  if(currentRow){
    const current=sheets.signals.getRange(currentRow,1,1,MPS_TRADING_SIGNALS.headers.signals.length).getValues()[0];
    if(String(current[1])!==botId)throw new Error('SIGNAL_OWNER_MISMATCH.');
    if(String(current[12])===String(e[0]))return currentRow;
    if(String(current[9])!==String(e[4]))throw new Error('SIGNAL_RECONCILIATION_CONFLICT.');
    sheets.signals.getRange(currentRow,1,1,MPS_TRADING_SIGNALS.headers.signals.length).setValues([tradingSignalRowFromEvent_(e,new Date())]);
    return currentRow;
  }
  if(String(e[3])!=='CREATE'||String(e[4])!=='')throw new Error('SIGNAL_RECONCILIATION_ROW_MISSING.');
  sheets.signals.appendRow(tradingSignalRowFromEvent_(e,new Date()));
  return sheets.signals.getLastRow();
}

function ingestTradingSignal_(input) {
  const p=normalizeTradingSignalPayload_(input);
  const props=PropertiesService.getScriptProperties(),secretKey=tradingSignalBotSecretProperty_(p.botId);
  const expected=String(props.getProperty(secretKey)||'');
  if(!expected||!constantTimeEquals_(p.botSecret,expected))throw new Error('BOT_AUTHENTICATION_FAILED.');
  consumeRateLimit_('mps_signal_ingest_'+p.botId,120,60,'BOT_RATE_LIMITED.');
  const fingerprint=tradingSignalPayloadFingerprint_(p);
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const sheets=getTradingSignalsSheets_();
    const bot=getTradingSignalBotRow_(sheets.bots,p.botId);
    const existingEvent=findTradingSignalEventRow_(sheets.events,p.eventId);
    if(existingEvent){
      const saved=sheets.events.getRange(existingEvent,1,1,MPS_TRADING_SIGNALS.headers.events.length).getValues()[0];
      if(String(saved[15])!==fingerprint)throw new Error('EVENT_ID_COLLISION.');
      reconcileTradingSignalEvent_(sheets,existingEvent);
      sheets.bots.getRange(bot.row,6,1,2).setValues([[new Date(),p.eventId]]);
      return {ok:true,duplicate:true,eventId:p.eventId,signalId:p.signalId,status:String(saved[5])};
    }
    if(bot.values[2]!==true&&String(bot.values[2]).toUpperCase()!=='TRUE')throw new Error('BOT_DISABLED.');
    const instruments=String(bot.values[3]||'').split(',').map(function(v){return v.trim().toUpperCase();}).filter(Boolean);
    const timeframes=String(bot.values[4]||'').split(',').map(function(v){return v.trim().toUpperCase();}).filter(Boolean);
    if(!instruments.includes(p.instrument))throw new Error('INSTRUMENT_NOT_ALLOWED.');
    if(!timeframes.includes(p.timeframe))throw new Error('TIMEFRAME_NOT_ALLOWED.');
    const signalRow=findTradingSignalRow_(sheets.signals,p.signalId);
    let previousStatus='';
    if(p.eventType==='CREATE'){
      if(signalRow)throw new Error('SIGNAL_ID_ALREADY_EXISTS.');
      if(p.status!=='ACTIVE')throw new Error('CREATE_HARUS_STATUS_ACTIVE.');
    }else{
      if(!signalRow)throw new Error('SIGNAL_NOT_FOUND.');
      const current=sheets.signals.getRange(signalRow,1,1,MPS_TRADING_SIGNALS.headers.signals.length).getValues()[0];
      if(String(current[1])!==p.botId)throw new Error('BOT_SIGNAL_OWNERSHIP_MISMATCH.');
      previousStatus=String(current[9]||'');
      if(!tradingSignalTransitionAllowed_(previousStatus,p.status))throw new Error('STATUS_TRANSITION_NOT_ALLOWED.');
      const unchanged=String(current[2])===p.instrument&&String(current[3])===p.side&&String(current[4])===p.timeframe&&
        Number(current[5])===p.entry&&Number(current[6])===p.stopLoss&&Number(current[7])===p.takeProfit1&&
        Number(current[8])===p.takeProfit2&&String(current[10])===p.signalTime;
      if(!unchanged)throw new Error('UPDATE_CANNOT_CHANGE_SIGNAL_PARAMETERS.');
    }
    const receivedAt=new Date();
    const eventValues=[p.eventId,p.signalId,p.botId,p.eventType,previousStatus,p.status,p.instrument,p.side,p.timeframe,p.entry,p.stopLoss,p.takeProfit1,p.takeProfit2,p.signalTime,receivedAt,fingerprint];
    // Event log is the durable idempotency anchor. If the following current-state write
    // loses its response, a retry finds this event and repairs the Signals row.
    sheets.events.appendRow(eventValues);
    const eventRow=sheets.events.getLastRow();
    reconcileTradingSignalEvent_(sheets,eventRow);
    const refreshedBot=getTradingSignalBotRow_(sheets.bots,p.botId);
    sheets.bots.getRange(refreshedBot.row,6,1,2).setValues([[receivedAt,p.eventId]]);
    return {ok:true,duplicate:false,eventId:p.eventId,signalId:p.signalId,status:p.status};
  }finally{lock.releaseLock();}
}

function apiGetTradingSignals(session,filters) {
  const member=requireVipPortal_(session,'Trading Signals');
  consumeRateLimit_('mps_signal_read_'+sha256_(member.memberId).slice(0,24),30,60,'Permintaan Trading Signals terlalu sering.');
  const sheets=getTradingSignalsSheets_(),last=sheets.signals.getLastRow(),rows=last>1?sheets.signals.getRange(2,1,last-1,MPS_TRADING_SIGNALS.headers.signals.length).getValues():[];
  const f=filters||{},botFilter=String(f.botId||'').toUpperCase(),instrumentFilter=String(f.instrument||'').toUpperCase(),statusFilter=String(f.status||'').toUpperCase(),tfFilter=String(f.timeframe||'').toUpperCase();
  const bots=sheets.bots.getLastRow()>1?sheets.bots.getRange(2,1,sheets.bots.getLastRow()-1,2).getDisplayValues():[];
  const botNames={};bots.forEach(function(b){botNames[String(b[0])]=String(b[1]||b[0]);});
  const signals=rows.map(function(r){return {signalId:String(r[0]),botId:String(r[1]),botName:botNames[String(r[1])]||String(r[1]),instrument:String(r[2]),side:String(r[3]),timeframe:String(r[4]),entry:Number(r[5]),stopLoss:Number(r[6]),takeProfit1:Number(r[7]),takeProfit2:Number(r[8]),status:String(r[9]),signalTime:String(r[10]),updatedAt:formatDateForClient_(r[11])};})
    .filter(function(x){return (!botFilter||x.botId===botFilter)&&(!instrumentFilter||x.instrument===instrumentFilter)&&(!statusFilter||x.status===statusFilter)&&(!tfFilter||x.timeframe===tfFilter);})
    .sort(function(a,b){return String(b.signalTime).localeCompare(String(a.signalTime));});
  const stats={total:signals.length,active:signals.filter(function(x){return x.status==='ACTIVE'||x.status==='TP1_HIT';}).length,tp2:signals.filter(function(x){return x.status==='TP2_HIT';}).length,sl:signals.filter(function(x){return x.status==='SL_HIT';}).length,timeout:signals.filter(function(x){return x.status==='TIMEOUT';}).length};
  return {ok:true,signals:signals.slice(0,200),stats:stats,generatedAt:new Date().toISOString()};
}

function apiGetTradingSignalHistory(session,signalId) {
  const member=requireVipPortal_(session,'Trading Signals');
  consumeRateLimit_('mps_signal_history_'+sha256_(member.memberId).slice(0,24),30,60,'Permintaan riwayat signal terlalu sering.');
  const id=String(signalId||'').trim();
  if(!/^[A-Za-z0-9_-]{8,80}$/.test(id))throw new Error('SIGNAL_ID_TIDAK_VALID.');
  const sheets=getTradingSignalsSheets_(),signalRow=findTradingSignalRow_(sheets.signals,id);
  if(!signalRow)throw new Error('SIGNAL_NOT_FOUND.');
  const last=sheets.events.getLastRow(),events=last>1?sheets.events.getRange(2,1,last-1,MPS_TRADING_SIGNALS.headers.events.length).getValues():[];
  const history=events.filter(function(e){return String(e[1])===id;}).map(function(e){return {eventId:String(e[0]),eventType:String(e[3]),previousStatus:String(e[4]),status:String(e[5]),signalTime:String(e[13]),receivedAt:formatDateForClient_(e[14])};});
  return {ok:true,signalId:id,history:history};
}

function apiAdminGetTradingSignalsHealth(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_signal_health_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),30,60,'Permintaan status bot terlalu sering.');
  const sheets=getTradingSignalsSheets_(),last=sheets.bots.getLastRow(),rows=last>1?sheets.bots.getRange(2,1,last-1,MPS_TRADING_SIGNALS.headers.bots.length).getValues():[];
  const bots=rows.map(function(r){return {botId:String(r[0]),displayName:String(r[1]||r[0]),enabled:r[2]===true||String(r[2]).toUpperCase()==='TRUE',allowedInstruments:String(r[3]||''),allowedTimeframes:String(r[4]||''),lastSeenAt:formatDateForClient_(r[5]),lastEventId:String(r[6]||'')};});
  return {ok:true,bots:bots,signalCount:Math.max(0,sheets.signals.getLastRow()-1),eventCount:Math.max(0,sheets.events.getLastRow()-1)};
}

function apiAdminConfigureTradingSignalBot(session,botId,displayName,enabled,instruments,timeframes) {
  requireSuperAdmin_(session);
  const id=String(botId||'').trim().toUpperCase();
  if(!MPS_TRADING_SIGNALS.botIds.includes(id))throw new Error('BOT_ID_TIDAK_DIKENAL.');
  const name=String(displayName||'').trim().slice(0,60)||id;
  const list=(value,pattern)=>String(value||'').split(',').map(function(v){return v.trim().toUpperCase();}).filter(Boolean);
  const allowedInstruments=list(instruments,/^[A-Z0-9._-]{2,20}$/);
  const allowedTimeframes=list(timeframes,/^(M1|M5|M15|M30|H1|H4|D1)$/);
  if(allowedInstruments.some(function(v){return !/^[A-Z0-9._-]{2,20}$/.test(v);})||!allowedInstruments.length)throw new Error('ALLOWLIST_INSTRUMENT_TIDAK_VALID.');
  if(allowedTimeframes.some(function(v){return !/^(M1|M5|M15|M30|H1|H4|D1)$/.test(v);})||!allowedTimeframes.length)throw new Error('ALLOWLIST_TIMEFRAME_TIDAK_VALID.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const sheets=getTradingSignalsSheets_(),bot=getTradingSignalBotRow_(sheets.bots,id);
    sheets.bots.getRange(bot.row,2,1,4).setValues([[name,enabled===true,allowedInstruments.join(','),allowedTimeframes.join(',')]]);
  }finally{lock.releaseLock();}
  // Audit after releasing ScriptLock: the audit writer may acquire the same lock.
  recordMpsAudit_('SUPER_ADMIN',adminActorRef_(session),'TRADING_SIGNAL_BOT_CONFIGURED',id,'SUCCESS','Konfigurasi bot Trading Signals diperbarui tanpa menampilkan kredensial.');
  return {ok:true,botId:id,enabled:enabled===true};
}



/**
 * Pure VIP inactivity policy evaluator.
 * It only evaluates already-verified broker evidence; it never changes a member,
 * Telegram group, session, or entitlement. Enforcement remains a separate approved
 * operational action after live source/mapping verification and member notice.
 *
 * Input dates are calendar dates in Asia/Jakarta (WIB), formatted YYYY-MM-DD.
 */
function mpsEvaluateVipInactivityPolicy_(input) {
  const policyVersion = 'VIP_INACTIVITY_60D_WIB_V1';
  function unverified(reason) {
    return {
      policyVersion: policyVersion,
      status: 'ACTIVITY_DATA_UNVERIFIED',
      lastActivityWibDate: null,
      daysInactive: null,
      noticeDue: null,
      automaticActionAllowed: false,
      reason: reason
    };
  }
  function parseWibDate(value) {
    const text = String(value || '');
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const millis = Date.UTC(year, month - 1, day);
    const date = new Date(millis);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return millis;
  }
  if (!input || typeof input !== 'object') return unverified('INPUT_INVALID');
  const nowMillis = parseWibDate(input.nowWibDate);
  if (nowMillis === null) return unverified('WIB_DATE_INVALID');
  if (!Array.isArray(input.accounts) || input.accounts.length < 1 || input.accounts.length > 20) {
    return unverified('VERIFIED_ACCOUNT_SET_MISSING_OR_INVALID');
  }
  const activityDates = [];
  for (let i = 0; i < input.accounts.length; i++) {
    const account = input.accounts[i] || {};
    if (account.mappingStatus !== 'VERIFIED_UNIQUE') return unverified('ACCOUNT_MAPPING_NOT_VERIFIED_UNIQUE');
    if (account.sourceStatus !== 'FRESH_VERIFIED') return unverified('BROKER_ACTIVITY_SOURCE_NOT_FRESH_VERIFIED');
    if (account.lastActivityType !== 'EXECUTED_TRADE') return unverified('QUALIFYING_ACTIVITY_TYPE_NOT_VERIFIED');
    const tradeMillis = parseWibDate(account.lastExecutedTradeWibDate);
    if (tradeMillis === null) return unverified('LAST_EXECUTED_TRADE_DATE_MISSING_OR_INVALID');
    if (tradeMillis > nowMillis) return unverified('LAST_EXECUTED_TRADE_DATE_IN_FUTURE');
    activityDates.push(tradeMillis);
  }
  const latestActivityMillis = Math.max.apply(null, activityDates);
  const daysInactive = Math.floor((nowMillis - latestActivityMillis) / 86400000);
  const latestActivityDate = new Date(latestActivityMillis).toISOString().slice(0, 10);
  let status = 'ACTIVE';
  let noticeDue = null;
  if (daysInactive >= 60) {
    status = 'REVOCATION_REVIEW_REQUIRED';
  } else if (daysInactive >= 55) {
    status = 'FINAL_REMINDER_55_DUE';
    noticeDue = 'DAY_55';
  } else if (daysInactive >= 45) {
    status = 'REMINDER_45_DUE';
    noticeDue = 'DAY_45';
  }
  return {
    policyVersion: policyVersion,
    status: status,
    lastActivityWibDate: latestActivityDate,
    daysInactive: daysInactive,
    noticeDue: noticeDue,
    automaticActionAllowed: false,
    reason: daysInactive >= 60 ? 'VERIFIED_60_DAY_INACTIVITY_REQUIRES_SEPARATE_APPROVED_REVIEW' : 'VERIFIED_EXECUTED_TRADE_ACTIVITY'
  };
}


/**
 * Submit a first-time Regular QRIS payment. This is intentionally separate
 * from saveDeposit_ and MPS Deposit Applications: QRIS is not an Exness deposit.
 * The caller must already have a REGULAR plan and a pending Application Ref.
 */
function apiSubmitRegularPayment(data) {
  data=data&&typeof data==='object'?data:{};
  const ref=clean_(data.applicationRef,48).toUpperCase();
  if(!/^MPS-APP-[A-F0-9]{20}$/.test(ref))throw new Error('Application Ref tidak valid.');
  consumePersistentBucketRateLimit_('public_regular_payment_global',300,600,'Pengiriman bukti QRIS terlalu sering. Coba lagi beberapa menit.');
  consumeRateLimit_('mps_regular_payment_'+sha256_(ref).slice(0,24),3,3600,'Bukti pembayaran untuk pengajuan ini terlalu sering dikirim.');
  const amount=Number(String(data.amount||'').replace(/[^0-9]/g,''));
  if(amount!==100000)throw new Error('Pembayaran Regular harus tepat Rp100.000.');
  const dateText=clean_(data.paymentDate,20);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateText))throw new Error('Tanggal pembayaran tidak valid.');
  const paymentDate=new Date(dateText+'T00:00:00+07:00');
  if(isNaN(paymentDate.getTime())||Utilities.formatDate(paymentDate,'Asia/Jakarta','yyyy-MM-dd')!==dateText||paymentDate.getTime()>Date.now()+86400000)throw new Error('Tanggal pembayaran tidak valid.');
  let mime=String(data.proofMimeType||'').toLowerCase().trim(),base64=String(data.proofBase64||'').trim();
  const match=base64.match(/^data:([^;,]+);base64,(.*)$/s);
  if(match){if(!mime)mime=match[1].toLowerCase();base64=match[2];}
  if(!/^image\/(jpeg|png|webp)$/.test(mime)||!base64||base64.length>7200000)throw new Error('Bukti harus JPG, PNG, atau WEBP maksimal 5 MB.');
  let bytes;try{bytes=Utilities.base64Decode(base64);}catch(e){throw new Error('File bukti QRIS tidak dapat dibaca.');}
  if(!bytes||!bytes.length||bytes.length>MPS.maxProofBytes||!isValidImageSignature_(bytes,mime))throw new Error('Ukuran atau isi bukti QRIS tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let proofFile=null,telegramLink=null,linkPrepared=null,paymentRef='',appRow=0,planRow=0,paymentRow=0,appBefore=null,planBefore=null,linkRowsBefore=[],committedResult=null,adminTelegramMessage='';
  try{
    const apps=getMpsApplicationsSheet_(),plans=getMpsMembershipPlansSheet_(),payments=getMpsRegularPaymentsSheet_();
    appRow=findMpsApplicationRow_(apps,ref);if(!appRow)throw new Error('Application Ref tidak ditemukan.');
    planRow=findMpsPlanRow_(plans,ref);if(!planRow)throw new Error('Paket keanggotaan belum tercatat.');
    appBefore=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    planBefore=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
    if(String(planBefore[1]||'')!=='REGULAR'||Number(planBefore[3]||0)!==100000)throw new Error('QRIS hanya untuk Regular Member dengan biaya Rp100.000.');
    if(!['Menunggu Pembayaran','Pembayaran Ditolak'].includes(String(appBefore[7]||'')))throw new Error('Pengajuan tidak berada pada tahap pembayaran Regular.');
    const previousPaymentRow=findMpsRegularPaymentRow_(payments,ref);if(previousPaymentRow){const previousPayment=payments.getRange(previousPaymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];if(['Menunggu Validasi','Disetujui','Berhasil'].includes(String(previousPayment[7]||'')))throw new Error('Bukti pembayaran QRIS sudah tercatat atau sedang diverifikasi.');if(String(previousPayment[7]||'')!=='Ditolak')throw new Error('Riwayat pembayaran Regular perlu rekonsiliasi Admin sebelum pengiriman ulang.');}
    const folderId=PropertiesService.getScriptProperties().getProperty('MPS_PROOF_FOLDER_ID'),learningId=PropertiesService.getScriptProperties().getProperty('MPS_LEARNING_FOLDER_ID');
    if(!folderId||folderId===learningId)throw new Error('Folder bukti privat belum dikonfigurasi secara terpisah.');
    const folder=DriveApp.getFolderById(folderId);assertMpsDriveFolderTreePrivate_(folder,'folder bukti pembayaran QRIS');
    const ext=mime==='image/jpeg'?'.jpg':mime==='image/png'?'.png':'.webp';
    paymentRef='MPS-PAY-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase();
    proofFile=folder.createFile(Utilities.newBlob(bytes,mime,'MPS-QRIS-'+paymentRef+ext));
    proofFile.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(proofFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Privasi file bukti QRIS tidak dapat dipastikan.');
    const now=new Date();
    try{
      payments.appendRow([paymentRef,ref,now,100000,dateText,proofFile.getId(),proofFile.getUrl(),'Menunggu Validasi','','','',now]);
      if(String(appBefore[10]||'')!=='Terverifikasi')telegramLink=createMemberTelegramLink_('',ref,function(prepared){linkPrepared=prepared;});
      const memberId=ensurePendingMemberId_(apps,appRow);
      plans.getRange(planRow,8).setValue('Menunggu Validasi Pembayaran');
      plans.getRange(planRow,12).setValue(now);
      apps.getRange(appRow,8).setValue('Pembayaran Dikirim');
      apps.getRange(appRow,9).setValue(memberId);
      apps.getRange(appRow,11).setValue(String(appBefore[10]||'')==='Terverifikasi'?'Terverifikasi':'Menunggu Verifikasi Telegram');
      apps.getRange(appRow,15).setValue(now);
      try{recordMpsAudit_('PUBLIC','APPLICATION','REGULAR_PAYMENT_SUBMITTED',ref,'SUCCESS','Bukti QRIS Rp100.000 tersimpan privat; terpisah dari deposit Exness.');}catch(auditErr){console.warn('Regular QRIS audit write deferred: '+safeErrorMessage_(auditErr));}
      committedResult={ok:true,applicationRef:ref,paymentRef:paymentRef,memberId:memberId,status:'Bukti QRIS tersimpan. Pembayaran menunggu pemeriksaan Admin.',telegramUrl:telegramLink?telegramLink.url:'',telegramExpiresAt:telegramLink?telegramLink.expiresAt:''};
      adminTelegramMessage='💳 PEMBAYARAN REGULAR MPS\nApplication Ref: '+ref+'\nPayment Ref: '+paymentRef+'\nMember ID sementara: '+memberId+'\nNama: '+String(appBefore[2]||'')+'\nTelegram: '+String(appBefore[3]||'')+'\nNominal: Rp100.000\nStatus: Menunggu Validasi Admin';
    }catch(writeError){
      const rollbackErrors=[];
      try{const pr=findMpsRegularPaymentByRef_(payments,paymentRef);if(pr)payments.deleteRow(pr);}catch(e){rollbackErrors.push('baris pembayaran: '+safeErrorMessage_(e));}
      if(linkPrepared&&linkPrepared.row)try{const links=getMpsMemberLinksSheet_();if(linkPrepared.row<=links.getLastRow())links.getRange(linkPrepared.row,4).setValue('Dibatalkan');}catch(e){rollbackErrors.push('tautan Telegram: '+safeErrorMessage_(e));}
      if(appBefore)try{apps.getRange(appRow,1,1,appBefore.length).setValues([appBefore]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
      if(planBefore)try{plans.getRange(planRow,1,1,planBefore.length).setValues([planBefore]);}catch(e){rollbackErrors.push('paket: '+safeErrorMessage_(e));}
      if(!rollbackErrors.length&&proofFile)try{proofFile.setTrashed(true);}catch(e){rollbackErrors.push('file bukti: '+safeErrorMessage_(e));}
      if(rollbackErrors.length){const failure=new Error('Pengiriman QRIS gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Bukti dipertahankan privat untuk rekonsiliasi.');failure.preserveProofFile=true;throw failure;}
      throw writeError;
    }
  }catch(err){
    if(proofFile&&err.preserveProofFile!==true){
      let linked=null;try{linked=!!findMpsRegularPaymentByRef_(getMpsRegularPaymentsSheet_(),paymentRef);}catch(checkErr){console.error('Regular proof cleanup lookup failed: '+safeErrorMessage_(checkErr));}
      if(linked===false)try{proofFile.setTrashed(true);}catch(cleanErr){console.error('Regular proof cleanup failed; manual reconciliation required: '+safeErrorMessage_(cleanErr));}
    }
    throw err;
  }finally{lock.releaseLock();}
  if(committedResult&&adminTelegramMessage){let notified={ok:false};try{notified=sendTelegram_(adminTelegramMessage);}catch(tgErr){notified={ok:false};}committedResult.telegramNotified=!!notified.ok;if(!notified.ok)committedResult.telegramWarning='Bukti QRIS tersimpan, tetapi backup Telegram Admin gagal dikirim.';}
  return committedResult||{ok:false,error:'Pembayaran Regular tidak dapat dipastikan tersimpan.'};
}

/** Return the Admin-only QRIS review queue without exposing proof URLs or file IDs. */
function apiAdminListRegularPayments(session){
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_regular_queue_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Antrean pembayaran Regular terlalu sering diminta.');
  const payments=getMpsRegularPaymentsSheet_(),apps=getMpsApplicationsSheet_();
  const appRows={};if(apps.getLastRow()>1)apps.getRange(2,1,apps.getLastRow()-1,MPS_APPLICATIONS.headers.length).getValues().forEach(a=>{appRows[String(a[0]||'')]=a;});
  const out=[];
  if(payments.getLastRow()>1)payments.getRange(2,1,payments.getLastRow()-1,MPS_REGULAR_PAYMENTS.headers.length).getValues().forEach(p=>{
    if(String(p[7]||'')!=='Menunggu Validasi')return;
    const a=appRows[String(p[1]||'')];if(!a)return;
    out.push({paymentRef:String(p[0]||''),applicationRef:String(p[1]||''),submittedAt:formatDateForClient_(p[2]),amount:Number(p[3]||0),paymentDate:String(p[4]||''),nickname:String(a[2]||''),telegram:String(a[3]||''),telegramStatus:String(a[10]||'Belum Terhubung'),memberId:String(a[8]||''),status:String(p[7]||'')});
  });
  return out.reverse();
}


/** Dedicated Admin decision for first-time Regular QRIS payment; never touches Exness deposit rows. */
function apiAdminReviewRegularPayment(session,paymentRef,decision,note){
  const admin=requireAdmin_(session),key=clean_(paymentRef,48).toUpperCase(),action=String(decision||'').toLowerCase(),adminNote=clean_(note,500);
  if(!/^MPS-PAY-[A-F0-9]{20}$/.test(key)||!['approve','reject'].includes(action))throw new Error('Referensi atau keputusan pembayaran Regular tidak valid.');
  consumeRateLimit_('mps_admin_regular_review_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,MPS.adminWindowSeconds,'Review pembayaran Regular terlalu sering. Coba lagi beberapa menit.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let apps=null,plans=null,payments=null,access=null,db=null,appRow=0,planRow=0,paymentRow=0,accessRow=0,memberRow=0,memberId='',appBefore=null,planBefore=null,paymentBefore=null,accessBefore=null,memberCreated=false;
  try{
    apps=getMpsApplicationsSheet_();plans=getMpsMembershipPlansSheet_();payments=getMpsRegularPaymentsSheet_();
    paymentRow=0;if(payments.getLastRow()>1){const refs=payments.getRange(2,1,payments.getLastRow()-1,1).getDisplayValues();for(let i=0;i<refs.length;i++)if(String(refs[i][0]||'').toUpperCase()===key){paymentRow=i+2;break;}}
    if(!paymentRow)throw new Error('Pembayaran Regular tidak ditemukan.');
    paymentBefore=payments.getRange(paymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
    if(String(paymentBefore[7]||'')!=='Menunggu Validasi')throw new Error('Pembayaran Regular sudah diproses atau tidak lagi menunggu validasi.');
    const ref=String(paymentBefore[1]||'').toUpperCase();
    appRow=findMpsApplicationRow_(apps,ref);planRow=findMpsPlanRow_(plans,ref);
    if(!appRow||!planRow)throw new Error('Relasi Application Ref atau paket Regular tidak ditemukan.');
    appBefore=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    planBefore=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
    if(String(planBefore[1]||'')!=='REGULAR'||Number(planBefore[3]||0)!==100000||Number(paymentBefore[3]||0)!==100000)throw new Error('Nominal atau jenis paket Regular tidak cocok.');
    const paidDate=String(paymentBefore[4]||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(paidDate)){throw new Error('Tanggal pembayaran QRIS tidak valid.');}const paidDateValue=new Date(paidDate+'T00:00:00+07:00');if(isNaN(paidDateValue.getTime())||Utilities.formatDate(paidDateValue,'Asia/Jakarta','yyyy-MM-dd')!==paidDate||paidDateValue.getTime()>Date.now()+86400000)throw new Error('Tanggal pembayaran QRIS tidak valid.');
    if(action==='approve'){
      if(String(appBefore[10]||'')!=='Terverifikasi')throw new Error('Telegram pendaftar belum terverifikasi.');
      const proof=validateProofFileForApproval_(paymentBefore[6]);
      if(!paymentBefore[5]||String(proof.fileId)!==String(paymentBefore[5]))throw new Error('Bukti QRIS tidak cocok dengan file ID yang tersimpan.');
      access=getTelegramAccessSheet_();accessRow=findTelegramAccessByMemberId_(access,ref);
      if(!accessRow)throw new Error('Relasi Telegram pendaftar tidak ditemukan.');
      accessBefore=access.getRange(accessRow,1,1,11).getValues()[0];
      if(!String(accessBefore[1]||'')||!String(accessBefore[2]||'')||String(appBefore[11]||'')!==String(accessBefore[1])||String(appBefore[12]||'')!==String(accessBefore[2]))throw new Error('Identitas Telegram belum cocok dengan catatan aplikasi dan chat bot.');
      db=getMemberSheet_();memberId=String(appBefore[8]||'').trim().toUpperCase()||ensurePendingMemberId_(apps,appRow);
      if(!/^MPS-[A-F0-9]{10}$/.test(memberId)||findMemberById_(db,memberId))throw new Error('ID Member sementara tidak valid atau sudah terpakai.');
      const now=new Date(),row=new Array(MPS.headers.length).fill('');
      row[0]=memberId;row[1]=appBefore[1];row[2]=sheetText_(appBefore[2]);row[3]=sheetText_(appBefore[3]||'');row[4]=sheetText_(appBefore[4]);row[5]=sheetText_(appBefore[5]);row[6]=sheetText_(appBefore[6]);row[7]='Menunggu Aktivasi';
      row[14]='Tidak Berlaku - Regular QRIS';row[15]=sheetText_(adminNote);row[16]=now;row[17]=now;row[18]=String(accessBefore[2]);row[20]=now;row[24]=ref;row[29]='Menunggu Aktivasi';
      memberCreated=true;db.appendRow(row);memberRow=findMemberById_(db,memberId);
      if(!memberRow)throw new Error('Baris member Regular belum dapat diverifikasi setelah penyimpanan.');
      access.getRange(accessRow,1).setValue(memberId);
      payments.getRange(paymentRow,8,1,5).setValues([['Disetujui',String(admin.actorId||admin.role),now,sheetText_(adminNote),now]]);
      plans.getRange(planRow,8).setValue('Menunggu Aktivasi');plans.getRange(planRow,12).setValue(now);
      apps.getRange(appRow,8).setValue('Menunggu Aktivasi');apps.getRange(appRow,9).setValue(memberId);apps.getRange(appRow,14).setValue(sheetText_(adminNote));apps.getRange(appRow,15).setValue(now);
    }else{
      const now=new Date();
      payments.getRange(paymentRow,8,1,5).setValues([['Ditolak',String(admin.actorId||admin.role),now,sheetText_(adminNote),now]]);
      plans.getRange(planRow,8).setValue('Pembayaran Ditolak');plans.getRange(planRow,11).setValue(sheetText_(adminNote));plans.getRange(planRow,12).setValue(now);
      apps.getRange(appRow,8).setValue('Pembayaran Ditolak');apps.getRange(appRow,14).setValue(sheetText_(adminNote));apps.getRange(appRow,15).setValue(now);
    }
  }catch(err){
    const rollbackErrors=[];
    if(memberCreated&&db&&memberId){let mr=memberRow;try{if(!mr)mr=findMemberById_(db,memberId);}catch(findErr){rollbackErrors.push('pemeriksaan baris member: '+safeErrorMessage_(findErr));}if(mr)try{db.deleteRow(mr);}catch(e){rollbackErrors.push('member: '+safeErrorMessage_(e));}}
    if(accessRow&&accessBefore&&access)try{access.getRange(accessRow,1,1,11).setValues([accessBefore]);}catch(e){rollbackErrors.push('Telegram access: '+safeErrorMessage_(e));}
    if(appRow&&appBefore&&apps)try{apps.getRange(appRow,1,1,appBefore.length).setValues([appBefore]);}catch(e){rollbackErrors.push('application: '+safeErrorMessage_(e));}
    if(planRow&&planBefore&&plans)try{plans.getRange(planRow,1,1,planBefore.length).setValues([planBefore]);}catch(e){rollbackErrors.push('membership plan: '+safeErrorMessage_(e));}
    if(paymentRow&&paymentBefore&&payments)try{payments.getRange(paymentRow,1,1,paymentBefore.length).setValues([paymentBefore]);}catch(e){rollbackErrors.push('regular payment: '+safeErrorMessage_(e));}
    if(rollbackErrors.length)throw new Error('Verifikasi pembayaran Regular gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
    throw err;
  }finally{lock.releaseLock();}
  removeMpsCacheBestEffort_('mps_public_dashboard_v480','regular payment review');
  if(action==='reject'){
    let notification={ok:false};try{notification=enqueueMpsAdminDecisionNotices_(String(appBefore&&appBefore[0]||''),String(appBefore&&appBefore[8]||''),'reject',String(appBefore&&appBefore[12]||''));runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Regular rejection notice queue deferred: '+safeErrorMessage_(queueErr));}
    const auditOk=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'REGULAR_PAYMENT_REJECTED',key,'SUCCESS','Pembayaran QRIS ditolak; tidak ada deposit Exness yang diubah.');
    return {ok:true,status:'Pembayaran Regular ditolak.',notificationWarning:notification&&notification.ok?'':'Pemberitahuan Telegram masuk antrean atau perlu diperiksa Admin.',auditWarning:auditOk?'':'Audit log perlu diperiksa.'};
  }
  let pinResult;try{pinResult=apiAdminIssuePin(session,memberId);}catch(pinErr){pinResult={ok:false,message:'Pembayaran disetujui, tetapi penerbitan PIN tertunda: '+safeErrorMessage_(pinErr)};}
  let notification={ok:false};try{
    if(pinResult&&pinResult.ok)notification=enqueueMpsAdminDecisionNotices_(String(appBefore[0]||''),memberId,'approve',String(appBefore[12]||''));
    else notification=enqueueMpsVipFollowup_({taskKey:'regular-payment-admin-alert:'+sha256_(key).slice(0,40),intentKey:'regular-payment-admin-alert:'+sha256_(key).slice(0,40),action:'ADMIN_ALERT',alertText:'MPS: pembayaran Regular disetujui, tetapi penerbitan PIN/aktivasi masih tertunda. Payment Ref: '+key+'. Member ID: '+memberId+'.'});
    runMpsVipFollowupQueue_(5);
  }catch(queueErr){console.error('Regular approval notice queue deferred: '+safeErrorMessage_(queueErr));}
  const auditOk=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'REGULAR_PAYMENT_APPROVED',key,pinResult&&pinResult.ok?'SUCCESS':'PARTIAL','Pembayaran QRIS disetujui terpisah dari deposit Exness; PIN dan aktivasi '+(pinResult&&pinResult.ok?'terkonfirmasi':'masih tertunda')+'.');
  return {ok:true,memberId:memberId,status:pinResult&&pinResult.ok?'Pembayaran disetujui. PIN dikirim dan aktivasi diproses.':'Pembayaran disetujui. PIN/aktivasi masih tertunda; gunakan terbitkan ulang PIN setelah pemeriksaan.',pinWarning:pinResult&&!pinResult.ok?pinResult.message:'',notificationWarning:notification&&notification.ok?'':'Pemberitahuan Telegram masuk antrean atau perlu diperiksa Admin.',auditWarning:auditOk?'':'Audit log perlu diperiksa.'};
}


function findMpsRegularRenewalByRef_(sh,renewalRef){
  if(!renewalRef||sh.getLastRow()<2)return 0;
  const values=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=values.length-1;i>=0;i--)if(String(values[i][0]||'').toUpperCase()===String(renewalRef).toUpperCase())return i+2;
  return 0;
}
function findPendingMpsRegularRenewalRow_(sh,memberId){
  if(!memberId||sh.getLastRow()<2)return 0;
  const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_REGULAR_RENEWALS.headers.length).getValues();
  for(let i=rows.length-1;i>=0;i--)if(String(rows[i][1]||'').toUpperCase()===String(memberId).toUpperCase()&&String(rows[i][8]||'')==='Menunggu Validasi')return i+2;
  return 0;
}
function apiGetRegularRenewalInfo(session){
  const actor=requireMemberSessionIdentity_(session);consumeRateLimit_('mps_regular_renewal_info_'+sha256_(actor.memberId).slice(0,24),30,60,'Pemeriksaan masa aktif terlalu sering. Coba lagi sebentar.');
  const plans=getMpsMembershipPlansSheet_(),planRow=actor.state.planRow;
  const plan=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
  const renewals=getMpsRegularRenewalsSheet_(),pendingRow=findPendingMpsRegularRenewalRow_(renewals,actor.memberId);
  const pending=pendingRow?renewals.getRange(pendingRow,1,1,MPS_REGULAR_RENEWALS.headers.length).getValues()[0]:null;
  return {ok:true,memberId:actor.memberId,plan:'REGULAR',monthlyFee:100000,expiry:formatDateForClient_(plan[9]),expired:actor.state.expired,active:actor.state.active,pending:!!pending,pendingRef:pending?String(pending[0]||''):'',pendingStatus:pending?String(pending[8]||''):''};
}
function apiSubmitRegularRenewal(session,data){
  data=data&&typeof data==='object'?data:{};
  const actor=requireMemberSessionIdentity_(session),memberId=actor.memberId,applicationRef=String(actor.member[24]||'').toUpperCase();
  consumePersistentBucketRateLimit_('public_regular_renewal_global',300,600,'Pengiriman bukti perpanjangan terlalu sering. Coba lagi beberapa menit.');
  consumeRateLimit_('mps_regular_renewal_'+sha256_(memberId).slice(0,24),3,3600,'Bukti perpanjangan untuk member ini terlalu sering dikirim.');
  const amount=Number(String(data.amount||'').replace(/[^0-9]/g,''));
  if(amount!==100000)throw new Error('Pembayaran perpanjangan Regular harus tepat Rp100.000.');
  const dateText=clean_(data.paymentDate,20);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateText))throw new Error('Tanggal pembayaran tidak valid.');
  const paymentDate=new Date(dateText+'T00:00:00+07:00');
  if(isNaN(paymentDate.getTime())||Utilities.formatDate(paymentDate,'Asia/Jakarta','yyyy-MM-dd')!==dateText||paymentDate.getTime()>Date.now()+86400000)throw new Error('Tanggal pembayaran tidak valid.');
  let mime=String(data.proofMimeType||'').toLowerCase().trim(),base64=String(data.proofBase64||'').trim();
  const match=base64.match(/^data:([^;,]+);base64,(.*)$/s);if(match){if(!mime)mime=match[1].toLowerCase();base64=match[2];}
  if(!/^image\/(jpeg|png|webp)$/.test(mime)||!base64||base64.length>7200000)throw new Error('Bukti perpanjangan harus JPG, PNG, atau WEBP maksimal 5 MB.');
  let bytes;try{bytes=Utilities.base64Decode(base64);}catch(e){throw new Error('File bukti perpanjangan tidak dapat dibaca.');}
  if(!bytes||!bytes.length||bytes.length>MPS.maxProofBytes||!isValidImageSignature_(bytes,mime))throw new Error('Ukuran atau isi bukti perpanjangan tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let proofFile=null,renewalRef='',renewalRow=0,committedResult=null,adminTelegramMessage='';
  try{
    const renewals=getMpsRegularRenewalsSheet_(),plans=getMpsMembershipPlansSheet_(),planRow=actor.state.planRow;
    if(findPendingMpsRegularRenewalRow_(renewals,memberId))throw new Error('Sudah ada perpanjangan Regular yang menunggu pemeriksaan Admin.');
    const plan=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
    if(String(plan[1]||'')!=='REGULAR'||Number(plan[3]||0)!==100000||String(plan[7]||'')!=='Aktif')throw new Error('Paket Regular tidak memenuhi syarat perpanjangan.');
    const folderId=PropertiesService.getScriptProperties().getProperty('MPS_PROOF_FOLDER_ID'),learningId=PropertiesService.getScriptProperties().getProperty('MPS_LEARNING_FOLDER_ID');
    if(!folderId||folderId===learningId)throw new Error('Folder bukti privat belum dikonfigurasi secara terpisah.');
    const folder=DriveApp.getFolderById(folderId);assertMpsDriveFolderTreePrivate_(folder,'folder bukti perpanjangan Regular');
    renewalRef='MPS-REN-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase();
    const ext=mime==='image/jpeg'?'.jpg':mime==='image/png'?'.png':'.webp';
    proofFile=folder.createFile(Utilities.newBlob(bytes,mime,'MPS-RENEWAL-'+renewalRef+ext));
    proofFile.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(proofFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Privasi bukti perpanjangan tidak dapat dipastikan.');
    renewals.appendRow([renewalRef,memberId,applicationRef,new Date(),100000,dateText,proofFile.getId(),proofFile.getUrl(),'Menunggu Validasi','','','','',null,null]);
    renewalRow=findMpsRegularRenewalByRef_(renewals,renewalRef);if(!renewalRow)throw new Error('Penyimpanan bukti perpanjangan belum dapat diverifikasi; jangan kirim ulang sebelum Admin memeriksa antrean.');
    try{recordMpsAudit_('MEMBER',memberId,'REGULAR_RENEWAL_SUBMITTED',renewalRef,'SUCCESS','Bukti perpanjangan QRIS Rp100.000 tersimpan privat; menunggu pemeriksaan Admin.');}catch(auditErr){console.warn('Regular renewal audit write deferred: '+safeErrorMessage_(auditErr));}
    committedResult={ok:true,renewalRef:renewalRef,status:'Bukti perpanjangan tersimpan. Masa aktif hanya diperpanjang setelah Admin menyetujui pembayaran.'};
    adminTelegramMessage='🔁 PERPANJANGAN REGULAR MPS\nMember ID: '+memberId+'\nApplication Ref: '+applicationRef+'\nRenewal Ref: '+renewalRef+'\nNama: '+String(actor.member[MPS_COL.nickname-1]||'')+'\nNominal: Rp100.000\nStatus: Menunggu Validasi Admin';
  }catch(err){
    if(proofFile){let linked=null;try{linked=!!findMpsRegularRenewalByRef_(getMpsRegularRenewalsSheet_(),renewalRef);}catch(checkErr){console.error('Regular renewal proof lookup uncertain; retain private file for reconciliation: '+safeErrorMessage_(checkErr));}if(linked===false)try{proofFile.setTrashed(true);}catch(cleanErr){console.error('Regular renewal proof cleanup failed: '+safeErrorMessage_(cleanErr));}}
    throw err;
  }finally{lock.releaseLock();}
  if(committedResult&&adminTelegramMessage){let notified={ok:false};try{notified=sendTelegram_(adminTelegramMessage);}catch(tgErr){notified={ok:false};}committedResult.telegramNotified=!!notified.ok;if(!notified.ok)committedResult.telegramWarning='Bukti perpanjangan tersimpan, tetapi backup Telegram Admin gagal dikirim.';}
  return committedResult||{ok:false,error:'Perpanjangan Regular tidak dapat dipastikan tersimpan.'};
}
function apiAdminListRegularRenewals(session){
  const admin=requireAdmin_(session),renewals=getMpsRegularRenewalsSheet_(),members=getMemberSheet_();
  consumeRateLimit_('mps_admin_regular_renewals_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Antrean perpanjangan Regular terlalu sering diminta.');
  const memberMap={};if(members.getLastRow()>1)members.getRange(2,1,members.getLastRow()-1,MPS.headers.length).getValues().forEach(m=>{memberMap[String(m[0]||'').toUpperCase()]=m;});
  const out=[],plans=getMpsMembershipPlansSheet_();if(renewals.getLastRow()>1)renewals.getRange(2,1,renewals.getLastRow()-1,MPS_REGULAR_RENEWALS.headers.length).getValues().forEach(r=>{
    if(String(r[8]||'')!=='Menunggu Validasi')return;
    const m=memberMap[String(r[1]||'').toUpperCase()];if(!m)return;
    const planRow=findMpsPlanRow_(plans,String(r[2]||'')),expiry=planRow?plans.getRange(planRow,10).getValue():'';
    out.push({renewalRef:String(r[0]||''),memberId:String(r[1]||''),applicationRef:String(r[2]||''),nickname:String(m[MPS_COL.nickname-1]||''),telegram:String(m[MPS_COL.telegram-1]||''),submittedAt:formatDateForClient_(r[3]),amount:Number(r[4]||0),paymentDate:String(r[5]||''),status:String(r[8]||''),membershipExpiry:formatDateForClient_(expiry)});
  });
  return out.reverse();
}
function enqueueMpsRegularRenewalDecisionNotices_(renewalRef,memberId,action,chatId,periodEnd){
  const decision=String(action||'').toLowerCase();if(!['approve','reject'].includes(decision))throw new Error('REGULAR_RENEWAL_NOTICE_ACTION_INVALID');
  const digest=sha256_('mps-regular-renewal-notice-v1|'+String(renewalRef||'')+'|'+String(memberId||'')+'|'+decision).slice(0,40);
  const memberMessage=decision==='approve'
    ?'✅ Perpanjangan keanggotaan MPS Regular disetujui. Masa aktif Anda diperbarui sampai '+formatDateForClient_(periodEnd)+'.'
    :'❌ Bukti perpanjangan MPS Regular belum dapat disetujui. Silakan periksa portal MPS atau hubungi Admin melalui kanal resmi.';
  const tasks=[];
  if(/^[0-9]{1,20}$/.test(String(chatId||'')))tasks.push({taskKey:'regular-renewal-member:'+digest,intentKey:'regular-renewal:'+digest,action:'SEND_DM',groupId:String(chatId),telegramUserId:String(chatId),alertText:memberMessage});
  tasks.push({taskKey:'regular-renewal-admin:'+digest,intentKey:'regular-renewal:'+digest,action:'ADMIN_ALERT',alertText:'MPS: keputusan perpanjangan Regular '+(decision==='approve'?'disetujui':'ditolak')+'. Renewal Ref: '+String(renewalRef||'')+'. Member ID: '+String(memberId||'')+'.'});
  const results=[];tasks.forEach(function(task){try{results.push(enqueueMpsVipFollowup_(task));}catch(err){results.push({ok:false,error:safeErrorMessage_(err)});}});
  return {ok:results.every(function(result){return result&&result.ok;}),results:results};
}

function apiAdminReviewRegularRenewal(session,renewalRef,decision,note){
  const admin=requireAdmin_(session),key=clean_(renewalRef,48).toUpperCase(),action=String(decision||'').toLowerCase(),adminNote=clean_(note,500);
  if(!/^MPS-REN-[A-F0-9]{20}$/.test(key)||!['approve','reject'].includes(action))throw new Error('Referensi atau keputusan perpanjangan Regular tidak valid.');
  consumeRateLimit_('mps_admin_regular_renewal_review_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,MPS.adminWindowSeconds,'Review perpanjangan Regular terlalu sering. Coba lagi beberapa menit.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let renewals=null,plans=null,members=null,row=0,planRow=0,memberRow=0,renewalBefore=null,planBefore=null,memberBefore=null,memberId='',periodStart=null,periodEnd=null;
  try{
    renewals=getMpsRegularRenewalsSheet_();row=findMpsRegularRenewalByRef_(renewals,key);if(!row)throw new Error('Data perpanjangan Regular tidak ditemukan.');
    renewalBefore=renewals.getRange(row,1,1,MPS_REGULAR_RENEWALS.headers.length).getValues()[0];
    if(String(renewalBefore[8]||'')!=='Menunggu Validasi')throw new Error('Perpanjangan Regular sudah diproses.');
    memberId=String(renewalBefore[1]||'').toUpperCase();members=getMemberSheet_();memberRow=findMemberById_(members,memberId);if(!memberRow)throw new Error('Member Regular tidak ditemukan.');
    memberBefore=members.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
    if(String(memberBefore[MPS_COL.registrationStatus-1])!=='Berhasil'||String(memberBefore[MPS_COL.depositStatus-1])!=='Tidak Berlaku - Regular QRIS'||String(memberBefore[24]||'')!==String(renewalBefore[2]||''))throw new Error('Relasi member dan Application Ref tidak cocok.');
    plans=getMpsMembershipPlansSheet_();planRow=findMpsPlanRow_(plans,String(renewalBefore[2]||''));if(!planRow)throw new Error('Paket Regular member tidak ditemukan.');
    planBefore=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
    if(String(planBefore[1]||'')!=='REGULAR'||Number(planBefore[3]||0)!==100000)throw new Error('Paket atau nominal Regular tidak cocok.');
    const currentState=mpsRegularMemberState_(memberBefore,false);if(!currentState.isRegular||(!currentState.active&&!currentState.expired)||String(planBefore[7]||'')!=='Aktif')throw new Error('Masa aktif atau status paket Regular tidak memenuhi syarat perpanjangan.');
    if(action==='approve'){
      if(Number(renewalBefore[4]||0)!==100000)throw new Error('Nominal perpanjangan harus tepat Rp100.000.');
      const paidDate=String(renewalBefore[5]||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(paidDate))throw new Error('Tanggal pembayaran perpanjangan tidak valid.');
      const paidDateValue=new Date(paidDate+'T00:00:00+07:00');if(isNaN(paidDateValue.getTime())||Utilities.formatDate(paidDateValue,'Asia/Jakarta','yyyy-MM-dd')!==paidDate||paidDateValue.getTime()>Date.now()+86400000)throw new Error('Tanggal pembayaran perpanjangan tidak valid.');
      const proof=validateProofFileForApproval_(renewalBefore[7]);if(!renewalBefore[6]||String(proof.fileId)!==String(renewalBefore[6]))throw new Error('File bukti perpanjangan tidak cocok dengan ID file tersimpan.');
      const now=new Date(),expiry=planBefore[9] instanceof Date?planBefore[9]:new Date(planBefore[9]);if(!Number.isFinite(expiry.getTime()))throw new Error('Tanggal akhir masa aktif Regular tidak valid.');
      periodStart=expiry.getTime()>now.getTime()?expiry:now;periodEnd=new Date(periodStart.getTime()+30*86400000);
      renewals.getRange(row,9,1,7).setValues([['Disetujui',String(admin.actorId||admin.role),now,sheetText_(adminNote),now,periodStart,periodEnd]]);
      plans.getRange(planRow,8,1,5).setValues([['Aktif',now,periodEnd,sheetText_(adminNote),now]]);
      members.getRange(memberRow,MPS_COL.updatedAt).setValue(now);
    }else{
      const now=new Date();renewals.getRange(row,9,1,5).setValues([['Ditolak',String(admin.actorId||admin.role),now,sheetText_(adminNote),now]]);
    }
  }catch(err){
    const rollback=[];
    if(row&&renewalBefore&&renewals)try{renewals.getRange(row,1,1,renewalBefore.length).setValues([renewalBefore]);}catch(e){rollback.push('renewal: '+safeErrorMessage_(e));}
    if(planRow&&planBefore&&plans)try{plans.getRange(planRow,1,1,planBefore.length).setValues([planBefore]);}catch(e){rollback.push('plan: '+safeErrorMessage_(e));}
    if(memberRow&&memberBefore&&members)try{members.getRange(memberRow,1,1,memberBefore.length).setValues([memberBefore]);}catch(e){rollback.push('member: '+safeErrorMessage_(e));}
    if(rollback.length)throw new Error('Review perpanjangan gagal dan rollback tidak lengkap ('+rollback.join('; ')+'). Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
    throw err;
  }finally{lock.releaseLock();}
  removeMpsCacheBestEffort_('mps_public_dashboard_v480','regular renewal review');
  const audit=recordMpsAudit_(adminRole_(session),adminActorRef_(session),action==='approve'?'REGULAR_RENEWAL_APPROVED':'REGULAR_RENEWAL_REJECTED',key,'SUCCESS',action==='approve'?'Masa aktif Regular diperpanjang 30 hari setelah pembayaran disetujui.':'Bukti perpanjangan Regular ditolak.');
  let notification={ok:false};try{notification=enqueueMpsRegularRenewalDecisionNotices_(key,memberId,action,String(memberBefore&&memberBefore[18]||''),periodEnd);runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Regular renewal notice queue deferred: '+safeErrorMessage_(queueErr));}
  const notificationWarning=notification&&notification.ok?'':'Pemberitahuan Telegram masuk antrean atau perlu diperiksa Admin.';
  return {ok:true,status:action==='approve'?'Perpanjangan disetujui. Masa aktif Regular diperbarui sampai '+formatDateForClient_(periodEnd)+'.':'Bukti perpanjangan ditolak.',notificationWarning:notificationWarning,auditWarning:audit?'':'Audit log perlu diperiksa.'};
}


/* ======================================================================
 * TAMBAHAN v4.9 — PREVIEW VIP 1x (maksimal 2 jatah per orang)
 * Jatah 1: pengunjung publik. Jatah 2: calon member yang sudah mendaftar tetapi belum disetujui.
 * Jatah dicatat di tab "MPS Request Ledger" yang sudah ada (tanpa tab baru, tanpa migrasi).
 * Paket preview hanya berisi contoh/ringkasan: tanpa file PDF, tanpa data Pulse/Signals, tanpa
 * isi analisis berita, tanpa kode Calculator. Semua menu VIP tetap dikunci requireVipPortal_.
 * ====================================================================== */
const MPS_PREVIEW = Object.freeze({
  seconds: 600,                 // lama tampil preview
  hourlyGlobalCap: 200,         // total percobaan klaim per jam (semua pengunjung)
  perDeviceHourly: 6,           // percobaan per perangkat per jam
  blockedApplicantStatus: ['Ditolak', 'Disetujui', 'Aktif', 'Menunggu Aktivasi', 'Menunggu Undangan'],
  applicantNeedsSubmission: false  // true = calon member wajib sudah kirim deposit/bukti QRIS
});

function previewNormUser_(value) {
  const v = String(value || '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_]{5,32}$/.test(v) ? v : '';
}
function previewKey_(prefix, value) { return 'PV-' + prefix + '-' + sha256_(prefix + '|' + String(value)).slice(0, 40); }

function previewLedgerHas_(ledger, ids) {
  for (let i = 0; i < ids.length; i++) if (findMpsRequestLedgerRow_(ledger, ids[i])) return true;
  return false;
}

/** Endpoint publik. Mengembalikan paket preview satu kali, atau penolakan yang ramah. */
function apiClaimPreview(payload) {
  payload = payload && typeof payload === 'object' ? payload : {};
  if (payload.website) return { ok: false, error: 'Permintaan tidak valid.' };
  const device = String(payload.device || '').toLowerCase();
  const username = previewNormUser_(payload.telegram);
  const appRef = String(payload.applicationRef || '').trim().toUpperCase();
  if (!/^[a-f0-9]{32,64}$/.test(device)) return { ok: false, error: 'Perangkat tidak dikenali. Muat ulang halaman lalu coba lagi.' };
  if (!username) return { ok: false, error: 'Isi username Telegram yang valid (5-32 karakter huruf, angka, atau garis bawah).' };
  const tier = appRef ? 'APPLICANT' : 'PUBLIC';
  consumeRateLimit_('mps_preview_global_' + Math.floor(Date.now() / 3600000), MPS_PREVIEW.hourlyGlobalCap, 3600, 'Preview sedang ramai. Coba lagi sebentar lagi.');
  consumeRateLimit_('mps_preview_dev_' + sha256_(device).slice(0, 24), MPS_PREVIEW.perDeviceHourly, 3600, 'Terlalu banyak percobaan dari perangkat ini. Coba lagi satu jam lagi.');

  const ledger = getMpsRequestLedgerSheet_();
  let ids, usedMsg, appRow = null;
  if (tier === 'PUBLIC') {
    ids = [previewKey_('D', device), previewKey_('U', username)];
    usedMsg = 'Jatah preview publik untuk perangkat atau username ini sudah dipakai. Daftar sebagai calon member untuk mendapat satu preview lagi.';
  } else {
    if (!/^MPS-APP-[A-F0-9]{20}$/.test(appRef)) return { ok: false, error: 'Application Ref tidak valid.' };
    const apps = getMpsApplicationsSheet_(), row = findMpsApplicationRow_(apps, appRef);
    if (!row) return { ok: false, error: 'Application Ref tidak ditemukan.' };
    appRow = apps.getRange(row, 1, 1, MPS_APPLICATIONS.headers.length).getValues()[0];
    if (previewNormUser_(appRow[3]) && previewNormUser_(appRow[3]) !== username) return { ok: false, error: 'Username Telegram tidak cocok dengan pendaftaran.' };
    const status = String(appRow[7] || '').trim();
    if (MPS_PREVIEW.blockedApplicantStatus.indexOf(status) >= 0) return { ok: false, error: 'Pendaftaran ini sudah diproses. Masuk memakai ID Member dan PIN.' };
    if (MPS_PREVIEW.applicantNeedsSubmission && ['Menunggu Deposit', 'Menunggu Pembayaran'].indexOf(status) >= 0) return { ok: false, error: 'Kirim deposit atau bukti pembayaran terlebih dahulu untuk membuka preview ini.' };
    ids = [previewKey_('A', appRef), previewKey_('T', username)];
    usedMsg = 'Jatah preview calon member untuk pendaftaran ini sudah dipakai. Selesaikan pendaftaran untuk membuka seluruh menu VIP.';
  }
  if (previewLedgerHas_(ledger, ids)) return { ok: false, error: usedMsg };

  const pack = buildMpsPreviewPack_(tier);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (previewLedgerHas_(ledger, ids)) return { ok: false, error: usedMsg };
    const now = new Date(), action = tier === 'PUBLIC' ? 'PREVIEW_PUBLIC' : 'PREVIEW_APPLICANT';
    ids.forEach(function (id) { ledger.appendRow([id, sha256_(id), 'COMPLETED', now, now, action, tier === 'APPLICANT' ? appRef : '', '', 'Preview 1x digunakan']); });
  } finally { try { lock.releaseLock(); } catch (e) {} }
  recordMpsAudit_('PUBLIC', sha256_(device).slice(0, 12), 'PREVIEW_CLAIM', tier, 'SUCCESS', 'Preview VIP 1x diberikan (' + tier + ').');
  pack.expiresAt = new Date(Date.now() + MPS_PREVIEW.seconds * 1000).toISOString();
  pack.seconds = MPS_PREVIEW.seconds;
  return pack;
}

function previewCut_(value, max) { const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1) + '…' : s; }

function buildMpsPreviewPack_(tier) {
  const menus = [];
  // Dashboard: hanya agregat yang memang sudah publik.
  let dash = { samples: [], stats: [] };
  try {
    const d = buildMpsDashboard_();
    dash.stats = [{ label: 'Member terverifikasi', value: String(d.totalMembers || 0) }, { label: 'Negara', value: String((d.countries || []).length) }];
    dash.samples = (d.countries || []).slice(0, 3).map(function (c) { return { title: previewCut_(c.country, 40), meta: String(c.count) + ' member', text: '' }; });
  } catch (e) {}
  menus.push({ id: 'dashboard', title: 'Dashboard', tagline: 'Statistik komunitas terverifikasi, tanpa data pribadi.', stats: dash.stats, samples: dash.samples, locked: ['Grafik penuh per negara dan per bulan'] });
  // Learning: judul, kategori, level; tanpa ID/file.
  let learn = [], learnTotal = 0;
  try {
    const rows = readMpsContentRows_(MPS_LEARNING_CATALOG.sheet, MPS_LEARNING_CATALOG.headers).filter(function (r) { return r.Status === 'Published'; });
    learnTotal = rows.length;
    learn = rows.sort(function (a, b) { return Number(a['Sort Order'] || 0) - Number(b['Sort Order'] || 0); }).slice(0, 5)
      .map(function (r) { return { title: previewCut_(r.Title, 80), meta: previewCut_(r.Category, 30) + ' · ' + previewCut_(r.Level, 20), text: previewCut_(r.Description, 110) }; });
  } catch (e) {}
  menus.push({ id: 'learning', title: 'Learning Room', tagline: 'Materi PDF terstruktur dengan penanda progres belajar.', stats: [{ label: 'Materi tersedia', value: String(learnTotal) }], samples: learn, locked: ['Buka dan unduh materi PDF', 'Progres belajar pribadi'] });
  // News & Review = PUBLIK (keputusan produk). Ditampilkan sebagai menu terbuka, bukan fasilitas VIP.
  let news = [];
  try {
    news = readMpsContentRows_(MPS_CONTENT.newsSheet, MPS_CONTENT.newsHeaders)
      .filter(function (r) { return r.Status === 'Published'; })
      .sort(function (a, b) { return dateMs_(b['Published At']) - dateMs_(a['Published At']); }).slice(0, 3)
      .map(function (r) { return { title: previewCut_(r.Title, 100), meta: previewCut_(r.Category, 30), text: '' }; });
  } catch (e) {}
  menus.push({ id: 'news', title: 'News & Review', tagline: 'TERBUKA UNTUK PUBLIK: berita dan ulasan makro bisa dibaca semua pengunjung tanpa login.', stats: [], samples: news, locked: [] });
  menus.push({ id: 'pulse', title: 'Market Pulse', tagline: 'Pembacaan pulse pasar dari data historis MPS.', stats: [], samples: [], locked: ['Data dan grafik Market Pulse', 'Heatmap pasar'] });
  menus.push({ id: 'signals', title: 'Trading Signals', tagline: 'Sinyal bot dengan filter instrumen, timeframe, dan status.', stats: [], samples: [], locked: ['Daftar sinyal dan statusnya'] });
  menus.push({ id: 'calculator', title: 'Calculator VIP', tagline: 'Kalkulator trading dalam Rupiah dengan kurs per 1 USD yang bisa diatur.', stats: [], samples: [], locked: ['Seluruh kalkulator dan penyimpanan pengaturan pribadi'] });
  menus.push({ id: 'journal', title: 'Jurnal & Disiplin', tagline: 'Catat trade dan evaluasi disiplin secara rutin.', stats: [], samples: [], locked: ['Jurnal pribadi'] });
  return { ok: true, tier: tier, menus: menus };
}


/* ======================================================================
 * TAMBAHAN v4.9 — RODA UNDIAN MEMBER VIP
 * Tanpa tab baru: hasil undian dicatat di tab "MPS Request Ledger" yang sudah ada (id WHEEL-YYYY-MM).
 * Tiket = 1 dasar per Member VIP aktif + 1 per materi Learning selesai (maksimal +5).
 * Pemenang dipilih backend (acak aman, tanpa pengembalian, berbobot tiket). Roda di layar hanya animasi.
 * Satu periode hanya bisa diundi satu kali dan tidak bisa diulang.
 * ====================================================================== */
const MPS_WHEEL = Object.freeze({ maxPrizes: 12, learningBonusCap: 5, prefix: 'WHEEL-' });

function wheelSecureInt_(max) {
  max = Math.floor(Number(max));
  if (!(max >= 1)) throw new Error('Rentang pengacak tidak valid.');
  const limit = Math.floor(4294967296 / max) * max;
  for (let i = 0; i < 60; i++) {
    const n = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16);
    if (n < limit) return n % max;
  }
  throw new Error('Pengacak aman tidak tersedia. Coba lagi.');
}

function wheelMask_(id) { const s = String(id || ''); return s.length > 8 ? s.slice(0, 6) + '••••' + s.slice(-2) : '••••'; }

/** Mengembalikan {memberId: jumlahTiket} untuk Member VIP aktif. Read-only. */
function wheelBuildTickets_() {
  const sheet = getMemberSheet_(), last = sheet.getLastRow();
  const access = openDatabase_().getSheetByName('VIP Access');
  if (!access || access.getLastRow() < 2) throw new Error('Data verifikasi VIP tidak ditemukan. Hubungi admin MPS.');
  const vipOk = {};
  access.getRange(2, 1, access.getLastRow() - 1, 7).getDisplayValues().forEach(function (r) {
    if (String(r[6] || '') === 'Aktif') vipOk[String(r[0] || '').toUpperCase()] = true;
  });
  const tickets = {};
  if (last >= 2) {
    sheet.getRange(2, 1, last - 1, MPS.headers.length).getValues().forEach(function (r) {
      const id = String(r[0] || '').trim().toUpperCase();
      if (!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(id)) return;
      if (String(r[29] || '').trim() !== 'Aktif' || !vipOk[id]) return;
      tickets[id] = 1;
    });
  }
  const done = {};
  readMpsContentRows_(MPS_LEARNING_PROGRESS.sheet, MPS_LEARNING_PROGRESS.headers).forEach(function (r) {
    if (r.Completed === true || String(r.Completed).toLowerCase() === 'true') {
      const id = String(r['Member ID'] || '').toUpperCase();
      if (tickets[id]) { done[id] = done[id] || {}; done[id][String(r['File ID'])] = 1; }
    }
  });
  Object.keys(done).forEach(function (id) { tickets[id] += Math.min(MPS_WHEEL.learningBonusCap, Object.keys(done[id]).length); });
  return tickets;
}

function wheelReadDraws_(ledger) {
  const last = ledger.getLastRow();
  if (last < 2) return [];
  const ids = ledger.getRange(2, 1, last - 1, 1).getDisplayValues(), found = [];
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).indexOf(MPS_WHEEL.prefix) === 0) found.push({ id: String(ids[i][0]), row: i + 2 });
  found.sort(function (a, b) { return a.id < b.id ? 1 : -1; });
  return found.slice(0, 5).map(function (f) {
    const d = safeParseJson_(String(ledger.getRange(f.row, 9).getDisplayValue() || ''), null);
    return d && d.period && Array.isArray(d.winners) ? d : null;
  }).filter(function (d) { return d; });
}

function wheelView_(draw, full, memberId) {
  return {
    period: draw.period, drawnAt: draw.drawnAt, prizes: draw.prizes, eligible: draw.eligible, totalTickets: draw.totalTickets,
    winners: draw.winners.map(function (w) { return { member: full ? w.id : wheelMask_(w.id), prize: w.prize, mine: !!memberId && String(w.id) === String(memberId) }; })
  };
}

/** Member VIP: tiket sendiri dan hasil undian terbaru. */
function apiGetWheelInfo(session) {
  const member = requireVipPortal_(session, 'Roda Undian');
  consumeRateLimit_('mps_wheel_info_' + sha256_(member.memberId).slice(0, 24), 20, 60, 'Permintaan Roda Undian terlalu sering. Tunggu satu menit lalu coba kembali.');
  const tickets = wheelBuildTickets_(), memberId = String(member.memberId).toUpperCase();
  let total = 0, count = 0;
  Object.keys(tickets).forEach(function (k) { total += tickets[k]; count++; });
  const draws = wheelReadDraws_(getMpsRequestLedgerSheet_()).map(function (d) { return wheelView_(d, false, memberId); });
  return { ok: true, myTickets: tickets[memberId] || 0, eligible: count, totalTickets: total, draws: draws,
    rule: '1 tiket untuk setiap Member VIP aktif, ditambah 1 tiket per materi Learning yang selesai (maksimal tambahan ' + MPS_WHEEL.learningBonusCap + ').' };
}

/** Super Admin: ringkasan peserta dan riwayat lengkap. */
function apiAdminGetWheelInfo(session) {
  const admin = requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_wheel_info_' + sha256_(String(admin.actorId || admin.role)).slice(0, 20), 20, 60, 'Permintaan terlalu sering. Coba lagi sebentar.');
  const tickets = wheelBuildTickets_();
  let total = 0, count = 0;
  Object.keys(tickets).forEach(function (k) { total += tickets[k]; count++; });
  return { ok: true, eligible: count, totalTickets: total, suggestedWinners: Math.max(1, Math.floor(count / 20)),
    draws: wheelReadDraws_(getMpsRequestLedgerSheet_()).map(function (d) { return wheelView_(d, true, ''); }) };
}

/** Super Admin: jalankan undian satu periode. Tidak bisa diulang untuk periode yang sama. */
function apiAdminRunWheelDraw(session, payload) {
  const admin = requireSuperAdmin_(session);
  payload = payload && typeof payload === 'object' ? payload : {};
  consumeRateLimit_('mps_admin_wheel_run_' + sha256_(String(admin.actorId || admin.role)).slice(0, 20), 5, 900, 'Undian terlalu sering dijalankan. Coba lagi 15 menit.');
  const period = String(payload.period || '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Periode harus berformat YYYY-MM, misalnya 2026-12.');
  const prizes = (Array.isArray(payload.prizes) ? payload.prizes : []).map(function (p) { return clean_(p, 60); }).filter(function (p) { return p; });
  if (prizes.length < 1 || prizes.length > MPS_WHEEL.maxPrizes) throw new Error('Isi 1 sampai ' + MPS_WHEEL.maxPrizes + ' hadiah.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let draw;
  try {
    const ledger = getMpsRequestLedgerSheet_(), id = MPS_WHEEL.prefix + period;
    if (findMpsRequestLedgerRow_(ledger, id)) throw new Error('Undian periode ' + period + ' sudah pernah dijalankan dan tidak bisa diulang.');
    const tickets = wheelBuildTickets_(), ids = Object.keys(tickets);
    if (ids.length < prizes.length) throw new Error('Peserta VIP aktif (' + ids.length + ') lebih sedikit daripada jumlah hadiah (' + prizes.length + ').');
    let totalAll = 0;
    ids.forEach(function (k) { totalAll += tickets[k]; });
    const pool = Object.assign({}, tickets), winners = [];
    prizes.forEach(function (prize) {
      let total = 0;
      Object.keys(pool).forEach(function (k) { total += pool[k]; });
      let r = wheelSecureInt_(total), pick = '';
      const keys = Object.keys(pool).sort();
      for (let i = 0; i < keys.length; i++) { if (r < pool[keys[i]]) { pick = keys[i]; break; } r -= pool[keys[i]]; }
      winners.push({ id: pick, prize: prize });
      delete pool[pick];
    });
    draw = { period: period, drawnAt: new Date().toISOString(), prizes: prizes, winners: winners, eligible: ids.length, totalTickets: totalAll };
    const json = JSON.stringify(draw), now = new Date();
    ledger.appendRow([id, sha256_(json), 'COMPLETED', now, now, 'WHEEL_DRAW', '', '', json]);
  } finally { try { lock.releaseLock(); } catch (e) {} }
  recordMpsAudit_('ADMIN', String(admin.actorId || admin.role), 'WHEEL_DRAW', period, 'SUCCESS', 'Undian ' + period + ': ' + draw.winners.length + ' pemenang dari ' + draw.eligible + ' peserta.');
  return { ok: true, draw: wheelView_(draw, true, '') };
}


/* ======================================================================
 * TAMBAHAN v4.9 — NEWS & REVIEW PUBLIK
 * Endpoint baru tanpa login dan tanpa VIP gate. Hanya berita berstatus Published (kolom Access
 * diabaikan karena keputusan produk: News & Review publik) dan ulasan analisis berstatus Published.
 * TIDAK memuat: VIP Briefings, pengumuman VIP, iklan VIP, kalender ekonomi, data member.
 * apiGetPublicCenter dan apiGetMemberIntelligence tidak diubah.
 * ====================================================================== */
const MPS_PUBLIC_NEWS = Object.freeze({ includeAnalysis: true, maxItems: 50, cacheKey: 'mps_public_news_v49' });

function publicNewsUrl_(value) { const u = String(value || '').trim(); return /^https:\/\//i.test(u) && u.length <= 500 ? u : ''; }

function apiGetPublicNews() {
  consumeRateLimit_('mps_public_news_global', 1200, 60, 'Terlalu banyak permintaan berita. Coba lagi sebentar.');
  const cache = CacheService.getScriptCache();
  const cached = safeParseJson_(cache.get(MPS_PUBLIC_NEWS.cacheKey) || '', null);
  if (cached && cached.ok === true && Array.isArray(cached.news)) return cached;
  const analysisByNews = {};
  if (MPS_PUBLIC_NEWS.includeAnalysis) {
    readMpsContentRows_(MPS_NEWS_ANALYSIS.sheet, MPS_NEWS_ANALYSIS.headers)
      .filter(function (r) { return r.Status === 'Published'; })
      .forEach(function (r) { analysisByNews[String(r['News ID'])] = r; });
  }
  const news = readMpsContentRows_(MPS_CONTENT.newsSheet, MPS_CONTENT.newsHeaders)
    .filter(function (r) { return r.Status === 'Published'; })
    .sort(function (a, b) { return (Number(!!b.Pinned) - Number(!!a.Pinned)) || (dateMs_(b['Published At']) - dateMs_(a['Published At'])); })
    .slice(0, MPS_PUBLIC_NEWS.maxItems)
    .map(function (r) {
      const a = analysisByNews[String(r.ID)];
      return {
        ID: String(r.ID || ''), PublishedAt: String(r['Published At'] || ''), Source: String(r.Source || ''), Category: String(r.Category || ''),
        Title: String(r.Title || ''), Summary: String(r.Summary || ''), SourceURL: publicNewsUrl_(r['Source URL']),
        Verification: String(r.Verification || ''), Pinned: !!r.Pinned,
        Analysis: a ? { ImpactSummary: String(a['Impact Summary'] || ''), USDImpact: String(a['USD Impact'] || ''), XAUUSDBias: String(a['XAUUSD Bias'] || ''),
          Bullish: String(a['Bullish Scenario'] || ''), Bearish: String(a['Bearish Scenario'] || ''), Neutral: String(a['Neutral Scenario'] || ''),
          VolatilityRisk: String(a['Volatility & Risk'] || ''), AnalystContext: String(a['Analyst Context'] || '') } : null
      };
    });
  const out = { ok: true, news: news, updatedAt: PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC') || '' };
  try { cache.put(MPS_PUBLIC_NEWS.cacheKey, JSON.stringify(out), 120); } catch (e) {}
  return out;
}


/* ======================================================================
 * TAMBAHAN v4.9 — SELF-TEST GERBANG PREMIUM (read-only)
 * Jalankan dari editor Apps Script: pilih mpsSelfTestPremiumGates lalu Run, lalu buka Executions/Logs.
 * Memakai sesi PALSU: membuktikan bahwa setiap endpoint premium menolak sesi tidak valid di backend.
 * Tidak mengubah data (hanya menaikkan penghitung rate limit). Uji akun VIP/non-VIP tetap manual.
 * ====================================================================== */
function mpsSelfTestPremiumGates() {
  consumeRateLimit_('mps_selftest_gate', 3, 60, 'Self-test terlalu sering. Tunggu satu menit.');
  const fake = 'INVALID-' + Utilities.getUuid();
  const mustReject = [
    ['apiGetLearningList', function () { return apiGetLearningList(fake); }],
    ['apiGetLearningFile', function () { return apiGetLearningFile(fake, 'x'); }],
    ['apiMemberSetLearningProgress', function () { return apiMemberSetLearningProgress(fake, 'x', true); }],
    ['apiGetMarketPulse', function () { return apiGetMarketPulse(fake); }],
    ['apiGetDashboard', function () { return apiGetDashboard(fake); }],
    ['apiGetHeatmap', function () { return apiGetHeatmap(fake); }],
    ['apiGetTradingSignals', function () { return apiGetTradingSignals(fake, {}); }],
    ['apiGetTradingSignalHistory', function () { return apiGetTradingSignalHistory(fake, 'abcdefgh'); }],
    ['apiGetVipCalculatorHtml', function () { return apiGetVipCalculatorHtml(fake); }],
    ['apiCheckVipCalculatorAccess', function () { return apiCheckVipCalculatorAccess(fake); }],
    ['apiGetWheelInfo', function () { return apiGetWheelInfo(fake); }],
    ['apiAdminGetLearningList (admin)', function () { return apiAdminGetLearningList(fake); }],
    ['apiAdminRunWheelDraw (admin)', function () { return apiAdminRunWheelDraw(fake, {}); }]
  ];
  const results = [];
  mustReject.forEach(function (t) {
    let rejected = false, detail = '';
    try { t[1](); detail = 'TIDAK DITOLAK'; } catch (e) { rejected = true; detail = safeErrorMessage_(e).slice(0, 90); }
    results.push({ endpoint: t[0], expected: 'ditolak', pass: rejected, detail: detail });
  });
  let publicNewsOk = false, publicDetail = '';
  try { const n = apiGetPublicNews(); publicNewsOk = n && n.ok === true && Array.isArray(n.news); publicDetail = publicNewsOk ? (n.news.length + ' berita publik') : 'respons tidak sesuai'; } catch (e) { publicDetail = safeErrorMessage_(e).slice(0, 90); }
  results.push({ endpoint: 'apiGetPublicNews (publik)', expected: 'terbuka tanpa login', pass: publicNewsOk, detail: publicDetail });
  let previewOk = false, previewDetail = '';
  try { const p = apiClaimPreview({}); previewOk = !!p && p.ok === false; previewDetail = previewOk ? 'ditolak ramah tanpa identitas' : 'seharusnya ditolak'; } catch (e) { previewDetail = safeErrorMessage_(e).slice(0, 90); }
  results.push({ endpoint: 'apiClaimPreview tanpa identitas', expected: 'ditolak', pass: previewOk, detail: previewDetail });
  const failed = results.filter(function (r) { return !r.pass; }).length;
  const report = { ok: failed === 0, total: results.length, failed: failed, version: MPS.version, results: results };
  console.log(JSON.stringify(report, null, 2));
  return report;
}
