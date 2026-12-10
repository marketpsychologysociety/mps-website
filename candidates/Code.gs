/**
 * WORKBENCH CANDIDATE — derived from Library Code.gs SHA-256 c9e84512fc2ac641f59f63b9b8b7fa10d113f0256f662c25ca70555a09aea8ba.
 * Isolated VIP transition integration; do not deploy without owner approval and live GAS acceptance tests.
 */
/**
 * MARKET PSYCHOLOGY SOCIETY — Backend v4.8.2 candidate — Public News & VIP Gate Release (GAS runtime acceptance pending)
 * Kandidat v4.8.2 berbasis source kompatibilitas v4.7.0 dan kandidat integrasi Calculator VIP. Mempertahankan spreadsheet, sheet, folder bukti,
 * Script Properties, dan integrasi Telegram yang sudah ada.
 * Local static review and syntax checks are being performed; Apps Script runtime and Telegram delivery have not been tested.
 * Mempertahankan 30 kolom Database Member yang sudah ada; data deposit pending baru dipisahkan dari tabel member. Endpoint pembersihan data uji
 * dinonaktifkan secara fail-closed; backup menu admin hanya mencakup spreadsheet database.
 * Web App: Execute as Me; akses Anyone. Semua API sensitif memakai sesi.
 */

const MPS = Object.freeze({
  version: '4.8.2',
  sheetName: 'Database Member',
  summarySheetName: 'Ringkasan',
  headers: [
    'ID Member', 'Waktu Daftar', 'Nama Panggilan', 'Username Telegram',
    'Negara', 'Tujuan Bergabung', 'Catatan Member', 'Status Pendaftaran',
    'Nama Sesuai Akun', 'Login MT5', 'Jenis Akun', 'Deposit Pertama (IDR)',
    'Tanggal Deposit', 'Link Bukti Deposit', 'Status Verifikasi Deposit',
    'Catatan Admin', 'Waktu Konfirmasi', 'Terakhir Diperbarui',
    'Telegram Chat ID', 'Telegram Link Token', 'Telegram Linked At', 'PIN Hash', 'PIN Updated At',
    'Telegram Link Expires At', 'Application Ref', 'VIP Invite Link', 'VIP Invite Expires At',
    'VIP Joined At', 'VIP User ID', 'VIP Status'
  ],
  minDeposit: 500000,
  maxProofBytes: 5 * 1024 * 1024,
  maxLearningFileBytes: 8 * 1024 * 1024,
  maxPulseDataBytes: 1024 * 1024,
  requestCacheSeconds: 21600,
  sessionSeconds: 21600,
  adminSessionSeconds: 3600,
  loginWindowSeconds: 900,
  loginMaxAttempts: 8,
  submitWindowSeconds: 600,
  submitMaxAttempts: 8,
  adminWindowSeconds: 900,
  adminMaxAttempts: 20
});

const MPS_COL = Object.freeze({
  id: 1, registeredAt: 2, nickname: 3, telegram: 4, country: 5, goal: 6,
  note: 7, registrationStatus: 8, accountName: 9, mt5: 10, accountType: 11,
  amount: 12, depositDate: 13, proofUrl: 14, depositStatus: 15,
  adminNote: 16, confirmedAt: 17, updatedAt: 18
});

// Application records are kept separately until a deposit is submitted.
// Candidate v4.8 uses 30 columns: the legacy 18 fields plus 12 appended fields. The live v4.6.1 sheet requires explicit admin migration; no automatic migration is performed. Pending deposits remain in separate sheets.
const MPS_APPLICATIONS = Object.freeze({
  sheet: 'MPS Applications',
  headers: ['Application Ref','Created At','Nickname','Telegram Username','Country','Goal','Note','Status','Member ID','Deposit Submitted At','Telegram Status','Telegram User ID','Telegram Chat ID','Admin Note','Updated At']
});
const MPS_DEPOSITS = Object.freeze({
  sheet: 'MPS Deposit Applications',
  headers: ['Application Ref','Submitted At','Account Name','MT5 Login','Account Type','Deposit Amount IDR','Deposit Date','Proof File ID','Proof URL','Status','Telegram User ID','Telegram Chat ID','Admin Note','Updated At']
});
const MPS_MEMBER_LINKS = Object.freeze({
  sheet: 'MPS Member Telegram Links',
  headers: ['Token Hash','Created At','Expires At','Status','Member ID','Application Ref','Telegram User ID','Chat ID','Username','First Name','Consumed At']
});
const MPS_REQUEST_LEDGER = Object.freeze({
  sheet: 'MPS Request Ledger',
  headers: ['Request ID','Fingerprint','Status','Started At','Completed At','Action','Application Ref','Member ID','Result Status']
});

// Membership plan and Regular QRIS records are isolated from the legacy member
// row and broker-deposit table. They are keyed by Application Ref and never
// alter the existing 30-column Database Member schema.
const MPS_MEMBERSHIP_PLANS = Object.freeze({
  sheet: 'MPS Membership Plans',
  headers: ['Application Ref','Plan','Created At','Monthly Fee IDR','IB Verification Status','Verified By','Verified At','Status','Last Checked At','Next Review At','Admin Note','Updated At']
});
const MPS_REGULAR_PAYMENTS = Object.freeze({
  sheet: 'MPS Regular Payments',
  headers: ['Payment Ref','Application Ref','Submitted At','Amount IDR','Payment Date','Proof File ID','Proof URL','Status','Reviewed By','Reviewed At','Admin Note','Updated At']
});
const MPS_REGULAR_RENEWALS = Object.freeze({
  sheet: 'MPS Regular Renewals',
  headers: ['Renewal Ref','Member ID','Application Ref','Submitted At','Amount IDR','Payment Date','Proof File ID','Proof URL','Status','Reviewed By','Reviewed At','Admin Note','Updated At','Period Start','Period End']
});

/**
 * Public Center is default-deny at the backend. The public config.js flag is
 * only a UI switch and must never authorize this route by itself.
 * Enable only by an explicit Script Property set to the exact string 'true'.
 */
function isMpsPublicCenterEnabled_() {
  try {
    return PropertiesService.getScriptProperties().getProperty('MPS_PUBLIC_CENTER_ENABLED') === 'true';
  } catch (err) {
    return false;
  }
}

/** Web app entry point. */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.publicCenter === '1') {
    if (!isMpsPublicCenterEnabled_()) {
      return ContentService.createTextOutput('Not Found')
        .setMimeType(ContentService.MimeType.TEXT);
    }
    // Static-site bridge is data-only: the browser fetches text and JSON.parse()s
    // the strict envelope; no remote JavaScript is injected or executed.
    const payload=apiGetPublicCenter();
    return ContentService.createTextOutput('window.MPS_PUBLIC_CENTER_DATA='+JSON.stringify(payload)+';')
      .setMimeType(ContentService.MimeType.TEXT);
  }
  // News & Review publik (keputusan produk): JSON murni, tanpa login dan tanpa VIP gate.
  if (p.publicNews === '1') {
    try { return json_(apiGetPublicNews()); }
    catch (err) { return json_({ ok: false, error: 'Berita publik belum tersedia saat ini.' }); }
  }
  if (p.health === '1' || p.format === 'json') {
    return json_({ service: 'MPS Member Backend', status: 'ready', version: MPS.version });
  }
  if (p.action === 'status') {
    // Public status polling is data-minimal but still performs a ledger lookup.
    // Bound aggregate traffic before opening the spreadsheet to reduce read-amplification abuse.
    consumePersistentBucketRateLimit_('public_status_global', 1200, 60, 'Pemeriksaan status permintaan terlalu sering. Coba lagi sebentar.');
    const requestId = cleanRequestId_(p.requestId);
    if (!requestId) return json_({ ok: false, error: 'requestId tidak valid.' });
    const ledger=getMpsRequestLedgerSheet_(),ledgerRow=findMpsRequestLedgerRow_(ledger,requestId);
    const state=ledgerRow?String(ledger.getRange(ledgerRow,3).getDisplayValue()||''):'PENDING';
    // Endpoint status publik hanya mengembalikan status generik, tidak ada data formulir.
    return json_(state==='COMPLETED'?{ok:true,pending:false,status:'Selesai diproses'}:{ok:false,pending:true,status:'Masih diproses'});
  }
  // Parameter page hanya memilih tab awal; seluruh konten privat tetap dilindungi sesi.
  const requestedPage = String(p.page || 'home').toLowerCase();
  // Whitelist hanya memilih panel awal; seluruh data privat tetap melewati sesi/API backend.
  const allowedPages = ['home', 'register', 'deposit', 'dashboard', 'heatmap', 'signals', 'learning', 'pulse', 'calculator', 'news', 'advertise', 'admin', 'journal', 'wheel'];
  const initialPage = allowedPages.indexOf(requestedPage) >= 0 ? requestedPage : 'home';
  const template = HtmlService.createTemplateFromFile('Index');
  template.initialPage = initialPage;
  return template.evaluate()
    .setTitle('Market Psychology Society')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/** Backward-compatible POST endpoint; frontend utama memakai apiSubmit(). */
function doPost(e) {
  // Apps Script tidak mengekspos header Telegram. Google juga menolak (401) permintaan anonim
  // ke URL /exec/<path>, sehingga secret dikirim lewat parameter query 'mpsw' pada URL webhook.
  const webhookPath = String(e && e.parameter && e.parameter.mpsw || '').trim();
  if (webhookPath) {
    const expected = PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_WEBHOOK_SECRET') || '';
    if (!expected || !constantTimeEquals_(webhookPath, expected)) {
      return HtmlService.createHtmlOutput('Forbidden');
    }
    try {
      const update = JSON.parse((e && e.postData && e.postData.contents) || '{}');
      processTelegramUpdate_(update);
      // HtmlService dipakai khusus webhook agar tidak memakai redirect ContentService.
      return HtmlService.createHtmlOutput('OK');
    } catch (err) {
      console.error('Telegram webhook: ' + safeErrorMessage_(err));
      throw err;
    }
  }
  let data;
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 8000000) throw new Error('Payload kosong atau terlalu besar.');
    data = JSON.parse(raw);
  } catch (err) {
    return json_({ ok: false, error: 'Payload tidak valid atau terlalu besar.' });
  }
  if (data && data.action === 'tradingSignal') {
    try { return json_(ingestTradingSignal_(data)); }
    catch (err) { return json_({ok:false,error:safeErrorMessage_(err)}); }
  }
  return json_(submitCore_(data));
}

/** Buat tautan verifikasi Telegram sekali pakai untuk pendaftaran publik. */
function apiCreateTelegramLink(session, applicationRef) {
  requireAdmin_(session);
  const key=clean_(applicationRef,48).toUpperCase();
  if(!key)throw new Error('Application Ref, Payment Ref, atau ID Member wajib diisi.');
  consumeRateLimit_('mps_tg_link_create_'+sha256_(key).slice(0,20),10,900,'Tautan Telegram terlalu sering dibuat. Coba lagi 15 menit.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    let appRef='',memberId='';
    if(/^MPS-PAY-[A-F0-9]{20}$/.test(key)){
      const payments=getMpsRegularPaymentsSheet_(),paymentRow=findMpsRegularPaymentByRef_(payments,key);
      if(!paymentRow)throw new Error('Bukti pembayaran Regular tidak ditemukan.');
      const payment=payments.getRange(paymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
      if(String(payment[7]||'')!=='Menunggu Validasi')throw new Error('Bukti QRIS tidak lagi menunggu verifikasi.');
      appRef=String(payment[1]||'').toUpperCase();
    }else if(/^MPS-REN-[A-F0-9]{20}$/.test(key)){
      const renewals=getMpsRegularRenewalsSheet_(),renewalRow=findMpsRegularRenewalByRef_(renewals,key);
      if(!renewalRow)throw new Error('Bukti perpanjangan Regular tidak ditemukan.');
      const renewal=renewals.getRange(renewalRow,1,1,MPS_REGULAR_RENEWALS.headers.length).getValues()[0];
      if(String(renewal[8]||'')!=='Menunggu Validasi')throw new Error('Bukti perpanjangan tidak lagi menunggu verifikasi.');
      throw new Error('Perpanjangan Regular menggunakan akun Telegram member yang sudah terhubung. Tautan pendaftaran baru tidak diperlukan.');
    }else if(/^MPS-APP-[A-F0-9]{20}$/.test(key)){
      appRef=key;
    }else if(/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(key)){
      memberId=key;
    }else{
      throw new Error('Application Ref, Payment Ref, atau ID Member tidak valid.');
    }
    if(appRef){
      const apps=getMpsApplicationsSheet_(),appRow=findMpsApplicationRow_(apps,appRef);
      if(!appRow)throw new Error('Application Ref tidak ditemukan.');
      const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
      if(String(app[10]||'')==='Terverifikasi')throw new Error('Telegram pendaftar sudah terverifikasi.');
      const plans=getMpsMembershipPlansSheet_(),planRow=findMpsPlanRow_(plans,appRef);
      if(!planRow)throw new Error('Paket keanggotaan untuk pengajuan ini tidak ditemukan.');
      const plan=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
      if(String(plan[1]||'')==='REGULAR'){
        const payments=getMpsRegularPaymentsSheet_(),paymentRow=findMpsRegularPaymentRow_(payments,appRef);
        if(!paymentRow)throw new Error('Bukti pembayaran QRIS Regular belum ditemukan.');
        const payment=payments.getRange(paymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
        if(Number(payment[3]||0)!==100000||String(payment[7]||'')!=='Menunggu Validasi'||!['Pembayaran Dikirim','Menunggu Verifikasi Telegram','Menunggu Validasi Admin'].includes(String(app[7]||'')))throw new Error('Tautan Telegram hanya dapat diterbitkan untuk pembayaran Regular yang menunggu verifikasi.');
      }else if(String(plan[1]||'')==='ACTIVE_IB'){
        const deposits=getMpsDepositsSheet_(),depositRow=findMpsDepositRow_(deposits,appRef);
        if(!depositRow)throw new Error('Data deposit Exness tidak ditemukan.');
        const deposit=deposits.getRange(depositRow,1,1,MPS_DEPOSITS.headers.length).getValues()[0];
        if(!['Deposit Dikirim','Menunggu Telegram','Menunggu Validasi Admin'].includes(String(app[7]||''))||!['Menunggu Telegram','Menunggu Validasi Admin'].includes(String(deposit[9]||'')))throw new Error('Tautan Telegram hanya dapat diterbitkan untuk deposit Active IB yang menunggu verifikasi.');
      }else{
        throw new Error('Jenis paket keanggotaan tidak dikenali.');
      }
      const link=createMemberTelegramLink_('',appRef);
      expireOtherApplicationLinks_(appRef,link.row);
      recordMpsAudit_(adminRole_(session),adminActorRef_(session),'TELEGRAM_LINK_RENEWED',appRef,'SUCCESS','Tautan Telegram pendaftaran diterbitkan ulang.');
      return link;
    }
    const sheet=getMemberSheet_(),row=findMemberById_(sheet,memberId);
    if(!row)throw new Error('Member tidak ditemukan.');
    const status=sheet.getRange(row,MPS_COL.registrationStatus,1,8).getDisplayValues()[0];
    if(status[0]==='Berhasil'||status[7]==='Disetujui')throw new Error('Member ini sudah aktif.');
    const appSheet=getMpsApplicationsSheet_(),appRow=findMpsApplicationRowByMember_(appSheet,memberId),linkedAppRef=appRow?String(appSheet.getRange(appRow,1).getDisplayValue()||''):'';
    const link=createMemberTelegramLink_(memberId,linkedAppRef);
    expireOtherMemberLinks_(memberId,link.row);
    recordMpsAudit_(adminRole_(session),adminActorRef_(session),'TELEGRAM_LINK_RENEWED',memberId,'SUCCESS','Tautan Telegram sekali pakai diterbitkan ulang.');
    return link;
  }finally{
    lock.releaseLock();
  }
}

function getMpsSheetStrict_(name, headers) {
  const ss=openDatabase_(),sh=ss.getSheetByName(name);
  if(!sh||sh.getLastRow()<1)throw new Error('Konfigurasi database belum lengkap: tab '+name+' belum disediakan. Hubungi Super Admin.');
  const actual=sh.getRange(1,1,1,headers.length).getDisplayValues()[0];
  headers.forEach(function(h,i){if(String(actual[i]||'').trim()!==h)throw new Error('Header sheet '+name+' tidak sesuai pada kolom '+(i+1)+'. Tidak ada data yang diubah.');});
  return sh;
}
function provisionMpsSheets_(definitions) {
  const ss=openDatabase_(),seen={};
  const defs=(definitions||[]).filter(function(item){
    if(!item||!item.name||!Array.isArray(item.headers)||!item.headers.length)throw new Error('Definisi skema provisioning tidak valid.');
    if(seen[item.name])return false;seen[item.name]=true;return true;
  });
  defs.forEach(function(item){
    const sh=ss.getSheetByName(item.name);
    if(sh&&sh.getLastRow()>0){
      const actual=sh.getRange(1,1,1,item.headers.length).getDisplayValues()[0];
      item.headers.forEach(function(h,i){if(String(actual[i]||'').trim()!==h)throw new Error('PROVISIONING_SCHEMA_MISMATCH: '+item.name+' kolom '+(i+1)+'. Tidak ada tab yang dibuat atau header yang ditulis.');});
    }
  });
  defs.forEach(function(item){
    let sh=ss.getSheetByName(item.name);if(!sh)sh=ss.insertSheet(item.name);
    if(sh.getLastRow()<1){sh.getRange(1,1,1,item.headers.length).setValues([item.headers]);sh.setFrozenRows(1);sh.setHiddenGridlines(true);sh.getRange(1,1,1,item.headers.length).setBackground('#101f32').setFontColor('#d8b45a').setFontWeight('bold').setWrap(true);}
  });
  return defs.map(function(item){return ss.getSheetByName(item.name);});
}
function getMpsApplicationsSheet_() { return getMpsSheetStrict_(MPS_APPLICATIONS.sheet,MPS_APPLICATIONS.headers); }
function findMpsApplicationRow_(sh,ref) {
  if (!ref || sh.getLastRow()<2) return 0;
  const vals=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<vals.length;i++) if(String(vals[i][0]).toUpperCase()===String(ref).toUpperCase()) return i+2;
  return 0;
}
function findMpsApplicationRowByMember_(sh,id) {
  if (!id || sh.getLastRow()<2) return 0;
  const vals=sh.getRange(2,9,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<vals.length;i++) if(String(vals[i][0]).toUpperCase()===String(id).toUpperCase()) return i+2;
  return 0;
}
function getMpsMemberLinksSheet_() { return getMpsSheetStrict_(MPS_MEMBER_LINKS.sheet,MPS_MEMBER_LINKS.headers); }
function getMpsRequestLedgerSheet_() { return getMpsSheetStrict_(MPS_REQUEST_LEDGER.sheet,MPS_REQUEST_LEDGER.headers); }
function getMpsMembershipPlansSheet_() { return getMpsSheetStrict_(MPS_MEMBERSHIP_PLANS.sheet,MPS_MEMBERSHIP_PLANS.headers); }
function getMpsVipEntitlementsSheet_() { return getMpsSheetStrict_(MPS_VIP_ENTITLEMENTS.sheet,MPS_VIP_ENTITLEMENTS.headers); }
function getMpsVipEntitlementState_(memberId) {
  const ss=openDatabase_(),sh=ss.getSheetByName(MPS_VIP_ENTITLEMENTS.sheet);
  if(!sh||sh.getLastRow()<2)return {active:false,row:0,reason:'NO_ENTITLEMENT'};
  const actual=sh.getRange(1,1,1,MPS_VIP_ENTITLEMENTS.headers.length).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  if(MPS_VIP_ENTITLEMENTS.headers.some(function(h,i){return actual[i]!==h;}))throw new Error('Struktur VIP Entitlements tidak cocok. Akses VIP dihentikan.');
  const row=findUniqueMpsTransitionRow_(sh,1,String(memberId||''));
  if(!row)return {active:false,row:0,reason:'NO_ENTITLEMENT'};
  const values=sh.getRange(row,1,1,MPS_VIP_ENTITLEMENTS.headers.length).getValues()[0];
  const status=String(values[1]||'').trim(),grantedAt=values[2],grantedBy=String(values[3]||'').trim(),expiresAt=values[4];
  const validGrantDate=grantedAt instanceof Date&&!isNaN(grantedAt.getTime());
  let notExpired=true;
  if(expiresAt!==''&&expiresAt!=null){const expiry=expiresAt instanceof Date?expiresAt:new Date(expiresAt);notExpired=!isNaN(expiry.getTime())&&expiry.getTime()>=Date.now();}
  const active=status==='Aktif'&&validGrantDate&&!!grantedBy&&notExpired;
  return {active:active,row:row,values:values,reason:active?'ACTIVE':status||'INVALID'};
}
function hasActiveMpsVipEntitlement_(memberId) { return getMpsVipEntitlementState_(memberId).active===true; }
function hideMpsVipTickerEventsForMember_(memberId) {
  const sh=getMpsContentSheet_(MPS_VIP_TICKER_EVENTS.sheet,MPS_VIP_TICKER_EVENTS.headers);
  if(!sh||sh.getLastRow()<2)return 0;
  const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_VIP_TICKER_EVENTS.headers.length).getDisplayValues();let hidden=0;
  rows.forEach(function(r,i){if(String(r[2]||'')===String(memberId)&&String(r[5]||'')==='Visible'){sh.getRange(i+2,6).setValue('Hidden');hidden++;}});
  return hidden;
}
function getMpsRegularPaymentsSheet_() { return getMpsSheetStrict_(MPS_REGULAR_PAYMENTS.sheet,MPS_REGULAR_PAYMENTS.headers); }
function getMpsRegularRenewalsSheet_() { return getMpsSheetStrict_(MPS_REGULAR_RENEWALS.sheet,MPS_REGULAR_RENEWALS.headers); }
function findMpsPlanRow_(sh,applicationRef) {
  if(!applicationRef||sh.getLastRow()<2)return 0;
  const values=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0]||'').toUpperCase()===String(applicationRef).toUpperCase())return i+2;
  return 0;
}
function findMpsRegularPaymentRow_(sh,applicationRef) {
  if(!applicationRef||sh.getLastRow()<2)return 0;
  const values=sh.getRange(2,2,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=values.length-1;i>=0;i--)if(String(values[i][0]||'').toUpperCase()===String(applicationRef).toUpperCase())return i+2;
  return 0;
}
function findMpsRegularPaymentByRef_(sh,paymentRef) {
  if(!paymentRef||sh.getLastRow()<2)return 0;
  const values=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=values.length-1;i>=0;i--)if(String(values[i][0]||'').toUpperCase()===String(paymentRef).toUpperCase())return i+2;
  return 0;
}
function findMpsRequestLedgerRow_(sh,requestId) {
  if(!requestId||sh.getLastRow()<2)return 0;
  const values=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0]||'')===String(requestId))return i+2;
  return 0;
}
function createMemberTelegramLink_(memberId,applicationRef,onPrepared) {
  // Resolve all configuration before the first persistent write. A missing or
  // unreadable bot setting must not leave a newly appended, unusable link row.
  const bot=PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_BOT_USERNAME')||'';
  const botUsername=String(bot).replace(/^@/,'').trim();
  if(!/^[A-Za-z0-9_]{5,32}$/.test(botUsername))throw new Error('Konfigurasi username bot Telegram tidak valid.');
  const sh=getMpsMemberLinksSheet_();
  const token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'').slice(0,12);
  const now=new Date(),expires=new Date(now.getTime()+24*60*60*1000),hash=sha256_(token),linkRow=sh.getLastRow()+1;
  const prepared={token:token,row:linkRow};
  // Publish the exact intended row to the caller before appendRow, so a
  // write-that-succeeded-but-response-was-lost can still be compensated.
  if(typeof onPrepared==='function')onPrepared(prepared);
  const values=[hash,now,expires,'Menunggu',memberId,applicationRef,'','','','', ''];
  sh.appendRow(values);
  return {ok:true,token:token,row:linkRow,url:'https://t.me/'+botUsername+'?start='+token,expiresAt:formatDateForClient_(expires),expiresIn:900};
}
function findMpsMemberLinkRow_(sh,hash) {
  if(sh.getLastRow()<2)return 0;const vals=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<vals.length;i++)if(String(vals[i][0])===hash)return i+2;return 0;
}
function expireOtherMemberLinks_(memberId,keepRow) {
  const sh=getMpsMemberLinksSheet_();if(sh.getLastRow()<2)return;
  const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_MEMBER_LINKS.headers.length).getValues();
  rows.forEach(function(r,i){const row=i+2;if(row!==keepRow&&String(r[4])===String(memberId)&&String(r[3])==='Menunggu')sh.getRange(row,4).setValue('Diganti');});
}

function expireOtherApplicationLinks_(applicationRef,keepRow) {
  const sh=getMpsMemberLinksSheet_();if(sh.getLastRow()<2)return;
  const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_MEMBER_LINKS.headers.length).getValues();
  rows.forEach(function(r,i){const row=i+2;if(row!==keepRow&&String(r[5]||'').toUpperCase()===String(applicationRef).toUpperCase()&&String(r[3])==='Menunggu')sh.getRange(row,4).setValue('Diganti');});
}

function apiCheckTelegramLink(token) {
  // Public bearer-token status check: cap aggregate traffic before any sheet lookup.
  consumeRateLimit_('mps_tg_link_check_global',600,60,'Terlalu banyak pemeriksaan tautan Telegram. Coba lagi sebentar.');
  const t = String(token || '').trim();
  if (!/^[A-Fa-f0-9]{40,64}$/.test(t)) return { ok: false, verified: false };
  const tokenHash = sha256_(t);
  // Current v4.8.0 registrations store link state in MPS Member Telegram Links.
  // Check this source first; retain the legacy Telegram Links fallback below.
  const memberLinks = getMpsMemberLinksSheet_();
  const memberLinkRow = findMpsMemberLinkRow_(memberLinks, tokenHash);
  if (memberLinkRow) {
    const current = memberLinks.getRange(memberLinkRow, 1, 1, MPS_MEMBER_LINKS.headers.length).getValues()[0];
    const expires = current[2] instanceof Date ? current[2].getTime() : 0;
    if (current[3] === 'Terverifikasi' && expires > Date.now()) {
      return {ok:true,verified:true,username:String(current[8]||'')};
    }
    return {ok:true,verified:false,expired:!!expires&&expires<=Date.now(),consumed:current[3]!=='Menunggu'&&current[3]!=='Terverifikasi'};
  }
  const cache = CacheService.getScriptCache();
  const cached = cache.get('mps_tg_link_' + tokenHash);
  if (cached && cached.indexOf('VERIFIED:') === 0) {
    const parts = cached.slice(9).split(':');
    const expiry = Number(parts[0]);
    return expiry > Date.now() ? { ok: true, verified: true, username: parts[1] || '' } : { ok: true, verified: false, expired: true };
  }
  if (cached === 'CONSUMED') return { ok: true, verified: false, consumed: true };
  if (cached && cached.indexOf('PENDING:') === 0) {
    const expiry = Number(cached.slice(8));
    if (expiry && expiry <= Date.now()) return { ok: true, verified: false, expired: true };
    return { ok: true, verified: false };
  }
  const sheet = getTelegramLinksSheet_();
  const row = findTelegramLinkRow_(sheet, tokenHash);
  if (!row) return { ok: false, verified: false };
  const v = sheet.getRange(row, 1, 1, 9).getValues()[0];
  if (v[3] === 'Terverifikasi' && v[2] instanceof Date && v[2].getTime() > Date.now()) return { ok: true, verified: true, username: String(v[6] || '') };
  return { ok: true, verified: false, expired: v[2] instanceof Date && v[2].getTime() <= Date.now(), consumed: v[3] === 'Dipakai' };
}

/** API submit yang dipanggil dari Index.html melalui google.script.run. */
function apiSubmit(data) {
  return submitCore_(data || {});
}

function submitCore_(data) {
  data = data && typeof data === 'object' ? data : {};
  let lock = null;
  let uploadedFile = null;
  let proofLinkedToSheet = false;
  let result;
  let telegramMessage = '';
  let action = '';
  const replayPayload=Object.assign({},data);delete replayPayload.requestId;const requestFingerprint=sha256_(JSON.stringify(replayPayload));
  const suppliedRequestId=cleanRequestId_(data.requestId);
  const requestId=suppliedRequestId||('mps'+requestFingerprint.slice(0,40));
  const cache = CacheService.getScriptCache();
  let ledgerRow=0,ledger=null,ledgerReserved=false,businessCommitStarted=false;
  try {
    if (data.website) return { ok: true, ignored: true };
    if(data.requestId&&!suppliedRequestId)throw new Error('Request ID tidak valid. Muat ulang formulir sebelum mencoba lagi.');
    action = String(data.action || '').toLowerCase();
    if (action !== 'register' && action !== 'deposit') throw new Error('Jenis permintaan tidak dikenal.');
    consumePersistentBucketRateLimit_('public_submit_' + action, 600, MPS.submitWindowSeconds, 'Terlalu banyak pengiriman ke MPS. Coba lagi beberapa menit.');
    const throttleIdentity = action === 'register' ? String(data.telegram || (String(data.nickname||'')+'|'+String(data.country||'')) || 'registration') : String(data.applicationRef || 'deposit');
    const submitRateKey = 'submit_' + action + '_' + sha256_(throttleIdentity || 'unknown').slice(0, 20);
    consumeRateLimit_(submitRateKey, MPS.submitMaxAttempts, MPS.submitWindowSeconds, 'Terlalu banyak pengiriman untuk referensi ini. Coba lagi beberapa menit.');

    lock = LockService.getScriptLock();
    lock.waitLock(20000);
    if(requestId){
      ledger=getMpsRequestLedgerSheet_();ledgerRow=findMpsRequestLedgerRow_(ledger,requestId);
      if(ledgerRow){
        const saved=ledger.getRange(ledgerRow,1,MPS_REQUEST_LEDGER.headers.length).getValues()[0];
        if(String(saved[1]||'')!==requestFingerprint)throw new Error('Request ID sudah digunakan untuk data yang berbeda.');
        if(String(saved[2]||'')==='COMPLETED')return {ok:true,replayed:true,status:String(saved[8]||'Permintaan sebelumnya sudah diproses.'),applicationRef:String(saved[6]||''),memberId:String(saved[7]||'')};
        if(String(saved[2]||'')==='FAILED'){
          ledger.getRange(ledgerRow,3,1,7).setValues([['PENDING',new Date(),' ',action,'','','']]);
          ledgerReserved=true;
        }else{
          // PENDING is fail-closed: an interrupted request is never blindly replayed.
          throw new Error('Permintaan dengan ID ini masih tercatat dalam proses atau perlu rekonsiliasi admin. Jangan kirim ulang dengan ID baru; hubungi admin MPS.');
        }
      }
      if(!ledgerRow){ledger.appendRow([requestId,requestFingerprint,'PENDING',new Date(),' ',action,'','','']);ledgerRow=ledger.getLastRow();}
      ledgerReserved=true;
    }
    if (action === 'register') {
      const registration = registerMember_(null, data,function(){businessCommitStarted=true;});
      result = registration.result;
      telegramMessage = registration.telegramMessage;
    } else {
      const sheet = getMemberSheet_();
      const deposit = saveDeposit_(sheet, data, function(file) { uploadedFile = file; }, function() {
        proofLinkedToSheet = true;
      },function(){businessCommitStarted=true;});
      result = deposit.result;
      telegramMessage = deposit.telegramMessage;
    }
    if(requestId&&result&&result.ok){
      ledger.getRange(ledgerRow,3,1,7).setValues([['COMPLETED',ledger.getRange(ledgerRow,4).getValue(),new Date(),action,result.applicationRef||'',result.memberId||'',result.status||'Selesai diproses']]);
      ledgerReserved=false;
    }
    // Persistent business writes and the durable request ledger have completed.
    // CacheService is used only for best-effort dashboard invalidation.
    if (result && result.ok) {
      try { cache.remove('mps_public_dashboard_v480'); } catch (cacheErr) { console.warn('MPS post-commit dashboard cache invalidation failed.'); }
    }
    if (requestId) result.requestId = requestId;
  } catch (err) {
    // Validation failures before the first business write are retryable; uncertain
    // failures after commit begins remain PENDING to prevent duplicate writes.
    if(ledgerReserved&&ledgerRow&&!businessCommitStarted){try{ledger.getRange(ledgerRow,3).setValue('FAILED');}catch(ledgerErr){console.error('MPS request ledger could not mark a pre-commit failure.');}}
    let cleanupWarning='';
    if (uploadedFile && !proofLinkedToSheet && err.preserveProofFile!==true) {
      try { uploadedFile.setTrashed(true); } catch (cleanupErr) { cleanupWarning='File bukti privat mungkin masih tersimpan karena pembersihan otomatis gagal. Super Admin perlu memeriksa folder bukti.'; }
    } else if(uploadedFile&&err.preserveProofFile===true) cleanupWarning='File bukti dipertahankan dalam folder privat karena rollback database tidak lengkap. Super Admin wajib merekonsiliasi data sebelum percobaan ulang.';
    result = { ok: false, error: safeErrorMessage_(err)+(cleanupWarning?' '+cleanupWarning:'') };
    if (requestId) result.requestId = requestId;
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (ignored) {} }
  }
  // Telegram sengaja dikirim setelah lock dilepas agar proses database tidak terkunci lama.
  if (result && result.ok && telegramMessage) {
    const tg = sendTelegram_(telegramMessage);
    result.telegramNotified = !!tg.ok;
    if (!tg.ok) result.telegramWarning = 'Data tersimpan, tetapi notifikasi Telegram gagal dikirim.';

  }
  if(result&&result.ok){
    if(action==='register')recordMpsAudit_('PUBLIC','APPLICATION','REGISTRATION_SUBMITTED',result.applicationRef,'SUCCESS','Pendaftaran awal disimpan; belum ada Member ID dan tidak ada notifikasi Telegram admin.');
    else if(action==='deposit')recordMpsAudit_('PUBLIC','APPLICATION','DEPOSIT_SUBMITTED',result.applicationRef,'SUCCESS','Bukti deposit tersimpan; Member ID belum diterbitkan dan hanya dibuat setelah persetujuan Admin.');
  }
  return result || { ok: false, error: 'Permintaan tidak dapat diproses.' };
}

function registerMember_(sheet, data, onCommitStarted) {
  const nickname = clean_(data.nickname, 60);
  const telegram = normalizeTelegram_(data.telegram);
  const country = clean_(data.country, 60);
  const goal = clean_(data.goal, 100);
  const note = clean_(data.note, 500);
  const requestedPlan=String(data.membershipPlan||'ACTIVE_IB').trim().toUpperCase();
  if(!['REGULAR','ACTIVE_IB'].includes(requestedPlan))throw new Error('Pilih jenis keanggotaan MPS yang valid.');
  if (!nickname || !country || !goal) throw new Error('Lengkapi nama panggilan, negara, dan tujuan bergabung.');
  if (telegram && !/^@[A-Za-z0-9_]{5,32}$/.test(telegram)) throw new Error('Username Telegram tidak valid.');
  const apps = getMpsApplicationsSheet_();
  const plans=getMpsMembershipPlansSheet_();
  if(telegram){
    const memberSheet=getMemberSheet_(),existingMember=findMemberRow_(memberSheet,telegram);
    if(existingMember)throw new Error('Username Telegram sudah terhubung dengan data member MPS. Hubungi admin jika perlu memperbarui pendaftaran.');
    if(apps.getLastRow()>1){const pending=apps.getRange(2,4,apps.getLastRow()-1,5).getDisplayValues();for(let i=0;i<pending.length;i++){const saved=normalizeTelegram_(pending[i][0]),status=String(pending[i][4]||'');if(saved&&saved.toLowerCase()===telegram.toLowerCase()&&!['Deposit Ditolak','Ditolak','Dibatalkan'].includes(status))throw new Error('Username Telegram sudah digunakan pada pengajuan MPS yang masih berjalan.');}}
  }
  const applicationRef = 'MPS-APP-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20).toUpperCase();
  if(findMpsPlanRow_(plans,applicationRef))throw new Error('Application Ref bentrok dengan catatan paket yang sudah ada. Ulangi pendaftaran.');
  const now = new Date(),monthlyFee=requestedPlan==='REGULAR'?100000:0;
  const appRow=apps.getLastRow()+1,planRow=plans.getLastRow()+1;
  let telegramLink=null,telegramLinkPrepared=null;
  if(typeof onCommitStarted==='function')onCommitStarted();
  try {
    apps.appendRow([applicationRef, now, sheetText_(nickname), sheetText_(telegram), sheetText_(country),
      sheetText_(goal), sheetText_(note), requestedPlan==='REGULAR'?'Menunggu Pembayaran':'Menunggu Deposit', '', '', 'Belum Terhubung', '', '', '', now]);
    plans.appendRow([applicationRef,requestedPlan,now,monthlyFee,requestedPlan==='ACTIVE_IB'?'PENDING':'NOT_REQUIRED','','',requestedPlan==='REGULAR'?'Menunggu Pembayaran':'Menunggu Deposit','','','',now]);
    telegramLink=createMemberTelegramLink_('',applicationRef,function(prepared){telegramLinkPrepared=prepared;});
  } catch(writeError) {
    // Compensate only the exact rows reserved by this locked request. Never
    // clear a sheet or touch existing member rows.
    if(telegramLinkPrepared&&telegramLinkPrepared.row)try{const links=getMpsMemberLinksSheet_();if(telegramLinkPrepared.row<=links.getLastRow())links.getRange(telegramLinkPrepared.row,4).setValue('Dibatalkan');}catch(cleanLinkError){console.error('MPS registration Telegram-link compensation requires reconciliation.');}
    try { const pr=findMpsPlanRow_(plans,applicationRef);if(pr)plans.deleteRow(pr); } catch(cleanPlanError) { console.error('MPS plan-row compensation requires reconciliation.'); }
    try { const ar=findMpsApplicationRow_(apps,applicationRef);if(ar)apps.deleteRow(ar); } catch(cleanAppError) { console.error('MPS application-row compensation requires reconciliation.'); }
    writeError.message='Pendaftaran belum dapat dipastikan tersimpan. Jika Application Ref sudah tercatat, Admin harus merekonsiliasi sebelum pengiriman ulang. '+String(writeError.message||writeError);
    throw writeError;
  }
  return {
    result: { ok: true, applicationRef: applicationRef, membershipPlan:requestedPlan, telegramUrl:telegramLink.url, telegramExpiresAt:telegramLink.expiresAt, status:requestedPlan==='REGULAR'?'Pendaftaran Regular tersimpan. Verifikasi Telegram melalui bot, lalu lanjutkan pembayaran QRIS Rp100.000.':'Pendaftaran Active IB tersimpan. Verifikasi Telegram melalui bot, lalu lanjutkan konfirmasi deposit Exness minimal Rp500.000.' },
    telegramMessage: ''
  };
}

function ensurePendingMemberId_(apps, appRow) {
  const existing=String(apps.getRange(appRow,9).getDisplayValue()||'').trim().toUpperCase();
  const members=getMemberSheet_();
  if(existing){
    if(!/^MPS-[A-F0-9]{10}$/.test(existing))throw new Error('ID Member sementara tidak valid. Perlu rekonsiliasi Admin.');
    if(findMemberById_(members,existing))throw new Error('ID Member sementara sudah tercatat sebagai member. Perlu rekonsiliasi Admin.');
    if(apps.getLastRow()>1){
      const ids=apps.getRange(2,9,apps.getLastRow()-1,1).getDisplayValues();
      for(let i=0;i<ids.length;i++)if(i+2!==appRow&&String(ids[i][0]||'').trim().toUpperCase()===existing)throw new Error('ID Member sementara terduplikasi pada pengajuan lain.');
    }
    return existing;
  }
  for(let attempt=0;attempt<10;attempt++){
    const candidate='MPS-'+Utilities.getUuid().replace(/-/g,'').slice(0,10).toUpperCase();
    if(findMemberById_(members,candidate))continue;
    let duplicate=false;
    if(apps.getLastRow()>1){
      const ids=apps.getRange(2,9,apps.getLastRow()-1,1).getDisplayValues();
      duplicate=ids.some((row,i)=>i+2!==appRow&&String(row[0]||'').trim().toUpperCase()===candidate);
    }
    if(duplicate)continue;
    apps.getRange(appRow,9).setValue(candidate);
    if(String(apps.getRange(appRow,9).getDisplayValue()||'').trim().toUpperCase()!==candidate)throw new Error('ID Member sementara gagal diverifikasi setelah disimpan.');
    return candidate;
  }
  throw new Error('Gagal membuat ID Member sementara yang unik. Coba kembali.');
}

function saveDeposit_(sheet, data, onFileCreated, onProofLinked, onCommitStarted) {
  const applicationRef=clean_(data.applicationRef,40).toUpperCase(),accountName=clean_(data.memberName,80),mt5=clean_(data.mt5Login,20),accountType=clean_(data.accountType,40),amount=Number(data.depositAmount),dateText=clean_(data.depositDate,10);
  if(!/^MPS-APP-[A-F0-9]{20}$/.test(applicationRef)||!accountName||!/^[0-9]{4,20}$/.test(mt5)||!accountType||!Number.isSafeInteger(amount)||amount<MPS.minDeposit||!validDate_(dateText))throw new Error('Data konfirmasi tidak valid. Periksa Application Ref, nama akun, login MT5, jenis akun, tanggal, dan minimum deposit Rp500.000.');
  const today=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd');if(dateText>today)throw new Error('Tanggal deposit tidak boleh berada di masa depan.');
  const apps=getMpsApplicationsSheet_(),appRow=findMpsApplicationRow_(apps,applicationRef);if(!appRow)throw new Error('Application Ref tidak ditemukan. Periksa kembali pendaftaran MPS.');
  const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0],appStatus=String(app[7]||'');
  if(!['Menunggu Deposit','Deposit Ditolak'].includes(appStatus))throw new Error('Status pendaftaran tidak mengizinkan konfirmasi deposit atau pengajuan sudah diproses.');
  const plans=getMpsMembershipPlansSheet_(),planRow=findMpsPlanRow_(plans,applicationRef);
  if(!planRow)throw new Error('Paket keanggotaan tidak ditemukan. Hubungi Admin MPS.');
  const plan=String(plans.getRange(planRow,2).getDisplayValue()||'').toUpperCase();
  if(plan!=='ACTIVE_IB')throw new Error('Form deposit Exness hanya untuk Active IB Member. Regular Member harus menggunakan pembayaran QRIS terpisah.');
  const deposits=getMpsDepositsSheet_(),linksBefore=getMpsMemberLinksSheet_(),existing=findMpsDepositRow_(deposits,applicationRef);
  if(existing){const old=deposits.getRange(existing,1,1,MPS_DEPOSITS.headers.length).getValues()[0];if(['Menunggu Telegram','Menunggu Validasi Admin','Disetujui','Menunggu Aktivasi','Berhasil'].includes(String(old[9]||'')))throw new Error('Konfirmasi deposit untuk Application Ref ini sudah tercatat.');}
  let mime=String(data.proofMimeType||'').toLowerCase().trim(),base64=String(data.proofBase64||'').trim(),match=base64.match(/^data:([^;,]+);base64,(.*)$/s);
  if(match){if(!mime)mime=match[1].toLowerCase();base64=match[2];}
  if(!/^image\/(jpeg|png|webp)$/.test(mime)||!base64||base64.length>7200000)throw new Error('Bukti harus JPG, PNG, atau WEBP maksimal 5 MB.');
  let bytes;try{bytes=Utilities.base64Decode(base64);}catch(e){throw new Error('File bukti tidak dapat dibaca. Unggah ulang gambar.');}
  if(!bytes||!bytes.length||bytes.length>MPS.maxProofBytes||!isValidImageSignature_(bytes,mime))throw new Error('Ukuran atau isi file bukti tidak valid.');
  const props=PropertiesService.getScriptProperties(),folderId=props.getProperty('MPS_PROOF_FOLDER_ID'),learningId=props.getProperty('MPS_LEARNING_FOLDER_ID');
  if(!folderId||folderId===learningId)throw new Error('Folder bukti belum dikonfigurasi secara terpisah dari folder Learning.');
  const folder=DriveApp.getFolderById(folderId);assertMpsDriveFolderTreePrivate_(folder,'bukti deposit');
  const ext=mime==='image/jpeg'?'.jpg':mime==='image/png'?'.png':'.webp',file=folder.createFile(Utilities.newBlob(bytes,mime,'MPS-'+applicationRef+'-'+Utilities.getUuid()+ext));onFileCreated(file);
  file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
  if(String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Izin privat file bukti tidak dapat dipastikan.');
  const now=new Date(),depositDate=new Date(dateText+'T00:00:00'),fileUrl=file.getUrl();
  let link=null,oldDeposit=null,oldApp=app.slice(),oldLinkSnapshots=[];
  try{
    if(typeof onCommitStarted==='function')onCommitStarted();
    const telegramVerified=String(app[10]||'')==='Terverifikasi'&&/^\d{3,20}$/.test(String(app[11]||'').trim());
    const row=[applicationRef,now,sheetText_(accountName),sheetText_(mt5),sheetText_(accountType),amount,depositDate,file.getId(),fileUrl,telegramVerified?'Menunggu Validasi Admin':'Menunggu Telegram',telegramVerified?String(app[11]).trim():'',telegramVerified?String(app[12]||'').trim():'','',now];
    if(existing){oldDeposit=deposits.getRange(existing,1,1,MPS_DEPOSITS.headers.length).getValues()[0];deposits.getRange(existing,1,1,row.length).setValues([row]);}
    else deposits.appendRow(row);
    if(linksBefore.getLastRow()>1){const linkRows=linksBefore.getRange(2,1,linksBefore.getLastRow()-1,MPS_MEMBER_LINKS.headers.length).getValues();linkRows.forEach(function(v,i){if(String(v[5]||'').toUpperCase()===applicationRef&&String(v[3])==='Menunggu')oldLinkSnapshots.push({row:i+2,values:v.slice()});});}
    if(!telegramVerified){link=createMemberTelegramLink_('',applicationRef,function(prepared){link=prepared;});expireOtherApplicationLinks_(applicationRef,link.row);}
    apps.getRange(appRow,8).setValue('Deposit Dikirim');apps.getRange(appRow,15).setValue(now);
    onProofLinked();
  }catch(err){
    const rollbackErrors=[];
    if(existing&&oldDeposit)try{deposits.getRange(existing,1,1,oldDeposit.length).setValues([oldDeposit]);}catch(e){rollbackErrors.push('baris deposit: '+safeErrorMessage_(e));}
    else {const dr=findMpsDepositRow_(deposits,applicationRef);if(dr)try{deposits.deleteRow(dr);}catch(e){rollbackErrors.push('baris deposit baru: '+safeErrorMessage_(e));}}
    try{apps.getRange(appRow,1,oldApp.length).setValues([oldApp]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
    if(link&&link.row)try{const links=getMpsMemberLinksSheet_();if(link.row<=links.getLastRow())links.getRange(link.row,4).setValue('Dibatalkan');}catch(e){rollbackErrors.push('tautan Telegram baru: '+safeErrorMessage_(e));}
    if(oldLinkSnapshots.length){let links=null;try{links=getMpsMemberLinksSheet_();}catch(e){rollbackErrors.push('sheet tautan Telegram: '+safeErrorMessage_(e));}if(links)for(let i=oldLinkSnapshots.length-1;i>=0;i--){const snap=oldLinkSnapshots[i];try{links.getRange(snap.row,1,1,snap.values.length).setValues([snap.values]);}catch(e){rollbackErrors.push('tautan Telegram lama baris '+snap.row+': '+safeErrorMessage_(e));}}}
    if(rollbackErrors.length){const failure=new Error('Penyimpanan deposit gagal: '+safeErrorMessage_(err)+'. Rollback tidak lengkap ('+rollbackErrors.join('; ')+'). File bukti tetap privat; lakukan rekonsiliasi sebelum percobaan ulang.');failure.preserveProofFile=true;throw failure;}
    throw err;
  }
  return {result:{ok:true,applicationRef:applicationRef,memberId:'',status:'Konfirmasi deposit tersimpan. ID Member dan PIN diterbitkan setelah verifikasi Telegram serta persetujuan Admin.',telegramUrl:link?link.url:'',telegramExpiresAt:link?link.expiresAt:''},telegramMessage:''};
}

function setupMPSStorage_() {
  const props = PropertiesService.getScriptProperties();
  const spreadsheetId = props.getProperty('MPS_SPREADSHEET_ID');
  const proofFolderId = props.getProperty('MPS_PROOF_FOLDER_ID');
  if (!spreadsheetId || !proofFolderId) throw new Error('MPS_SPREADSHEET_ID atau MPS_PROOF_FOLDER_ID belum terisi.');
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const sheet = ss.getSheetByName(MPS.sheetName);
  if (!sheet) throw new Error('Sheet Database Member tidak ditemukan. Tidak ada sheet baru yang dibuat.');
  validateHeaders_(sheet);
  const proofFolder = DriveApp.getFolderById(proofFolderId);
  let learningFolderName = 'Belum dikonfigurasi';
  const learningFolderId = props.getProperty('MPS_LEARNING_FOLDER_ID');
  if (learningFolderId) {
    if (learningFolderId === proofFolderId) throw new Error('Folder Learning wajib terpisah dari folder bukti deposit.');
    learningFolderName = DriveApp.getFolderById(learningFolderId).getName();
  }
  return {
    ok: true,
    version: MPS.version,
    spreadsheetUrl: ss.getUrl(),
    proofFolderUrl: proofFolder.getUrl(),
    learningFolder: learningFolderName,
    memberRows: sheet.getLastRow()>1?sheet.getRange(2,MPS_COL.id,sheet.getLastRow()-1,1).getDisplayValues().filter(function(r){return /^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(String(r[0]||'').trim());}).length:0,
    summarySheetExists: !!ss.getSheetByName(MPS.summarySheetName)
  };
}

function getMemberSheet_() {
  const ss = openDatabase_();
  const sheet = ss.getSheetByName(MPS.sheetName);
  if (!sheet) throw new Error('Tab Database Member tidak ditemukan. Minta admin memeriksa spreadsheet dan Script Properties melalui editor Apps Script.');
  validateHeaders_(sheet);
  return sheet;
}

function openDatabase_() {
  const id=PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID');
  if(!id)throw new Error('MPS_SPREADSHEET_ID tidak ditemukan di Script Properties.');
  const file=DriveApp.getFileById(id);
  if(String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Database spreadsheet tidak PRIVATE. Akses API dihentikan sampai admin mengamankan file database.');
  return SpreadsheetApp.openById(id);
}

function validateHeaders_(sheet) {
  if (sheet.getLastRow() === 0) throw new Error('Database Member kosong; header lama tidak ditemukan. Tidak ada data yang diubah.');
  if (sheet.getLastColumn() < MPS.headers.length) throw new Error('Database Member belum memiliki seluruh 30 kolom yang diharapkan. Tidak ada data yang diubah.');
  const current = sheet.getRange(1, 1, 1, MPS.headers.length).getDisplayValues()[0];
  for (let i = 0; i < MPS.headers.length; i++) {
    if (String(current[i] || '').trim() !== MPS.headers[i]) {
      throw new Error('Header Database Member berbeda pada kolom ' + (i + 1) + '. Tidak ada data yang diubah.');
    }
  }
}

function findMemberRow_(sheet, telegram) {
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const target = normalizeTelegram_(telegram).replace(/^@/, '').toLowerCase();
  const values = sheet.getRange(2, MPS_COL.telegram, last - 1, 1).getDisplayValues();
  for (let i = 0; i < values.length; i++) {
    if (normalizeTelegram_(values[i][0]).replace(/^@/, '').toLowerCase() === target) return i + 2;
  }
  return 0;
}

function findMemberById_(sheet, memberId) {
  const id = clean_(memberId, 40).toUpperCase();
  const last = sheet.getLastRow();
  if (!id || last < 2) return 0;
  const values = sheet.getRange(2, MPS_COL.id, last - 1, 1).getDisplayValues();
  for (let i = 0; i < values.length; i++) if (String(values[i][0]).trim().toUpperCase() === id) return i + 2;
  return 0;
}

function ensureUniqueMt5_(sheet, mt5, ownRow) {
  const last = sheet.getLastRow();
  if (last < 2) return;
  const values = sheet.getRange(2, MPS_COL.mt5, last - 1, 1).getDisplayValues();
  for (let i = 0; i < values.length; i++) {
    const row = i + 2;
    if (row !== ownRow && String(values[i][0] || '').trim() === mt5) {
      throw new Error('Login MT5 tersebut sudah tercatat pada member lain. Periksa kembali datanya.');
    }
  }
}

/** ADMIN API — role disimpan di Cache server, tidak pernah dipercaya dari browser. */
function getMpsDepositsSheet_() { return getMpsSheetStrict_(MPS_DEPOSITS.sheet,MPS_DEPOSITS.headers); }
function findMpsDepositRow_(sh,ref) {
  if(!ref||sh.getLastRow()<2)return 0;const values=sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues();
  for(let i=0;i<values.length;i++)if(String(values[i][0]||'').toUpperCase()===String(ref).toUpperCase())return i+2;return 0;
}

/** Membership entitlement helpers: Regular QRIS is never represented as an Exness deposit. */
function mpsRegularMemberState_(memberRow,allowPendingActivation){
  const ref=String(memberRow&&memberRow[24]||'').trim().toUpperCase();
  if(!/^MPS-APP-[A-F0-9]{20}$/.test(ref))return {isRegular:false,active:false,approved:false};
  const plans=getMpsMembershipPlansSheet_(),planRow=findMpsPlanRow_(plans,ref);
  if(!planRow)return {isRegular:false,active:false,approved:false};
  const plan=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
  if(String(plan[1]||'')!=='REGULAR')return {isRegular:false,active:false,approved:false};
  const payments=getMpsRegularPaymentsSheet_(),paymentRow=findMpsRegularPaymentRow_(payments,ref);
  if(!paymentRow)return {isRegular:true,active:false,approved:false,planRow:planRow};
  const payment=payments.getRange(paymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
  const approved=Number(payment[3]||0)===100000&&['Disetujui','Berhasil'].includes(String(payment[7]||''));
  const planStatus=String(plan[7]||'');
  const pending=approved&&planStatus==='Menunggu Aktivasi';
  const expiry=plan[9] instanceof Date?plan[9]:new Date(plan[9]);
  const active=approved&&planStatus==='Aktif'&&Number.isFinite(expiry.getTime())&&expiry.getTime()>Date.now();
  return {isRegular:true,active:active,approved:approved&&(active||(allowPendingActivation&&pending)),pending:pending,expired:approved&&planStatus==='Aktif'&&Number.isFinite(expiry.getTime())&&expiry.getTime()<=Date.now(),planRow:planRow,paymentRow:paymentRow,expiry:expiry};
}
function getMpsActiveIbPlanState_(memberRow) {
  const ref=String(memberRow&&memberRow[24]||'').trim().toUpperCase();
  if(!/^MPS-APP-[A-F0-9]{20}$/.test(ref))return {isActiveIb:false,verified:false,active:false,planRow:0};
  const plans=getMpsMembershipPlansSheet_(),row=findUniqueMpsTransitionRow_(plans,1,ref);
  if(!row)return {isActiveIb:false,verified:false,active:false,planRow:0};
  const values=plans.getRange(row,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
  const isActiveIb=String(values[1]||'').toUpperCase()==='ACTIVE_IB';
  if(!isActiveIb)return {isActiveIb:false,verified:false,active:false,planRow:row,values:values};
  const verified=String(values[4]||'')==='Terverifikasi',status=String(values[7]||'');
  let notExpired=true;
  if(values[9]!==''&&values[9]!=null){const expiry=values[9] instanceof Date?values[9]:new Date(values[9]);notExpired=!isNaN(expiry.getTime())&&expiry.getTime()>Date.now();}
  return {isActiveIb:true,verified:verified,active:verified&&status==='Aktif'&&notExpired,approvedForActivation:verified&&['Menunggu Deposit','Menunggu Aktivasi','Aktif'].includes(status),planRow:row,values:values,status:status};
}

function memberHasActiveEntitlement_(memberRow){
  const depositStatus=String(memberRow&&memberRow[MPS_COL.depositStatus-1]||'');
  if(depositStatus==='Disetujui'){
    if(!String(memberRow[24]||'').trim())return false;
    const ib=getMpsActiveIbPlanState_(memberRow);
    return ib.isActiveIb&&ib.active;
  }
  return mpsRegularMemberState_(memberRow,false).active;
}

function memberHasApprovedPaymentForActivation_(memberRow){
  const depositStatus=String(memberRow&&memberRow[MPS_COL.depositStatus-1]||'');
  if(depositStatus==='Disetujui'){
    if(!String(memberRow[24]||'').trim())return false;
    const ib=getMpsActiveIbPlanState_(memberRow);
    return ib.isActiveIb&&ib.approvedForActivation;
  }
  return mpsRegularMemberState_(memberRow,true).approved;
}

function activateMemberAfterPin_(memberId) {
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  let memberSheet=null,memberRow=0,memberBefore=null,apps=null,appRow=0,appSnapshot=null,depSheet=null,depRow=0,depSnapshot=null,planSheet=null,planSnapshot=null,planRow=0;
  try{
    memberSheet=getMemberSheet_();memberRow=findMemberById_(memberSheet,memberId);
    if(!memberRow)throw new Error('Data member tidak ditemukan saat aktivasi.');
    memberBefore=memberSheet.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
    const isRegularMember=String(memberBefore[MPS_COL.depositStatus-1])==='Tidak Berlaku - Regular QRIS';
    const regularState=isRegularMember?mpsRegularMemberState_(memberBefore,true):{isRegular:false,approved:false};
    const ibState=!isRegularMember&&String(memberBefore[MPS_COL.depositStatus-1])==='Disetujui'?getMpsActiveIbPlanState_(memberBefore):{isActiveIb:false,verified:false,active:false,approvedForActivation:false};
    if(!memberHasApprovedPaymentForActivation_(memberBefore))throw new Error('Pembayaran/deposit belum disetujui atau status Exness IB belum terverifikasi; aktivasi ditolak.');
    if(PropertiesService.getScriptProperties().getProperty('MPS_PIN_DELIVERED_'+memberId)!=='1')throw new Error('Pengiriman PIN belum terkonfirmasi.');
    const memberApplicationRef=String(memberBefore[24]||'');
    if(isRegularMember){
      planSheet=getMpsMembershipPlansSheet_();
      planRow=Number(regularState.planRow||findMpsPlanRow_(planSheet,memberApplicationRef));
      if(!planRow)throw new Error('Ledger paket Regular tidak ditemukan; aktivasi dibatalkan tanpa mengubah status member.');
      planSnapshot=planSheet.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
      if(String(planSnapshot[0]||'')!==memberApplicationRef||String(planSnapshot[1]||'')!=='REGULAR'||Number(planSnapshot[3]||0)!==100000||!['Menunggu Aktivasi','Aktif'].includes(String(planSnapshot[7]||'')))throw new Error('Status atau relasi ledger Regular tidak cocok; aktivasi dibatalkan.');
    }else if(ibState.isActiveIb){
      planSheet=getMpsMembershipPlansSheet_();planRow=Number(ibState.planRow||findMpsPlanRow_(planSheet,memberApplicationRef));
      if(!planRow)throw new Error('Ledger Active IB tidak ditemukan; aktivasi dibatalkan tanpa mengubah status member.');
      planSnapshot=planSheet.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
      if(String(planSnapshot[0]||'')!==memberApplicationRef||String(planSnapshot[1]||'')!=='ACTIVE_IB'||String(planSnapshot[4]||'')!=='Terverifikasi'||!['Menunggu Deposit','Menunggu Aktivasi','Aktif'].includes(String(planSnapshot[7]||'')))throw new Error('Verifikasi Exness IB atau status ledger tidak cocok; aktivasi dibatalkan.');
    }else if(String(memberBefore[MPS_COL.depositStatus-1])==='Disetujui'&&memberApplicationRef){
      throw new Error('Ledger Active IB tidak ditemukan atau tidak valid; aktivasi dibatalkan.');
    }
    const existingApplicationSheet=openDatabase_().getSheetByName(MPS_APPLICATIONS.sheet);
    if(existingApplicationSheet){apps=getMpsApplicationsSheet_();appRow=findMpsApplicationRowByMember_(apps,memberId);}
    if(memberApplicationRef&&!appRow)throw new Error('Data aplikasi member tidak ditemukan; aktivasi dibatalkan tanpa mengubah status member.');
    if(appRow){
      appSnapshot=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
      if(String(appSnapshot[8]||'')!==memberId)throw new Error('Relasi aplikasi dan member tidak cocok; aktivasi dibatalkan.');
      if(!['Menunggu Aktivasi','Berhasil'].includes(String(appSnapshot[7]||'')))throw new Error('Status aplikasi tidak mengizinkan aktivasi member.');
      const applicationRef=String(appSnapshot[0]||memberApplicationRef);
      if(memberApplicationRef&&applicationRef!==memberApplicationRef)throw new Error('Application Ref pada database dan sheet aplikasi tidak cocok.');
      // Active IB must reconcile its Exness deposit row. Regular QRIS has a
      // separate payment ledger and must never require or fabricate an Exness deposit.
      if(applicationRef&&!isRegularMember){
        depSheet=getMpsDepositsSheet_();depRow=findMpsDepositRow_(depSheet,applicationRef);
        if(!depRow&&memberApplicationRef)throw new Error('Data deposit tidak ditemukan; aktivasi dibatalkan tanpa mengubah status member.');
        if(depRow){
          depSnapshot=depSheet.getRange(depRow,1,1,MPS_DEPOSITS.headers.length).getValues()[0];
          if(!['Menunggu Aktivasi','Menunggu Validasi Admin','Disetujui','Berhasil'].includes(String(depSnapshot[9]||'')))throw new Error('Status deposit tidak mengizinkan aktivasi member.');
        }
      }
    }
    const now=new Date(),memberNext=memberBefore.slice();
    memberNext[MPS_COL.registrationStatus-1]='Berhasil';memberNext[17]=now;
    memberNext[21]=PropertiesService.getScriptProperties().getProperty(pinPropertyKey_(memberId))||'';
    memberNext[22]=now;
    if(!['Aktif','Undangan Dikirim','Undangan Antre'].includes(String(memberNext[29]||'')))memberNext[29]='Menunggu Undangan';
    try{
      memberSheet.getRange(memberRow,1,1,MPS.headers.length).setValues([memberNext]);
      if(appRow){apps.getRange(appRow,8).setValue('Berhasil');apps.getRange(appRow,15).setValue(now);}
      if(depRow){depSheet.getRange(depRow,10).setValue('Berhasil');depSheet.getRange(depRow,14).setValue(now);}
      if(planRow&&String(planSnapshot[7]||'')!=='Aktif'){
        planSheet.getRange(planRow,8).setValue('Aktif');
        if(isRegularMember){planSheet.getRange(planRow,9).setValue(now);planSheet.getRange(planRow,10).setValue(new Date(now.getTime()+30*86400000));}
        else if(ibState.isActiveIb){planSheet.getRange(planRow,9).setValue(now);planSheet.getRange(planRow,10).clearContent();}
        planSheet.getRange(planRow,12).setValue(now);
      }
    }catch(writeErr){
      const rollbackErrors=[];
      if(depRow&&depSnapshot)try{depSheet.getRange(depRow,1,1,depSnapshot.length).setValues([depSnapshot]);}catch(e){rollbackErrors.push('deposit: '+safeErrorMessage_(e));}
      if(planRow&&planSnapshot)try{planSheet.getRange(planRow,1,1,planSnapshot.length).setValues([planSnapshot]);}catch(e){rollbackErrors.push('membership plan: '+safeErrorMessage_(e));}
      if(appRow&&appSnapshot)try{apps.getRange(appRow,1,1,appSnapshot.length).setValues([appSnapshot]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
      if(memberRow&&memberBefore)try{memberSheet.getRange(memberRow,1,1,MPS.headers.length).setValues([memberBefore]);}catch(e){rollbackErrors.push('member: '+safeErrorMessage_(e));}
      if(rollbackErrors.length)throw new Error('Aktivasi gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
      throw writeErr;
    }
    removeMpsCacheBestEffort_('mps_public_dashboard_v480','member activation');
    return true;
  }finally{lock.releaseLock();}
}

function apiAdminLogin(roleOrPassword, maybePassword, maybeOtp) {
  const role = maybePassword === undefined ? 'ADMIN' : String(roleOrPassword || '').toUpperCase();
  const supplied = String(maybePassword === undefined ? roleOrPassword : maybePassword || '');
  const otp=String(maybeOtp||'').trim();
  if (!['ADMIN','SUPER_ADMIN'].includes(role)) throw new Error('Jenis akun administrator tidak valid.');
  const propertyKey = role === 'SUPER_ADMIN' ? 'MPS_SUPER_ADMIN_TOKEN' : 'MPS_ADMIN_TOKEN';
  const key = 'admin:' + role;
  consumePersistentLoginRateLimit_(key, MPS.adminMaxAttempts, MPS.adminWindowSeconds, 'Terlalu banyak percobaan login. Coba lagi 15 menit.');
  const allProps=PropertiesService.getScriptProperties(),expected=allProps.getProperty(propertyKey)||'',adminToken=allProps.getProperty('MPS_ADMIN_TOKEN')||'',superToken=allProps.getProperty('MPS_SUPER_ADMIN_TOKEN')||'';
  if(adminToken&&superToken&&constantTimeEquals_(adminToken,superToken))throw new Error('Kredensial Admin dan Super Admin harus berbeda. Minta Super Admin mengganti salah satunya.');
  if (!expected || !constantTimeEquals_(expected, supplied)) {
    throw new Error(role === 'SUPER_ADMIN' && !expected ? 'Akun Super Admin belum diaktifkan. Atur MPS_SUPER_ADMIN_TOKEN pada Script Properties terlebih dahulu.' : 'Login administrator gagal. Periksa jenis akun dan kata sandi.');
  }
  const adminTotpSecret=String(allProps.getProperty('MPS_ADMIN_TOTP_SECRET')||'').trim();
  const superTotpSecret=String(allProps.getProperty('MPS_SUPER_ADMIN_TOTP_SECRET')||'').trim();
  if(!isValidTotpSecret_(adminTotpSecret)||!isValidTotpSecret_(superTotpSecret)||constantTimeEquals_(adminTotpSecret,superTotpSecret))
    throw new Error('MFA wajib dikonfigurasi untuk Admin dan Super Admin dengan dua secret Base32 berbeda sebelum login diizinkan.');
  const totpSecret=role==='SUPER_ADMIN'?superTotpSecret:adminTotpSecret;
  if(!consumeTotpCode_(role,totpSecret,otp))throw new Error('Kode MFA salah, kedaluwarsa, atau sudah pernah digunakan. Masukkan kode 6 digit terbaru dari aplikasi Authenticator.');
  clearPersistentLoginRateLimit_(key);
  const session = Utilities.getUuid() + Utilities.getUuid();
  const sessionData = {role:role,actorId:role,credentialHash:sha256_(expected).slice(0,32),createdAt:new Date().toISOString()};
  CacheService.getScriptCache().put('mps_admin_' + sha256_(session), JSON.stringify(sessionData), MPS.adminSessionSeconds);
  const auditWritten=recordMpsAudit_(role,role,'ADMIN_LOGIN','CONTROL_ROOM','SUCCESS',role+' berhasil membuka sesi dengan MFA.');
  return {ok:true,session:session,role:role,actorId:role,expiresIn:MPS.adminSessionSeconds,auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}

function getAdminSession_(session) {
  const s=String(session||'');
  if(!s) throw new Error('Sesi admin berakhir. Silakan login kembali.');
  const stored=CacheService.getScriptCache().get('mps_admin_'+sha256_(s));
  if(!stored) throw new Error('Sesi admin berakhir atau kredensial admin telah diperbarui. Silakan login kembali.');
  const props=PropertiesService.getScriptProperties();
  let data=null;
  try { data=JSON.parse(stored); } catch(ignore) {}
  // Kompatibilitas aman untuk sesi Admin lama yang dibuat sebelum pemisahan role.
  if(!data || !data.role) {
    const legacy=props.getProperty('MPS_ADMIN_TOKEN')||'';
    if(legacy && constantTimeEquals_(stored,sha256_(legacy).slice(0,32))) return {role:'ADMIN',actorId:'ADMIN'};
    throw new Error('Sesi admin tidak valid. Silakan login kembali.');
  }
  if(!['ADMIN','SUPER_ADMIN'].includes(data.role)) throw new Error('Role sesi administrator tidak valid.');
  const propertyKey=data.role==='SUPER_ADMIN'?'MPS_SUPER_ADMIN_TOKEN':'MPS_ADMIN_TOKEN';
  const expected=props.getProperty(propertyKey)||'';
  if(!expected || !constantTimeEquals_(data.credentialHash,sha256_(expected).slice(0,32))) throw new Error('Sesi admin berakhir atau kredensial admin telah diperbarui. Silakan login kembali.');
  return {role:data.role,actorId:data.actorId||data.role};
}
function adminRole_(session) { return getAdminSession_(session).role; }
function adminActorRef_(session) { return getAdminSession_(session).actorId; }
function requireAdmin_(session) { return getAdminSession_(session); }

function initializeMPSAdmin_() {
  const props=PropertiesService.getScriptProperties();
  const scriptId=ScriptApp.getScriptId();
  const scriptFile=DriveApp.getFileById(scriptId);
  const owner=scriptFile&&scriptFile.getOwner();
  const ownerEmail=owner&&owner.getEmail?String(owner.getEmail()||'').trim().toLowerCase():'';
  const actorEmail=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  if(!ownerEmail||!actorEmail||ownerEmail!==actorEmail)
    throw new Error('Bootstrap hanya boleh dijalankan oleh pemilik file Apps Script dari editor. Akses owner tidak dapat diverifikasi.');

  const adminToken=String(props.getProperty('MPS_ADMIN_TOKEN')||'');
  let classes=0;
  if(/[a-z]/.test(adminToken))classes++;
  if(/[A-Z]/.test(adminToken))classes++;
  if(/[0-9]/.test(adminToken))classes++;
  if(/[^A-Za-z0-9]/.test(adminToken))classes++;
  if(adminToken.length<32||classes<3)
    throw new Error('MPS_ADMIN_TOKEN yang sudah ada belum memenuhi syarat minimal 32 karakter dan 3 kelompok karakter. Bootstrap dibatalkan tanpa perubahan.');

  const protectedKeys=[
    'MPS_SUPER_ADMIN_TOKEN','MPS_ADMIN_TOTP_SECRET','MPS_SUPER_ADMIN_TOTP_SECRET',
    'MPS_ADMIN_TOTP_LAST_STEP','MPS_SUPER_ADMIN_TOTP_LAST_STEP',
    'MPS_OWNER_BOOTSTRAP_STATE','MPS_OWNER_BOOTSTRAP_COMPLETED_AT','MPS_OWNER_BOOTSTRAP_FILE_ID'
  ];
  const alreadyConfigured=protectedKeys.filter(function(key){return props.getProperty(key)!==null;});
  if(alreadyConfigured.length)
    throw new Error('Bootstrap tidak dijalankan: konfigurasi Admin/MFA atau penanda bootstrap sudah ada. Tidak ada properti yang ditimpa.');

  function randomHex(uuidCount) {
    let out='';
    for(let i=0;i<uuidCount;i++)out+=Utilities.getUuid().replace(/-/g,'').toLowerCase();
    if(!/^[a-f0-9]+$/.test(out))throw new Error('Sumber acak tidak valid.');
    return out;
  }
  function toBase32(hex) {
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let buffer=0,bits=0,out='';
    for(let i=0;i<hex.length;i+=2){
      buffer=(buffer<<8)|parseInt(hex.substr(i,2),16);
      bits+=8;
      while(bits>=5){bits-=5;out+=alphabet.charAt((buffer>>bits)&31);}
    }
    if(bits>0)out+=alphabet.charAt((buffer<<(5-bits))&31);
    return out;
  }
  const superAdminToken='MPS-'+randomHex(3)+'!';
  const adminTotpSecret=toBase32(randomHex(2).slice(0,40));
  const superTotpSecret=toBase32(randomHex(2).slice(0,40));
  if(superAdminToken===adminToken||adminTotpSecret===superTotpSecret||
     !isValidTotpSecret_(adminTotpSecret)||!isValidTotpSecret_(superTotpSecret))
    throw new Error('Pembuatan kredensial awal gagal pada pemeriksaan internal. Tidak ada perubahan dilakukan.');

  const createdAt=new Date().toISOString();
  const fileName='MPS-ADMIN-BOOTSTRAP-ONE-TIME-'+createdAt.replace(/[:.]/g,'-')+'.txt';
  const handoff=[
    'MARKET PSYCHOLOGY SOCIETY — ONE-TIME ADMIN CREDENTIAL HANDOFF',
    'Dibuat: '+createdAt,
    '',
    'SIMPAN kredensial ini di tempat aman. Jangan kirim melalui chat, email, atau grup.',
    'Setelah berhasil login dan mencatat secret MFA di aplikasi Authenticator, hapus file ini dari Drive.',
    '',
    'ADMIN PASSWORD: (tidak dibuat ulang; gunakan MPS_ADMIN_TOKEN yang sudah tersimpan)',
    '',
    'SUPER ADMIN PASSWORD:',
    superAdminToken,
    '',
    'ADMIN MFA — masukkan secret Base32 ini ke aplikasi Authenticator:',
    adminTotpSecret,
    '',
    'SUPER ADMIN MFA — masukkan secret Base32 ini ke aplikasi Authenticator:',
    superTotpSecret,
    '',
    'Akun Admin dan Super Admin menggunakan password dan secret MFA yang berbeda.',
    'Jangan bagikan akses ke file ini. Jika file tidak dapat dibuka sebagai PRIVATE, bootstrap seharusnya dibatalkan.'
  ].join('\n');

  let handoffFile=null;
  try {
    props.setProperty('MPS_OWNER_BOOTSTRAP_STATE','PREPARING');
    handoffFile=DriveApp.createFile(fileName,handoff,MimeType.PLAIN_TEXT);
    handoffFile.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(handoffFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))
      throw new Error('File serah-terima kredensial tidak dapat dipastikan PRIVATE.');

    props.setProperty('MPS_SUPER_ADMIN_TOKEN',superAdminToken);
    props.setProperty('MPS_ADMIN_TOTP_SECRET',adminTotpSecret);
    props.setProperty('MPS_SUPER_ADMIN_TOTP_SECRET',superTotpSecret);
    props.setProperty('MPS_OWNER_BOOTSTRAP_FILE_ID',handoffFile.getId());
    props.setProperty('MPS_OWNER_BOOTSTRAP_COMPLETED_AT',createdAt);
    props.deleteProperty('MPS_OWNER_BOOTSTRAP_STATE');

    const url=handoffFile.getUrl();
    Logger.log('MPS Admin bootstrap selesai. Buka file kredensial privat milik owner: '+url);
    return {ok:true,message:'Bootstrap selesai. Buka file Drive privat yang dibuat untuk owner; URL juga tersedia di Execution log.',fileUrl:url};
  } catch(err) {
    const cleanupErrors=[];
    [
      'MPS_SUPER_ADMIN_TOKEN','MPS_ADMIN_TOTP_SECRET','MPS_SUPER_ADMIN_TOTP_SECRET',
      'MPS_OWNER_BOOTSTRAP_FILE_ID','MPS_OWNER_BOOTSTRAP_COMPLETED_AT','MPS_OWNER_BOOTSTRAP_STATE'
    ].forEach(function(key){
      try{props.deleteProperty(key);}catch(cleanErr){cleanupErrors.push(key);}
    });
    if(handoffFile)try{handoffFile.setTrashed(true);}catch(fileErr){cleanupErrors.push('private handoff file');}
    if(cleanupErrors.length)
      throw new Error('Bootstrap gagal dan pembersihan tidak lengkap: '+cleanupErrors.join(', ')+'. Hentikan percobaan ulang dan audit Script Properties serta Drive secara manual.');
    throw new Error('Bootstrap gagal; perubahan baru telah dibersihkan. '+String(err&&err.message||err));
  }
}

/**
 * Owner identity guard for diagnostic-only functions.
 * Fail closed when Apps Script cannot identify the signed-in caller.
 * Never use getEffectiveUser() here: web apps may execute as the owner.
 */
function requireMpsOwnerCaller_() {
  const actorEmail=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  if(!actorEmail)throw new Error('Pemeriksaan ini hanya dapat dijalankan oleh pemilik Apps Script yang identitas akunnya dapat diverifikasi.');
  const file=DriveApp.getFileById(ScriptApp.getScriptId());
  const owner=file&&file.getOwner();
  const ownerEmail=owner&&owner.getEmail?String(owner.getEmail()||'').trim().toLowerCase():'';
  if(!ownerEmail||actorEmail!==ownerEmail)throw new Error('Akses ditolak. Hanya pemilik file Apps Script yang dapat menjalankan pemeriksaan ini.');
  return {ownerEmail:ownerEmail};
}

/**
 * Read-only status check for the owner. Returns presence/validity flags only;
 * never returns passwords, tokens, TOTP secrets, file URLs, or property values.
 * Does not initialize, repair, create, delete, or modify anything.
 */
function mpsAdminStatusOwner() {
  requireMpsOwnerCaller_();
  const props=PropertiesService.getScriptProperties();
  const adminToken=String(props.getProperty('MPS_ADMIN_TOKEN')||'');
  const protectedKeys=[
    'MPS_SUPER_ADMIN_TOKEN','MPS_ADMIN_TOTP_SECRET','MPS_SUPER_ADMIN_TOTP_SECRET',
    'MPS_ADMIN_TOTP_LAST_STEP','MPS_SUPER_ADMIN_TOTP_LAST_STEP',
    'MPS_OWNER_BOOTSTRAP_STATE','MPS_OWNER_BOOTSTRAP_COMPLETED_AT','MPS_OWNER_BOOTSTRAP_FILE_ID'
  ];
  const present={};
  protectedKeys.forEach(function(key){present[key]=props.getProperty(key)!==null;});
  const adminSecret=String(props.getProperty('MPS_ADMIN_TOTP_SECRET')||'').trim();
  const superSecret=String(props.getProperty('MPS_SUPER_ADMIN_TOTP_SECRET')||'').trim();
  const superToken=String(props.getProperty('MPS_SUPER_ADMIN_TOKEN')||'');
  const result={
    ok:true,
    readOnly:true,
    ownerVerified:true,
    adminTokenPresent:!!adminToken,
    adminTokenStrong:adminToken.length>=32&&((/[a-z]/.test(adminToken)?1:0)+(/[A-Z]/.test(adminToken)?1:0)+(/[0-9]/.test(adminToken)?1:0)+(/[^A-Za-z0-9]/.test(adminToken)?1:0))>=3,
    superAdminTokenPresent:!!superToken,
    adminTotpConfigured:isValidTotpSecret_(adminSecret),
    superAdminTotpConfigured:isValidTotpSecret_(superSecret),
    totpSecretsDistinct:!!adminSecret&&!!superSecret&&adminSecret!==superSecret,
    bootstrapState:props.getProperty('MPS_OWNER_BOOTSTRAP_STATE')||'NONE',
    bootstrapCompleted:!!props.getProperty('MPS_OWNER_BOOTSTRAP_COMPLETED_AT'),
    bootstrapFileRecorded:!!props.getProperty('MPS_OWNER_BOOTSTRAP_FILE_ID'),
    protectedPropertyPresence:present,
    message:'Pemeriksaan selesai. Tidak ada perubahan pada Script Properties, database, token, password, atau MFA.'
  };
  result.adminReady=result.adminTokenStrong&&result.superAdminTokenPresent&&result.adminTotpConfigured&&result.superAdminTotpConfigured&&result.totpSecretsDistinct;
  const hasAnyAdminSetup=!!adminToken||!!superToken||protectedKeys.some(function(key){return present[key];});
  result.state=result.adminReady?'LENGKAP':(hasAnyAdminSetup?'SETENGAH_JADI':'BELUM_DIINISIALISASI');
  console.log(JSON.stringify(result));
  return result;
}

function requireSuperAdmin_(session) {
  const info=getAdminSession_(session);
  if(info.role!=='SUPER_ADMIN') throw new Error('Akses ditolak. Tindakan ini hanya tersedia untuk Super Admin.');
  return info;
}

function apiAdminLogout(session) {
  if(session) {
    const key='mps_admin_'+sha256_(String(session));
    if(CacheService.getScriptCache().get(key)) {
      try { const info=getAdminSession_(session);recordMpsAudit_(info.role,info.actorId,'ADMIN_LOGOUT','CONTROL_ROOM','SUCCESS','Administrator menutup sesi.'); } catch(ignore) {}
    }
    CacheService.getScriptCache().remove(key);
  }
  return {ok:true};
}

/** Data Control Room: antrean registrasi, antrean deposit, dan riwayat member. */
function apiAdminList(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_list_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),30,60,'Permintaan data admin terlalu sering. Coba lagi sebentar.');
  const sheet=getMemberSheet_(),apps=getMpsApplicationsSheet_(),depositsSheet=getMpsDepositsSheet_(),vip=getTelegramAccessSheet_(),plans=getMpsMembershipPlansSheet_();
  const planByRef=Object.create(null);
  if(plans.getLastRow()>1)plans.getRange(2,1,plans.getLastRow()-1,MPS_MEMBERSHIP_PLANS.headers.length).getValues().forEach(function(p){const ref=String(p[0]||'');if(!ref)return;if(planByRef[ref])planByRef[ref].duplicate=true;else planByRef[ref]={plan:String(p[1]||''),ibVerificationStatus:String(p[4]||''),planStatus:String(p[7]||''),duplicate:false};});
  const appRows=apps.getLastRow()>1?apps.getRange(2,1,apps.getLastRow()-1,MPS_APPLICATIONS.headers.length).getValues().filter(a=>/^MPS-APP-[A-F0-9]{20}$/.test(String(a[0]||''))):[];
  const appByRef={},registrations=[];
  appRows.forEach(a=>{const ref=String(a[0]||''),plan=planByRef[ref]||{},item={applicationRef:ref,registeredAt:formatDateForClient_(a[1]),nickname:String(a[2]||''),telegram:String(a[3]||''),country:String(a[4]||''),goal:String(a[5]||''),adminNote:String(a[13]||''),status:String(a[7]||''),memberId:String(a[8]||''),telegramStatus:String(a[10]||'Belum Terhubung'),membershipPlan:plan.plan||'',ibVerificationStatus:plan.ibVerificationStatus||'',planStatus:plan.duplicate?'DUPLICATE':(plan.planStatus||'')};appByRef[ref]=item;if(['Menunggu Deposit','Menunggu Pembayaran','Deposit Ditolak','Pembayaran Ditolak'].includes(item.status))registrations.push(item);});
  const accessById={};if(vip.getLastRow()>1)vip.getRange(2,1,vip.getLastRow()-1,11).getValues().forEach((a,i)=>{const id=String(a[0]||'').toUpperCase();if(id)accessById[id]={row:i+2,data:a};});
  const deposits=[];if(depositsSheet.getLastRow()>1){depositsSheet.getRange(2,1,depositsSheet.getLastRow()-1,MPS_DEPOSITS.headers.length).getValues().forEach(d=>{
    const ref=String(d[0]||''),app=appByRef[ref];if(!app||!['Menunggu Telegram','Menunggu Validasi Admin'].includes(String(d[9]||'')))return;
    const access=accessById[ref.toUpperCase()];
    deposits.push({applicationRef:ref,memberId:app.memberId||ref,issuedMemberId:app.memberId||'',registeredAt:app.registeredAt,nickname:app.nickname,telegram:app.telegram,country:app.country,goal:app.goal,accountName:String(d[2]||''),mt5Login:String(d[3]||''),accountType:String(d[4]||''),amount:Number(d[5]||0),depositDate:formatDateForClient_(d[6]),depositStatus:String(d[9]||''),registrationStatus:String(app.status||''),membershipPlan:app.membershipPlan||'',ibVerificationStatus:app.ibVerificationStatus||'',planStatus:app.planStatus||'',adminNote:String(d[12]||app.adminNote||''),telegramStatus:access?'Terverifikasi':'Belum Terhubung',vipStatus:access?String(access.data[6]||'Menunggu'):'Belum terhubung'});
  });}
  const history=[],last=sheet.getLastRow(),rows=last>1?sheet.getRange(2,1,last-1,MPS.headers.length).getValues():[];
  rows.forEach((r,i)=>{const id=String(r[MPS_COL.id-1]||'').trim();if(!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(id))return;
    const appRef=String(r[24]||''),app=appByRef[appRef]||{},plan=planByRef[appRef]||{},access=accessById[id.toUpperCase()];
    const member={row:i+2,applicationRef:appRef,memberId:id,registeredAt:formatDateForClient_(r[1]),nickname:String(r[2]||''),telegram:String(r[3]||''),country:String(r[4]||''),goal:String(r[5]||''),registrationStatus:String(r[7]||''),accountName:String(r[8]||''),mt5Login:String(r[9]||''),accountType:String(r[10]||''),amount:Number(r[11]||0),depositDate:formatDateForClient_(r[12]),depositStatus:String(r[14]||''),adminNote:String(r[15]||''),confirmedAt:formatDateForClient_(r[16]),updatedAt:formatDateForClient_(r[17]),telegramStatus:access?'Terverifikasi':'Belum Terhubung',vipStatus:access?String(access.data[6]||'Menunggu'):'Belum terhubung',membershipPlan:plan.plan||'',ibVerificationStatus:plan.ibVerificationStatus||'',planStatus:plan.duplicate?'DUPLICATE':(plan.planStatus||'')};
    // Historical directory is not an approval queue: omit proof links, MT5 login,
    // account details and internal row/application references from its response.
    history.push({memberId:member.memberId,registeredAt:member.registeredAt,nickname:member.nickname,telegram:member.telegram,country:member.country,registrationStatus:member.registrationStatus,amount:member.amount,depositStatus:member.depositStatus,adminNote:member.adminNote,updatedAt:member.updatedAt});
    if(member.depositStatus==='Menunggu verifikasi')deposits.push(member);
  });
  const ibVerificationQueue=[];
  appRows.forEach(function(a){
    const ref=String(a[0]||''),plan=planByRef[ref]||{},status=String(a[7]||'');
    if(plan.plan!=='ACTIVE_IB'||['Deposit Ditolak','Ditolak','Dibatalkan','Pembayaran Ditolak'].includes(status))return;
    const dr=findMpsDepositRow_(depositsSheet,ref),d=dr?depositsSheet.getRange(dr,1,1,MPS_DEPOSITS.headers.length).getValues()[0]:null;
    ibVerificationQueue.push({applicationRef:ref,nickname:String(a[2]||''),telegram:String(a[3]||''),memberId:String(a[8]||''),applicationStatus:status,depositStatus:d?String(d[9]||''):'Belum Deposit',depositAmount:d?Number(d[5]||0):0,depositDate:d?formatDateForClient_(d[6]):'',ibVerificationStatus:plan.ibVerificationStatus||'PENDING',planStatus:plan.planStatus||''});
  });
  registrations.reverse();deposits.reverse();history.reverse();ibVerificationQueue.reverse();
  const regularPayments=apiAdminListRegularPayments(session);
  const regularRenewals=apiAdminListRegularRenewals(session);
  return {ok:true,registrations:registrations,deposits:deposits,ibVerificationQueue:ibVerificationQueue,regularPayments:regularPayments,regularRenewals:regularRenewals,members:deposits,history:history,totalMembers:history.length,totalApplications:appRows.length};
}


function apiAdminGetDepositProof(session,applicationRefOrMemberId) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_proof_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),8,60,'Permintaan bukti deposit terlalu sering. Coba lagi sebentar.');
  const key=clean_(applicationRefOrMemberId,48).toUpperCase();
  let proofUrl='',expectedFileId='';
  if(/^MPS-PAY-[A-F0-9]{20}$/.test(key)){
    const sheet=getMpsRegularPaymentsSheet_(),row=findMpsRegularPaymentByRef_(sheet,key);
    if(!row)throw new Error('Bukti pembayaran Regular tidak ditemukan.');
    const payment=sheet.getRange(row,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
    if(String(payment[7]||'')!=='Menunggu Validasi')throw new Error('Bukti QRIS tidak lagi menunggu verifikasi.');
    expectedFileId=String(payment[5]||'');proofUrl=String(payment[6]||'');
  }else if(/^MPS-REN-[A-F0-9]{20}$/.test(key)){
    const sheet=getMpsRegularRenewalsSheet_(),row=findMpsRegularRenewalByRef_(sheet,key);
    if(!row)throw new Error('Bukti perpanjangan Regular tidak ditemukan.');
    const renewal=sheet.getRange(row,1,1,MPS_REGULAR_RENEWALS.headers.length).getValues()[0];
    if(String(renewal[8]||'')!=='Menunggu Validasi')throw new Error('Bukti perpanjangan tidak lagi menunggu verifikasi.');
    expectedFileId=String(renewal[6]||'');proofUrl=String(renewal[7]||'');
  }else if(/^MPS-APP-[A-F0-9]{20}$/.test(key)){
    const sheet=getMpsDepositsSheet_(),row=findMpsDepositRow_(sheet,key);
    if(!row)throw new Error('Data konfirmasi deposit tidak ditemukan.');
    const dep=sheet.getRange(row,1,1,MPS_DEPOSITS.headers.length).getValues()[0];
    if(String(dep[0]||'').toUpperCase()!==key||!['Menunggu Telegram','Menunggu Validasi Admin'].includes(String(dep[9]||'')))throw new Error('Bukti hanya tersedia untuk pengajuan deposit yang masih menunggu verifikasi.');
    expectedFileId=String(dep[7]||'');proofUrl=String(dep[8]||'');
  }else if(/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(key)){
    const sheet=getMemberSheet_(),row=findMemberById_(sheet,key);
    if(!row)throw new Error('Data member tidak ditemukan.');
    const member=sheet.getRange(row,1,1,MPS.headers.length).getValues()[0];
    if(String(member[MPS_COL.depositStatus-1]||'')!=='Menunggu verifikasi')throw new Error('Bukti hanya tersedia untuk deposit legacy yang masih menunggu verifikasi.');
    proofUrl=String(member[MPS_COL.proofUrl-1]||'');
  }else throw new Error('Application Ref atau ID Member tidak valid.');
  const proof=validateProofFileForApproval_(proofUrl);
  if(expectedFileId&&proof.fileId!==expectedFileId)throw new Error('ID file bukti tidak cocok dengan catatan deposit.');
  const file=DriveApp.getFileById(proof.fileId),bytes=file.getBlob().getBytes();
  return {ok:true,name:clean_(file.getName(),120),mimeType:String(file.getMimeType()),base64:Utilities.base64Encode(bytes)};
}

function apiAdminTelegramSetup(session) {
  requireSuperAdmin_(session);
  try {
    const result = setupTelegram_();
    return { ok: true, message: result.message || 'Telegram berhasil terhubung.' };
  } catch (err) {
    const detail = String(err && err.message || err || '');
    let message = safeErrorMessage_(err);
    if (/MPS_TELEGRAM_BOT_TOKEN|Token bot/i.test(detail)) {
      message = 'Token bot belum tersimpan dengan benar. Periksa Script Properties; jangan bagikan token kepada siapa pun.';
    } else if (/webhook|Conflict/i.test(detail)) {
      message = 'Webhook Telegram belum dapat diaktifkan. Periksa URL Web App dan konfigurasi Telegram.';
    } else if (/Buka bot MPS|Chat ID/i.test(detail)) {
      message = 'Chat ID belum ditemukan. Buka bot MPS, kirim /start, lalu coba hubungkan kembali.';
    }
    return { ok: false, message: message };
  }
}

/** Tampilkan kandidat grup Telegram; kandidat belum dipercaya sebelum dikonfirmasi admin. */
function apiAdminGetTelegramCandidate(session) {
  requireSuperAdmin_(session);
  const props = PropertiesService.getScriptProperties();
  return {
    ok: true,
    candidateId: String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_ID') || ''),
    candidateTitle: String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_TITLE') || ''),
    configuredVipChatId: String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID') || '')
  };
}

/** Hanya admin yang dapat mengaktifkan kandidat; ID harus sama dengan kandidat webhook terbaru. */
function apiAdminConfirmVipChat(session, candidateId) {
  requireSuperAdmin_(session);
  const id = String(candidateId || '').trim();
  if (!/^-?\d+$/.test(id)) throw new Error('ID grup kandidat tidak valid.');
  const props = PropertiesService.getScriptProperties();
  const candidate = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_ID') || '');
  const title = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_TITLE') || '').trim().toLowerCase();
  if (!candidate || candidate !== id || title !== 'mps vip community') throw new Error('Kandidat grup berubah atau tidak cocok. Kirim ulang /start dari grup resmi.');
  const token = props.getProperty('MPS_TELEGRAM_BOT_TOKEN');
  if (!token || token.indexOf(':') < 1) throw new Error('Token bot belum dikonfigurasi.');
  const base = 'https://api.telegram.org/bot' + token + '/';
  const chatResp = UrlFetchApp.fetch(base + 'getChat', { method: 'post', payload: { chat_id: id }, muteHttpExceptions: true });
  const chatData = parseTelegramResponse_(chatResp);
  if (!chatData.ok || !chatData.result || !['group','supergroup'].includes(String(chatData.result.type || '')) || String(chatData.result.title || '').trim().toLowerCase() !== 'mps vip community') {
    throw new Error('Telegram tidak mengonfirmasi bahwa kandidat ini adalah grup MPS VIP Community.');
  }
  const meResp = UrlFetchApp.fetch(base + 'getMe', { muteHttpExceptions: true });
  const meData = parseTelegramResponse_(meResp);
  if (!meData.ok || !meData.result || !meData.result.id) throw new Error('Identitas bot tidak dapat diverifikasi.');
  const memberResp = UrlFetchApp.fetch(base + 'getChatMember', { method: 'post', payload: { chat_id: id, user_id: String(meData.result.id) }, muteHttpExceptions: true });
  const memberData = parseTelegramResponse_(memberResp);
  const botStatus = memberData.ok && memberData.result ? String(memberData.result.status || '') : '';
  if (botStatus === 'administrator' && memberData.result.can_invite_users !== true) throw new Error('Bot belum memiliki izin Invite Users di grup VIP.');
  if (botStatus === 'administrator' && memberData.result.can_restrict_members !== true) throw new Error('Bot belum memiliki izin Restrict Members untuk memverifikasi join request VIP.');
  if (botStatus !== 'administrator' && botStatus !== 'creator') throw new Error('Bot harus menjadi admin atau pemilik grup VIP.');
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const latestCandidate = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_ID') || '');
    const latestTitle = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_TITLE') || '').trim().toLowerCase();
    if (latestCandidate !== id || latestTitle !== 'mps vip community') throw new Error('Kandidat grup berubah saat konfirmasi. Periksa ulang dari panel admin.');
    props.setProperty('MPS_TELEGRAM_VIP_CHAT_ID', id);
    props.deleteProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_ID');
    props.deleteProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_TITLE');
  } finally { lock.releaseLock(); }
  recordMpsAudit_(adminRole_(session),adminActorRef_(session),'VIP_GROUP_CONFIGURED',id,'SUCCESS','Grup VIP dikonfirmasi dan izin bot diperiksa.');
  return { ok: true, message: 'ID grup VIP dikonfirmasi dan diaktifkan.' };
}

/** Kirim ulang notifikasi pendaftaran yang sebelumnya gagal, tanpa membuat baris member baru. */
function apiAdminResendRegistrationNotice(session, memberId) {
  requireAdmin_(session);
  const memberKey = clean_(memberId, 40).toUpperCase();
  if (!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberKey)) throw new Error('ID Member tidak valid.');
  consumeRateLimit_('mps_reg_notice_' + sha256_(memberKey).slice(0, 24), 3, MPS.adminWindowSeconds, 'Notifikasi untuk member ini terlalu sering dikirim. Coba lagi 15 menit.');

  // Snapshot and durable task reservation are serialized so a concurrent admin
  // action cannot change the member record between validation and enqueue.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getMemberSheet_();
    const row = findMemberById_(sheet, memberKey);
    if (!row) throw new Error('Data member tidak ditemukan.');
    const r = sheet.getRange(row, 1, 1, MPS.headers.length).getValues()[0];
    if (String(r[MPS_COL.depositStatus - 1] || '') !== 'Menunggu verifikasi' && String(r[MPS_COL.depositStatus - 1] || '') !== 'Disetujui') {
      throw new Error('Arsip Telegram hanya dikirim setelah konfirmasi deposit diterima.');
    }
    const message = '💳 ARSIP KONFIRMASI DEPOSIT MPS\nNama: ' + r[MPS_COL.nickname - 1] +
      '\nTelegram: ' + r[MPS_COL.telegram - 1] + '\nNegara: ' + r[MPS_COL.country - 1] +
      '\nTujuan: ' + r[MPS_COL.goal - 1] + '\nID Member: ' + memberKey +
      '\nStatus: ' + r[MPS_COL.registrationStatus - 1];
    // Five-minute idempotency window: transport retries/repeated taps reuse one
    // durable task; a later deliberate resend can create a new task.
    const windowKey = Math.floor(Date.now() / (5 * 60 * 1000));
    const digest = sha256_('mps-admin-registration-archive-v1|' + memberKey + '|' + windowKey).slice(0, 40);
    const taskKey = 'admin-registration-archive:' + digest;
    const queued = enqueueMpsVipFollowup_({
      taskKey: taskKey,
      intentKey: taskKey,
      action: 'ADMIN_ALERT',
      alertText: message
    }, true);
    if (!queued || queued.ok !== true) throw new Error('ADMIN_REGISTRATION_ARCHIVE_QUEUE_FAILED');
    return {
      ok: true,
      queued: true,
      duplicate: queued.duplicate === true,
      taskKey: taskKey,
      message: queued.duplicate
        ? 'Permintaan arsip untuk periode ini sudah tercatat. Tidak dibuat pengiriman kedua.'
        : 'Arsip konfirmasi deposit masuk antrean Telegram admin dan akan diproses worker.'
    };
  } finally {
    lock.releaseLock();
  }
}
function validateProofFileForApproval_(proofUrl) {
  const url=String(proofUrl||'').trim(),match=url.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([A-Za-z0-9_-]{15,})/i);
  if(!match)throw new Error('Bukti deposit tidak memiliki tautan Google Drive yang valid. Admin tidak dapat menyetujui deposit tanpa bukti.');
  const proofFolderId=String(PropertiesService.getScriptProperties().getProperty('MPS_PROOF_FOLDER_ID')||''),learningFolderId=String(PropertiesService.getScriptProperties().getProperty('MPS_LEARNING_FOLDER_ID')||'');
  if(!proofFolderId||proofFolderId===learningFolderId)throw new Error('Folder bukti deposit belum dikonfigurasi terpisah dari folder Learning.');
  const folder=DriveApp.getFolderById(proofFolderId);assertMpsDriveFolderTreePrivate_(folder,'bukti deposit');
  const file=DriveApp.getFileById(match[1]);if(file.isTrashed()||file.getSize()>MPS.maxProofBytes||!/^image\/(jpeg|png|webp)$/.test(String(file.getMimeType()||'')))throw new Error('File bukti deposit tidak tersedia, terlalu besar, atau formatnya tidak sesuai.');
  if(String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('File bukti deposit tidak PRIVATE. Admin harus mengamankan file sebelum menyetujui member.');
  const proofBytes=file.getBlob().getBytes();
  if(!proofBytes||!proofBytes.length||proofBytes.length>MPS.maxProofBytes||!isValidImageSignature_(proofBytes,String(file.getMimeType()||'')))throw new Error('Isi file bukti deposit tidak sesuai dengan format gambar yang dinyatakan. Admin tidak dapat menyetujui file yang tidak valid.');
  let inFolder=false,parents=file.getParents();while(parents.hasNext())if(parents.next().getId()===proofFolderId)inFolder=true;
  if(!inFolder)throw new Error('File bukti tidak berada di folder bukti deposit yang dikonfigurasi.');
  return {fileId:file.getId(),name:file.getName(),size:file.getSize()};
}

function adminVerifyLegacy_(session, memberId, decision, adminNote) {
  requireAdmin_(session);
  const action=String(decision||'').toLowerCase();
  if(action!=='approve'&&action!=='reject')throw new Error('Keputusan verifikasi tidak valid.');
  const memberKey=clean_(memberId,40).toUpperCase(),note=clean_(adminNote,500);
  let memberChatId='',pin='',telegramMessage='',result;
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let sheet=null,row=0,current=null,appSheet=null,appRow=0,appCurrent=null,accessSheet=null,accessRow=0,accessCurrent=null,accessWritten=false,dbWritten=false,appWritten=false;
  try{
    sheet=getMemberSheet_();row=findMemberById_(sheet,memberKey);
    if(!row)throw new Error('Data member tidak ditemukan.');
    current=sheet.getRange(row,1,1,MPS.headers.length).getValues()[0];
    if(String(current[MPS_COL.depositStatus-1]||'')!=='Menunggu verifikasi')throw new Error('Deposit ini sudah diproses atau tidak lagi menunggu verifikasi.');
    if(action==='approve')validateProofFileForApproval_(current[MPS_COL.proofUrl-1]);
    accessSheet=getTelegramAccessSheet_();accessRow=findTelegramAccessByMemberId_(accessSheet,memberKey);
    if(accessRow){accessCurrent=accessSheet.getRange(accessRow,1,1,11).getValues()[0];memberChatId=String(accessCurrent[2]||'');}
    if(action==='approve'){
      if(!accessRow)throw new Error('Member belum menghubungkan Telegram. Verifikasi Telegram wajib sebelum persetujuan.');
      const av=accessCurrent;
      memberChatId=String(av[2]||'');const memberTelegramId=String(av[1]||'');
      if(!memberChatId||!memberTelegramId||memberChatId!==memberTelegramId)throw new Error('Data Telegram member belum lengkap atau tidak cocok.');
    }
    appSheet=getMpsApplicationsSheet_();appRow=findMpsApplicationRowByMember_(appSheet,memberKey);
    if(!appRow)throw new Error('Application Ref terkait member tidak ditemukan.');
    if(action==='approve'&&String(appSheet.getRange(appRow,11).getDisplayValue()||'')!=='Terverifikasi')throw new Error('Verifikasi Telegram belum tercatat pada aplikasi ini.');
    appCurrent=appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    const amount=Number(current[MPS_COL.amount-1]||0);
    if(action==='approve'&&(!Number.isSafeInteger(amount)||amount<MPS.minDeposit))throw new Error('Deposit tidak memenuhi minimum Rp500.000.');
    enqueueMpsAdminDecisionIntent_(memberKey,memberKey,action,memberChatId);
    const now=new Date(),block=current.slice(MPS_COL.registrationStatus-1,MPS_COL.updatedAt);
    block[0]=action==='approve'?'Menunggu Aktivasi':'Ditolak';block[7]=action==='approve'?'Disetujui':'Ditolak';block[8]=sheetText_(note);block[9]=now;block[10]=now;
    dbWritten=true;sheet.getRange(row,MPS_COL.registrationStatus,1,block.length).setValues([block]);
    const appBlock=appCurrent.slice(7,15);
    appBlock[0]=action==='approve'?'Menunggu Aktivasi':'Deposit Ditolak';appBlock[6]=sheetText_(note);appBlock[7]=now;
    appWritten=true;appSheet.getRange(appRow,8,1,8).setValues([appBlock]);
    if(action==='reject'&&accessRow){accessWritten=true;accessSheet.getRange(accessRow,7).setValue('Akses Ditolak');}
    if(action==='approve'){
      pin=generatePin_();
      CacheService.getScriptCache().put('mps_pin_pending_'+sha256_(memberKey).slice(0,24),JSON.stringify({pin:pin,createdAt:Date.now()}),600);
      telegramMessage='✅ DEPOSIT MEMBER MPS DISETUJUI\nID: '+memberKey+'\nNama: '+current[MPS_COL.nickname-1]+'\nPersetujuan admin tersimpan. Status aktivasi bergantung pada konfirmasi pengiriman PIN.';
      result={ok:true,status:'Member berhasil diverifikasi. PIN dan undangan VIP sedang dikirim langsung ke Telegram member.',memberId:memberKey};
    }else{
      telegramMessage='❌ DEPOSIT MEMBER MPS DITOLAK\nID: '+memberKey+'\nNama: '+current[MPS_COL.nickname-1]+(note?'\nCatatan: '+note:'');
      result={ok:true,status:'Deposit ditolak.'};
    }
    try{formatMemberRow_(sheet,row);}catch(e){console.error('Format row verification: '+safeErrorMessage_(e));}
  }catch(err){
    const rollbackErrors=[];
    if(accessWritten&&accessCurrent)try{accessSheet.getRange(accessRow,1,1,11).setValues([accessCurrent]);}catch(e){rollbackErrors.push('akses Telegram: '+safeErrorMessage_(e));}
    if(appWritten&&appCurrent)try{appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).setValues([appCurrent]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
    if(dbWritten&&current)try{sheet.getRange(row,1,1,MPS.headers.length).setValues([current]);}catch(e){rollbackErrors.push('member: '+safeErrorMessage_(e));}
    if(rollbackErrors.length)throw new Error('Verifikasi member gagal: '+safeErrorMessage_(err)+'. Rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
    throw err;
  }finally{lock.releaseLock();}
  // Cache invalidation is best-effort after the legacy approval transaction commits.
  try { CacheService.getScriptCache().remove('mps_public_dashboard_v480'); }
  catch(cacheErr) { console.warn('MPS post-commit legacy verification cache invalidation failed.'); }
  let auditResult='SUCCESS';
  let auditDetails=action==='approve'?'Persetujuan deposit tersimpan; akun masih Menunggu Aktivasi sampai pengiriman PIN terkonfirmasi.':'Penolakan deposit berhasil disimpan.';
  if(action==='approve'&&result&&result.ok){
    // Reuse the same durable PIN-delivery quarantine as the Application Ref path.
    // Never send a PIN before its verifier is stored and login is fail-closed.
    let issuance={ok:false,delivered:false,activationCompleted:false,message:'Penerbitan PIN belum dapat dijalankan.'};
    try{issuance=apiAdminIssuePin(session,memberKey);}
    catch(issueErr){issuance={ok:false,delivered:false,activationCompleted:false,message:'Persetujuan tersimpan, tetapi penerbitan PIN belum berhasil dijalankan: '+safeErrorMessage_(issueErr)};}
    result.pinDelivered=!!issuance.delivered;
    result.pinIssuanceOk=!!issuance.ok;
    result.vipInviteSent=!!issuance.inviteSent;
    result.vipInviteQueued=!!issuance.inviteQueued;
    if(issuance.ok&&issuance.activationCompleted){
      result.status='Member aktif. PIN berhasil dikirim dan dikonfirmasi.';
      auditDetails='Persetujuan deposit tersimpan; PIN berhasil dikirim dan status member aktif; undangan VIP '+(issuance.inviteQueued?'masuk antrean dan menunggu konfirmasi Telegram.':issuance.inviteSent?'berhasil dikirim.':'belum berhasil atau belum dapat dipastikan.');
      if(issuance.inviteQueued||!issuance.inviteSent){auditResult='PARTIAL';}
    }else{
      result.status='Persetujuan tersimpan; status member tetap Menunggu Aktivasi sampai pengiriman PIN dan aktivasi terkonfirmasi.';
      result.pinWarning=issuance.message||'Pengiriman atau aktivasi PIN belum dapat dikonfirmasi. Hubungi Super Admin.';
      result.vipInviteSent=false;
      auditResult='PARTIAL';
      auditDetails='Persetujuan deposit tersimpan, tetapi pengiriman PIN atau aktivasi belum dapat dikonfirmasi. Verifier PIN baru tetap dikarantina bila hasil Telegram ambigu; PIN lama tidak dipulihkan. Undangan VIP ditahan sampai aktivasi terkonfirmasi.';
    }
  }
  try{runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Legacy admin decision intent drain deferred: '+safeErrorMessage_(queueErr));}
  if(!recordMpsAudit_(adminRole_(session),adminActorRef_(session),action==='approve'?'MEMBER_APPROVED':'MEMBER_REJECTED',memberKey,auditResult,auditDetails))result.auditWarning='Perubahan tersimpan, tetapi audit log gagal ditulis. Super Admin perlu memeriksa MPS Audit Logs.';
  return result;
}



function apiAdminVerify(session, applicationRefOrMemberId, decision, adminNote) {
  requireAdmin_(session);
  const key=clean_(applicationRefOrMemberId,48).toUpperCase(),action=String(decision||'').toLowerCase(),note=clean_(adminNote,500);
  if(!['approve','reject'].includes(action))throw new Error('Keputusan verifikasi tidak valid.');
  if(/^MPS-APP-[A-F0-9]{20}$/.test(key))return adminVerifyApplication_(session,key,action,note);
  return adminVerifyLegacy_(session,key,action,note);
}
function adminVerifyApplication_(session,applicationRef,action,note) {
  action=String(action||'').toLowerCase();
  if(!['approve','reject'].includes(action))throw new Error('ADMIN_DECISION_ACTION_INVALID');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  let memberId='',chatId='',nickname='',telegramMessage='',createdRow=0,memberAppendStarted=false,businessMutationStarted=false,decisionIntentAttempted=false,depositRow=0,appRow=0,db=null,apps=null,ds=null,appSnapshot=null,depositSnapshot=null,access=null,accessRow=0,accessSnapshot=null,rejectedLinks=null,rejectedLinkSnapshots=[],rejectedAccess=null,rejectedAccessRow=0,rejectedAccessSnapshot=null;
  try{
    apps=getMpsApplicationsSheet_();appRow=findMpsApplicationRow_(apps,applicationRef);if(!appRow)throw new Error('Application Ref tidak ditemukan.');
    const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];appSnapshot=app.slice();if(!['Deposit Dikirim','Menunggu Validasi Admin'].includes(String(app[7]||'')))throw new Error('Status aplikasi tidak mengizinkan approval deposit.');
    ds=getMpsDepositsSheet_();depositRow=findMpsDepositRow_(ds,applicationRef);if(!depositRow)throw new Error('Data konfirmasi deposit tidak ditemukan.');
    const dep=ds.getRange(depositRow,1,1,MPS_DEPOSITS.headers.length).getValues()[0];depositSnapshot=dep.slice();
    if(!['Menunggu Telegram','Menunggu Validasi Admin'].includes(String(dep[9]||'')))throw new Error('Pengajuan deposit sudah diproses atau tidak lagi menunggu verifikasi.');
    if(action==='approve'){
      if(String(app[10]||'')!=='Terverifikasi')throw new Error('Telegram pendaftar belum terverifikasi.');
      if(!dep[10]||!dep[11]||String(dep[10])!==String(dep[11])||String(app[11]||'')!==String(dep[10])||String(app[12]||'')!==String(dep[11]))throw new Error('Identitas Telegram belum cocok dengan catatan aplikasi dan chat pribadi bot.');
      const proofCheck=validateProofFileForApproval_(dep[8]);if(!dep[7]||String(proofCheck.fileId)!==String(dep[7]))throw new Error('File bukti deposit tidak cocok dengan ID file yang tersimpan pada pengajuan.');
      const amount=Number(dep[5]||0);if(!Number.isSafeInteger(amount)||amount<MPS.minDeposit)throw new Error('Deposit tidak memenuhi minimum Rp500.000.');
      db=getMemberSheet_();ensureUniqueMt5_(db,String(dep[3]||''),0);
      memberId=String(app[8]||'').trim().toUpperCase()||ensurePendingMemberId_(apps,appRow);
      if(!/^MPS-[A-F0-9]{10}$/.test(memberId)||findMemberById_(db,memberId))throw new Error('ID Member sementara tidak valid atau sudah terpakai. Perlu rekonsiliasi Admin.');
      decisionIntentAttempted=true;enqueueMpsAdminDecisionIntent_(applicationRef,memberId,action,String(dep[11]||''));
      access=getTelegramAccessSheet_();accessRow=findTelegramAccessByMemberId_(access,applicationRef);if(!accessRow)throw new Error('Relasi Telegram pendaftar tidak ditemukan.');accessSnapshot=access.getRange(accessRow,1,1,11).getValues()[0];
      const now=new Date(),row=new Array(MPS.headers.length).fill('');
      row[0]=memberId;row[1]=app[1];row[2]=sheetText_(app[2]);row[3]=sheetText_(app[3]||'');row[4]=sheetText_(app[4]);row[5]=sheetText_(app[5]);row[6]=sheetText_(app[6]);row[7]='Menunggu Aktivasi';
      row[8]=sheetText_(dep[2]);row[9]=sheetText_(dep[3]);row[10]=sheetText_(dep[4]);row[11]=Number(dep[5]);row[12]=dep[6];row[13]=dep[8];row[14]='Disetujui';row[15]=sheetText_(note);row[16]=now;row[17]=now;
      row[18]=String(dep[11]);row[20]=now;row[24]=applicationRef;row[29]='Menunggu Aktivasi';
      businessMutationStarted=true;memberAppendStarted=true;db.appendRow(row);createdRow=db.getLastRow();
      access.getRange(accessRow,1).setValue(memberId);
      apps.getRange(appRow,8).setValue('Menunggu Aktivasi');apps.getRange(appRow,9).setValue(memberId);apps.getRange(appRow,14).setValue(sheetText_(note));apps.getRange(appRow,15).setValue(now);
      ds.getRange(depositRow,10).setValue('Menunggu Aktivasi');ds.getRange(depositRow,13).setValue(sheetText_(note));ds.getRange(depositRow,14).setValue(now);
      nickname=String(app[2]||'');chatId=String(dep[11]||'');
    }else{
      decisionIntentAttempted=true;enqueueMpsAdminDecisionIntent_(applicationRef,'',action,String(dep[11]||''));
      const now=new Date();businessMutationStarted=true;apps.getRange(appRow,8).setValue('Deposit Ditolak');apps.getRange(appRow,14).setValue(sheetText_(note));apps.getRange(appRow,15).setValue(now);
      ds.getRange(depositRow,10).setValue('Ditolak');ds.getRange(depositRow,13).setValue(sheetText_(note));ds.getRange(depositRow,14).setValue(now);
      rejectedLinks=getMpsMemberLinksSheet_();if(rejectedLinks.getLastRow()>1){const vals=rejectedLinks.getRange(2,1,rejectedLinks.getLastRow()-1,MPS_MEMBER_LINKS.headers.length).getValues();vals.forEach((v,i)=>{if(String(v[5]||'')===applicationRef&&String(v[3])==='Menunggu'){const row=i+2;rejectedLinkSnapshots.push({row:row,values:v.slice()});rejectedLinks.getRange(row,4).setValue('Ditolak');}});}
      nickname=String(app[2]||'');chatId=String(dep[11]||'');rejectedAccess=getTelegramAccessSheet_();rejectedAccessRow=findTelegramAccessByMemberId_(rejectedAccess,applicationRef);if(rejectedAccessRow){rejectedAccessSnapshot=rejectedAccess.getRange(rejectedAccessRow,1,1,11).getValues()[0];rejectedAccess.getRange(rejectedAccessRow,7).setValue('Akses Ditolak');}
    }
  }catch(err){
    const rollbackErrors=[];
    // Do not write snapshots back when validation/intent preparation failed before
    // the first business mutation. Compensation is needed only after a write began.
    if(businessMutationStarted){
      // appendRow/getLastRow can fail after the server has accepted the row write.
      // Re-discover the just-issued ID under the same ScriptLock before compensation.
      if(memberAppendStarted&&!createdRow&&db&&memberId)try{createdRow=findMemberById_(db,memberId);}catch(e){rollbackErrors.push('pemeriksaan baris member setelah append ambigu: '+safeErrorMessage_(e));}
      if(createdRow&&db)try{db.deleteRow(createdRow);}catch(e){rollbackErrors.push('baris member: '+safeErrorMessage_(e));}
      if(accessRow&&accessSnapshot&&access)try{access.getRange(accessRow,1,1,11).setValues([accessSnapshot]);}catch(e){rollbackErrors.push('relasi Telegram approval: '+safeErrorMessage_(e));}
      if(rejectedAccessRow&&rejectedAccessSnapshot&&rejectedAccess)try{rejectedAccess.getRange(rejectedAccessRow,1,1,11).setValues([rejectedAccessSnapshot]);}catch(e){rollbackErrors.push('akses Telegram penolakan: '+safeErrorMessage_(e));}
      for(let i=rejectedLinkSnapshots.length-1;i>=0;i--){const snap=rejectedLinkSnapshots[i];try{rejectedLinks.getRange(snap.row,1,1,snap.values.length).setValues([snap.values]);}catch(e){rollbackErrors.push('tautan member baris '+snap.row+': '+safeErrorMessage_(e));}}
      if(appRow&&appSnapshot&&apps)try{apps.getRange(appRow,1,1,appSnapshot.length).setValues([appSnapshot]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
      if(depositRow&&depositSnapshot&&ds)try{ds.getRange(depositRow,1,1,depositSnapshot.length).setValues([depositSnapshot]);}catch(e){rollbackErrors.push('deposit: '+safeErrorMessage_(e));}
    }
    // The decision intent is the first durable write in this transaction. A deterministic
    // preflight rejection from enqueue means no queue row was written and no business
    // mutation has started; do not turn a missing/misconfigured queue into a false
    // incomplete-rollback alert. Unknown/ambiguous enqueue failures must still be
    // reconciled because append+flush may have persisted the row before the error.
    const intentPreflightFailure=[
      'MPS_SPREADSHEET_ID_REQUIRED_FOR_DECISION_INTENT',
      'VIP_FOLLOWUP_QUEUE_NOT_PROVISIONED',
      'VIP_FOLLOWUP_QUEUE_SCHEMA_MISMATCH'
    ].includes(safeErrorMessage_(err));
    if(decisionIntentAttempted&&!intentPreflightFailure) {
      try { settleMpsAdminDecisionIntentAfterRollback_(applicationRef,memberId,action,rollbackErrors.length>0); }
      catch(intentErr) { rollbackErrors.push('decision intent: '+safeErrorMessage_(intentErr)); }
    }
    if(rollbackErrors.length){
      // Persist a non-sensitive operator alert before releasing the transaction lock.
      // The original decision intent remains a separate journal entry; this alert
      // explicitly flags that compensation was incomplete and manual reconciliation is required.
      let reconciliationAlert='QUEUED';
      try {
        const alertKey='admin-rollback-reconcile:'+sha256_('mps-admin-rollback-reconcile-v1|'+String(applicationRef||'')+'|'+String(action||'')+'|'+Utilities.getUuid()).slice(0,40);
        const queued=enqueueMpsVipFollowup_({
          taskKey:alertKey,
          intentKey:'admin-rollback-reconcile:'+sha256_('mps-admin-rollback-reconcile-v1|'+String(applicationRef||'')+'|'+String(action||'')).slice(0,40),
          action:'ADMIN_ALERT',
          alertText:'PERLU REKONSILIASI MANUAL MPS. Transaksi verifikasi Admin mengalami rollback tidak lengkap. Application Ref: '+String(applicationRef||'TIDAK TERSEDIA')+'. Keputusan: '+String(action||'TIDAK TERSEDIA')+'. Jangan proses ulang sebelum Super Admin memeriksa Database Member, Applications, Deposits, Telegram Access, dan Member Links.'
        },true);
        if(!queued||!queued.ok)reconciliationAlert='FAILED';
      } catch(alertErr) { reconciliationAlert='FAILED'; }
      const alertStatus=reconciliationAlert==='QUEUED'?'Peringatan rekonsiliasi tersimpan di antrean Admin.':'Peringatan antrean gagal disimpan; perlu eskalasi manual segera.';
      throw new Error('Transaksi verifikasi gagal: '+safeErrorMessage_(err)+'. Rollback tidak lengkap ('+rollbackErrors.join('; ')+'). '+alertStatus+' Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
    }
    throw err;
  }finally{lock.releaseLock();}
  // Best-effort cache invalidation happens after the business transaction commits.
  try { CacheService.getScriptCache().remove('mps_public_dashboard_v480'); }
  catch(cacheErr) { console.warn('MPS post-commit admin verification cache invalidation failed.'); }
  let result;
  if(action==='approve'){
    try{result=apiAdminIssuePin(session,memberId);}catch(pinErr){result={ok:false,delivered:false,message:'Persetujuan dan penerbitan Member ID tersimpan, tetapi proses pengiriman PIN belum berhasil dijalankan: '+safeErrorMessage_(pinErr)};}
    if(result.ok){result.status='Pendaftaran disetujui. ID Member '+memberId+' diaktifkan; PIN terkirim dan akun aktif.';if(result.inviteQueued)result.vipInviteStatus='Undangan VIP masuk antrean; pengiriman menunggu konfirmasi Telegram.';else if(result.inviteSent===false)result.vipInviteWarning=result.message||'PIN terkirim, tetapi undangan VIP belum berhasil dikirim.';}
    else {result.status='Persetujuan admin tersimpan. ID Member '+memberId+' telah disahkan; aktivasi masih tertunda. Gunakan Kirim Ulang PIN setelah memeriksa Telegram.';result.pinWarning=result.message||'Pengiriman PIN belum terkonfirmasi.';}
    result.memberId=memberId;
    telegramMessage='✅ PENGAJUAN MPS DISETUJUI\nApplication Ref: '+applicationRef+'\nMember ID: '+memberId+'\nNama: '+nickname+'\nStatus aktivasi: '+(result.ok?'Berhasil':'Menunggu Aktivasi');
  }else{
    result={ok:true,status:'Pengajuan deposit ditolak. Member ID tidak diterbitkan.',applicationRef:applicationRef};
    telegramMessage='❌ PENGAJUAN DEPOSIT MPS DITOLAK\nApplication Ref: '+applicationRef+'\nNama: '+nickname+(note?'\nCatatan: '+note:'');
  }
  try{runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Admin decision intent drain deferred: '+safeErrorMessage_(queueErr));}
  const auditStatus=action==='reject'?'SUCCESS':(result.ok&&result.inviteSent!==false&&!result.inviteQueued?'SUCCESS':'PARTIAL');
  const auditDetails=action==='approve'?'ID Member '+memberId+' diterbitkan setelah approval; aktivasi PIN '+(result.ok?'selesai':'tertunda')+'; undangan VIP '+(result.inviteQueued?'masuk antrean dan menunggu konfirmasi':result.inviteSent?'berhasil dikirim':'belum berhasil atau belum dikonfirmasi')+'.':'Pengajuan ditolak tanpa menerbitkan Member ID.';
  if(!recordMpsAudit_(adminRole_(session),adminActorRef_(session),action==='approve'?'APPLICATION_APPROVED':'APPLICATION_REJECTED',applicationRef,auditStatus,auditDetails))result.auditWarning='Perubahan tersimpan, tetapi audit log gagal ditulis. Super Admin perlu memeriksa MPS Audit Logs.';
  return result;
}

/**
 * Read-only preflight for restoring entitlement to an EXISTING Telegram VIP.
 * Requires a single verified VIP Access row and confirmed current group membership.
 * Never creates/reissues an invite and never writes VIP Access or Database Member.
 */
function assertMpsExistingVipTelegramMember_(memberId, memberRecord) {
  const props=PropertiesService.getScriptProperties();
  const token=props.getProperty('MPS_TELEGRAM_BOT_TOKEN')||'';
  const group=props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'';
  if(!token||!group)throw new Error('Bot atau grup VIP belum dikonfigurasi; tidak ada perubahan entitlement.');
  const access=getTelegramAccessSheet_(),row=findTelegramAccessByMemberId_(access,memberId);
  if(!row)throw new Error('Baris VIP Access akun lama tidak ditemukan; pemulihan dibatalkan.');
  const accessRows=access.getLastRow()>1?access.getRange(2,1,access.getLastRow()-1,7).getDisplayValues():[];
  if(!isVerifiedVipDatabaseState_(memberRecord,memberId,accessRows))
    throw new Error('Status VIP pada Database Member dan VIP Access tidak cocok atau belum aktif. Pemulihan dibatalkan.');
  const telegramUserId=String(memberRecord[28]||'').trim();
  let response;
  try{
    const http=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/getChatMember',{
      method:'post',payload:{chat_id:group,user_id:telegramUserId},muteHttpExceptions:true
    });
    response=parseTelegramResponse_(http);
  }catch(err){throw new Error('Keanggotaan grup Telegram tidak dapat diverifikasi. Tidak ada perubahan entitlement.');}
  const status=response&&response.ok&&response.result?String(response.result.status||''):'';
  if(!response||!response.ok||!response.result||!isTelegramVipStatusActive_(status,response.result.is_member===true))
    throw new Error('Akun belum terbukti menjadi anggota grup VIP Telegram. Pemulihan entitlement dibatalkan tanpa membuat undangan baru.');
  return {verified:true,telegramUserId:telegramUserId,status:status};
}

function apiAdminSetVipEntitlement(session, memberId, decision, expiresAtText, reason) {
  const admin=requireSuperAdmin_(session),memberKey=clean_(memberId,40).toUpperCase(),requestedAction=String(decision||'').trim().toUpperCase(),existingMemberGrant=requestedAction==='GRANT_EXISTING',action=existingMemberGrant?'GRANT':requestedAction,note=clean_(reason,400);
  if(!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberKey))throw new Error('ID Member tidak valid.');
  if(!['GRANT','REVOKE'].includes(action))throw new Error('Keputusan hak VIP tidak valid.');
  if(!note)throw new Error('Alasan pemberian atau pencabutan hak VIP wajib dicatat.');
  let expiry=null;
  if(String(expiresAtText||'').trim()){
    const value=String(expiresAtText).trim();
    if(!validDate_(value))throw new Error('Tanggal berakhir VIP harus menggunakan format YYYY-MM-DD.');
    expiry=Utilities.parseDate(value,'Asia/Jakarta','yyyy-MM-dd');
    expiry.setHours(23,59,59,999);
    if(expiry.getTime()<=Date.now())throw new Error('Tanggal berakhir VIP harus berada di masa depan.');
  }
  const db=getMemberSheet_(),memberRow=findUniqueMpsTransitionRow_(db,MPS_COL.id,memberKey);
  if(!memberRow)throw new Error('Member tidak ditemukan.');
  const member=db.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
  if(String(member[MPS_COL.registrationStatus-1])!=='Berhasil'||!memberHasActiveEntitlement_(member))throw new Error('Hak VIP hanya dapat diberikan kepada member MPS yang keanggotaannya aktif dan tervalidasi.');
  if(existingMemberGrant)assertMpsExistingVipTelegramMember_(memberKey,member);
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  let row=0,before=null,now=new Date();
  try{
    const sh=getMpsVipEntitlementsSheet_();
    row=findUniqueMpsTransitionRow_(sh,1,memberKey);
    if(action==='REVOKE'&&!row)throw new Error('Hak VIP aktif tidak ditemukan untuk dicabut.');
    if(row)before=sh.getRange(row,1,1,MPS_VIP_ENTITLEMENTS.headers.length).getValues()[0];
    const next=action==='GRANT'
      ?[memberKey,'Aktif',now,admin.actorId||admin.role,expiry||'', '',sheetText_(note),now]
      :before.slice();
    if(action==='REVOKE'){next[1]='Dicabut';next[5]=now;next[6]=sheetText_(note);next[7]=now;}
    try{
      if(row)sh.getRange(row,1,1,MPS_VIP_ENTITLEMENTS.headers.length).setValues([next]);
      else sh.appendRow(next);
      SpreadsheetApp.flush();
    }catch(writeErr){
      try{if(row&&before)sh.getRange(row,1,1,before.length).setValues([before]);else{const created=findUniqueMpsTransitionRow_(sh,1,memberKey);if(created)sh.deleteRow(created);}}
      catch(rollbackErr){throw new Error('Perubahan hak VIP gagal dan rollback tidak lengkap. Hentikan percobaan ulang dan rekonsiliasi sheet MPS VIP Entitlements.');}
      throw writeErr;
    }
  }finally{lock.releaseLock();}
  removeMpsCacheBestEffort_('mps_vipportal_member_'+sha256_(memberKey).slice(0,40),'VIP entitlement changed');
  removeMpsCacheBestEffort_('mps_public_center_v481','VIP entitlement changed');
  if(action==='REVOKE')hideMpsVipTickerEventsForMember_(memberKey);
  let followup={ok:true},expiryAutomationWarning='';
  if(action==='GRANT'){
    if(expiry){try{ensureMpsVipEntitlementExpiryAutomation_();}catch(e){expiryAutomationWarning='Jadwal pencabutan otomatis untuk tanggal kedaluwarsa gagal dipasang; akses API tetap akan ditolak saat masa berlaku habis. Super Admin perlu memeriksa trigger.';}}
    if(existingMemberGrant){followup={ok:true,alreadyJoined:true,queued:false};}
    else{try{followup=sendVipInvite_(memberKey);}catch(e){followup={ok:false,error:safeErrorMessage_(e)};}}
    if(followup.ok&&followup.queued){try{runMpsVipFollowupQueue_(5);}catch(e){console.error('VIP grant invite queue deferred: '+safeErrorMessage_(e));}}
  }else{
    try{
      const access=getTelegramAccessSheet_(),accessRow=findTelegramAccessByMemberId_(access,memberKey);
      if(accessRow){
        const a=access.getRange(accessRow,1,1,11).getValues()[0],group=String(PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
        if(group&&a[1])enqueueMpsVipFollowup_({taskKey:'vip-revoke-remove:'+memberKey+':'+now.getTime(),intentKey:'vip-entitlement-revoke-remove:'+memberKey+':'+now.getTime(),action:'REMOVE_MEMBER',groupId:group,telegramUserId:String(a[1])});
        if(group&&a[7])enqueueMpsVipFollowup_({taskKey:'vip-revoke-link:'+memberKey+':'+now.getTime(),intentKey:'vip-entitlement-revoke-link:'+memberKey+':'+now.getTime(),action:'REVOKE_INVITE',groupId:group,inviteLink:String(a[7])});
        if(group){try{runMpsVipFollowupQueue_(10);}catch(e){console.error('VIP revoke follow-up deferred: '+safeErrorMessage_(e));}}
      }
    }catch(e){followup={ok:false,error:safeErrorMessage_(e)};}
  }
  const auditWritten=recordMpsAudit_(admin.role,admin.actorId,'VIP_ENTITLEMENT_'+action,memberKey,'SUCCESS',note);
  return {ok:true,status:action==='GRANT'?'Aktif':'Dicabut',inviteQueued:!!followup.queued,followupOk:followup.ok!==false,followupError:followup.error||'',telegramInviteSkipped:existingMemberGrant,expiryAutomationWarning:expiryAutomationWarning,auditWarning:auditWritten?'':'Penulisan audit log tidak dapat dikonfirmasi.'};
}

function ensureMpsVipEntitlementExpiryAutomation_() {
  const handler='processMpsVipEntitlementExpiryScheduled_';
  const exists=ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()===handler;});
  if(!exists)ScriptApp.newTrigger(handler).timeBased().everyHours(1).create();
  return true;
}

function processMpsVipEntitlementExpiryScheduled_() {
  const now=new Date(),expired=[],lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))return {ok:false,skipped:true,reason:'LOCK_BUSY'};
  try{
    const sh=getMpsVipEntitlementsSheet_();if(sh.getLastRow()<2)return {ok:true,expired:0};
    const rows=sh.getRange(2,1,sh.getLastRow()-1,MPS_VIP_ENTITLEMENTS.headers.length).getValues();
    rows.forEach(function(r,i){
      const memberId=String(r[0]||'').trim(),status=String(r[1]||''),raw=r[4];
      if(status!=='Aktif'||!memberId||raw===''||raw==null)return;
      const expiry=raw instanceof Date?raw:new Date(raw);
      if(isNaN(expiry.getTime())||expiry.getTime()>now.getTime())return;
      const row=i+2;sh.getRange(row,2).setValue('Kedaluwarsa');sh.getRange(row,6).setValue(now);sh.getRange(row,8).setValue(now);
      expired.push({memberId:memberId,expiry:expiry});
    });
    if(expired.length)SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
  expired.forEach(function(item){
    hideMpsVipTickerEventsForMember_(item.memberId);
    removeMpsCacheBestEffort_('mps_vipportal_member_'+sha256_(item.memberId).slice(0,40),'VIP entitlement expired');
    removeMpsCacheBestEffort_('mps_public_center_v481','VIP entitlement expired');
    try{
      const access=getTelegramAccessSheet_(),row=findTelegramAccessByMemberId_(access,item.memberId),group=String(PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
      if(row&&group){
        const a=access.getRange(row,1,1,11).getValues()[0],key='vip-expiry:'+item.memberId+':'+item.expiry.getTime();
        if(a[1])enqueueMpsVipFollowup_({taskKey:key+':remove',intentKey:key+':remove',action:'REMOVE_MEMBER',groupId:group,telegramUserId:String(a[1])});
        if(a[7])enqueueMpsVipFollowup_({taskKey:key+':link',intentKey:key+':link',action:'REVOKE_INVITE',groupId:group,inviteLink:String(a[7])});
      }
    }catch(e){console.error('VIP expiry Telegram follow-up deferred: '+safeErrorMessage_(e));}
    recordMpsAudit_('SYSTEM','VIP_EXPIRY_WORKER','VIP_ENTITLEMENT_EXPIRED',item.memberId,'SUCCESS','Entitlement kedaluwarsa otomatis; konten jurnal tidak dicatat.');
  });
  if(expired.length){try{runMpsVipFollowupQueue_(Math.min(20,expired.length*2));}catch(e){console.error('VIP expiry queue deferred: '+safeErrorMessage_(e));}}
  return {ok:true,expired:expired.length};
}

function apiAdminRetryVipInvite(session, memberId) {
  requireAdmin_(session);
  const memberKey=clean_(memberId,40).toUpperCase();if(!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberKey))throw new Error('ID Member tidak valid.');
  consumeRateLimit_('mps_vip_retry_'+sha256_(memberKey).slice(0,24),3,MPS.adminWindowSeconds,'Undangan VIP terlalu sering dicoba. Coba lagi 15 menit.');
  const sheet = getMemberSheet_();
  const row = findMemberById_(sheet, memberKey);
  if (!row) throw new Error('Member tidak ditemukan.');
  const r = sheet.getRange(row,1,1,MPS.headers.length).getValues()[0];
  if (String(r[MPS_COL.registrationStatus-1]) !== 'Berhasil' || (String(r[MPS_COL.depositStatus-1])!=='Disetujui'&&!memberHasActiveEntitlement_(r)) || !hasActiveMpsVipEntitlement_(memberKey)) throw new Error('Undangan VIP hanya dapat dikirim untuk member aktif yang telah diberi hak VIP secara terpisah.');
  let result;try{result=sendVipInvite_(memberKey);}catch(err){result={ok:false,error:safeErrorMessage_(err)};}
  if(result.ok&&result.queued){try{runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('VIP invite retry queue drain deferred: '+safeErrorMessage_(queueErr));}}
  const auditStatus=result.queued?'QUEUED':result.ok?'SUCCESS':'DELIVERY_FAILED';
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'VIP_INVITE_RETRY',memberKey,auditStatus,result.queued?'Undangan VIP masuk antrean durable; konfirmasi pengiriman Telegram masih menunggu.':'Pengiriman undangan VIP dicoba ulang.');
  return { ok: !!result.ok, queued:!!result.queued, message: result.ok ? (result.queued?'Undangan VIP tersimpan dalam antrean pengiriman. Status pengiriman akan diperbarui setelah bot mengonfirmasi.':(result.alreadyJoined?'Member sudah ada di grup VIP; status VIP disinkronkan dan Calculator terbuka.':'Undangan VIP terkirim ke Telegram member.')) : (result.error || 'Undangan VIP gagal dikirim.'), auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.' };
}

function apiAdminSetIbVerification(session, applicationRef, decision, adminNote) {
  const admin=requireAdmin_(session),ref=clean_(applicationRef,48).toUpperCase(),action=String(decision||'').trim().toUpperCase(),note=clean_(adminNote,500);
  if(!/^MPS-APP-[A-F0-9]{20}$/.test(ref))throw new Error('Application Ref tidak valid.');
  if(!['VERIFY','UNVERIFY'].includes(action))throw new Error('Keputusan verifikasi Exness IB tidak valid.');
  if(!note)throw new Error('Catatan verifikasi IB wajib diisi.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  let planSheet=null,planRow=0,planBefore=null,memberSheet=null,memberRow=0,memberBefore=null,memberNext=null,memberId='';
  try{
    planSheet=getMpsMembershipPlansSheet_();planRow=findUniqueMpsTransitionRow_(planSheet,1,ref);
    if(!planRow)throw new Error('Ledger paket keanggotaan tidak ditemukan.');
    planBefore=planSheet.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
    if(String(planBefore[1]||'').toUpperCase()!=='ACTIVE_IB')throw new Error('Verifikasi Exness hanya berlaku untuk paket Active IB.');
    const apps=getMpsApplicationsSheet_(),appRow=findMpsApplicationRow_(apps,ref);
    if(!appRow)throw new Error('Data aplikasi tidak ditemukan untuk Application Ref ini.');
    const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    memberId=String(app[8]||'').trim().toUpperCase();
    memberSheet=getMemberSheet_();
    if(memberId){memberRow=findUniqueMpsTransitionRow_(memberSheet,MPS_COL.id,memberId);if(memberRow)memberBefore=memberSheet.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];}
    const now=new Date(),next=planBefore.slice(),depositApproved=!!(memberBefore&&String(memberBefore[MPS_COL.depositStatus-1])==='Disetujui');
    const pinDelivered=!!(memberId&&PropertiesService.getScriptProperties().getProperty('MPS_PIN_DELIVERED_'+memberId)==='1');
    next[4]=action==='VERIFY'?'Terverifikasi':'Tidak Terverifikasi';
    next[5]=sheetText_(adminActorRef_(session));next[6]=now;next[10]=sheetText_(note);next[11]=now;
    if(action==='VERIFY'){
      if(depositApproved&&memberBefore){
        const wasActive=String(memberBefore[MPS_COL.registrationStatus-1])==='Berhasil'&&pinDelivered;
        next[7]=wasActive?'Aktif':'Menunggu Aktivasi';
        if(wasActive){if(!next[8])next[8]=now;next[9]='';}
        else if(String(memberBefore[MPS_COL.registrationStatus-1])==='Menunggu Verifikasi IB'){
          memberNext=memberBefore.slice();memberNext[MPS_COL.registrationStatus-1]=pinDelivered?'Berhasil':'Menunggu Aktivasi';memberNext[17]=now;memberNext[29]=hasActiveMpsVipEntitlement_(memberId)?'Menunggu Undangan':'Tidak VIP';
        }
      }else next[7]='Menunggu Deposit';
    }else{
      next[7]='Perlu Pemeriksaan Ulang';
      if(memberRow&&memberBefore&&String(memberBefore[MPS_COL.registrationStatus-1])==='Berhasil'){
        memberNext=memberBefore.slice();memberNext[MPS_COL.registrationStatus-1]='Menunggu Verifikasi IB';memberNext[17]=now;memberNext[29]='Akses Ditolak';
      }
    }
    try{
      if(memberNext)memberSheet.getRange(memberRow,1,1,MPS.headers.length).setValues([memberNext]);
      planSheet.getRange(planRow,1,1,next.length).setValues([next]);
      SpreadsheetApp.flush();
    }catch(writeErr){
      const rollbackErrors=[];
      try{planSheet.getRange(planRow,1,1,planBefore.length).setValues([planBefore]);}catch(e){rollbackErrors.push('membership plan: '+safeErrorMessage_(e));}
      if(memberRow&&memberBefore)try{memberSheet.getRange(memberRow,1,1,memberBefore.length).setValues([memberBefore]);}catch(e){rollbackErrors.push('member: '+safeErrorMessage_(e));}
      if(rollbackErrors.length)throw new Error('Verifikasi IB gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Lakukan rekonsiliasi sebelum percobaan ulang.');
      throw writeErr;
    }
  }finally{lock.releaseLock();}
  if(memberId){
    removeMpsCacheBestEffort_('mps_vipportal_member_'+sha256_(memberId).slice(0,40),'Active IB verification changed');
    removeMpsCacheBestEffort_('mps_public_dashboard_v480','Active IB verification changed');
    if(action==='UNVERIFY'){
      hideMpsVipTickerEventsForMember_(memberId);
      try{
        const access=getTelegramAccessSheet_(),ar=findTelegramAccessByMemberId_(access,memberId),group=String(PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
        if(ar&&group){
          const row=access.getRange(ar,1,1,11).getValues()[0],now=Date.now();
          if(row[1])enqueueMpsVipFollowup_({taskKey:'ib-unverify-remove:'+memberId+':'+now,intentKey:'ib-unverify-remove:'+memberId+':'+now,action:'REMOVE_MEMBER',groupId:group,telegramUserId:String(row[1])});
          if(row[7])enqueueMpsVipFollowup_({taskKey:'ib-unverify-link:'+memberId+':'+now,intentKey:'ib-unverify-link:'+memberId+':'+now,action:'REVOKE_INVITE',groupId:group,inviteLink:String(row[7])});
          runMpsVipFollowupQueue_(10);
        }
      }catch(e){console.error('Active IB revocation Telegram follow-up deferred: '+safeErrorMessage_(e));}
    }
  }
  const written=recordMpsAudit_(admin.role,admin.actorId,'ACTIVE_IB_'+action,ref,'SUCCESS',note);
  const currentPlan=planSheet.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0];
  return {ok:true,applicationRef:ref,memberId:memberId,status:action==='VERIFY'?'Terverifikasi':'Tidak Terverifikasi',planStatus:String(currentPlan[7]||''),readyForPin:action==='VERIFY'&&depositApproved&&currentPlan[7]==='Menunggu Aktivasi',auditWarning:written?'':'Penulisan audit log tidak dapat dikonfirmasi.'};
}

function apiAdminIssuePin(session, memberId) {
  requireAdmin_(session);
  const memberKey=clean_(memberId,40).toUpperCase();
  if(!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberKey))throw new Error('ID Member tidak valid.');
  consumeRateLimit_('mps_pin_issue_'+sha256_(memberKey).slice(0,24),3,MPS.adminWindowSeconds,'Penerbitan PIN untuk member ini terlalu sering. Coba lagi 15 menit.');
  let pin='',chatId='';
  const pendingKey='mps_pin_pending_'+sha256_(memberKey).slice(0,24);
  const pinKey=pinPropertyKey_(memberKey),deliveredKey='MPS_PIN_DELIVERED_'+memberKey;
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const sheet=getMemberSheet_(),row=findMemberById_(sheet,memberKey);if(!row)throw new Error('Member tidak ditemukan.');
    const r=sheet.getRange(row,1,1,MPS.headers.length).getValues()[0];
    if(!['Berhasil','Menunggu Aktivasi'].includes(String(r[MPS_COL.registrationStatus-1]))||(String(r[MPS_COL.depositStatus-1])!=='Disetujui'&&!memberHasApprovedPaymentForActivation_(r)))throw new Error('PIN hanya dapat diterbitkan setelah pembayaran Regular atau deposit Exness disetujui Admin.');
    const access=getTelegramAccessSheet_(),ar=findTelegramAccessByMemberId_(access,memberKey);if(!ar)throw new Error('Telegram member belum terhubung.');
    const telegramRow=access.getRange(ar,1,1,11).getValues()[0];chatId=String(telegramRow[2]||'');if(!chatId||String(telegramRow[1]||'')!==chatId)throw new Error('Identitas Telegram member tidak cocok.');
    const cached=CacheService.getScriptCache().get(pendingKey);
    if(cached){try{const pending=JSON.parse(cached);if(pending&&/^\d{6}$/.test(String(pending.pin||''))&&Date.now()-Number(pending.createdAt)<600000)pin=String(pending.pin);}catch(ignore){}}
    if(!pin){pin=generatePin_();CacheService.getScriptCache().put(pendingKey,JSON.stringify({pin:pin,createdAt:Date.now()}),600);}
    const props=PropertiesService.getScriptProperties();
    // Quarantine login before changing the verifier. If execution stops or Telegram's
    // response is ambiguous, the account remains blocked until a delivery is confirmed.
    props.setProperty('MPS_PIN_DELIVERY_STATE_'+memberKey,'PENDING_DELIVERY');
    storeMemberPin_(memberKey,pin);
    props.deleteProperty(deliveredKey);
  }finally{lock.releaseLock();}
  let sent={ok:false,error:'Telegram tidak dapat dihubungi.'};try{sent=telegramSendToChat_(chatId,'🔐 PIN AKSES MPS DIPERBARUI\nID Member: '+memberKey+'\nPIN baru: '+pin+'\nJangan bagikan PIN ini kepada siapa pun.');}catch(sendErr){sent={ok:false,error:safeErrorMessage_(sendErr)};}
  if(!sent.ok){
    let stateRecorded=false;
    try{stateRecorded=setPinDeliveryState_(memberKey,'REVIEW_REQUIRED',pin)===true;}
    catch(stateErr){console.error('PIN delivery quarantine: '+safeErrorMessage_(stateErr));}
    const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'PIN_REISSUED',memberKey,'RECONCILIATION_REQUIRED','Telegram tidak mengonfirmasi hasil pengiriman PIN. Verifier baru dipertahankan dalam karantina; PIN lama tidak dipulihkan karena pesan mungkin sudah terkirim. Login diblokir sampai pengiriman PIN berhasil dikonfirmasi. Isi PIN tidak dicatat.');
    return {ok:false,delivered:false,message:'Telegram tidak mengonfirmasi hasil pengiriman PIN. Akun dikunci sementara dari login sampai Super Admin memastikan PIN berhasil dikirim. Jangan gunakan PIN lama atau mengulang secara manual.',reconciliationRequired:true,quarantineRecorded:stateRecorded,auditWarning:auditWritten?'':'Penulisan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
  }
  let pinCurrent=false;try{pinCurrent=markPinDeliveredIfCurrent_(memberKey,pin);}catch(markErr){console.error('PIN delivery confirmation: '+safeErrorMessage_(markErr));}
  let activationCompleted=false;
  if(pinCurrent){
    removeMpsCacheBestEffort_(pendingKey,'PIN delivery completion');
    try{activateMemberAfterPin_(memberKey);activationCompleted=true;}
    catch(activeErr){console.error('Member activation after PIN: '+safeErrorMessage_(activeErr));}
  }
  const pinAuditResult=!pinCurrent?'DELIVERY_UNCONFIRMED':(activationCompleted?'SUCCESS':'PARTIAL');
  const pinAuditDetails='PIN baru dikirim dan penyimpanannya '+(pinCurrent?'terkonfirmasi':'belum terkonfirmasi')+'; aktivasi '+(activationCompleted?'selesai':'belum dapat dipastikan')+'. Penerbitan PIN tidak memberikan hak VIP dan tidak mengirim undangan grup. Isi PIN tidak dicatat dalam audit.';
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'PIN_REISSUED',memberKey,pinAuditResult,pinAuditDetails);
  const response={ok:!!pinCurrent,delivered:!!pinCurrent,activationCompleted:activationCompleted,inviteSent:false,inviteQueued:false,reconciliationRequired:!!pinCurrent&&!activationCompleted,message:!pinCurrent?'PIN terkirim, tetapi verifikasi penyimpanan PIN belum berhasil. Hubungi admin untuk pemeriksaan.':!activationCompleted?'PIN berhasil dikirim dan tersimpan, tetapi aktivasi member belum dapat dipastikan. Jangan kirim PIN ulang; minta Super Admin memeriksa status aktivasi.':'PIN baru berhasil dikirim secara privat ke Telegram member. Hak VIP, jika diberikan, dikelola secara terpisah oleh Super Admin.'};
  if(!auditWritten)response.auditWarning='Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.';
  return response;
}

/** MEMBER API */
function apiMemberLogin(memberId, pin) {
  const id = clean_(memberId, 40).toUpperCase();
  const pinText = String(pin || '').trim();
  if (!id || !/^\d{6}$/.test(pinText)) throw new Error('ID Member atau PIN tidak valid.');
  // Also throttle unknown IDs; per-member counters alone can be bypassed by random IDs.
  consumePersistentBucketRateLimit_('member_login_global',600,60,'Terlalu banyak percobaan login member. Coba lagi sebentar.');
  const sheet = getMemberSheet_();
  const row = findMemberById_(sheet, id);
  if (!row) throw new Error('ID Member atau PIN salah, atau akses belum aktif.');
  const key = 'member:' + sha256_(id).slice(0, 24);
  consumePersistentLoginRateLimit_(key,MPS.loginMaxAttempts,MPS.loginWindowSeconds,'Terlalu banyak percobaan login untuk ID ini. Coba lagi 15 menit.');
  const r = sheet.getRange(row, 1, 1, MPS.headers.length).getValues()[0];
  const pinProps = PropertiesService.getScriptProperties();
  const deliveryState = pinProps.getProperty('MPS_PIN_DELIVERY_STATE_' + id);
  if (deliveryState && deliveryState !== 'ACTIVE') {
    throw new Error('PIN sedang menunggu konfirmasi pengiriman atau pemeriksaan Admin. Hubungi Super Admin MPS.');
  }
  const stored = pinProps.getProperty(pinPropertyKey_(id));
  if (!stored || !verifyMemberPin_(id, pinText, stored)) {
    throw new Error('ID Member atau PIN salah, atau akses belum aktif.');
  }
  const regularState=String(r[MPS_COL.depositStatus-1])==='Tidak Berlaku - Regular QRIS'?mpsRegularMemberState_(r,false):{isRegular:false,active:false,expired:false};
  const activeEntitlement=String(r[MPS_COL.depositStatus-1])==='Disetujui'||regularState.active;
  const renewalOnly=!activeEntitlement&&regularState.isRegular&&regularState.expired;
  if (String(r[MPS_COL.registrationStatus - 1]) !== 'Berhasil' || (!activeEntitlement&&!renewalOnly)) {
    throw new Error('ID Member atau PIN salah, atau akses belum aktif.');
  }
  // Penghitung per-ID persisten di Script Properties; tidak hilang saat cache dievikt.
  clearPersistentLoginRateLimit_(key);
  const session = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('mps_member_' + sha256_(session), id+'|'+sha256_(stored).slice(0,32), MPS.sessionSeconds);
  recordMpsAudit_('MEMBER',id,'MEMBER_LOGIN','MEMBER_ROOM','SUCCESS','Member berhasil membuka sesi.');
  return { ok: true, session: session, member: { memberId: id, nickname: String(r[MPS_COL.nickname - 1] || ''), membershipPlan:regularState.isRegular?'REGULAR':'ACTIVE_IB', renewalOnly:renewalOnly, membershipExpiry:regularState.isRegular?formatDateForClient_(regularState.expiry):'' }, expiresIn: MPS.sessionSeconds };
}


/**
 * Member self-service recovery. The only browser identifier is the registered MT5
 * login; the confirmation code is delivered to the previously verified private
 * Telegram chat. Member ID is never returned to the browser.
 */
function mpsRecoveryPropertyKey_(mt5) {
  return 'MPS_MEMBER_RECOVERY_' + sha256_(String(mt5 || '')).slice(0, 32);
}
function findActiveMemberForRecovery_(sheet, mt5) {
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const rows = sheet.getRange(2, MPS_COL.mt5, last - 1, 1).getDisplayValues();
  const matches = [];
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || '').replace(/\s+/g, '') === mt5) matches.push(i + 2);
  }
  if (matches.length !== 1) return null;
  const row = matches[0];
  const record = sheet.getRange(row, 1, 1, MPS.headers.length).getValues()[0];
  if (String(record[MPS_COL.registrationStatus - 1]) !== 'Berhasil' ||
      String(record[MPS_COL.depositStatus - 1]) !== 'Disetujui') return null;
  const memberId = String(record[MPS_COL.id - 1] || '').trim().toUpperCase();
  if (!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberId)) return null;
  return {row:row, memberId:memberId};
}
function findUniqueTelegramAccessForRecovery_(sheet, memberId) {
  const last = sheet.getLastRow();
  if (last < 2) return null;
  const rows = sheet.getRange(2, 1, last - 1, 6).getValues();
  const matches = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (String(row[0] || '').trim().toUpperCase() !== String(memberId || '').trim().toUpperCase()) continue;
    const userId = String(row[1] || '').trim();
    const chatId = String(row[2] || '').trim();
    const linkedAt = row[5];
    if (!/^\d{3,20}$/.test(userId) || userId !== chatId ||
        !(linkedAt instanceof Date) || isNaN(linkedAt.getTime())) return null;
    matches.push({row:i + 2, userId:userId, chatId:chatId});
  }
  return matches.length === 1 ? matches[0] : null;
}
function apiMemberRecoveryStart(mt5Login, recoveryAction) {
  const mt5 = String(mt5Login || '').replace(/\s+/g, '');
  const action = String(recoveryAction || '').toUpperCase();
  if (!/^\d{5,20}$/.test(mt5) || !['PIN','MEMBER_ID'].includes(action)) {
    throw new Error('Masukkan nomor MT5 dan pilih jenis pemulihan yang valid.');
  }
  consumeRateLimit_('mps_member_recovery_global', 30, 60, 'Permintaan pemulihan terlalu sering. Coba lagi sebentar.');
  const targetKey = sha256_(mt5).slice(0, 24);
  consumeRateLimit_('mps_member_recovery_target_' + targetKey, 3, 900, 'Permintaan pemulihan untuk akun ini terlalu sering. Coba lagi 15 menit.');
  const generic = {ok:true,message:'Jika data cocok dan Telegram MPS Anda masih tertaut, kode konfirmasi satu kali akan dikirim ke chat Telegram pribadi yang terverifikasi.'};
  const sheet = getMemberSheet_();
  const member = findActiveMemberForRecovery_(sheet, mt5);
  if (!member) return generic;
  let access;
  try {
    access = getTelegramAccessSheet_();
  } catch (err) {
    return generic;
  }
  const telegramLink = findUniqueTelegramAccessForRecovery_(access, member.memberId);
  if (!telegramLink) return generic;
  const chatId = telegramLink.chatId;
  const code = Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  const salt = Utilities.getUuid().replace(/-/g, '');
  const now = Date.now();
  const challenge = {
    memberId:member.memberId, action:action, chatId:chatId, salt:salt,
    codeHash:sha256_(salt + ':' + code), createdAt:now,
    expiresAt:now + 10 * 60 * 1000, attempts:0
  };
  const props = PropertiesService.getScriptProperties();
  const propertyKey = mpsRecoveryPropertyKey_(mt5);
  // Serialize challenge replacement, delivery, and failed-delivery cleanup with
  // completion (which uses the same ScriptLock). A newer request cannot invalidate
  // a code while an earlier request is still being sent.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let sent = {ok:false};
  try {
    props.setProperty(propertyKey, JSON.stringify(challenge));
    try {
      sent = telegramSendToChat_(chatId,
        '🔐 KONFIRMASI PEMULIHAN AKUN MPS\n\nKode sekali pakai: ' + code +
        '\nBerlaku 10 menit untuk: ' + (action === 'PIN' ? 'atur PIN baru' : 'meminta kembali Member ID') +
        '\n\nJangan berikan kode ini kepada siapa pun, termasuk admin MPS.');
    } catch (err) {
      console.error('MPS recovery Telegram delivery failed: ' + safeErrorMessage_(err));
    }
    // Keep the exact challenge after an unconfirmed Telegram response. Telegram may
    // have accepted the message before the response was lost; deleting the challenge
    // here would make a delivered one-time code unusable. A fresh request replaces it.
  } finally {
    lock.releaseLock();
  }
  if (!sent || !sent.ok) {
    recordMpsAudit_('SYSTEM','RECOVERY','MEMBER_RECOVERY_CHALLENGE',targetKey,'DELIVERY_UNCONFIRMED','Telegram tidak mengonfirmasi hasil pengiriman kode pemulihan. Tantangan sementara dipertahankan agar kode tetap dapat digunakan bila pesan sebenarnya sudah terkirim.');
    return generic;
  }
  recordMpsAudit_('SYSTEM','RECOVERY','MEMBER_RECOVERY_CHALLENGE',member.memberId,'SUCCESS','Tantangan pemulihan ' + action + ' dikirim ke Telegram privat terverifikasi; kode tidak dicatat.');
  return generic;
}
function apiMemberRecoveryComplete(mt5Login, confirmationCode, newPin) {
  const mt5 = String(mt5Login || '').replace(/\s+/g, '');
  const code = String(confirmationCode || '').trim().toUpperCase();
  if (!/^\d{5,20}$/.test(mt5) || !/^[A-F0-9]{8}$/.test(code)) {
    throw new Error('Kode konfirmasi tidak valid atau sudah kedaluwarsa.');
  }
  consumeRateLimit_('mps_member_recovery_complete_global', 60, 60, 'Konfirmasi pemulihan terlalu sering. Coba lagi sebentar.');
  const targetKey = sha256_(mt5).slice(0, 24);
  consumeRateLimit_('mps_member_recovery_complete_' + targetKey, 8, 900, 'Konfirmasi pemulihan terlalu sering. Coba lagi 15 menit.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let challenge = null, member = null, action = '', pinReset = false;
  try {
    const props = PropertiesService.getScriptProperties();
    const propertyKey = mpsRecoveryPropertyKey_(mt5);
    const raw = props.getProperty(propertyKey);
    challenge = raw ? safeParseJson_(raw, null) : null;
    if (!challenge || !challenge.memberId || !challenge.salt || !challenge.codeHash ||
        !['PIN','MEMBER_ID'].includes(String(challenge.action)) ||
        !Number.isFinite(Number(challenge.expiresAt)) || Number(challenge.expiresAt) <= Date.now()) {
      if (raw) props.deleteProperty(propertyKey);
      throw new Error('Kode konfirmasi tidak valid atau sudah kedaluwarsa. Mulai pemulihan kembali.');
    }
    const sheet = getMemberSheet_();
    member = findActiveMemberForRecovery_(sheet, mt5);
    if (!member || member.memberId !== String(challenge.memberId)) {
      props.deleteProperty(propertyKey);
      throw new Error('Data member berubah atau tidak dapat diverifikasi. Hubungi Admin MPS.');
    }
    const currentTelegramLink = findUniqueTelegramAccessForRecovery_(getTelegramAccessSheet_(), member.memberId);
    if (!currentTelegramLink || currentTelegramLink.chatId !== String(challenge.chatId || '')) {
      props.deleteProperty(propertyKey);
      throw new Error('Tautan Telegram terverifikasi telah berubah. Mulai pemulihan kembali atau hubungi Admin MPS.');
    }
    if (!constantTimeEquals_(String(challenge.codeHash), sha256_(String(challenge.salt) + ':' + code))) {
      challenge.attempts = Number(challenge.attempts || 0) + 1;
      if (challenge.attempts >= 5) props.deleteProperty(propertyKey);
      else props.setProperty(propertyKey, JSON.stringify(challenge));
      throw new Error('Kode konfirmasi tidak valid atau sudah kedaluwarsa.');
    }
    action = String(challenge.action);
    if (action === 'PIN') {
      const pin = String(newPin || '').trim();
      if (!/^\d{6}$/.test(pin)) throw new Error('PIN baru harus terdiri dari 6 digit angka.');
      storeMemberPin_(member.memberId, pin);
      props.setProperty('MPS_PIN_DELIVERY_STATE_' + member.memberId, 'ACTIVE');
      props.setProperty('MPS_PIN_DELIVERED_' + member.memberId, '1');
      sheet.getRange(member.row, 23).setValue(new Date());
      pinReset = true;
    }
    props.deleteProperty(propertyKey);
  } finally {
    lock.releaseLock();
  }
  if (pinReset) {
    recordMpsAudit_('MEMBER',member.memberId,'MEMBER_PIN_RECOVERED','MEMBER_LOGIN','SUCCESS','Member mengatur PIN baru setelah konfirmasi Telegram; sesi lama otomatis tidak berlaku; PIN tidak dicatat.');
    return {ok:true,message:'PIN baru berhasil disimpan. Sesi sebelumnya tidak berlaku; silakan login kembali menggunakan PIN baru.'};
  }
  let sent = {ok:false};
  try {
    sent = telegramSendToChat_(String(challenge.chatId),
      '🔐 PEMULIHAN MEMBER ID MPS BERHASIL\n\nMember ID Anda: ' + member.memberId +
      '\n\nSimpan informasi ini secara pribadi. Jangan bagikan PIN atau kode verifikasi kepada siapa pun.');
  } catch (err) {
    console.error('MPS member ID recovery delivery failed: ' + safeErrorMessage_(err));
  }
  recordMpsAudit_('MEMBER',member.memberId,'MEMBER_ID_RECOVERED','MEMBER_LOGIN',sent && sent.ok ? 'SUCCESS' : 'DELIVERY_FAILED','Member ID hanya dikirim ke Telegram privat terverifikasi; tidak dikembalikan ke browser.');
  if (!sent || !sent.ok) throw new Error('Konfirmasi berhasil, tetapi Telegram belum mengonfirmasi pengiriman Member ID. Ulangi pemulihan atau hubungi Admin MPS.');
  return {ok:true,message:'Member ID telah dikirim ke chat Telegram pribadi Anda yang terverifikasi.'};
}

function requireMemberSessionIdentity_(session) {
  const token=String(session||''),cached=token?CacheService.getScriptCache().get('mps_member_'+sha256_(token)):'';
  const parts=String(cached||'').split('|'),memberId=parts[0]||'',pinRecord=memberId?PropertiesService.getScriptProperties().getProperty(pinPropertyKey_(memberId)):'';
  if(!memberId||!parts[1]||!pinRecord||parts[1]!==sha256_(pinRecord).slice(0,32))throw new Error('Sesi member berakhir atau PIN telah diperbarui. Silakan login kembali.');
  const sheet=getMemberSheet_(),row=findMemberById_(sheet,memberId);
  if(!row)throw new Error('Akses member tidak ditemukan.');
  const member=sheet.getRange(row,1,1,MPS.headers.length).getValues()[0];
  if(String(member[MPS_COL.registrationStatus-1])!=='Berhasil'||String(member[MPS_COL.depositStatus-1])!=='Tidak Berlaku - Regular QRIS')throw new Error('Fitur perpanjangan hanya tersedia untuk Regular Member yang sudah aktif sebelumnya.');
  const state=mpsRegularMemberState_(member,false);
  if(!state.isRegular||(!state.active&&!state.expired))throw new Error('Keanggotaan Regular belum memenuhi syarat untuk perpanjangan.');
  return {memberId:memberId,row:row,member:member,state:state};
}

function requireMember_(session) {
  const s=String(session||''),sessionValue=s?CacheService.getScriptCache().get('mps_member_'+sha256_(s)):'';
  const parts=String(sessionValue||'').split('|'),id=parts[0]||'',pinRecord=id?PropertiesService.getScriptProperties().getProperty(pinPropertyKey_(id)):'';
  if(!id||!parts[1]||!pinRecord||parts[1]!==sha256_(pinRecord).slice(0,32))throw new Error('Sesi member berakhir atau PIN telah diperbarui. Silakan login kembali.');
  const sheet = getMemberSheet_();
  const row = findMemberById_(sheet, id);
  if (!row) throw new Error('Akses member tidak ditemukan.');
  const r = sheet.getRange(row, MPS_COL.registrationStatus, 1, 8).getDisplayValues()[0];
  if (r[0] !== 'Berhasil' || (r[7]!=='Disetujui'&&!memberHasActiveEntitlement_(sheet.getRange(row,1,1,MPS.headers.length).getValues()[0]))) throw new Error('Akses Learning tidak aktif atau masa keanggotaan Regular telah berakhir.');
  return { memberId: id, row: row };
}

/** Strict VIP gate: member session + approved account + synchronized VIP state + live Telegram membership. */
function requireVipMember_(session) {
  const member = requireMember_(session);
  const db = getMemberSheet_();
  const record = db.getRange(member.row, 1, 1, MPS.headers.length).getValues()[0];
  const joinedAt = record[27];
  const telegramUserId = String(record[28] || '').trim();
  const vipStatus = String(record[29] || '').trim();
  if (vipStatus !== 'Aktif' || !(joinedAt instanceof Date) || !telegramUserId || !/^\d{3,20}$/.test(telegramUserId)) {
    const dbg = String(PropertiesService.getScriptProperties().getProperty('MPS_DEBUG_LINK_REASON') || '') === '1';
    let why = '';
    if (vipStatus !== 'Aktif') why = ' [Alasan uji: VIP Status di Database Member = "' + vipStatus + '", harus "Aktif" (kolom AD)]';
    else if (!(joinedAt instanceof Date)) why = ' [Alasan uji: waktu bergabung VIP belum tercatat sebagai tanggal (kolom AB)]';
    else why = ' [Alasan uji: Telegram User ID VIP belum tercatat/valid (kolom AC)]';
    throw new Error('Calculator ini khusus member MPS VIP yang sudah bergabung dan terverifikasi.' + (dbg ? why : ''));
  }

  const props = PropertiesService.getScriptProperties();
  const groupId = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID') || '').trim();
  const botToken = String(props.getProperty('MPS_TELEGRAM_BOT_TOKEN') || '').trim();
  if (!groupId || !botToken) throw new Error('Verifikasi VIP sedang tidak tersedia. Hubungi admin MPS.');

  // Cross-check the dedicated VIP Access record without creating or modifying sheets.
  const accessSheet = openDatabase_().getSheetByName('VIP Access');
  if (!accessSheet || accessSheet.getLastRow() < 2) throw new Error('Data verifikasi VIP tidak ditemukan. Hubungi admin MPS.');
  const expectedHeaders = ['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir'];
  if(!hasActiveMpsVipEntitlement_(member.memberId))throw new Error('Hak akses VIP belum diberikan atau sudah berakhir. Hubungi Admin MPS.');
  const actualHeaders = accessSheet.getRange(1, 1, 1, expectedHeaders.length).getDisplayValues()[0];
  if (expectedHeaders.some(function(header, i) { return actualHeaders[i] !== header; })) {
    throw new Error('Struktur verifikasi VIP tidak sesuai. Akses Calculator dihentikan sementara.');
  }
  const accessRows = accessSheet.getRange(2, 1, accessSheet.getLastRow() - 1, 7).getDisplayValues();
  if (!isVerifiedVipDatabaseState_(record, member.memberId, accessRows)) {
    throw new Error('Status VIP belum aktif atau data Telegram tidak cocok.');
  }

  // Do not trust a stale spreadsheet flag alone: confirm current membership with Telegram.
  let telegramResult;
  try {
    const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + botToken + '/getChatMember', {
      method: 'post', payload: { chat_id: groupId, user_id: telegramUserId }, muteHttpExceptions: true
    });
    telegramResult = parseTelegramResponse_(response);
  } catch (err) {
    console.error('VIP calculator membership verification: ' + safeErrorMessage_(err));
    throw new Error('Keanggotaan VIP belum dapat diverifikasi saat ini. Coba lagi beberapa saat.');
  }
  if (!telegramResult.ok || !telegramResult.result) throw new Error('Keanggotaan VIP belum dapat diverifikasi saat ini. Coba lagi beberapa saat.');
  const status = String(telegramResult.result.status || '');
  if (!isTelegramVipStatusActive_(status, telegramResult.result.is_member === true)) {
    throw new Error('Akses Calculator dinonaktifkan karena akun Telegram tidak lagi terdaftar di grup VIP.');
  }

  return { memberId: member.memberId, row: member.row, telegramUserId: telegramUserId };
}

/**
 * TAMBAHAN v4.9: gerbang VIP untuk menu portal selain Calculator (Learning Room, Pulse, Dashboard,
 * Heatmap, Signals). Memakai requireVipMember_ apa adanya (tidak diubah). Hasil lolos disimpan 60 detik
 * di cache per sesi agar Telegram tidak dipanggil di setiap permintaan. Kegagalan tidak pernah di-cache.
 */
function requireVipPortal_(session, label) {
  const name = String(label || 'Menu ini');
  const basic = requireMember_(session);
  const cache = CacheService.getScriptCache();
  const cacheKey = 'mps_vipportal_member_' + sha256_(String(basic.memberId || '')).slice(0, 40);
  if (!hasActiveMpsVipEntitlement_(basic.memberId)) { try { cache.remove(cacheKey); } catch(e) {} throw new Error(name+' khusus member MPS VIP yang memiliki hak akses aktif.'); }
  if (String(cache.get(cacheKey) || '') === basic.memberId) return basic;
  consumeRateLimit_('mps_vipportal_gate_' + sha256_(basic.memberId).slice(0, 24), 30, 60,
    'Pemeriksaan akses VIP terlalu sering. Tunggu satu menit lalu coba kembali.');
  let vip;
  try {
    vip = requireVipMember_(session);
  } catch (err) {
    throw new Error(safeErrorMessage_(err).replace(/Calculator/g, name));
  }
  try { cache.put(cacheKey, vip.memberId, 20); } catch (e) {}
  return { memberId: vip.memberId, row: vip.row };
}

/** Pure checks are separated so the VIP gate can be regression-tested without Apps Script services. */
function isVerifiedVipDatabaseState_(record, memberId, accessRows) {
  if (!Array.isArray(record) || record.length < 30 || !Array.isArray(accessRows)) return false;
  const memberKey=String(memberId||'').trim().toUpperCase();
  const joinedAt=record[27],userId=String(record[28]||'').trim(),status=String(record[29]||'').trim();
  if(!memberKey||status!=='Aktif'||!(joinedAt instanceof Date)||!userId||!/^\d{3,20}$/.test(userId))return false;
  // Fail closed on ANY duplicate Member ID, even if only one row matches Telegram IDs.
  const memberRows=accessRows.filter(function(row){
    return Array.isArray(row)&&String(row[0]||'').trim().toUpperCase()===memberKey;
  });
  if(memberRows.length!==1)return false;
  const accessRow=memberRows[0];
  return String(accessRow[1]||'').trim()===userId&&
    String(accessRow[2]||'').trim()===userId&&
    String(accessRow[6]||'').trim()==='Aktif';
}

function isTelegramVipStatusActive_(status, isMember) {
  return status === 'member' || status === 'administrator' || status === 'creator' ||
    (status === 'restricted' && isMember === true);
}

/** Source is stored as a private Apps Script HTML file and is released only after the strict VIP gate. */
function apiGetVipCalculatorHtml(session) {
  const basicMember = requireMember_(session);
  consumeRateLimit_('mps_vip_calculator_' + sha256_(basicMember.memberId).slice(0, 24), 20, 60,
    'Permintaan Calculator terlalu sering. Tunggu satu menit lalu coba kembali.');
  const member = requireVipMember_(session);
  const html = MPS_VIP_CALCULATOR_HTML;  if (!html || html.length > 100000) throw new Error('File Calculator VIP tidak tersedia atau melebihi batas ukuran.');
  recordMpsAudit_('MEMBER', member.memberId, 'VIP_CALCULATOR_ACCESS', 'VIP_CALCULATOR', 'SUCCESS',
    'Akses Calculator diberikan setelah status member, database VIP, dan keanggotaan Telegram terverifikasi.');
  return { ok: true, html: html, expiresIn: MPS.sessionSeconds };
}

function apiAdminGetVipCalculatorHtml(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_vip_calculator_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),10,60,'Permintaan preview Calculator admin terlalu sering.');
  const html=MPS_VIP_CALCULATOR_HTML;
  if(!html||html.length>100000)throw new Error('File Calculator VIP tidak tersedia atau melebihi batas ukuran.');
  return {ok:true,html:html,preview:true,expiresIn:300};
}

/** Re-check active VIP entitlement while the calculator remains open. */
function apiCheckVipCalculatorAccess(session) {
  const basicMember = requireMember_(session);
  consumeRateLimit_('mps_vip_calculator_check_' + sha256_(basicMember.memberId).slice(0, 24), 5, 60,
    'Pemeriksaan akses Calculator terlalu sering. Tunggu sebentar lalu coba kembali.');
  const member = requireVipMember_(session);
  return { ok: true, memberId: member.memberId, checkedAt: new Date().toISOString() };
}

function apiMemberLogout(session) {
  if(session){const key='mps_member_'+sha256_(String(session)),value=CacheService.getScriptCache().get(key),id=String(value||'').split('|')[0];if(id)recordMpsAudit_('MEMBER',id,'MEMBER_LOGOUT','MEMBER_ROOM','SUCCESS','Member menutup sesi.');CacheService.getScriptCache().remove(key);}
  return {ok:true};
}

function apiGetLearningList(session) {
  const member=requireVipPortal_(session,'Learning Room');
  consumeRateLimit_('mps_learning_list_'+sha256_(member.memberId).slice(0,24),30,60,
    'Permintaan daftar materi terlalu sering. Tunggu satu menit lalu coba kembali.');
  return listLearningFiles_(member.memberId,false);
}
function assertMpsDriveFileTreePrivate_(file,label) {
  if(!file||typeof file.getId!=='function'||typeof file.getParents!=='function')
    throw new Error('Struktur file '+String(label||'MPS')+' tidak dapat diverifikasi. Akses dihentikan.');
  if(typeof file.getSharingAccess!=='function'||String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))
    throw new Error('File '+String(label||'MPS')+' tidak PRIVATE. Akses dihentikan.');
  const seen={},stack=[],parents=file.getParents(),name=String(label||'MPS Drive file');
  while(parents.hasNext())stack.push(parents.next());
  while(stack.length){
    const folder=stack.pop(),id=String(folder.getId()||'');
    if(!id)throw new Error('ID folder induk '+name+' tidak dapat diverifikasi. Akses dihentikan.');
    if(seen[id])continue;
    seen[id]=true;
    if(typeof folder.getSharingAccess!=='function'||String(folder.getSharingAccess())!==String(DriveApp.Access.PRIVATE))
      throw new Error('Folder induk '+name+' atau rantai induknya tidak PRIVATE. Akses dihentikan.');
    const ancestors=folder.getParents();
    while(ancestors.hasNext())stack.push(ancestors.next());
  }
  return true;
}

function listLearningFiles_(memberId,isAdmin) {
  const folderId=getLearningFolderId_(),folder=DriveApp.getFolderById(folderId);
  assertMpsDriveFileTreePrivate_(folder,'Folder Learning');
  const files=folder.getFiles();
  const catalogRows=readMpsContentRows_(MPS_LEARNING_CATALOG.sheet,MPS_LEARNING_CATALOG.headers),catalog={};catalogRows.forEach(r=>{catalog[String(r['File ID'])]=r;});
  const progressRows=memberId&&memberId!=='ADMIN-PREVIEW'?readMpsContentRows_(MPS_LEARNING_PROGRESS.sheet,MPS_LEARNING_PROGRESS.headers):[],progress={};
  progressRows.forEach(r=>{if(String(r['Member ID'])===String(memberId))progress[String(r['File ID'])]=r;});
  const items=[];while(files.hasNext()){
    const f=files.next();assertMpsDriveFileTreePrivate_(f,'Learning PDF');if(f.getMimeType()!==MimeType.PDF||f.isTrashed()||f.getSize()>MPS.maxLearningFileBytes)continue;
    const id=f.getId(),meta=catalog[id]||{},status=String(meta.Status||'Draft');if(!isAdmin&&status!=='Published')continue;
    const pr=progress[id]||{};items.push({id:id,name:String(meta.Title||f.getName()),originalName:f.getName(),size:f.getSize(),updated:formatDateForClient_(f.getLastUpdated()),category:String(meta.Category||'Uncategorized'),level:String(meta.Level||'All Levels'),description:String(meta.Description||''),sortOrder:Number(meta['Sort Order']||999),status:status,completed:String(pr.Completed)==='true'||pr.Completed===true});
  }
  items.sort((a,b)=>a.sortOrder-b.sortOrder||a.category.localeCompare(b.category)||a.name.localeCompare(b.name));return {ok:true,files:items};
}
function apiAdminGetLearningList(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_learning_list_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Permintaan katalog Learning admin terlalu sering. Coba lagi sebentar.');
  return listLearningFiles_('ADMIN-PREVIEW',true);
}
function apiAdminSaveLearningCatalog(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const fileId=String(payload.fileId||'').trim(),title=clean_(payload.title,140),category=clean_(payload.category,60),level=clean_(payload.level||'All Levels',40),description=cleanNewsText_(payload.description,700),status=String(payload.status||'Draft'),order=Number(payload.sortOrder||999);
  if(!/^[A-Za-z0-9_-]{15,}$/.test(fileId)||!title||!category||!['Published','Draft','Hidden'].includes(status)||!Number.isFinite(order)||order<0)throw new Error('Data katalog Learning tidak valid.');
  const folderId=getLearningFolderId_(),file=DriveApp.getFileById(fileId);
  if(file.isTrashed()||file.getMimeType()!==MimeType.PDF||file.getSize()>MPS.maxLearningFileBytes||String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('File harus berupa PDF aktif maksimal 8 MB dan berstatus PRIVATE.');
  let inFolder=false,parents=file.getParents();while(parents.hasNext())if(parents.next().getId()===folderId)inFolder=true;
  if(!inFolder)throw new Error('PDF harus berada di folder Learning privat MPS.');
  const sh=getMpsContentSheet_(MPS_LEARNING_CATALOG.sheet,MPS_LEARNING_CATALOG.headers);
  upsertMpsContentRow_(sh,fileId,[fileId,sheetText_(title),sheetText_(category),sheetText_(level),sheetText_(description),Math.round(order),status,new Date()]);const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'LEARNING_CATALOG_UPDATED',fileId,'SUCCESS','Katalog materi '+status+'.');
  return {ok:true,message:'Katalog materi Learning diperbarui.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}
function apiAdminUploadLearningFile(session,payload) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_learning_upload_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),3,900,'Unggahan PDF Learning terlalu sering. Coba lagi dalam 15 menit.');
  payload=payload||{};
  const name=clean_(payload.name,120).replace(/[\/:*?"<>|]/g,'_');
  const title=clean_(payload.title||name.replace(/\.pdf$/i,''),140),category=clean_(payload.category||'Other',60),level=clean_(payload.level||'All Levels',40),description=cleanNewsText_(payload.description,700),status=String(payload.status||'Draft'),order=Number(payload.sortOrder||999);
  if(!/\.pdf$/i.test(name)||!title||!['Published','Draft','Hidden'].includes(status)||!Number.isFinite(order)||order<0)throw new Error('Nama file, judul, status, atau urutan PDF tidak valid.');
  const encoded=String(payload.base64||'');if(!encoded||encoded.length>Math.ceil(MPS.maxLearningFileBytes*4/3)+16)throw new Error('Data PDF kosong atau melebihi batas 8 MB.');
  let bytes;try{bytes=Utilities.base64Decode(encoded);}catch(e){throw new Error('Isi PDF tidak dapat dibaca.');}
  if(!bytes||bytes.length<8||bytes.length>MPS.maxLearningFileBytes)throw new Error('Ukuran PDF harus maksimal 8 MB.');
  const prefix=bytes.slice(0,5).map(function(b){return (b+256)%256;}).join(',');if(prefix!=='37,80,68,70,45')throw new Error('File bukan PDF valid.');
  const rawPdf=bytes.map(function(b){return String.fromCharCode((b+256)%256);}).join('');
  const tail=rawPdf.slice(-2048);if(tail.indexOf('%%EOF')<0)throw new Error('Struktur akhir PDF tidak valid.');
  if(/\/(?:JavaScript|JS|OpenAction|AA|Launch|EmbeddedFile|RichMedia|XFA)\b/i.test(rawPdf))throw new Error('PDF memuat penanda active content atau embedded action yang tidak diizinkan. Ekspor ulang sebagai PDF statis.');
  const folderId=getLearningFolderId_(),folder=DriveApp.getFolderById(folderId),blob=Utilities.newBlob(bytes,MimeType.PDF,name);let file=null;
  assertMpsDriveFileTreePrivate_(folder,'Folder Learning');
  let catalogSheet=null,catalogRow=0;
  try{
    file=folder.createFile(blob);
    file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Akses PDF baru tidak dapat dipastikan PRIVATE.');
    catalogSheet=getMpsContentSheet_(MPS_LEARNING_CATALOG.sheet,MPS_LEARNING_CATALOG.headers);
    const row=[file.getId(),sheetText_(title),sheetText_(category),sheetText_(level),sheetText_(description),Math.round(order),status,new Date()];
    upsertMpsContentRow_(catalogSheet,file.getId(),row);
  }catch(err){
    const rollbackErrors=[];
    if(catalogSheet&&file)try{catalogRow=findMpsContentRow_(catalogSheet,file.getId());if(catalogRow)catalogSheet.deleteRow(catalogRow);}catch(e){rollbackErrors.push('metadata katalog: '+safeErrorMessage_(e));}
    if(file)try{file.setTrashed(true);}catch(e){rollbackErrors.push('file PDF privat: '+safeErrorMessage_(e));}
    if(rollbackErrors.length)throw new Error('Upload Learning gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Super Admin perlu memeriksa folder Learning dan katalog sebelum mencoba ulang.');
    throw new Error('Upload Learning gagal; file sementara dan perubahan katalog berhasil dibatalkan: '+safeErrorMessage_(err));
  }
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'LEARNING_PDF_UPLOADED',file.getId(),'SUCCESS','PDF privat diunggah ke folder Learning; ukuran '+bytes.length+' byte.');
  return {ok:true,fileId:file.getId(),name:file.getName(),message:'PDF berhasil diunggah ke folder Learning privat dan masuk katalog.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}
function apiAdminDeleteLearningFile(session,fileId) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_learning_delete_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),5,900,'Penghapusan PDF Learning terlalu sering. Coba lagi dalam 15 menit.');
  const id=String(fileId||'').trim();if(!/^[A-Za-z0-9_-]{15,}$/.test(id))throw new Error('File ID tidak valid.');
  const folderId=getLearningFolderId_(),folder=DriveApp.getFolderById(folderId),file=DriveApp.getFileById(id);
  if(file.isTrashed()||file.getMimeType()!==MimeType.PDF)throw new Error('File bukan PDF Learning aktif.');
  assertMpsDriveFileTreePrivate_(folder,'Folder Learning');
  assertMpsDriveFileTreePrivate_(file,'Learning PDF');
  let inFolder=false,parents=file.getParents();while(parents.hasNext())if(parents.next().getId()===folderId)inFolder=true;
  if(!inFolder)throw new Error('File berada di luar folder Learning; penghapusan ditolak.');
  const name=file.getName();if(/^MPS Market Pulse/i.test(name))throw new Error('File Market Pulse dan backup-nya dilindungi dari Learning Manager.');
  file.setTrashed(true);
  // Keep catalog metadata/status so restoring from Drive Trash preserves Draft/Hidden/Published state.
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'LEARNING_PDF_TRASHED',id,'SUCCESS','PDF dipindahkan ke Trash Drive; metadata katalog dipertahankan agar status akses tetap sama jika file dipulihkan.');
  return {ok:true,message:'PDF dipindahkan ke Trash Drive. File dapat dipulihkan dari Trash.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}
function apiAdminValidateMarketPulseUpload(session,payload) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_pulse_validate_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),10,60,'Validasi Market Pulse terlalu sering. Coba lagi sebentar.');
  payload=payload||{};
  const name=clean_(payload.name,120);if(!/\.html?$/i.test(name))throw new Error('Pilih file HTML Market Pulse yang asli.');
  const encoded=String(payload.base64||'');if(!encoded||encoded.length>Math.ceil(MPS.maxPulseDataBytes*4/3)+16)throw new Error('File Market Pulse kosong atau melebihi batas 1 MB.');
  let bytes,source;try{bytes=Utilities.base64Decode(encoded);source=Utilities.newBlob(bytes,'text/html',name).getDataAsString('UTF-8');}catch(e){throw new Error('File HTML tidak dapat dibaca.');}
  if(!bytes||bytes.length>MPS.maxPulseDataBytes)throw new Error('Ukuran file Market Pulse maksimal 1 MB.');
  const checked=validateMarketPulseSource_(source);
  return {ok:true,name:name,size:bytes.length,stats:checked.stats,groups:checked.groups,endDate:checked.endDate,asOf:checked.asOf,threshold:checked.threshold,message:'Validasi berhasil. Dataset belum dipublikasikan.'};
}

function apiAdminUploadMarketPulse(session,payload) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_pulse_publish_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),3,900,'Publikasi Market Pulse terlalu sering. Coba lagi dalam 15 menit.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{return adminUploadMarketPulseCore_(session,payload);}finally{lock.releaseLock();}
}
function adminUploadMarketPulseCore_(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const name=clean_(payload.name,120);if(!/\.html?$/i.test(name))throw new Error('Pilih file HTML Market Pulse yang asli.');
  const encoded=String(payload.base64||'');if(!encoded||encoded.length>Math.ceil(MPS.maxPulseDataBytes*4/3)+16)throw new Error('File Market Pulse kosong atau melebihi batas 1 MB.');
  let bytes,source;try{bytes=Utilities.base64Decode(encoded);source=Utilities.newBlob(bytes,'text/html',name).getDataAsString('UTF-8');}catch(e){throw new Error('File HTML tidak dapat dibaca.');}
  if(!bytes||bytes.length>MPS.maxPulseDataBytes)throw new Error('Ukuran file Market Pulse maksimal 1 MB.');
  const validated=validateMarketPulseSource_(source);
  const folderId=getLearningFolderId_(),folder=DriveApp.getFolderById(folderId);
  if(String(folder.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Folder Learning tidak PRIVATE. Amankan folder sebelum memperbarui Market Pulse.');
  const matches=folder.getFilesByName('MPS Market Pulse Data.html');
  let oldFile=null;if(matches.hasNext()){oldFile=matches.next();if(matches.hasNext())throw new Error('Ada lebih dari satu file aktif Pulse. Bereskan duplikasi sebelum upload baru.');if(String(oldFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('File Pulse lama tidak PRIVATE. Amankan file sebelum menggantinya.');}
  const stamp=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyyMMdd-HHmmss')+'-'+Utilities.getUuid().slice(0,6);
  const canonicalName='MPS Market Pulse Data.html',backupName='MPS Market Pulse Backup '+stamp+'.html';
  let newFile=null;
  try{
    if(oldFile)oldFile.setName(backupName);
    newFile=folder.createFile(Utilities.newBlob(bytes,'text/html',canonicalName));
    newFile.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(newFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Akses file baru tidak dapat dipastikan PRIVATE.');
    if(newFile.getSize()!==bytes.length)throw new Error('Ukuran file baru tidak cocok setelah disimpan.');
    const active=folder.getFilesByName(canonicalName);
    if(!active.hasNext()||active.next().getId()!==newFile.getId()||active.hasNext())throw new Error('Jumlah atau identitas file aktif Market Pulse tidak cocok setelah publikasi.');
    if(oldFile&&String(oldFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Backup Market Pulse lama tidak lagi PRIVATE.');
  }catch(err){
    const rollbackErrors=[];
    // createFile/setName can succeed in Drive and still lose the response. Reconcile by
    // canonical filename and the retained old-file ID, not only by local return values.
    try{
      const candidates=folder.getFilesByName(canonicalName);
      while(candidates.hasNext()){
        const candidate=candidates.next();
        if(oldFile&&candidate.getId()===oldFile.getId())continue;
        if(candidate.isTrashed())continue;
        try{candidate.setTrashed(true);}catch(cleanupErr){
          if(!candidate.isTrashed())rollbackErrors.push('file baru '+candidate.getId()+' tidak berhasil dipindahkan ke Trash: '+safeErrorMessage_(cleanupErr));
        }
        if(!candidate.isTrashed())rollbackErrors.push('file baru '+candidate.getId()+' masih aktif setelah upaya cleanup.');
      }
    }catch(cleanupErr){rollbackErrors.push('pemeriksaan/cleanup file baru tidak dapat dipastikan: '+safeErrorMessage_(cleanupErr));}
    if(oldFile){
      try{
        if(oldFile.getName()!==canonicalName){
          try{oldFile.setName(canonicalName);}catch(renameErr){
            if(oldFile.getName()!==canonicalName)throw renameErr;
          }
        }
        if(oldFile.getName()!==canonicalName||oldFile.isTrashed())throw new Error('Nama atau status file lama tidak pulih ke keadaan aktif.');
        if(String(oldFile.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('File lama tidak lagi PRIVATE.');
      }catch(restoreErr){rollbackErrors.push('file lama gagal dipulihkan ke nama aktif: '+safeErrorMessage_(restoreErr));}
    }
    try{
      const remaining=folder.getFilesByName(canonicalName);let count=0,remainingId='';
      while(remaining.hasNext()){const item=remaining.next();if(!item.isTrashed()){count++;remainingId=item.getId();}}
      const expectedCount=oldFile?1:0;
      if(count!==expectedCount||(oldFile&&remainingId!==oldFile.getId()))rollbackErrors.push('verifikasi file aktif gagal: ditemukan '+count+' file; jumlah yang diharapkan '+expectedCount+'.');
    }catch(verifyErr){rollbackErrors.push('verifikasi akhir rollback tidak dapat dipastikan: '+safeErrorMessage_(verifyErr));}
    if(rollbackErrors.length)throw new Error('Publikasi Market Pulse gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Periksa folder Learning sebelum mencoba ulang.');
    throw new Error('Publikasi Market Pulse gagal; versi sebelumnya berhasil dipulihkan: '+safeErrorMessage_(err));
  }
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'MARKET_PULSE_DATA_PUBLISHED',newFile.getId(),'SUCCESS','Dataset tervalidasi dipublikasikan; akhir data '+validated.data.dataEnd+'; versi sebelumnya '+(oldFile?backupName:'tidak ada')+'.');
  return {ok:true,fileId:newFile.getId(),endDate:validated.data.dataEnd,asOf:validated.data.asOf,slots:validated.stats.totalSlots,emptySlots:validated.stats.emptySlots,backup:oldFile?backupName:'',message:'Dataset Market Pulse lolos validasi dan berhasil dipublikasikan. Versi sebelumnya disimpan sebagai backup privat.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}



function apiMemberSetLearningProgress(session,fileId,completed) {
  const member=requireVipPortal_(session,'Learning Room');
  consumeRateLimit_('mps_learning_progress_'+sha256_(member.memberId).slice(0,24),20,60,
    'Pembaruan progres terlalu sering. Tunggu satu menit lalu coba kembali.');
  const id=String(fileId||'').trim();if(!/^[A-Za-z0-9_-]{15,}$/.test(id))throw new Error('File materi tidak valid.');
  const visible=listLearningFiles_(member.memberId,false).files.some(f=>f.id===id);if(!visible)throw new Error('Materi tidak tersedia untuk member ini.');
  const sh=getMpsContentSheet_(MPS_LEARNING_PROGRESS.sheet,MPS_LEARNING_PROGRESS.headers),done=completed===true||String(completed)==='true',now=new Date(),record=[member.memberId,id,done,done?now:'',now];
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{let row=0;if(sh.getLastRow()>1){const vals=sh.getRange(2,1,sh.getLastRow()-1,2).getDisplayValues();for(let i=0;i<vals.length;i++)if(vals[i][0]===member.memberId&&vals[i][1]===id){row=i+2;break;}}
    if(row)sh.getRange(row,1,1,5).setValues([record]);else sh.appendRow(record);
  }finally{lock.releaseLock();}
  return {ok:true,completed:done,message:done?'Materi ditandai selesai.':'Status progres diperbarui.'};
}

function apiGetLearningFile(session, fileId) {
  const member=requireVipPortal_(session,'Learning Room');
  consumeRateLimit_('mps_learning_file_'+sha256_(member.memberId).slice(0,24),8,60,
    'Unduhan materi terlalu sering. Tunggu satu menit lalu coba kembali.');
  const id = String(fileId || '').trim();
  if (!/^[A-Za-z0-9_-]{15,}$/.test(id)) throw new Error('File materi tidak valid.');
  // Direct API calls must obey the same Published catalog filter as the visible list.
  const visible=listLearningFiles_(member.memberId,false).files.some(function(item){return item.id===id;});
  if(!visible)throw new Error('Materi tidak tersedia untuk member ini.');
  const folderId = getLearningFolderId_();
  const file = DriveApp.getFileById(id);
  assertMpsDriveFileTreePrivate_(file,'Learning PDF');
  if (file.isTrashed() || file.getMimeType() !== MimeType.PDF || file.getSize() > MPS.maxLearningFileBytes) {
    throw new Error('File tidak tersedia atau melebihi batas ukuran 8 MB.');
  }
  let inFolder = false;
  const parents = file.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folderId) inFolder = true;
  if (!inFolder) throw new Error('Akses file tidak diizinkan.');
  const bytes = file.getBlob().getBytes();
  const prefix = bytes.slice(0, 5).map(function(b) { return (b + 256) % 256; });
  if (prefix.join(',') !== '37,80,68,70,45') throw new Error('Isi file bukan PDF yang valid.');
  return { ok: true, name: file.getName(), mimeType: 'application/pdf', base64: Utilities.base64Encode(bytes) };
}
function apiAdminGetLearningFile(session, fileId) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_learning_file_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),8,60,'Unduhan file Learning admin terlalu sering. Coba lagi sebentar.');
  const id = String(fileId || '').trim();
  if (!/^[A-Za-z0-9_-]{15,}$/.test(id)) throw new Error('File materi tidak valid.');
  const folderId = getLearningFolderId_();
  const folder = DriveApp.getFolderById(folderId);
  if(String(folder.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Folder Learning tidak PRIVATE. Akses file admin dihentikan sampai folder diamankan.');
  const file = DriveApp.getFileById(id);
  assertMpsDriveFileTreePrivate_(file,'Learning PDF');
  if (file.isTrashed() || file.getMimeType() !== MimeType.PDF || file.getSize() > MPS.maxLearningFileBytes) {
    throw new Error('File tidak tersedia atau melebihi batas ukuran 8 MB.');
  }
  let inFolder = false;
  const parents = file.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folderId) inFolder = true;
  if (!inFolder) throw new Error('Akses file tidak diizinkan.');
  const bytes = file.getBlob().getBytes();
  const prefix = bytes.slice(0, 5).map(function(b) { return (b + 256) % 256; });
  if (prefix.join(',') !== '37,80,68,70,45') throw new Error('Isi file bukan PDF yang valid.');
  return { ok: true, name: file.getName(), mimeType: 'application/pdf', base64: Utilities.base64Encode(bytes) };
}
function assertMpsDriveFolderTreePrivate_(folder,label) {
  if(!folder||typeof folder.getId!=='function'||typeof folder.getParents!=='function')throw new Error('Struktur folder '+String(label||'MPS')+' tidak dapat diverifikasi. Akses dihentikan.');
  const seen={},stack=[folder],name=String(label||'MPS Drive folder');
  while(stack.length) {
    const current=stack.pop(),id=String(current.getId()||'');
    if(!id)throw new Error('ID folder '+name+' tidak dapat diverifikasi. Akses dihentikan.');
    if(seen[id])continue;
    seen[id]=true;
    if(typeof current.getSharingAccess!=='function'||String(current.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Folder '+name+' atau folder induknya tidak PRIVATE. Akses dihentikan.');
    const parents=current.getParents();
    while(parents.hasNext())stack.push(parents.next());
  }
  return true;
}

function getLearningFolderId_() {
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty('MPS_LEARNING_FOLDER_ID');
  const proofFolderId = props.getProperty('MPS_PROOF_FOLDER_ID');
  if (!folderId) throw new Error('Folder materi Learning belum dikonfigurasi admin.');
  if (folderId === proofFolderId) throw new Error('Folder Learning wajib terpisah dari folder bukti deposit.');
  const folder=DriveApp.getFolderById(folderId);
  assertMpsDriveFolderTreePrivate_(folder,'Learning');
  return folderId;
}


/**
 * Market Pulse privat. Sumber data HTML disimpan di folder Learning privat
 * dengan nama persis "MPS Market Pulse Data.html". API hanya mengirim data
 * setelah sesi member lolos requireMember_().
 */
function apiGetMarketPulse(session) {
  const member=requireVipPortal_(session,'Market Pulse');
  // Dataset historis berukuran hingga 1 MB; batasi pembacaan Drive per member.
  consumeRateLimit_('mps_market_pulse_'+sha256_(member.memberId).slice(0,24),20,60,
    'Refresh Market Pulse terlalu sering. Tunggu satu menit lalu coba kembali.');
  return getMarketPulseData_();
}

/** Preview khusus admin. Tetap wajib memiliki sesi admin yang sah di backend. */
function apiAdminGetMarketPulse(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_market_pulse_admin_'+String(admin.role||'ADMIN'),30,60,
    'Preview Market Pulse terlalu sering. Tunggu satu menit lalu coba kembali.');
  return getMarketPulseData_();
}

/** Membaca dan memvalidasi sumber data Pulse privat yang sama untuk member/admin. */
function validateMarketPulseSource_(source) {
  const text=String(source||'');
  if(!text||text.length>MPS.maxPulseDataBytes)throw new Error('File data Market Pulse kosong atau melebihi batas 1 MB.');
  const match=text.match(/const\s+D\s*=\s*(\{[\s\S]*?\})\s*,\s*TH\s*=\s*5\s*;/);
  if(!match)throw new Error('Struktur MPS MARKET PULSE tidak dikenali. Gunakan file hasil konversi XAUUSD M5.');
  let data;try{data=JSON.parse(match[1]);}catch(err){throw new Error('Data MPS MARKET PULSE tidak valid sebagai JSON.');}
  const expectedKeys='asOf,dataEnd,dataStart,instrument,periods,source,timeframe,timezone';
  if(!data||Object.keys(data).sort().join(',')!==expectedKeys)throw new Error('Properti dataset MPS MARKET PULSE tidak sesuai skema.');
  if(data.instrument!=='XAUUSD'||data.timeframe!=='M5'||data.timezone!=='Asia/Jakarta')throw new Error('Dataset wajib XAUUSD M5 dengan zona waktu WIB (UTC+7).');
  const allowedSources=[{provider:'Binance Spot',symbol:'PAXGUSDT',description:'Gold-market proxy; not a broker forex XAUUSD feed.'},{provider:'MPS Admin Dataset',symbol:'XAUUSD',description:'Chrono Heatmap Pro XAUUSD M5 dataset supplied by MPS admin; provenance not independently verified.'}];
  if(!data.source||Object.keys(data.source).sort().join(',')!=='description,provider,symbol'||!allowedSources.some(function(s){return s.provider===data.source.provider&&s.symbol===data.source.symbol&&s.description===data.source.description;}))throw new Error('Provenance dataset tidak termasuk daftar yang diizinkan MPS (Binance Spot PAXGUSDT atau MPS Admin Dataset).');
  function validWibTimestamp(value,candleBoundary){
    const m=typeof value==='string'?value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\+07:00$/):null;
    if(!m)return false;
    const y=Number(m[1]),month=Number(m[2]),day=Number(m[3]),hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]);
    const wall= new Date(Date.UTC(y,month-1,day,hour,minute,second));
    if(wall.getUTCFullYear()!==y||wall.getUTCMonth()!==month-1||wall.getUTCDate()!==day||wall.getUTCHours()!==hour||wall.getUTCMinutes()!==minute||wall.getUTCSeconds()!==second)return false;
    if(candleBoundary&&(minute%5!==0||second!==0))return false;
    return new Date(value).getTime()===wall.getTime()-7*60*60*1000;
  }
  if(!validWibTimestamp(data.dataStart,true)||!validWibTimestamp(data.dataEnd,true)||!validWibTimestamp(data.asOf,false))throw new Error('Rentang waktu dataset tidak valid atau bukan WIB.');
  const startMs=new Date(data.dataStart).getTime(),endMs=new Date(data.dataEnd).getTime(),asOfMs=new Date(data.asOf).getTime();
  if(startMs>endMs||endMs>asOfMs)throw new Error('Urutan waktu data awal, akhir, dan waktu pembuatan tidak valid.');
  if(!Array.isArray(data.periods)||data.periods.length!==3)throw new Error('Dataset harus memiliki tepat tiga periode: 1, 2, dan 4 bulan.');
  const expected=[{days:30,label:'1 Bulan'},{days:60,label:'2 Bulan'},{days:120,label:'4 Bulan'}];
  const stats={totalSlots:0,emptySlots:0,groups:1};
  data.periods.forEach(function(period,index){
    if(!period||Object.keys(period).sort().join(',')!=='days,label,slots'||period.days!==expected[index].days||period.label!==expected[index].label)throw new Error('Urutan atau label periode Market Pulse tidak sesuai.');
    if(!Array.isArray(period.slots)||period.slots.length!==288)throw new Error('Setiap periode M5 wajib memiliki 288 slot waktu WIB.');
    period.slots.forEach(function(pair){
      if(!Array.isArray(pair)||pair.length!==2||pair.some(function(v){return !Number.isSafeInteger(v)||v<0;})||pair[0]+pair[1]>period.days)throw new Error('Jumlah candle UP/DOWN pada slot tidak valid.');
      stats.totalSlots++;if(pair[0]===0&&pair[1]===0)stats.emptySlots++;
    });
  });
  const groups=[{pair:'XAUUSD',timeframe:'M5',slots:stats.totalSlots,emptySlots:stats.emptySlots,periods:expected.map(function(x){return x.label;})}];
  return {ok:true,data:data,threshold:5,stats:stats,groups:groups,endDate:data.dataEnd,asOf:data.asOf};
}

function getMarketPulseData_() {
  const folderId=getLearningFolderId_(),folder=DriveApp.getFolderById(folderId);
  // The file-level PRIVATE flag is not a substitute for checking inherited access
  // on its parent folder. Fail closed before enumerating or reading Pulse data.
  if(String(folder.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Folder Learning tidak PRIVATE. Akses Market Pulse dihentikan sampai folder diamankan.');
  const files=folder.getFilesByName('MPS Market Pulse Data.html');
  if(!files.hasNext())throw new Error('Data Market Pulse belum dipasang admin. Hubungi admin MPS.');
  const file=files.next();if(files.hasNext())throw new Error('Ditemukan lebih dari satu file data Pulse. Admin perlu menyisakan satu file dengan nama yang ditentukan.');
  if(file.isTrashed()||file.getSize()>MPS.maxPulseDataBytes)throw new Error('File data Market Pulse tidak tersedia atau melebihi batas 1 MB.');
  const mime=String(file.getMimeType()||'').toLowerCase();if(mime&&mime!=='text/html'&&mime!=='text/plain'&&mime!=='application/octet-stream')throw new Error('Format file data Market Pulse tidak sesuai.');
  if(String(file.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('File Market Pulse tidak PRIVATE. Admin harus mengamankan file sebelum member dapat mengaksesnya.');
  return validateMarketPulseSource_(file.getBlob().getDataAsString('UTF-8'));
}

/** Public dashboard: hanya agregat, tidak pernah mengirim nama/ID/Telegram member. */
function buildMpsDashboard_() {
  const sheet=getMemberSheet_(),last=sheet.getLastRow();
  const out={ok:true,totalMembers:0,totalSuccessful:0,pendingDeposit:0,countries:[],monthly:[],generatedAt:new Date().toISOString()};
  if(last<2)return out;
  const rows=sheet.getRange(2,1,last-1,MPS.headers.length).getValues();
  const countries={},monthly={};
  rows.forEach(function(r){const id=String(r[MPS_COL.id-1]||'').trim();if(!/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(id))return;out.totalMembers++;const rs=String(r[MPS_COL.registrationStatus-1]||''),ds=String(r[MPS_COL.depositStatus-1]||'');if(ds==='Menunggu verifikasi')out.pendingDeposit++;if(rs!=='Berhasil'||ds!=='Disetujui')return;out.totalSuccessful++;const c=clean_(r[MPS_COL.country-1],60)||'Tidak diketahui';countries[c]=(countries[c]||0)+1;const d=r[MPS_COL.registeredAt-1];if(d instanceof Date&&!isNaN(d.getTime())){const k=Utilities.formatDate(d,Session.getScriptTimeZone(),'yyyy-MM');monthly[k]=(monthly[k]||0)+1;}});
  out.countries=Object.keys(countries).map(k=>({country:k,count:countries[k]})).sort((a,b)=>b.count-a.count||a.country.localeCompare(b.country));
  out.monthly=Object.keys(monthly).sort().map(k=>({month:k,count:monthly[k]}));return out;
}
function apiGetDashboard(session) {
  const member=requireVipPortal_(session,'Dashboard');
  consumeRateLimit_('mps_dashboard_'+sha256_(member.memberId).slice(0,24),20,60,
    'Permintaan dashboard terlalu sering. Tunggu satu menit lalu coba kembali.');
  // Member hanya menerima statistik komunitas yang sudah terverifikasi.
  // Jangan kirim jumlah pendaftaran/deposit tertunda atau total aplikasi internal.
  const d = buildMpsDashboard_();
  return {ok:true,totalMembers:d.totalSuccessful,totalSuccessful:d.totalSuccessful,
    countries:d.countries,monthly:d.monthly,generatedAt:d.generatedAt};
}
function apiAdminGetDashboard(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_dashboard_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),30,60,'Permintaan dashboard admin terlalu sering. Coba lagi sebentar.');
  return buildMpsDashboard_();
}
function apiGetHeatmap(session) {
  const member=requireVipPortal_(session,'Heatmap');
  consumeRateLimit_('mps_heatmap_'+sha256_(member.memberId).slice(0,24),20,60,
    'Permintaan heatmap terlalu sering. Tunggu satu menit lalu coba kembali.');
  const d=buildMpsDashboard_();return {ok:true,countries:d.countries,totalSuccessful:d.totalSuccessful};
}
function apiAdminGetHeatmap(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_heatmap_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),30,60,'Permintaan heatmap admin terlalu sering. Coba lagi sebentar.');
  const d=buildMpsDashboard_();return {ok:true,countries:d.countries,totalSuccessful:d.totalSuccessful};
}

/** Telegram setup/testing functions are restricted to the script owner/admin flow. */
function setupTelegram_() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('MPS_TELEGRAM_BOT_TOKEN');
  if (!token || token.indexOf(':') < 1) throw new Error('MPS_TELEGRAM_BOT_TOKEN belum ada atau tidak valid.');
  const adminChatId = String(props.getProperty('MPS_TELEGRAM_CHAT_ID') || props.getProperty('MPS_TELEGRAM_ADMIN_CHAT_ID') || props.getProperty('MPS_ADMIN_TELEGRAM_CHAT_ID') || '').trim();
  const vipChatId = String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID') || '').trim();
  if (!/^-?\d+$/.test(adminChatId)) throw new Error('MPS_TELEGRAM_CHAT_ID admin wajib diisi manual dengan chat ID admin yang sudah diverifikasi.');
  if (vipChatId && !/^-?\d+$/.test(vipChatId)) throw new Error('MPS_TELEGRAM_VIP_CHAT_ID tidak valid.');
  // Fail closed: never point Telegram at a deployment whose durable webhook/VIP stores are incomplete.
  assertMpsTelegramWebhookStorageReady_();
  // Fail closed: production operator must provision a fresh 64-character hex secret.
  // Do not silently generate/replace credentials during webhook setup.
  const webhookSecret = String(props.getProperty('MPS_TELEGRAM_WEBHOOK_SECRET') || '').trim();
  if (!/^[A-Fa-f0-9]{64}$/.test(webhookSecret)) {
    throw new Error('MPS_TELEGRAM_WEBHOOK_SECRET wajib diisi manual dengan tepat 64 karakter heksadesimal (0-9, A-F). Buat secret baru sebelum setup webhook.');
  }
  const base = 'https://api.telegram.org/bot' + token + '/';
  const meResp=UrlFetchApp.fetch(base+'getMe',{muteHttpExceptions:true}),meData=parseTelegramResponse_(meResp);
  if(!meData.ok||!meData.result||!meData.result.username)throw new Error('Username bot Telegram tidak dapat diverifikasi.');
  const botUsername=String(meData.result.username);props.setProperty('MPS_TELEGRAM_BOT_USERNAME',botUsername);
  const infoResp = UrlFetchApp.fetch(base + 'getWebhookInfo', { muteHttpExceptions: true });
  const info = parseTelegramResponse_(infoResp);
  if (!info.ok) throw new Error('Tidak dapat memeriksa konfigurasi webhook Telegram.');
  const webAppUrl = ScriptApp.getService().getUrl();
  if (!webAppUrl) throw new Error('Deploy Web App MPS terlebih dahulu sebelum mengaktifkan webhook Telegram.');
  // Apps Script doPost tidak mengekspos header request Telegram; secret dikirim lewat query 'mpsw'.
  const webhookUrl = webAppUrl.replace(/\/+$/, '') + '?mpsw=' + encodeURIComponent(webhookSecret);
  const setResp = UrlFetchApp.fetch(base + 'setWebhook', {
    method: 'post',
    payload: {
      url: webhookUrl,
      secret_token: webhookSecret,
      max_connections: 1,
      allowed_updates: JSON.stringify(['message', 'chat_member', 'my_chat_member', 'chat_join_request'])
    },
    muteHttpExceptions: true
  });
  const setResult = parseTelegramResponse_(setResp);
  if (!setResult.ok) throw new Error('Telegram menolak pemasangan webhook: ' + (setResult.description || 'kesalahan tidak diketahui'));
  const test = sendTelegram_('✅ Koneksi webhook Telegram MPS v4.8.2 berhasil.');
  if (!test.ok) throw new Error('Webhook aktif, tetapi pesan uji admin gagal: ' + test.error);
  recordMpsAudit_('ADMIN','TELEGRAM_SETUP','TELEGRAM_WEBHOOK_CONFIGURED','BOT','SUCCESS','Webhook Telegram diperbarui; URL dan token webhook tidak dicatat.');
  return { ok: true, message: vipChatId
    ? 'Webhook aktif. Chat ID admin dan grup VIP sudah terkonfigurasi.'
    : 'Webhook aktif. Kirim /start@'+botUsername+' di grup VIP resmi, lalu periksa dan konfirmasi kandidat grup dari panel admin.' };
}

function createMpsTelegramGasJournal_(config) {
  config = config || {};
  var spreadsheetId = String(config.spreadsheetId || '').trim();
  var sheetName = String(config.sheetName || 'MPS Telegram Update Journal');
  var lockWaitMs = Number(config.lockWaitMs || 10000);
  var leaseMs = Number(config.leaseMs || 600000);
  if (!spreadsheetId) throw new Error('JOURNAL_SPREADSHEET_ID_REQUIRED');
  if (!/^[A-Za-z0-9 _-]{1,120}$/.test(sheetName)) throw new Error('INVALID_JOURNAL_SHEET_NAME');
  if (!(lockWaitMs > 0 && lockWaitMs <= 30000) || !(leaseMs >= 60000 && leaseMs <= 1800000)) {
    throw new Error('INVALID_JOURNAL_TIMING');
  }

  var headers = [
    'Update ID', 'Update Type', 'Payload SHA-256', 'State',
    'First Seen At', 'Last Attempt At', 'Attempt Count',
    'Lease Expires At', 'Claim Token', 'Completed At',
    'Effect Keys JSON', 'Last Error Code'
  ];
  var allowedStates = { RECEIVED: true, PROCESSING: true, RETRYABLE: true, DONE: true, REVIEW: true };
  var allowedUpdateTypes = { CHAT_JOIN_REQUEST: true, CHAT_MEMBER: true, BOT_CHAT_MEMBER: true, MESSAGE: true, OTHER: true };

  function withLock_(fn) {
    var lock = LockService.getScriptLock();
    lock.waitLock(lockWaitMs);
    try { return fn(); } finally { lock.releaseLock(); }
  }

  function getSheet_() {
    var ss = SpreadsheetApp.openById(spreadsheetId);
    var sheet = ss && ss.getSheetByName(sheetName);
    if (!sheet) throw new Error('JOURNAL_SHEET_MISSING');
    var actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    if (sheet.getLastColumn() !== headers.length || actual.join('\u001f') !== headers.join('\u001f')) throw new Error('JOURNAL_SCHEMA_MISMATCH');
    return sheet;
  }

  function validateId_(value) {
    if (typeof value === 'number') {
      if (!isFinite(value) || Math.floor(value) !== value || value < 0 || value > 9007199254740991) {
        throw new Error('INVALID_UPDATE_ID');
      }
      return String(value);
    }
    var id = String(value == null ? '' : value);
    if (!/^(0|[1-9]\d{0,19})$/.test(id)) throw new Error('INVALID_UPDATE_ID');
    return id;
  }

  function canonicalize_(value) {
    if (Array.isArray(value)) return value.map(canonicalize_);
    if (value && typeof value === 'object') {
      var normalized = {};
      Object.keys(value).sort().forEach(function(key) { normalized[key] = canonicalize_(value[key]); });
      return normalized;
    }
    return value;
  }

  function digest_(value) {
    var raw;
    try { raw = JSON.stringify(canonicalize_(value)); } catch (err) { throw new Error('INVALID_UPDATE_PAYLOAD'); }
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
    return bytes.map(function(b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
  }

  function classify_(update) {
    if (update.chat_join_request) return 'CHAT_JOIN_REQUEST';
    if (update.chat_member) return 'CHAT_MEMBER';
    if (update.my_chat_member) return 'BOT_CHAT_MEMBER';
    if (update.message) return 'MESSAGE';
    return 'OTHER';
  }

  function sanitizeCode_(code) {
    var value = String(code == null ? '' : code).toUpperCase();
    return /^[A-Z0-9_]{1,40}$/.test(value) ? value : 'UNCLASSIFIED';
  }

  function normalizeEffects_(keys) {
    if (!Array.isArray(keys)) throw new Error('INVALID_EFFECT_KEYS');
    var clean = [];
    keys.forEach(function(key) {
      var value = String(key == null ? '' : key);
      if (!/^[A-Za-z0-9:_-]{1,80}$/.test(value)) throw new Error('INVALID_EFFECT_KEY');
      if (clean.indexOf(value) < 0) clean.push(value);
    });
    return clean.slice(-20);
  }

  function findRow_(sheet, id) {
    var last = sheet.getLastRow();
    if (last < 2) return 0;
    var ids = sheet.getRange(2, 1, last - 1, 1).getDisplayValues();
    var found = 0;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) {
        if (found) throw new Error('JOURNAL_DUPLICATE_UPDATE_ID');
        found = i + 2;
      }
    }
    return found;
  }

  function readRecord_(sheet, row) {
    var v = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
    var record = {
      updateId: String(v[0] || ''),
      updateType: String(v[1] || ''),
      payloadHash: String(v[2] || ''),
      state: String(v[3] || ''),
      firstSeenAt: Number(v[4] || 0),
      lastAttemptAt: Number(v[5] || 0),
      attemptCount: Number(v[6] || 0),
      leaseExpiresAt: Number(v[7] || 0),
      claimToken: String(v[8] || ''),
      completedAt: Number(v[9] || 0),
      effectKeys: [],
      lastErrorCode: String(v[11] || '')
    };
    try { record.effectKeys = normalizeEffects_(v[10] ? JSON.parse(String(v[10])) : []); } catch (err) {
      throw new Error('JOURNAL_EFFECT_KEYS_CORRUPT');
    }
    var validId = false;
    try { validId = validateId_(record.updateId) === record.updateId; } catch (idErr) { validId = false; }
    var processingValid = record.state !== 'PROCESSING' ||
      (!!record.claimToken && record.leaseExpiresAt > record.lastAttemptAt);
    var attemptsValid = isFinite(record.attemptCount) && Math.floor(record.attemptCount) === record.attemptCount &&
      (record.state === 'RECEIVED' ? record.attemptCount >= 0 : record.attemptCount >= 1);
    var lastAttemptValid = isFinite(record.lastAttemptAt) &&
      (record.state === 'RECEIVED' ? record.lastAttemptAt >= 0 : record.lastAttemptAt > 0);
    var terminalValid = record.state === 'PROCESSING' ||
      (!record.claimToken && record.leaseExpiresAt === 0);
    var completionValid = record.state === 'DONE' ? record.completedAt > 0 : record.completedAt === 0;
    var errorValid = !record.lastErrorCode || /^[A-Z0-9_]{1,40}$/.test(record.lastErrorCode);
    if (!validId || !/^[a-f0-9]{64}$/.test(record.payloadHash) ||
        !allowedStates[record.state] || !allowedUpdateTypes[record.updateType] ||
        !isFinite(record.firstSeenAt) || record.firstSeenAt <= 0 ||
        !lastAttemptValid || !isFinite(record.leaseExpiresAt) || !isFinite(record.completedAt) ||
        !attemptsValid || !processingValid || !terminalValid || !completionValid || !errorValid) {
      throw new Error('JOURNAL_ROW_CORRUPT');
    }
    return record;
  }

  function writeRecord_(sheet, row, record) {
    var values = [[
      record.updateId, record.updateType, record.payloadHash, record.state,
      record.firstSeenAt, record.lastAttemptAt, record.attemptCount,
      record.leaseExpiresAt, record.claimToken || '', record.completedAt || '',
      JSON.stringify(record.effectKeys || []), record.lastErrorCode || ''
    ]];
    var target = row || (sheet.getLastRow() + 1);
    sheet.getRange(target, 1, 1, 1).setNumberFormat('@');
    sheet.getRange(target, 1, 1, headers.length).setValues(values);
    SpreadsheetApp.flush();
  }

  function claim(update, now) {
    now = now == null ? Date.now() : Number(now);
    if (!isFinite(now)) throw new Error('INVALID_TIMESTAMP');
    if (!update || typeof update !== 'object') throw new Error('INVALID_UPDATE_PAYLOAD');
    var id = validateId_(update.update_id);
    var hash = digest_(update);
    return withLock_(function() {
      var sheet = getSheet_();
      var rowNumber = findRow_(sheet, id);
      var existing = rowNumber ? readRecord_(sheet, rowNumber) : null;
      if (existing && existing.payloadHash !== hash) {
        existing.state = 'REVIEW';
        existing.completedAt = 0;
        existing.leaseExpiresAt = 0;
        existing.claimToken = '';
        existing.lastErrorCode = 'PAYLOAD_HASH_MISMATCH';
        writeRecord_(sheet, rowNumber, existing);
        return { outcome: 'MANUAL_REVIEW' };
      }
      if (existing && existing.state === 'DONE') return { outcome: 'DUPLICATE_DONE' };
      if (existing && existing.state === 'REVIEW') return { outcome: 'MANUAL_REVIEW' };
      if (existing && existing.state === 'PROCESSING' && existing.leaseExpiresAt > now) {
        return { outcome: 'BUSY' };
      }
      var recovered = !!(existing && (existing.state === 'PROCESSING' || existing.state === 'RETRYABLE'));
      var record = {
        updateId: id,
        updateType: classify_(update),
        payloadHash: hash,
        state: 'PROCESSING',
        firstSeenAt: existing ? existing.firstSeenAt : now,
        lastAttemptAt: now,
        attemptCount: existing ? existing.attemptCount + 1 : 1,
        leaseExpiresAt: now + leaseMs,
        claimToken: String(Utilities.getUuid()),
        completedAt: 0,
        effectKeys: existing ? existing.effectKeys : [],
        lastErrorCode: ''
      };
      if (!record.claimToken) throw new Error('CLAIM_TOKEN_UNAVAILABLE');
      writeRecord_(sheet, rowNumber, record);
      return { outcome: 'CLAIMED', recovered: recovered, row: record };
    });
  }

  function transition_(idValue, claimToken, now, state, errorCode, effectKeys) {
    var id = validateId_(idValue);
    now = now == null ? Date.now() : Number(now);
    if (!isFinite(now)) throw new Error('INVALID_TIMESTAMP');
    return withLock_(function() {
      var sheet = getSheet_();
      var rowNumber = findRow_(sheet, id);
      if (!rowNumber) throw new Error('STALE_OR_INVALID_CLAIM');
      var record = readRecord_(sheet, rowNumber);
      if (record.state !== 'PROCESSING' || !claimToken ||
          record.claimToken !== String(claimToken) || record.leaseExpiresAt <= now) {
        throw new Error('STALE_OR_INVALID_CLAIM');
      }
      record.state = state;
      record.leaseExpiresAt = 0;
      record.claimToken = '';
      if (state === 'DONE') {
        record.completedAt = now;
        record.effectKeys = normalizeEffects_(record.effectKeys.concat(effectKeys || []));
        record.lastErrorCode = '';
      } else {
        record.lastErrorCode = sanitizeCode_(errorCode);
      }
      writeRecord_(sheet, rowNumber, record);
      return record;
    });
  }

  return {
    claim: claim,
    finish: function(id, token, now, effectKeys) {
      return transition_(id, token, now, 'DONE', '', effectKeys || []);
    },
    retry: function(id, token, now, errorCode) {
      return transition_(id, token, now, 'RETRYABLE', errorCode || 'TRANSIENT', []);
    },
    review: function(id, token, now, errorCode) {
      return transition_(id, token, now, 'REVIEW', errorCode || 'AMBIGUOUS', []);
    }
  };
}

function processTelegramUpdate_(update) {
  if(!update||typeof update!=='object'||Array.isArray(update))throw new Error('Telegram update tidak valid.');
  const spreadsheetId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
  if(!spreadsheetId)throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_TELEGRAM_JOURNAL');
  const journal=createMpsTelegramGasJournal_({spreadsheetId:spreadsheetId,sheetName:MPS_TELEGRAM_UPDATE_JOURNAL.sheet});
  const claim=journal.claim(update,Date.now());
  if(!claim||!claim.outcome)throw new Error('TELEGRAM_UPDATE_JOURNAL_INVALID_RESULT');
  if(claim.outcome==='DUPLICATE_DONE')return;
  if(claim.outcome==='BUSY')throw new Error('Telegram update sedang diproses oleh eksekusi lain. Coba lagi.');
  if(claim.outcome==='MANUAL_REVIEW'){
    enqueueMpsTelegramUpdateReview_(update,'PAYLOAD_OR_STATE_REVIEW');
    return;
  }
  if(claim.outcome!=='CLAIMED'||!claim.row||!claim.row.claimToken)throw new Error('TELEGRAM_UPDATE_JOURNAL_CLAIM_FAILED');
  const replaySafeTypes=['CHAT_JOIN_REQUEST','CHAT_MEMBER','BOT_CHAT_MEMBER','MESSAGE','OTHER'];
  const updateType=String(claim.row.updateType||'');
  if(replaySafeTypes.indexOf(updateType)<0||Number(claim.row.attemptCount)>=5){
    journal.review(update.update_id,claim.row.claimToken,Date.now(),replaySafeTypes.indexOf(updateType)<0?'UNSUPPORTED_UPDATE_TYPE':'MAX_RETRIES_EXCEEDED');
    enqueueMpsTelegramUpdateReview_(update,replaySafeTypes.indexOf(updateType)<0?'UNSUPPORTED_UPDATE_TYPE':'MAX_RETRIES_EXCEEDED');
    return;
  }
  try{
    processTelegramUpdateCore_(update);
  }catch(err){
    const code=mpsTelegramUpdateErrorCode_(err);
    if(err&&err.ambiguousExternalOutcome===true){
      journal.review(update.update_id,claim.row.claimToken,Date.now(),'AMBIGUOUS_EXTERNAL_OUTCOME');
      enqueueMpsTelegramUpdateReview_(update,'AMBIGUOUS_EXTERNAL_OUTCOME');
      return;
    }
    // Every allowlisted handler has its own durable transition, replay guard,
    // Telegram read-back, or task key. The journal retry only re-enters those
    // reconciliation paths; it does not blindly repeat an unkeyed side effect.
    journal.retry(update.update_id,claim.row.claimToken,Date.now(),code);
    throw err;
  }
  journal.finish(update.update_id,claim.row.claimToken,Date.now(),[]);
}
function mpsTelegramUpdateErrorCode_(err) {
  const message=String(err&&err.message||err);
  if(message.indexOf('TELEGRAM_MESSAGE_QUEUE_FAILED:')===0)return 'MESSAGE_QUEUE_FAILED';
  if(message.indexOf('VIP_JOIN_NOTICE_QUEUE_FAILED:')===0)return 'JOIN_NOTICE_QUEUE_FAILED';
  if(message.indexOf('VIP_TRANSITION_')===0)return 'VIP_TRANSITION_FAILED';
  if(message.indexOf('VIP_FOLLOWUP_')===0)return 'VIP_FOLLOWUP_FAILED';
  return 'HANDLER_FAILED';
}
function enqueueMpsTelegramUpdateReview_(update,reason) {
  const updateId=String(update&&update.update_id!=null?update.update_id:'UNKNOWN');
  const updateType=update&&update.chat_join_request?'CHAT_JOIN_REQUEST':update&&update.chat_member?'CHAT_MEMBER':update&&update.my_chat_member?'BOT_CHAT_MEMBER':update&&update.message?'MESSAGE':'OTHER';
  const code=String(reason||'MANUAL_REVIEW').replace(/[^A-Z0-9_]/gi,'_').toUpperCase().slice(0,40)||'MANUAL_REVIEW';
  const taskKey='telegram:update-review:'+sha256_(updateId+':'+updateType+':'+code).slice(0,40);
  const queued=enqueueMpsVipFollowup_({
    taskKey:taskKey,intentKey:taskKey,action:'ADMIN_ALERT',
    alertText:'⚠️ MPS Telegram webhook memerlukan pemeriksaan manual. Update ID: '+updateId+'. Jenis: '+updateType+'. Kode: '+code+'. Payload pribadi tidak disimpan pada notifikasi.'
  });
  if(!queued||queued.ok!==true)throw new Error('TELEGRAM_UPDATE_REVIEW_ALERT_NOT_DURABLE');
  runMpsVipFollowupQueue_(5);
  return true;
}

function enqueueMpsTelegramMessage_(update,chatId,effectName,action,message) {
  const updateId=update&&update.update_id;
  const validUpdateId=(typeof updateId==='number'&&Number.isSafeInteger(updateId)&&updateId>=0)||(typeof updateId==='string'&&/^(0|[1-9]\d{0,19})$/.test(updateId));
  if(!validUpdateId)throw new Error('TELEGRAM_MESSAGE_UPDATE_ID_INVALID');
  const target=String(chatId||''),kind=String(action||''),effect=String(effectName||'');
  if(!/^[a-z0-9_-]{1,64}$/.test(effect)||!['SEND_DM','SEND_MESSAGE'].includes(kind)||!String(message||''))throw new Error('TELEGRAM_MESSAGE_TASK_INVALID');
  if(kind==='SEND_DM'&&!/^[0-9]{1,20}$/.test(target))throw new Error('TELEGRAM_DM_TARGET_INVALID');
  if(kind==='SEND_MESSAGE'&&!/^-?[0-9]{1,20}$/.test(target))throw new Error('TELEGRAM_MESSAGE_TARGET_INVALID');
  const taskKey='telegram:'+kind.toLowerCase()+':'+sha256_(String(updateId)+':'+effect+':'+target);
  try{
    const queued=enqueueMpsVipFollowup_({
      taskKey:taskKey,intentKey:taskKey,action:kind,
      groupId:target,telegramUserId:kind==='SEND_DM'?target:'',alertText:String(message).slice(0,3900)
    });
    runMpsVipFollowupQueue_(5);
    return queued;
  }catch(err){throw new Error('TELEGRAM_MESSAGE_QUEUE_FAILED:'+safeErrorMessage_(err));}
}

function processTelegramUpdateCore_(update) {
  if (!update || typeof update !== 'object') return;
  const updateId=update.update_id;
  // Only new message updates may trigger bot commands; edited_message is not a fresh command.
  const msg=update.message;
  if(msg&&msg.chat){
    const chat=msg.chat;
    if((chat.type==='group'||chat.type==='supergroup')&&/\/start(?:@[A-Za-z0-9_]+)?(?:\s|$)/i.test(String(msg.text||''))){
      if(String(chat.title||'').trim().toLowerCase()==='mps vip community'){
        // Only a current group creator/admin may nominate the VIP chat.
        const props=PropertiesService.getScriptProperties(),botToken=props.getProperty('MPS_TELEGRAM_BOT_TOKEN');
        const senderId=msg.from&&msg.from.id;
        if(!botToken||!senderId||!Number.isSafeInteger(Number(senderId)))return;
        const senderResp=UrlFetchApp.fetch('https://api.telegram.org/bot'+botToken+'/getChatMember',{method:'post',payload:{chat_id:String(chat.id),user_id:String(senderId)},muteHttpExceptions:true});
        const senderData=parseTelegramResponse_(senderResp),senderStatus=senderData.ok&&senderData.result?String(senderData.result.status||''):'';
        if(!['creator','administrator'].includes(senderStatus))return;
        const candidateLock=LockService.getScriptLock();candidateLock.waitLock(5000);
        try{props.setProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_ID',String(chat.id));props.setProperty('MPS_TELEGRAM_VIP_CHAT_CANDIDATE_TITLE',clean_(chat.title,120));}finally{candidateLock.releaseLock();}
        enqueueMpsTelegramMessage_(update,String(chat.id),'group-start-candidate','SEND_MESSAGE','Permintaan koneksi grup diterima. Admin MPS harus memeriksa dan mengonfirmasi ID grup sebelum undangan VIP diaktifkan.');
      }
      return;
    }
    if(chat.type==='private'&&msg.from&&/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([A-Fa-f0-9]{40,64}))?/.test(String(msg.text||''))){
      const match=String(msg.text||'').match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([A-Fa-f0-9]{40,64}))?/),token=match&&match[1];
      if(!token){enqueueMpsTelegramMessage_(update,String(chat.id),'private-start-welcome','SEND_DM','Selamat datang di MPS. Untuk verifikasi pendaftaran, buka kembali formulir MPS lalu tekan Hubungkan Telegram.');}
      else verifyTelegramLinkFromUpdate_(token,msg,update);
    }
  }
  if(update.chat_join_request)processVipJoinRequest_(update.chat_join_request,update);
  const memberUpdate=update.chat_member;
  if(memberUpdate&&memberUpdate.chat&&memberUpdate.new_chat_member&&memberUpdate.new_chat_member.user){
    const chatId=String(memberUpdate.chat.id),userId=String(memberUpdate.new_chat_member.user.id),newMember=memberUpdate.new_chat_member,status=String(newMember.status||'');
    if(chatId===String(PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||''))processMpsVipChatMemberEvent_(update,memberUpdate);
  }
  const botUpdate=update.my_chat_member;
  if(botUpdate&&botUpdate.chat&&botUpdate.new_chat_member){
    const chatId=String(botUpdate.chat.id),status=String(botUpdate.new_chat_member.status||''),configured=String(PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
    if(chatId===configured){
      const canInvite=botUpdate.new_chat_member.can_invite_users===true,healthy=status==='administrator'&&canInvite;
      recordMpsTelegramAuditOnce_('update:'+String(updateId),'bot-permission:'+chatId,new Date(Number(botUpdate.date)*1000),'TELEGRAM','BOT','BOT_GROUP_PERMISSION_CHANGED',chatId,healthy?'SUCCESS':'WARNING','Status bot pada grup berubah menjadi '+clean_(status,30)+'; izin undang anggota: '+(canInvite?'aktif':'tidak aktif atau tidak diketahui')+'.');
      if(!healthy){
        const alertKey='telegram:bot-permission:'+sha256_(String(updateId)+':'+chatId);
        enqueueMpsVipFollowup_({taskKey:alertKey,intentKey:alertKey,action:'ADMIN_ALERT',groupId:chatId,alertText:'⚠️ PERINGATAN MPS: status/izin bot pada VIP Community berubah. Status: '+clean_(status,30)+'. Izin mengundang anggota: '+(canInvite?'aktif':'tidak aktif/tidak diketahui')+'. Periksa pengaturan admin bot.'});
        runMpsVipFollowupQueue_(5);
      }
    }
  }
}

function processVipJoinRequest_(request,update) {
  const props=PropertiesService.getScriptProperties(),configuredGroup=String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
  const chatId=String(request.chat&&request.chat.id||''),userId=String(request.from&&request.from.id||'');
  if(!configuredGroup||chatId!==configuredGroup||!userId)return true;
  const token=props.getProperty('MPS_TELEGRAM_BOT_TOKEN');if(!token)throw new Error('Token bot Telegram belum tersedia.');
  if(request.from&&request.from.is_bot){
    const response=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/declineChatJoinRequest',{method:'post',payload:{chat_id:chatId,user_id:userId},muteHttpExceptions:true});
    const rejected=parseTelegramResponse_(response);if(!rejected.ok&&!/USER_ALREADY_PARTICIPANT|request.*not found|no.*request/i.test(String(rejected.description||'')))throw new Error(rejected.description||'Permintaan bot tidak dapat ditolak.');
    return true;
  }
  const access=getTelegramAccessSheet_(),accessRow=findUniqueMpsTransitionRow_(access,2,userId);let allowed=false,memberId='';
  if(accessRow){
    const a=access.getRange(accessRow,1,1,11).getValues()[0];memberId=String(a[0]||'');
    const invite=request.invite_link&&typeof request.invite_link==='object'?request.invite_link:{};
    const inviteUrl=String(invite.invite_link||''),requestDate=Number(request.date);
    const inviteExpiryMs=new Date(a[8]).getTime(),inviteExpiry=Number.isFinite(inviteExpiryMs)?Math.floor(inviteExpiryMs/1000):NaN;
    const inviteBound=invite.creates_join_request===true&&!!inviteUrl&&inviteUrl===String(a[7]||'')&&
      Number.isSafeInteger(requestDate)&&requestDate>0&&Number.isFinite(inviteExpiry)&&inviteExpiry>requestDate;
    if(inviteBound&&/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(memberId)&&String(a[1])===userId&&String(a[2])===userId){
      const memberSheet=getMemberSheet_(),memberRow=findUniqueMpsTransitionRow_(memberSheet,MPS_COL.id,memberId);
      if(memberRow){const m=memberSheet.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];allowed=String(m[MPS_COL.registrationStatus-1])==='Berhasil'&&(String(m[MPS_COL.depositStatus-1])==='Disetujui'||memberHasActiveEntitlement_(m))&&hasActiveMpsVipEntitlement_(memberId);}
    }
  }
  if(allowed){
    // Telegram may have approved the previous delivery even if Apps Script timed out.
    try{
      const check=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/getChatMember',{method:'post',payload:{chat_id:chatId,user_id:userId},muteHttpExceptions:true});
      const statusData=parseTelegramResponse_(check),status=statusData.ok&&statusData.result?String(statusData.result.status||''):'';
      if(status==='member'||status==='administrator'||status==='creator'||(status==='restricted'&&statusData.result.is_member===true)){
        // Status changes are applied only from the original chat_member update.
        enqueueMpsVipJoinRequestNotice_(request,update,true);
        return true;
      }
    }catch(checkErr){if(String(checkErr&&checkErr.message||checkErr).indexOf('VIP_JOIN_NOTICE_QUEUE_FAILED:')===0)throw checkErr;console.error('VIP join idempotency check: '+safeErrorMessage_(checkErr));}
  }
  const method=allowed?'approveChatJoinRequest':'declineChatJoinRequest';
  const resp=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'post',payload:{chat_id:chatId,user_id:userId},muteHttpExceptions:true});
  const result=parseTelegramResponse_(resp);
  if(!result.ok){
    try{
      const retryCheck=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/getChatMember',{method:'post',payload:{chat_id:chatId,user_id:userId},muteHttpExceptions:true});
      const state=parseTelegramResponse_(retryCheck),status=state.ok&&state.result?String(state.result.status||''):'';
      if(status==='member'||status==='administrator'||status==='creator'||(status==='restricted'&&state.result.is_member===true)){if(allowed)enqueueMpsVipJoinRequestNotice_(request,update,true);return true;}
      if(!allowed&&(status==='left'||status==='kicked')){recordMpsTelegramAuditOnce_('join-request:'+chatId+':'+userId+':'+String(request.date||''),'already-declined',new Date(Number(request.date)*1000),'TELEGRAM',userId,'VIP_JOIN_ALREADY_DECLINED',userId,'SUCCESS','Permintaan join sudah tidak aktif saat webhook dicoba ulang.');enqueueMpsVipJoinRequestNotice_(request,update,false);return true;}
      if(allowed&&(status==='left'||status==='kicked')&&/USER_ID_INVALID|request.*not found|no.*join request/i.test(String(result.description||''))){recordMpsTelegramAuditOnce_('join-request:'+chatId+':'+userId+':'+String(request.date||''),'already-closed',new Date(Number(request.date)*1000),'TELEGRAM',memberId,'VIP_JOIN_REQUEST_ALREADY_CLOSED',memberId,'SUCCESS','Telegram tidak lagi memiliki join request aktif; tidak ada akses grup yang diberikan.');return true;}
    }catch(checkErr){if(String(checkErr&&checkErr.message||checkErr).indexOf('VIP_JOIN_NOTICE_QUEUE_FAILED:')===0)throw checkErr;if(!allowed&&/USER_ID_INVALID|user.*not found|chat.*not found/i.test(String(result.description||'')))return true;}
    if(!allowed&&/USER_ID_INVALID|request.*not found|no.*join request/i.test(String(result.description||'')))return true;
    throw new Error(result.description||'Telegram join request gagal diproses.');
  }
  if(allowed){
    // Approval is not a membership-state event; wait for Telegram chat_member.
    enqueueMpsVipJoinRequestNotice_(request,update,true);
  }else{
    enqueueMpsVipJoinRequestNotice_(request,update,false);
  }
  return true;
}

function enqueueMpsVipJoinRequestNotice_(request,update,approved) {
  const chatId=String(request.chat&&request.chat.id||''),telegramUserId=String(request.user_chat_id||request.from&&request.from.id||'');
  if(!chatId||!/^[0-9]{1,20}$/.test(telegramUserId))throw new Error('VIP_JOIN_NOTICE_IDENTITY_INVALID');
  const requestDate=Number(request.date),updateId=update&&update.update_id;
  const source=Number.isSafeInteger(requestDate)&&requestDate>0?'date:'+requestDate:
    (updateId!==undefined&&updateId!==null?'update:'+String(updateId):'');
  if(!source)throw new Error('VIP_JOIN_NOTICE_SOURCE_ID_REQUIRED');
  const inviteUrl=String(request.invite_link&&request.invite_link.invite_link||'');
  const intentKey='telegram:join-request:'+sha256_(chatId+':'+String(request.from&&request.from.id||'')+':'+source+':'+inviteUrl);
  const message=approved
    ?'✅ Permintaan bergabung Anda sudah disetujui. Selamat datang di MPS VIP Community.'
    :'Permintaan bergabung belum dapat disetujui. Pastikan Telegram sudah terhubung dan status member MPS sudah Berhasil.';
  try{
    const queued=enqueueMpsVipFollowup_({
      taskKey:intentKey+':member-notice',intentKey:intentKey,action:'SEND_DM',
      groupId:chatId,telegramUserId:telegramUserId,alertText:message
    });
    // Ambiguous DM delivery is quarantined by the worker; it is never blindly resent.
    runMpsVipFollowupQueue_(5);
    return queued;
  }catch(err){throw new Error('VIP_JOIN_NOTICE_QUEUE_FAILED:'+safeErrorMessage_(err));}
}

function verifyTelegramLinkFromUpdate_(token,msg,update) {
  const hash=sha256_(token),links=getMpsMemberLinksSheet_(),row=findMpsMemberLinkRow_(links,hash);
  if(!row){enqueueMpsTelegramMessage_(update,String(msg.chat.id),'link-not-found','SEND_DM','Tautan verifikasi tidak ditemukan. Buat tautan baru dari portal MPS.');return false;}
  const v=links.getRange(row,1,1,MPS_MEMBER_LINKS.headers.length).getValues()[0];
  if(!String(v[4]||'')&&String(v[5]||''))return verifyTelegramApplication_(row,v,msg,update);
  return verifyTelegramLinkLegacy_(token,msg,update);
}
function enqueueMpsTelegramLinkConfirmation_(tokenHash,chatId,message) {
  if(!/^[0-9]{1,20}$/.test(String(chatId||'')))throw new Error('TELEGRAM_LINK_NOTICE_CHAT_INVALID');
  const digest=sha256_(String(tokenHash||''));
  if(!/^[a-f0-9]{64}$/i.test(digest))throw new Error('TELEGRAM_LINK_NOTICE_KEY_INVALID');
  const taskKey='telegram-link-confirmation:'+digest.slice(0,40);
  // Called only while verification already owns ScriptLock. Queue text is generic:
  // no raw token, PIN, invite URL, or unrestricted admin note is persisted.
  return enqueueMpsVipFollowup_({taskKey:taskKey,intentKey:taskKey,action:'SEND_DM',
    groupId:String(chatId||''),telegramUserId:String(chatId||''),alertText:String(message||'')},true);
}

function verifyTelegramApplication_(linkRow,link,msg,update) {
  const chatId=String(msg.chat&&msg.chat.id||''),userId=String(msg.from&&msg.from.id||''),appRef=String(link[5]||'');
  if(!userId||userId!==chatId){
    if(/^[0-9]{1,20}$/.test(chatId))enqueueMpsTelegramMessage_(update,chatId,'link-private-chat-required','SEND_DM','Verifikasi harus dilakukan melalui chat pribadi bot MPS.');
    return false;
  }
  consumeRateLimit_('mps_tg_verify_'+sha256_(userId).slice(0,20),10,900,'Terlalu banyak percobaan verifikasi Telegram. Coba lagi 15 menit.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  let appSheet=null,appRow=0,appSnapshot=null,depSheet=null,depRow=0,depSnapshot=null,access=null,accessRow=0,accessSnapshot=null,accessCreated=false,linkSheet=null,actualLinkRow=0,linkSnapshot=null,committed=false,failureMessage='',failureReason='';
  try{
    linkSheet=getMpsMemberLinksSheet_();actualLinkRow=findMpsMemberLinkRow_(linkSheet,String(link[0]||''));if(!actualLinkRow)throw new Error('Token verifikasi tidak ditemukan.');
    const fresh=linkSheet.getRange(actualLinkRow,1,1,MPS_MEMBER_LINKS.headers.length).getValues()[0];linkSnapshot=fresh.slice();
    // Reconcile a replay only for the exact Telegram identity that consumed this one-time link.
    if(String(fresh[3])==='Terverifikasi'){
      if(String(fresh[6]||'')!==userId||String(fresh[7]||'')!==chatId)throw new Error('Tautan verifikasi sudah digunakan oleh akun Telegram lain.');
      const replayAccess=getTelegramAccessSheet_(),replayAccessRow=findTelegramAccessByUserId_(replayAccess,userId);
      if(!replayAccessRow)throw new Error('Rekonsiliasi tautan gagal: akses Telegram tersimpan tidak ditemukan.');
      const replayAccessData=replayAccess.getRange(replayAccessRow,1,1,11).getValues()[0];
      if(String(replayAccessData[0]||'')!==appRef||String(replayAccessData[1]||'')!==userId||String(replayAccessData[2]||'')!==chatId)throw new Error('Rekonsiliasi tautan gagal: identitas akses Telegram tidak cocok.');
      const replayApps=getMpsApplicationsSheet_(),replayAppRow=findMpsApplicationRow_(replayApps,appRef);
      if(!replayAppRow)throw new Error('Rekonsiliasi tautan gagal: Application Ref tidak ditemukan.');
      const replayApp=replayApps.getRange(replayAppRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
      if(String(replayApp[0]||'')!==appRef||String(replayApp[10]||'')!=='Terverifikasi'||String(replayApp[11]||'')!==userId||String(replayApp[12]||'')!==chatId)throw new Error('Rekonsiliasi tautan gagal: pengajuan tidak terikat pada identitas Telegram yang sama.');
      enqueueMpsTelegramLinkConfirmation_(String(fresh[0]||''),chatId,'✅ Telegram berhasil terhubung ke pengajuan MPS. Admin akan memeriksa identitas dan bukti pembayaran/deposit sesuai paket. Member ID belum diterbitkan. ID Member hanya dibuat setelah Admin menyetujui data dan pembayaran.');
      return true;
    }
    if(String(fresh[3])!=='Menunggu'||!(fresh[2] instanceof Date)||fresh[2].getTime()<=Date.now())throw new Error('Tautan verifikasi kedaluwarsa atau sudah digunakan.');
    appSheet=getMpsApplicationsSheet_();appRow=findMpsApplicationRow_(appSheet,appRef);if(!appRow)throw new Error('Application Ref tidak ditemukan.');
    appSnapshot=appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    const plans=getMpsMembershipPlansSheet_(),planRow=findMpsPlanRow_(plans,appRef);
    if(!planRow)throw new Error('Ledger paket pendaftaran tidak ditemukan.');
    const plan=plans.getRange(planRow,1,1,MPS_MEMBERSHIP_PLANS.headers.length).getValues()[0],planType=String(plan[1]||'');
    if(!['REGULAR','ACTIVE_IB'].includes(planType))throw new Error('Jenis paket pendaftaran tidak valid.');
    const currentAppStatus=String(appSnapshot[7]||'');
    const prePaymentStatus=planType==='REGULAR'?'Menunggu Pembayaran':'Menunggu Deposit';
    const isPrePaymentStatus=currentAppStatus===prePaymentStatus;
    const allowedAppStatuses=planType==='REGULAR'?['Menunggu Pembayaran','Pembayaran Dikirim','Menunggu Validasi Admin']:['Menunggu Deposit','Deposit Dikirim','Menunggu Validasi Admin'];
    if(!allowedAppStatuses.includes(currentAppStatus))throw new Error('Pendaftaran tidak sedang menunggu verifikasi Telegram.');
    const supplied=normalizeTelegram_(msg.from.username?'@'+msg.from.username:'');const registered=normalizeTelegram_(appSnapshot[3]||'');
    if(registered&&registered.replace(/^@/,'').toLowerCase()!==supplied.replace(/^@/,'').toLowerCase())throw new Error('Username Telegram berbeda dari data pendaftaran. Hubungi admin untuk koreksi.');
    if(planType==='ACTIVE_IB'&&!isPrePaymentStatus){
      depSheet=getMpsDepositsSheet_();depRow=findMpsDepositRow_(depSheet,appRef);if(!depRow)throw new Error('Data deposit Exness tidak ditemukan.');
      depSnapshot=depSheet.getRange(depRow,1,1,MPS_DEPOSITS.headers.length).getValues()[0];
      if(!['Menunggu Telegram','Menunggu Validasi Admin'].includes(String(depSnapshot[9]||'')))throw new Error('Status deposit Exness tidak mengizinkan verifikasi Telegram.');
    }else if(planType==='REGULAR'&&!isPrePaymentStatus){
      if(Number(plan[3]||0)!==100000||String(plan[7]||'')!=='Menunggu Validasi Pembayaran')throw new Error('Paket Regular belum memiliki pembayaran QRIS yang menunggu validasi.');
      const regularPayments=getMpsRegularPaymentsSheet_(),regularPaymentRow=findMpsRegularPaymentRow_(regularPayments,appRef);
      if(!regularPaymentRow)throw new Error('Bukti pembayaran QRIS Regular tidak ditemukan.');
      const regularPayment=regularPayments.getRange(regularPaymentRow,1,1,MPS_REGULAR_PAYMENTS.headers.length).getValues()[0];
      if(Number(regularPayment[3]||0)!==100000||String(regularPayment[7]||'')!=='Menunggu Validasi')throw new Error('Status bukti QRIS Regular tidak mengizinkan verifikasi Telegram.');
    }
    access=getTelegramAccessSheet_();const existingUser=findTelegramAccessByUserId_(access,userId);
    if(existingUser){const old=access.getRange(existingUser,1,1,11).getValues()[0];if(String(old[0])!==appRef)throw new Error('Akun Telegram ini sudah terhubung ke pengajuan lain.');accessRow=existingUser;accessSnapshot=old;}
    else{accessRow=findTelegramAccessByMemberId_(access,appRef);if(accessRow){accessSnapshot=access.getRange(accessRow,1,1,11).getValues()[0];if(String(accessSnapshot[1]||'')&&String(accessSnapshot[1])!==userId)throw new Error('Pengajuan ini sudah terhubung ke akun Telegram lain.');}}
    const username=String(msg.from.username||''),first=clean_(msg.from.first_name,80),now=new Date(),rowData=[appRef,userId,chatId,sheetText_(normalizeTelegram_(username?'@'+username:'')),sheetText_(first),now,'Menunggu persetujuan','','','',''];
    if(accessRow)access.getRange(accessRow,1,1,11).setValues([rowData]);else{access.appendRow(rowData);accessRow=access.getLastRow();accessCreated=true;}
    linkSheet.getRange(actualLinkRow,4).setValue('Terverifikasi');linkSheet.getRange(actualLinkRow,7,1,5).setValues([[userId,chatId,sheetText_(username),sheetText_(first),now]]);
    appSheet.getRange(appRow,4).setValue(sheetText_(normalizeTelegram_(username?'@'+username:'')));
    appSheet.getRange(appRow,11,1,3).setValues([['Terverifikasi',userId,chatId]]);
    appSheet.getRange(appRow,8).setValue(isPrePaymentStatus?currentAppStatus:'Menunggu Validasi Admin');
    appSheet.getRange(appRow,15).setValue(now);
    if(planType==='ACTIVE_IB'&&depSheet)depSheet.getRange(depRow,10,1,4).setValues([['Menunggu Validasi Admin',userId,chatId,now]]);
    enqueueMpsTelegramLinkConfirmation_(String(fresh[0]||''),chatId,'✅ Telegram berhasil terhubung ke pengajuan MPS. Selesaikan tahap pembayaran sesuai paket; Admin akan memeriksa data dan pembayaran. Member ID hanya diterbitkan setelah persetujuan Admin.');
    committed=true;
  }catch(err){
    const rollbackErrors=[];
    if(accessCreated&&access&&accessRow)try{access.deleteRow(accessRow);}catch(e){rollbackErrors.push('akses Telegram baru: '+safeErrorMessage_(e));}
    else if(access&&accessRow&&accessSnapshot)try{access.getRange(accessRow,1,1,11).setValues([accessSnapshot]);}catch(e){rollbackErrors.push('akses Telegram: '+safeErrorMessage_(e));}
    if(depSheet&&depRow&&depSnapshot)try{depSheet.getRange(depRow,1,1,depSnapshot.length).setValues([depSnapshot]);}catch(e){rollbackErrors.push('deposit: '+safeErrorMessage_(e));}
    if(appSheet&&appRow&&appSnapshot)try{appSheet.getRange(appRow,1,1,appSnapshot.length).setValues([appSnapshot]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
    if(linkSheet&&actualLinkRow&&linkSnapshot)try{linkSheet.getRange(actualLinkRow,1,1,linkSnapshot.length).setValues([linkSnapshot]);}catch(e){rollbackErrors.push('tautan Telegram: '+safeErrorMessage_(e));}
    if(rollbackErrors.length)throw new Error('Verifikasi Telegram gagal: '+safeErrorMessage_(err)+'. Rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Hentikan pemrosesan ulang dan lakukan rekonsiliasi manual.');
    failureReason=safeErrorMessage_(err);
    failureMessage='Tautan verifikasi belum dapat diproses. Periksa status pendaftaran atau hubungi admin MPS.';
  }finally{lock.releaseLock();}
  if(failureMessage){
    try{recordMpsAudit_('TELEGRAM',appRef,'TELEGRAM_LINK_REJECTED',appRef,'FAILED',failureReason||'Alasan tidak tercatat.');}catch(auditErr){console.error('Audit penolakan tautan Telegram gagal.');}
    if(/^[0-9]{1,20}$/.test(chatId))enqueueMpsTelegramMessage_(update,chatId,'link-verification-result','SEND_DM',failureMessage+(failureReason&&PropertiesService.getScriptProperties().getProperty('MPS_DEBUG_LINK_REASON')==='1'?' [Alasan uji: '+failureReason+']':''));
    return false;
  }
  if(committed){recordMpsAudit_('TELEGRAM',appRef,'TELEGRAM_LINKED',appRef,'SUCCESS','Akun Telegram diverifikasi untuk Application Ref; Member ID belum diterbitkan.');try{runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Telegram link confirmation queue drain deferred: '+safeErrorMessage_(queueErr));}}
  return committed;
}

function verifyTelegramLinkLegacy_(token,msg,update) {
  const tokenHash=sha256_(token),sh=getMpsMemberLinksSheet_(),lock=LockService.getScriptLock();
  lock.waitLock(10000);
  let verifiedMemberId='',chatId=String(msg.chat&&msg.chat.id||''),committed=false,failureMessage='';
  let access=null,accessRow=0,accessSnapshot=null,accessCreatedRow=0,memberSheet=null,memberRow=0,memberSnapshot=null,appSheet=null,appRow=0,appSnapshot=null,linkSnapshot=null;
  try{
    const row=findMpsMemberLinkRow_(sh,tokenHash);
    if(!row){failureMessage='Tautan verifikasi tidak ditemukan. Kembali ke website MPS dan buat tautan baru.';throw new Error('MPS_TELEGRAM_LINK_NOT_FOUND');}
    const v=sh.getRange(row,1,1,MPS_MEMBER_LINKS.headers.length).getValues()[0];linkSnapshot=v.slice();
    const userId=String(msg.from&&msg.from.id||'');if(!userId||userId!==chatId){failureMessage='Verifikasi harus dilakukan melalui chat pribadi bot MPS.';throw new Error('MPS_TELEGRAM_PRIVATE_CHAT_REQUIRED');}
    // A consumed token is a successful replay only for its original user and private chat.
    if(v[3]==='Terverifikasi'){
      if(String(v[6]||'')!==userId||String(v[7]||'')!==chatId){failureMessage='Tautan verifikasi sudah digunakan oleh akun Telegram lain.';throw new Error('MPS_TELEGRAM_LINK_IDENTITY_MISMATCH');}
      const replayAccess=getTelegramAccessSheet_(),replayAccessRow=findTelegramAccessByUserId_(replayAccess,userId);
      if(!replayAccessRow){failureMessage='Rekonsiliasi tautan gagal: akses Telegram tersimpan tidak ditemukan.';throw new Error('MPS_TELEGRAM_LINK_ACCESS_MISSING');}
      const replayAccessData=replayAccess.getRange(replayAccessRow,1,1,11).getValues()[0];
      if(String(replayAccessData[0]||'')!==String(v[4]||'')||String(replayAccessData[1]||'')!==userId||String(replayAccessData[2]||'')!==chatId){failureMessage='Rekonsiliasi tautan gagal: identitas akses Telegram tidak cocok.';throw new Error('MPS_TELEGRAM_LINK_ACCESS_MISMATCH');}
      memberSheet=getMemberSheet_();memberRow=findMemberById_(memberSheet,String(v[4]||''));
      if(!memberRow){failureMessage='Rekonsiliasi tautan gagal: data member tidak ditemukan.';throw new Error('MPS_TELEGRAM_LINK_MEMBER_MISSING');}
      if(String(v[5]||'')){
        appSheet=getMpsApplicationsSheet_();appRow=findMpsApplicationRow_(appSheet,String(v[5]));
        if(!appRow){failureMessage='Rekonsiliasi tautan gagal: Application Ref tidak ditemukan.';throw new Error('MPS_TELEGRAM_LINK_APPLICATION_MISSING');}
        const replayApp=appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
        if(String(replayApp[0]||'')!==String(v[5])||String(replayApp[10]||'')!=='Terverifikasi'||String(replayApp[11]||'')!==userId||String(replayApp[12]||'')!==chatId){failureMessage='Rekonsiliasi tautan gagal: pengajuan tidak terikat pada identitas Telegram yang sama.';throw new Error('MPS_TELEGRAM_LINK_APPLICATION_MISMATCH');}
      }
      enqueueMpsTelegramLinkConfirmation_(String(v[0]||''),chatId,'✅ Telegram berhasil terhubung ke pendaftaran MPS. Admin akan memeriksa identitas dan bukti deposit. Jangan bagikan tautan verifikasi kepada siapa pun.');
      return true;
    }
    if(!(v[2] instanceof Date)||v[2].getTime()<=Date.now()||v[3]!=='Menunggu'){
      if(v[3]==='Menunggu'&&v[2] instanceof Date&&v[2].getTime()<=Date.now()){sh.getRange(row,4).setValue('Expired');linkSnapshot[3]='Expired';}
      failureMessage='Tautan verifikasi sudah kedaluwarsa atau pernah digunakan. Minta tautan baru melalui website MPS.';throw new Error('MPS_TELEGRAM_LINK_EXPIRED');
    }
    const memberId=String(v[4]||'');verifiedMemberId=memberId;
    access=getTelegramAccessSheet_();const existingUser=findTelegramAccessByUserId_(access,userId);
    if(existingUser){const existingMember=String(access.getRange(existingUser,1).getDisplayValue()||'');if(existingMember!==memberId)throw new Error('Akun Telegram ini sudah terhubung ke member lain.');accessRow=existingUser;}
    else accessRow=findTelegramAccessByMemberId_(access,memberId);
    if(accessRow)accessSnapshot=access.getRange(accessRow,1,1,11).getValues()[0];
    memberSheet=getMemberSheet_();memberRow=findMemberById_(memberSheet,memberId);if(!memberRow)throw new Error('ID Member untuk tautan Telegram tidak ditemukan.');
    memberSnapshot=memberSheet.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
    if(String(memberSnapshot[MPS_COL.depositStatus-1]||'')!=='Menunggu verifikasi')throw new Error('Status deposit tidak mengizinkan verifikasi Telegram.');
    appSheet=getMpsApplicationsSheet_();appRow=findMpsApplicationRowByMember_(appSheet,memberId);
    if(!appRow||String(appSheet.getRange(appRow,8).getDisplayValue()||'')!=='Deposit Dikirim')throw new Error('Pendaftaran tidak sedang menunggu validasi Telegram. Kirim ulang konfirmasi deposit jika diperlukan.');
    appSnapshot=appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
    const username=String(msg.from.username||''),firstName=String(msg.from.first_name||'');
    const rowData=[memberId,userId,chatId,sheetText_(normalizeTelegram_(username?'@'+username:'')),sheetText_(clean_(firstName,80)),new Date(),'Menunggu persetujuan','','','',''];
    if(existingUser){access.getRange(accessRow,3,1,4).setValues([[chatId,rowData[3],rowData[4],new Date()]]);access.getRange(accessRow,7).setValue('Menunggu persetujuan');}
    else if(accessRow)access.getRange(accessRow,1,1,rowData.length).setValues([rowData]);
    else{access.appendRow(rowData);accessCreatedRow=access.getLastRow();}
    memberSheet.getRange(memberRow,MPS_COL.telegram).setValue(sheetText_(normalizeTelegram_(username?'@'+username:'')));
    sh.getRange(row,4).setValue('Terverifikasi');sh.getRange(row,7,1,5).setValues([[userId,chatId,sheetText_(username),sheetText_(firstName),new Date()]]);
    appSheet.getRange(appRow,11,1,3).setValues([['Terverifikasi',userId,chatId]]);appSheet.getRange(appRow,15).setValue(new Date());appSheet.getRange(appRow,8).setValue('Menunggu Validasi Admin');
    if(String(memberSnapshot[MPS_COL.registrationStatus-1]||'')!=='Ditolak')memberSheet.getRange(memberRow,MPS_COL.registrationStatus).setValue('Menunggu Validasi Admin');
    enqueueMpsTelegramLinkConfirmation_(String(v[0]||''),chatId,'✅ Telegram berhasil terhubung ke pendaftaran MPS. Admin akan memeriksa identitas dan bukti deposit. Jangan bagikan tautan verifikasi kepada siapa pun.');
    committed=true;
  }catch(err){
    const rollbackErrors=[];
    if(accessCreatedRow&&access)try{access.deleteRow(accessCreatedRow);}catch(e){rollbackErrors.push('akses Telegram baru: '+safeErrorMessage_(e));}
    else if(accessRow&&accessSnapshot&&access)try{access.getRange(accessRow,1,1,11).setValues([accessSnapshot]);}catch(e){rollbackErrors.push('akses Telegram: '+safeErrorMessage_(e));}
    if(memberRow&&memberSnapshot&&memberSheet)try{memberSheet.getRange(memberRow,1,1,MPS.headers.length).setValues([memberSnapshot]);}catch(e){rollbackErrors.push('member: '+safeErrorMessage_(e));}
    if(appRow&&appSnapshot&&appSheet)try{appSheet.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).setValues([appSnapshot]);}catch(e){rollbackErrors.push('aplikasi: '+safeErrorMessage_(e));}
    if(linkSnapshot){const row=findMpsMemberLinkRow_(sh,tokenHash);if(row)try{sh.getRange(row,1,1,MPS_MEMBER_LINKS.headers.length).setValues([linkSnapshot]);}catch(e){rollbackErrors.push('tautan Telegram: '+safeErrorMessage_(e));}}
    if(rollbackErrors.length){console.error('MPS Telegram verification rollback incomplete; reconciliation required. Count='+rollbackErrors.length);failureMessage='Verifikasi belum dapat diselesaikan. Jangan gunakan ulang tautan ini; hubungi admin MPS untuk pemeriksaan.';}
    else if(!failureMessage)failureMessage='Verifikasi Telegram belum dapat diselesaikan. Periksa kembali status tautan atau hubungi admin MPS.';
  }finally{lock.releaseLock();}
  if(failureMessage){
    if(/^[0-9]{1,20}$/.test(chatId))enqueueMpsTelegramMessage_(update,chatId,'link-verification-result','SEND_DM',failureMessage);
    return false;
  }
  if(committed){
    recordMpsAudit_('TELEGRAM',verifiedMemberId,'TELEGRAM_LINKED',verifiedMemberId,'SUCCESS','Akun Telegram terverifikasi menggunakan token sekali pakai.');
    try{runMpsVipFollowupQueue_(5);}catch(queueErr){console.error('Telegram link confirmation queue drain deferred: '+safeErrorMessage_(queueErr));}
  }
  return committed;
}



function getTelegramLinksSheet_() {
  return getOrCreateTelegramSheet_('Telegram Links', ['Token Hash','Dibuat','Kedaluwarsa','Status','Telegram User ID','Chat ID','Username','Nama Depan','Dikonsumsi']);
}
function getTelegramAccessSheet_() {
  return getOrCreateTelegramSheet_('VIP Access', ['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir']);
}
function getOrCreateTelegramSheet_(name, headers) { return getMpsSheetStrict_(name,headers); }
function findTelegramLinkRow_(sheet, hash) {
  const last = sheet.getLastRow(); if (last < 2) return 0;
  const vals = sheet.getRange(2,1,last-1,1).getDisplayValues();
  for (let i=0;i<vals.length;i++) if (String(vals[i][0]) === hash) return i+2;
  return 0;
}
function getVerifiedTelegramLink_(token) {
  if (!/^[A-Fa-f0-9]{40,64}$/.test(token)) return null;
  const sh = getTelegramLinksSheet_(); const row = findTelegramLinkRow_(sh, sha256_(token)); if (!row) return null;
  const v = sh.getRange(row,1,1,9).getValues()[0];
  if (v[3] !== 'Terverifikasi' || !(v[2] instanceof Date) || v[2].getTime() <= Date.now()) return null;
  return { row:row, telegramUserId:String(v[4]), chatId:String(v[5]), username:String(v[6] || ''), firstName:String(v[7] || '') };
}
function markTelegramLinkConsumed_(row, now) { const sh=getTelegramLinksSheet_(); const hash=String(sh.getRange(row,1).getDisplayValue()||''); sh.getRange(row,4).setValue('Dipakai'); sh.getRange(row,9).setValue(now); if(hash)putMpsCacheBestEffort_('mps_tg_link_'+hash,'CONSUMED',900,'Telegram link consumption'); }
function findTelegramAccessByUserId_(sheet, userId) {
  const last=sheet.getLastRow(); if(last<2)return 0; const vals=sheet.getRange(2,2,last-1,1).getDisplayValues();
  for(let i=0;i<vals.length;i++) if(String(vals[i][0])===String(userId)) return i+2; return 0;
}
function findTelegramAccessByMemberId_(sheet, memberId) {
  const last=sheet.getLastRow(); if(last<2)return 0; const vals=sheet.getRange(2,1,last-1,1).getDisplayValues();
  for(let i=0;i<vals.length;i++) if(String(vals[i][0]).toUpperCase()===String(memberId).toUpperCase()) return i+2; return 0;
}
function telegramSendToChat_(chatId, message) {
  const token=PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_BOT_TOKEN'); if(!token||!chatId)return {ok:false};
  const r=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'post',payload:{chat_id:chatId,text:String(message||'').slice(0,3900)},muteHttpExceptions:true});
  const j=parseTelegramResponse_(r); return {ok:!!(r.getResponseCode()>=200&&r.getResponseCode()<300&&j.ok),error:j.description||''};
}
/**
 * Rekonsiliasi status VIP dari bukti Telegram langsung (getChatMember).
 * Dipakai bila akun sudah ada di grup (mis. pemilik/admin grup, atau sudah bergabung sebelum webhook aktif)
 * sehingga tidak pernah ada update chat_member. Hanya menulis bila identitas Telegram sudah terikat ke member.
 */
function sendVipInvite_(memberId) {
  const props=PropertiesService.getScriptProperties(),token=props.getProperty('MPS_TELEGRAM_BOT_TOKEN'),group=props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID');
  if(props.getProperty('MPS_PIN_DELIVERED_'+memberId)!=='1')return {ok:false,error:'PIN belum berhasil dikirim secara privat. Undangan VIP ditahan.'};
  if(!token||!group)return {ok:false,error:'Bot atau grup VIP belum dikonfigurasi.'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  let sh,row,v,memberRow,m,previous,previousLink,previousDbInvite;
  try{
    const cache=CacheService.getScriptCache(),busyKey='mps_vip_invite_busy_'+sha256_(memberId).slice(0,24);
    if(cache.get(busyKey))return {ok:false,error:'Undangan VIP sedang diproses. Tunggu sebentar sebelum mencoba ulang.'};
    cache.put(busyKey,'1',90);
    sh=getTelegramAccessSheet_();row=findTelegramAccessByMemberId_(sh,memberId);if(!row){cache.remove(busyKey);return {ok:false,error:'Akun Telegram member belum terhubung.'};}
    v=sh.getRange(row,1,1,11).getValues()[0];if(!v[1]||!v[2]||String(v[1])!==String(v[2])){cache.remove(busyKey);return {ok:false,error:'Identitas Telegram member tidak cocok.'};}
    const db=getMemberSheet_();memberRow=findMemberById_(db,memberId);if(!memberRow){cache.remove(busyKey);return {ok:false,error:'Data member tidak ditemukan.'};}
    m=db.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];if(String(m[MPS_COL.registrationStatus-1])!=='Berhasil'||(String(m[MPS_COL.depositStatus-1])!=='Disetujui'&&!memberHasActiveEntitlement_(m))||!hasActiveMpsVipEntitlement_(memberId)){cache.remove(busyKey);return {ok:false,error:'Undangan hanya untuk member aktif yang telah diberi hak akses VIP secara terpisah.'};}
    previous=v.slice(6,11);previousLink=String(v[7]||'');previousDbInvite=m.slice(25,30);
  }finally{lock.releaseLock();}
  const busyKey='mps_vip_invite_busy_'+sha256_(memberId).slice(0,24),cache=CacheService.getScriptCache();
  try{
    const wasMarkedActive=String(v[6])==='Aktif';let membershipVerified=false;
    try{
      const check=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/getChatMember',{method:'post',payload:{chat_id:group,user_id:String(v[1])},muteHttpExceptions:true});
      const data=parseTelegramResponse_(check),status=data.ok&&data.result?String(data.result.status||''):'';membershipVerified=!!data.ok;
      if(status==='member'||status==='administrator'||status==='creator'||(status==='restricted'&&data.result.is_member===true)){
        // getChatMember is an observation, not a status-change event.
        // The authoritative chat_member update owns both spreadsheet status writes.
        return {ok:true,alreadyJoined:true};
      }
      if(status==='kicked')return {ok:false,error:'Akun Telegram ini sedang diblokir dari grup VIP. Admin harus meninjau blokir secara manual.'};
    }catch(e){console.error('VIP membership check: '+safeErrorMessage_(e));if(wasMarkedActive)return {ok:false,error:'Status keanggotaan Telegram belum dapat diverifikasi; tautan baru tidak dibuat.'};}
    if(wasMarkedActive&&!membershipVerified)return {ok:false,error:'Status keanggotaan Telegram belum dapat diverifikasi; tautan baru tidak dibuat.'};
    const expiry=Math.floor(Date.now()/1000)+86400,resp=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/createChatInviteLink',{method:'post',payload:{chat_id:group,creates_join_request:true,expire_date:expiry,name:'MPS '+memberId},muteHttpExceptions:true}),data=parseTelegramResponse_(resp);
    if(!data.ok||!data.result||!data.result.invite_link)return {ok:false,error:data.description||'Telegram gagal membuat undangan VIP.'};
    const link=String(data.result.invite_link),expiryDate=new Date(expiry*1000);
    let storeError=null;
    const lk=LockService.getScriptLock();lk.waitLock(10000);
    try{
      const freshSheet=getTelegramAccessSheet_(),freshRow=findTelegramAccessByMemberId_(freshSheet,memberId),freshDb=getMemberSheet_(),freshMember=findMemberById_(freshDb,memberId);
      if(!freshRow||!freshMember)throw new Error('Data member berubah saat undangan dibuat.');
      const freshData=freshDb.getRange(freshMember,1,1,MPS.headers.length).getValues()[0];if(String(freshData[MPS_COL.registrationStatus-1])!=='Berhasil'||(String(freshData[MPS_COL.depositStatus-1])!=='Disetujui'&&!memberHasActiveEntitlement_(freshData))||!hasActiveMpsVipEntitlement_(memberId))throw new Error('Status member atau hak VIP berubah; undangan dibatalkan.');
      freshSheet.getRange(freshRow,7,1,5).setValues([['Undangan antre',link,expiryDate,v[9],'']]);freshDb.getRange(freshMember,26,1,5).setValues([[link,expiryDate,freshData[27]||'',String(v[1]),'Undangan Antre']]);
    }catch(e){storeError=e;}finally{lk.releaseLock();}
    if(storeError){const revoked=revokeVipInviteLink_(group,link),restoreLock=LockService.getScriptLock();restoreLock.waitLock(10000);try{const restoreSheet=getTelegramAccessSheet_(),restoreRow=findTelegramAccessByMemberId_(restoreSheet,memberId);if(restoreRow&&String(restoreSheet.getRange(restoreRow,8).getDisplayValue()||'')===link)restoreSheet.getRange(restoreRow,7,1,5).setValues([previous]);const restoreDb=getMemberSheet_(),restoreMember=findMemberById_(restoreDb,memberId);if(restoreMember)restoreDb.getRange(restoreMember,26,1,5).setValues([previousDbInvite]);}finally{restoreLock.releaseLock();}if(!revoked)recordMpsAudit_('TELEGRAM',memberId,'VIP_INVITE_REVOKE_FAILED',memberId,'WARNING','Pembuatan undangan gagal dan pencabutan link Telegram juga gagal; admin perlu memeriksa.');throw storeError;}
    const inviteDigest=sha256_(memberId+'|'+link).slice(0,40);
    let queued;
    try{
      queued=enqueueMpsVipFollowup_({taskKey:'vip-invite-dm:'+inviteDigest,intentKey:'vip-invite:'+memberId+':'+inviteDigest,
        action:'VIP_INVITE_DM',groupId:group,telegramUserId:String(v[2]),inviteLink:link,alertText:previousLink&&previousLink!==link?previousLink:''});
      if(!queued||!queued.ok)throw new Error('VIP_INVITE_OUTBOX_NOT_DURABLE');
    }catch(queueErr){
      const revoked=revokeVipInviteLink_(group,link),restoreLock=LockService.getScriptLock();restoreLock.waitLock(10000);
      try{const restoreSheet=getTelegramAccessSheet_(),restoreRow=findTelegramAccessByMemberId_(restoreSheet,memberId);if(restoreRow&&String(restoreSheet.getRange(restoreRow,8).getDisplayValue()||'')===link)restoreSheet.getRange(restoreRow,7,1,5).setValues([previous]);const restoreDb=getMemberSheet_(),restoreMember=findMemberById_(restoreDb,memberId);if(restoreMember)restoreDb.getRange(restoreMember,26,1,5).setValues([previousDbInvite]);}
      finally{restoreLock.releaseLock();}
      if(!revoked)recordMpsAudit_('TELEGRAM',memberId,'VIP_INVITE_REVOKE_FAILED',memberId,'WARNING','Antrean undangan gagal disimpan dan tautan baru tidak berhasil dicabut; admin harus memeriksa.');
      return {ok:false,error:revoked?'Antrean pengiriman undangan gagal disimpan. Tautan baru dicabut; undangan lama dipertahankan.':'Antrean gagal disimpan dan pencabutan tautan baru gagal. Admin harus memeriksa grup.'};
    }
    return {ok:true,queued:true,duplicate:!!queued.duplicate};
  }catch(err){return {ok:false,error:safeErrorMessage_(err)};}
  finally{cache.remove(busyKey);}
}

function isSafePublicIdentity_(value) {
  const text=String(value||'').trim();
  if(!text||text.length>100)return false;
  // Nama asli boleh ditampilkan, tetapi identifier dan detail pribadi tidak.
  // Filter diterapkan pada alias dan teks aktivitas publik sebelum API mengirimkannya.
  const sensitivePattern=/(?:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b\+?\d[\d ()-]{5,}\b|\b(?:MT5|LOGIN)\s*[:#-]?\s*\d{4,}\b|@[A-Z0-9_]{5,32}\b|\b(?:TELEGRAM\s*(?:ID|USERNAME|USER(?:NAME)?)|TG\s*ID)\s*[:#=-]?\s*@?[A-Z0-9_]{3,32}\b|\bMPS-(?:APP-)?[A-F0-9]{8,20}\b|https?:\/\/|www\.|\b(?:RP|IDR)\s*[\d.,]+)/i;
  return !sensitivePattern.test(text);
}
/**
 * Durable VIP transition integration for original Telegram chat_member events.
 * All spreadsheet writes and keyed effects share one ScriptLock scope.
 * No Telegram network calls occur while the lock is held.
 */
function getMpsExistingVipAccessSheetForTransition_() {
  const ss=openDatabase_(),sh=ss.getSheetByName('VIP Access');
  const headers=['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir'];
  if(!sh||sh.getLastRow()<1||sh.getLastColumn()<headers.length)throw new Error('VIP_TRANSITION_ACCESS_SHEET_MISSING_OR_INVALID');
  const actual=sh.getRange(1,1,1,headers.length).getDisplayValues()[0];
  headers.forEach(function(h,i){if(String(actual[i]||'').trim()!==h)throw new Error('VIP_TRANSITION_ACCESS_SCHEMA_MISMATCH');});
  return sh;
}
function findUniqueMpsTransitionRow_(sheet,column,value) {
  const last=sheet.getLastRow();if(last<2)return 0;
  const vals=sheet.getRange(2,column,last-1,1).getDisplayValues();let found=0;
  for(let i=0;i<vals.length;i++)if(String(vals[i][0]||'')===String(value)){
    if(found)throw new Error('VIP_TRANSITION_DUPLICATE_IDENTITY_ROW');found=i+2;
  }
  return found;
}
function resolveMpsVipChatMemberTransition_(tx,input) {
  tx.assertActive();
  const userId=String(input.telegramUserId||''),status=String(input.telegramStatus||'');
  const active=status==='member'||status==='administrator'||status==='creator'||(status==='restricted'&&input.isMember===true);
  const left=status==='left'||status==='kicked'||(status==='restricted'&&input.isMember===false);
  if(!active&&!left)return {ignored:true};
  const access=getMpsExistingVipAccessSheetForTransition_();
  const accessRow=findUniqueMpsTransitionRow_(access,2,userId);
  if(left&&!accessRow)return {ignored:true};
  const accessData=accessRow?access.getRange(accessRow,1,1,11).getValues()[0]:null;
  const rawMemberId=String(accessData&&accessData[0]||'');
  const validMemberId=/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(rawMemberId);
  let memberId=validMemberId?rawMemberId:'TGUSER:'+userId;
  let memberName='Member MPS',allowed=false;
  if(accessData&&validMemberId&&String(accessData[1])===userId&&String(accessData[2])===userId){
    const db=getMemberSheet_(),memberRow=findUniqueMpsTransitionRow_(db,MPS_COL.id,memberId);
    if(memberRow){
      const m=db.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
      allowed=String(m[MPS_COL.registrationStatus-1])==='Berhasil'&&(String(m[MPS_COL.depositStatus-1])==='Disetujui'||memberHasActiveEntitlement_(m))&&hasActiveMpsVipEntitlement_(memberId);
      if(allowed)memberName=clean_(m[MPS_COL.accountName-1]||m[MPS_COL.nickname-1]||'Member MPS',100)||'Member MPS';
    }
  }
  const targetState=left?'LEFT':(allowed?'ACTIVE':'DENIED');
  // Keep the old invite available for idempotent cleanup even if eligibility
  // changes before Telegram redelivers the exact same update.
  const inviteToRevoke=accessData?String(accessData[7]||''):'';
  return {
    memberId:memberId,memberName:memberName,telegramUserId:userId,targetState:targetState,
    tickerAllowed:targetState==='ACTIVE'&&input.wasMember===false&&isSafePublicIdentity_(memberName),
    inviteToRevoke:inviteToRevoke,
    kickNeeded:targetState==='DENIED'&&(status==='member'||(status==='restricted'&&input.isMember===true)),
    adminAlert:targetState==='DENIED'&&(status==='administrator'||status==='creator'),
    telegramStatus:status
  };
}
function createMpsVipTransitionStatusWriter_() {
  function accessSheet_(){return getMpsExistingVipAccessSheetForTransition_();}
  return Object.freeze({
    applyAccessStatus:function(tx,r){
      tx.assertActive();
      const sh=accessSheet_(),row=findUniqueMpsTransitionRow_(sh,2,r.telegramUserId);
      if(!row){if(r.targetState==='DENIED')return;throw new Error('VIP_TRANSITION_ACCESS_ROW_MISSING');}
      const current=sh.getRange(row,1,1,11).getDisplayValues()[0];
      if(String(r.memberId).indexOf('TGUSER:')!==0&&String(current[0]||'')!==String(r.memberId))throw new Error('VIP_TRANSITION_ACCESS_IDENTITY_CHANGED');
      if(r.targetState==='ACTIVE'){
        sh.getRange(row,7).setValue('Aktif');sh.getRange(row,10).setValue(new Date(r.sourceDate*1000));
      }else if(r.targetState==='LEFT')sh.getRange(row,7).setValue('Keluar');
      else if(r.targetState==='DENIED')sh.getRange(row,7).setValue('Akses Ditolak');
      else throw new Error('VIP_TRANSITION_STATUS_INVALID');
      SpreadsheetApp.flush();
    },
    applyMemberStatus:function(tx,r){
      tx.assertActive();
      const validId=/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(String(r.memberId));
      if(validId){
        const db=getMemberSheet_(),row=findUniqueMpsTransitionRow_(db,MPS_COL.id,r.memberId);
        if(!row){if(r.targetState==='ACTIVE')throw new Error('VIP_TRANSITION_MEMBER_ROW_MISSING');}
        else if(r.targetState==='ACTIVE')db.getRange(row,28,1,3).setValues([[new Date(r.sourceDate*1000),String(r.telegramUserId),'Aktif']]);
        else if(r.targetState==='LEFT')db.getRange(row,30).setValue('Keluar');
      }
      if(r.targetState==='LEFT'||r.targetState==='DENIED')hideMpsVipTickerEventsForMember_(r.memberId);
      SpreadsheetApp.flush();
    }
  });
}
const MPS_TELEGRAM_UPDATE_JOURNAL = Object.freeze({
  sheet:'MPS Telegram Update Journal',
  headers:['Update ID','Update Type','Payload SHA-256','State','First Seen At','Last Attempt At','Attempt Count','Lease Expires At','Claim Token','Completed At','Effect Keys JSON','Last Error Code']
});
const MPS_VIP_FOLLOWUP_QUEUE = Object.freeze({
  sheet:'MPS Telegram VIP Follow-up Queue',
  headers:['Task Key','Intent Key','Action','Group ID','Telegram User ID','Invite Link','Alert Text','State','Attempts','Next Attempt At','Lease Until','Last Error Code','Created At','Updated At']
});

/**
 * Durable Telegram follow-up outbox. Queue writes and claims are serialized by
 * ScriptLock; Telegram calls happen only after the lock has been released.
 */
function enqueueMpsVipFollowup_(task, lockAlreadyHeld) {
  const lock=lockAlreadyHeld?null:LockService.getScriptLock();
  if(lock)lock.waitLock(10000);
  try {
    const ss=SpreadsheetApp.openById(String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||''));
    const sh=ss&&ss.getSheetByName(MPS_VIP_FOLLOWUP_QUEUE.sheet);
    if(!sh)throw new Error('VIP_FOLLOWUP_QUEUE_NOT_PROVISIONED');
    const headers=MPS_VIP_FOLLOWUP_QUEUE.headers,width=headers.length;
    const actual=sh.getLastColumn()?sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String):[];
    if(actual.length!==width||headers.some(function(h,i){return actual[i]!==h;}))throw new Error('VIP_FOLLOWUP_QUEUE_SCHEMA_MISMATCH');
    const key=String(task.taskKey||'');
    if(!/^[A-Za-z0-9:_-]{1,160}$/.test(key))throw new Error('VIP_FOLLOWUP_TASK_KEY_INVALID');
    const last=sh.getLastRow();
    if(last>1){
      const keys=sh.getRange(2,1,last-1,1).getDisplayValues();
      for(let i=0;i<keys.length;i++)if(String(keys[i][0])===key)return {ok:true,duplicate:true};
    }
    const now=new Date(),values=[
      key,String(task.intentKey||''),String(task.action||''),String(task.groupId||''),
      String(task.telegramUserId||''),String(task.inviteLink||''),String(task.alertText||''),
      'PENDING',0,now,'', '',now,now
    ];
    if(!['REVOKE_INVITE','REMOVE_MEMBER','ADMIN_ALERT','SEND_DM','SEND_MESSAGE','DECISION_INTENT','VIP_INVITE_DM'].includes(values[2]))throw new Error('VIP_FOLLOWUP_ACTION_INVALID');
    if(values[2]==='REVOKE_INVITE'&&!values[5])throw new Error('VIP_FOLLOWUP_INVITE_REQUIRED');
    if(values[2]==='REMOVE_MEMBER'&&!/^[0-9]{1,20}$/.test(values[4]))throw new Error('VIP_FOLLOWUP_USER_REQUIRED');
    if(values[2]==='SEND_DM'&&(!/^[0-9]{1,20}$/.test(values[4])||!values[6]))throw new Error('VIP_FOLLOWUP_DM_TARGET_OR_MESSAGE_REQUIRED');
    if(values[2]==='VIP_INVITE_DM'&&(!/^-?[0-9]{1,20}$/.test(values[3])||!/^[0-9]{1,20}$/.test(values[4])||!values[5]||!/^vip-invite:[A-Z0-9-]+:[a-f0-9]{40}$/.test(values[1])))throw new Error('VIP_INVITE_FOLLOWUP_PAYLOAD_INVALID');
    if(values[2]==='SEND_MESSAGE'&&(!/^-?[0-9]{1,20}$/.test(values[3])||!values[6]))throw new Error('VIP_FOLLOWUP_MESSAGE_TARGET_OR_MESSAGE_REQUIRED');
    if(values[2]==='DECISION_INTENT'&&(!['approve','reject'].includes(values[3])||!values[6]))throw new Error('VIP_FOLLOWUP_DECISION_INTENT_REQUIRED');
    sh.getRange(last+1,1,1,width).setValues([values]);SpreadsheetApp.flush();
    return {ok:true,duplicate:false};
  } finally {if(lock)lock.releaseLock();}
}

/**
 * Record the decision notification intent while the caller still owns the
 * business-transaction ScriptLock. The worker validates committed sheet state
 * before materializing member/admin messages. This is a recoverable journal,
 * not a native multi-sheet transaction.
 */
function enqueueMpsAdminDecisionIntent_(subjectId,memberId,action,chatId) {
  const decision=String(action||'').toLowerCase(),subject=String(subjectId||''),member=String(memberId||'');
  if(!['approve','reject'].includes(decision)||!subject)throw new Error('ADMIN_DECISION_INTENT_INVALID');
  if(!String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||''))throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_DECISION_INTENT');
  const digest=sha256_('mps-admin-decision-v2|'+subject+'|'+(member||'UNISSUED')+'|'+decision).slice(0,40);
  const payload=JSON.stringify({subject:subject,member:member,decision:decision});
  const result=enqueueMpsVipFollowup_({taskKey:'admin-decision-intent:'+digest,intentKey:'admin-decision:'+digest,
    action:'DECISION_INTENT',groupId:decision,telegramUserId:/^[0-9]{1,20}$/.test(String(chatId||''))?String(chatId):'',alertText:payload},true);
  if(!result||!result.ok)throw new Error('ADMIN_DECISION_INTENT_NOT_DURABLE');
  return {ok:true,taskKey:'admin-decision-intent:'+digest};
}
/**
 * Close the durable decision-intent journal when the business transaction rolls back.
 * Caller already holds the ScriptLock. A clean compensation cancels the intent;
 * incomplete compensation quarantines it for operator review so it cannot be
 * retried as if the business decision had committed.
 */
function settleMpsAdminDecisionIntentAfterRollback_(subjectId,memberId,action,incomplete) {
  const decision=String(action||'').toLowerCase(),subject=String(subjectId||''),member=String(memberId||'');
  if(!subject||!['approve','reject'].includes(decision))throw new Error('ADMIN_DECISION_ROLLBACK_IDENTITY_INVALID');
  const digest=sha256_('mps-admin-decision-v2|'+subject+'|'+(member||'UNISSUED')+'|'+decision).slice(0,40);
  const taskKey='admin-decision-intent:'+digest;
  const ssId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
  if(!ssId)throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_DECISION_ROLLBACK');
  const ss=SpreadsheetApp.openById(ssId),sh=ss&&ss.getSheetByName(MPS_VIP_FOLLOWUP_QUEUE.sheet);
  if(!sh)throw new Error('VIP_FOLLOWUP_QUEUE_NOT_PROVISIONED');
  const headers=MPS_VIP_FOLLOWUP_QUEUE.headers;
  const actual=sh.getLastColumn()?sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String):[];
  if(actual.length!==headers.length||headers.some(function(h,i){return actual[i]!==h;}))throw new Error('VIP_FOLLOWUP_QUEUE_SCHEMA_MISMATCH');
  const last=sh.getLastRow();
  if(last<2)return {ok:true,missing:true};
  const keys=sh.getRange(2,1,last-1,1).getDisplayValues();
  for(let i=0;i<keys.length;i++)if(String(keys[i][0])===taskKey){
    const rowNumber=i+2,row=sh.getRange(rowNumber,1,1,headers.length).getValues()[0];
    if(String(row[2])!=='DECISION_INTENT')throw new Error('ADMIN_DECISION_ROLLBACK_TASK_TYPE_MISMATCH');
    if(['DONE','CANCELLED','REVIEW'].includes(String(row[7]||'')))return {ok:true,alreadySettled:true};
    if(!['PENDING','RETRY','PROCESSING'].includes(String(row[7]||'')))throw new Error('ADMIN_DECISION_ROLLBACK_TASK_STATE_UNEXPECTED');
    row[7]=incomplete?'REVIEW':'CANCELLED';
    row[9]='';row[10]='';
    row[11]=incomplete?'BUSINESS_ROLLBACK_INCOMPLETE_OPERATOR_RECONCILIATION_REQUIRED':'BUSINESS_TRANSACTION_ROLLED_BACK';
    row[13]=new Date();
    sh.getRange(rowNumber,1,1,headers.length).setValues([row]);SpreadsheetApp.flush();
    return {ok:true,state:row[7]};
  }
  return {ok:true,missing:true};
}
function materializeMpsAdminDecisionIntent_(task) {
  const payload=JSON.parse(String(task.alertText||'{}')),subject=String(payload.subject||''),member=String(payload.member||'');
  const decision=String(payload.decision||''),chatId=String(task.telegramUserId||'');
  if(!subject||!['approve','reject'].includes(decision))throw new Error('ADMIN_DECISION_INTENT_PAYLOAD_INVALID');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    let committed=false;
    if(/^MPS-APP-[A-F0-9]{20}$/.test(subject)) {
      const apps=getMpsApplicationsSheet_(),appRow=findMpsApplicationRow_(apps,subject);
      const deposits=getMpsDepositsSheet_(),depositRow=findMpsDepositRow_(deposits,subject);
      if(appRow&&depositRow) {
        const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
        const dep=deposits.getRange(depositRow,1,1,MPS_DEPOSITS.headers.length).getValues()[0];
        const expected=decision==='approve'?'Menunggu Aktivasi':'Deposit Ditolak';
        const expectedDeposit=decision==='approve'?'Menunggu Aktivasi':'Ditolak';
        const appStatus=String(app[7]||''),depositStatus=String(dep[9]||'');
        committed=decision==='approve'?['Menunggu Aktivasi','Berhasil'].includes(appStatus)&&['Menunggu Aktivasi','Berhasil'].includes(depositStatus):appStatus===expected&&depositStatus===expectedDeposit;
        if(committed&&decision==='approve') {
          const storedMember=String(app[8]||'');
          const db=getMemberSheet_(),memberRow=storedMember?findMemberById_(db,storedMember):0;
          committed=!!memberRow&&storedMember===member;
        }
      }
    } else if(/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(subject)) {
      const db=getMemberSheet_(),memberRow=findMemberById_(db,subject);
      const apps=getMpsApplicationsSheet_(),appRow=findMpsApplicationRowByMember_(apps,subject);
      if(memberRow&&appRow) {
        const row=db.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
        const app=apps.getRange(appRow,1,1,MPS_APPLICATIONS.headers.length).getValues()[0];
        const registration=String(row[MPS_COL.registrationStatus-1]||'');
        const registrationMatches=decision==='approve'?['Menunggu Aktivasi','Berhasil'].includes(registration):registration==='Ditolak';
        const expectedDeposit=decision==='approve'?'Disetujui':'Ditolak';
        const appStatus=String(app[7]||''),appMatches=decision==='approve'?['Menunggu Aktivasi','Berhasil'].includes(appStatus):appStatus==='Deposit Ditolak';
        committed=registrationMatches&&String(row[MPS_COL.depositStatus-1]||'')===expectedDeposit&&appMatches;
      }
    }
    if(!committed)throw new Error('ADMIN_DECISION_INTENT_NOT_COMMITTED');
    const notice=enqueueMpsAdminDecisionNotices_(subject,member,decision,chatId,true);
    if(!notice.ok)throw new Error('ADMIN_DECISION_NOTICE_MATERIALIZATION_INCOMPLETE');
    return true;
  } finally {lock.releaseLock();}
}
function enqueueMpsAdminDecisionNotices_(subjectId,memberId,action,chatId,lockAlreadyHeld) {
  const decision=String(action||'').toLowerCase();
  if(!['approve','reject'].includes(decision))throw new Error('ADMIN_DECISION_NOTICE_ACTION_INVALID');
  const subject=String(subjectId||''),member=String(memberId||'');
  if(!subject)throw new Error('ADMIN_DECISION_NOTICE_IDENTITY_REQUIRED');
  const memberLabel=member||'Belum diterbitkan';
  const suffix=decision==='approve'?'disetujui':'belum dapat disetujui';
  const memberMessage=decision==='approve'
    ?'Keputusan verifikasi MPS sudah diproses. Periksa portal MPS untuk status akun. PIN akses dikirim terpisah melalui chat pribadi bot.'
    :'Pengajuan MPS belum dapat disetujui. Silakan periksa portal MPS atau hubungi admin melalui kanal resmi.';
  const digest=sha256_('mps-admin-decision-v2|'+subject+'|'+(member||'UNISSUED')+'|'+decision).slice(0,40);
  const tasks=[];
  if(/^[0-9]{1,20}$/.test(String(chatId||''))){
    tasks.push({taskKey:'admin-decision-member:'+digest,intentKey:'admin-decision:'+digest,
      action:'SEND_DM',groupId:String(chatId),telegramUserId:String(chatId),alertText:memberMessage});
  }
  tasks.push({taskKey:'admin-decision-admin:'+digest,intentKey:'admin-decision:'+digest,
    action:'ADMIN_ALERT',alertText:'MPS: keputusan verifikasi '+suffix+'. Referensi: '+subject+'. Member ID: '+memberLabel+'.'});
  const results=[];
  tasks.forEach(function(task){try{results.push(enqueueMpsVipFollowup_(task,!!lockAlreadyHeld));}catch(err){results.push({ok:false,error:safeErrorMessage_(err)});}});
  return {ok:results.every(function(r){return r&&r.ok;}),results:results};
}

function deliverMpsVipInviteTask_(task) {
  const intent=String(task.intentKey||''),match=intent.match(/^vip-invite:(MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})):([a-f0-9]{40})$/);
  if(!match)throw new Error('VIP_INVITE_TASK_IDENTITY_INVALID');
  const memberId=match[1],groupId=String(task.groupId||''),chatId=String(task.telegramUserId||''),link=String(task.inviteLink||'');
  if(!link||!groupId||!chatId)throw new Error('VIP_INVITE_TASK_FIELDS_INVALID');
  if(PropertiesService.getScriptProperties().getProperty('MPS_PIN_DELIVERED_'+memberId)!=='1')throw new Error('VIP_INVITE_PIN_NOT_CONFIRMED');
  const access=getTelegramAccessSheet_(),accessRow=findTelegramAccessByMemberId_(access,memberId);
  const db=getMemberSheet_(),memberRow=findMemberById_(db,memberId);
  if(!accessRow||!memberRow)throw new Error('VIP_INVITE_MEMBER_NOT_FOUND');
  const a=access.getRange(accessRow,1,1,11).getValues()[0],m=db.getRange(memberRow,1,1,MPS.headers.length).getValues()[0];
  if(String(a[1])!==chatId||String(a[2])!==chatId||String(a[7])!==link)throw new Error('VIP_INVITE_TASK_NO_LONGER_CURRENT');
  if(String(a[6])==='Aktif'||String(m[29]||'')==='Aktif')return {ok:true,alreadyJoined:true};
  if(String(m[MPS_COL.registrationStatus-1])!=='Berhasil'||(String(m[MPS_COL.depositStatus-1])!=='Disetujui'&&!memberHasActiveEntitlement_(m)))throw new Error('VIP_INVITE_MEMBER_NOT_ELIGIBLE');
  const expiry=a[8] instanceof Date?a[8]:new Date(a[8]);
  if(!Number.isFinite(expiry.getTime())||expiry.getTime()<=Date.now())throw new Error('VIP_INVITE_LINK_EXPIRED');
  const message='🎉 Selamat! Keanggotaan MPS Anda telah disetujui.\nGunakan tautan berikut untuk meminta bergabung ke MPS VIP Community. Admin bot akan memverifikasi akun Telegram Anda.\nTautan berlaku sampai '+expiry.toLocaleString()+':\n'+link+'\nJangan bagikan tautan ini.';
  const sent=telegramSendToChat_(chatId,message);
  if(!sent||sent.ok!==true)throw new Error('VIP_INVITE_DM_DELIVERY_UNCONFIRMED');
  const stateLock=LockService.getScriptLock();stateLock.waitLock(10000);
  try{
    const latestAccess=getTelegramAccessSheet_(),latestAccessRow=findTelegramAccessByMemberId_(latestAccess,memberId);
    const latestDb=getMemberSheet_(),latestMemberRow=findMemberById_(latestDb,memberId);
    if(latestAccessRow&&latestMemberRow){
      const latestAccessValues=latestAccess.getRange(latestAccessRow,1,1,11).getValues()[0];
      const latestMemberValues=latestDb.getRange(latestMemberRow,1,1,MPS.headers.length).getValues()[0];
      if(String(latestAccessValues[7])===link&&String(latestAccessValues[6])!=='Aktif'&&String(latestMemberValues[29]||'')!=='Aktif'){
        latestAccess.getRange(latestAccessRow,7).setValue('Undangan dikirim');
        latestDb.getRange(latestMemberRow,30).setValue('Undangan Dikirim');
        SpreadsheetApp.flush();
      }
    }
  }finally{stateLock.releaseLock();}
  const previousLink=String(task.alertText||'');
  if(previousLink&&previousLink!==link&&!revokeVipInviteLink_(groupId,previousLink))
    recordMpsAudit_('TELEGRAM',memberId,'OLD_VIP_INVITE_REVOKE_FAILED',memberId,'WARNING','Undangan baru telah masuk antrean dan dikirim; tautan undangan sebelumnya gagal dicabut.');
  return {ok:true};
}

function runMpsVipFollowupQueue_(maxTasks) {
  const limit=Math.max(1,Math.min(25,Number(maxTasks)||10)),now=Date.now();
  const ssId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
  if(!ssId)throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_VIP_FOLLOWUPS');
  let processed=0,completed=0,retried=0,reviewed=0;
  while(processed<limit){
    let task=null,rowNumber=0;
    const claimLock=LockService.getScriptLock();claimLock.waitLock(10000);
    try{
      const ss=SpreadsheetApp.openById(ssId),sh=ss&&ss.getSheetByName(MPS_VIP_FOLLOWUP_QUEUE.sheet);
      if(!sh)throw new Error('VIP_FOLLOWUP_QUEUE_NOT_PROVISIONED');
      const headers=MPS_VIP_FOLLOWUP_QUEUE.headers;
      const actual=sh.getLastColumn()?sh.getRange(1,1,1,sh.getLastColumn()).getDisplayValues()[0].map(String):[];
      if(actual.length!==headers.length||headers.some(function(h,i){return actual[i]!==h;}))throw new Error('VIP_FOLLOWUP_QUEUE_SCHEMA_MISMATCH');
      const last=sh.getLastRow();if(last<2)break;
      const rows=sh.getRange(2,1,last-1,headers.length).getValues();
      for(let i=0;i<rows.length;i++){
        const r=rows[i],state=String(r[7]||''),due=r[9] instanceof Date?r[9].getTime():new Date(r[9]).getTime();
        const lease=r[10] instanceof Date?r[10].getTime():new Date(r[10]).getTime();
        const expiredProcessing=state==='PROCESSING'&&Number.isFinite(lease)&&lease<=now;
        if(expiredProcessing&&['ADMIN_ALERT','SEND_DM','SEND_MESSAGE','VIP_INVITE_DM'].includes(String(r[2]||''))){
          r[7]='REVIEW';r[9]='';r[10]='';r[11]='DELIVERY_OUTCOME_UNKNOWN_AFTER_WORKER_LEASE';r[13]=new Date(now);
          sh.getRange(i+2,1,1,headers.length).setValues([r]);SpreadsheetApp.flush();reviewed++;continue;
        }
        if((state==='PENDING'||state==='RETRY')&&(!Number.isFinite(due)||due<=now)||
           expiredProcessing){
          task={key:String(r[0]),intentKey:String(r[1]),action:String(r[2]),groupId:String(r[3]),
            telegramUserId:String(r[4]),inviteLink:String(r[5]),alertText:String(r[6]),attempts:Number(r[8])||0};
          rowNumber=i+2;break;
        }
      }
      if(task){
        const row=sh.getRange(rowNumber,1,1,headers.length).getValues()[0];
        row[7]='PROCESSING';row[8]=task.attempts+1;row[10]=new Date(now+10*60*1000);row[13]=new Date(now);
        sh.getRange(rowNumber,1,1,headers.length).setValues([row]);SpreadsheetApp.flush();
      }
    } finally {claimLock.releaseLock();}
    if(!task)break;
    let ok=false,error='FOLLOWUP_FAILED';
    try{
      if(task.action==='REVOKE_INVITE')ok=revokeVipInviteLink_(task.groupId,task.inviteLink);
      else if(task.action==='REMOVE_MEMBER')ok=kickMpsUnauthorizedUser_(task.groupId,task.telegramUserId);
      else if(task.action==='ADMIN_ALERT'){const result=sendTelegram_(task.alertText);ok=!!result&&result.ok===true;if(!ok)error='ADMIN_ALERT_DELIVERY_UNCONFIRMED';}
      else if(task.action==='SEND_DM'){const result=telegramSendToChat_(task.telegramUserId,task.alertText);ok=!!result&&result.ok===true;if(!ok)error='MEMBER_DM_DELIVERY_UNCONFIRMED';}
      else if(task.action==='SEND_MESSAGE'){const result=telegramSendToChat_(task.groupId,task.alertText);ok=!!result&&result.ok===true;if(!ok)error='TELEGRAM_MESSAGE_DELIVERY_UNCONFIRMED';}
      else if(task.action==='VIP_INVITE_DM'){const result=deliverMpsVipInviteTask_(task);ok=!!result&&result.ok===true;if(!ok)error='VIP_INVITE_DM_DELIVERY_UNCONFIRMED';}
      else if(task.action==='DECISION_INTENT'){ok=materializeMpsAdminDecisionIntent_(task);if(!ok)error='ADMIN_DECISION_INTENT_NOT_MATERIALIZED';}
      else error='FOLLOWUP_ACTION_INVALID';
    }catch(err){error=String(err&&err.message||err).slice(0,120);}
    const finishLock=LockService.getScriptLock();finishLock.waitLock(10000);
    try{
      const sh=SpreadsheetApp.openById(ssId).getSheetByName(MPS_VIP_FOLLOWUP_QUEUE.sheet);
      const row=sh.getRange(rowNumber,1,1,MPS_VIP_FOLLOWUP_QUEUE.headers.length).getValues()[0];
      if(String(row[0])!==task.key||String(row[7])!=='PROCESSING')throw new Error('VIP_FOLLOWUP_CLAIM_LOST');
      const stamp=new Date();
      if(ok){row[7]='DONE';row[9]='';row[10]='';row[11]='';completed++;}
      else if(task.action==='ADMIN_ALERT'||task.action==='SEND_DM'||task.action==='SEND_MESSAGE'||task.action==='VIP_INVITE_DM'){
        // Telegram may have accepted sendMessage even if its response was lost.
        // Quarantine ambiguous alerts/DMs; blind retry could duplicate a notification.
        row[7]='REVIEW';row[9]='';row[10]='';row[11]=error||(task.action==='SEND_DM'?'MEMBER_DM_DELIVERY_UNCONFIRMED':task.action==='SEND_MESSAGE'?'TELEGRAM_MESSAGE_DELIVERY_UNCONFIRMED':'ADMIN_ALERT_DELIVERY_UNCONFIRMED');reviewed++;
      }else{
        const attempts=Number(row[8])||1,delay=Math.min(6*60*60*1000,Math.pow(2,Math.min(10,attempts-1))*60*1000);
        row[7]=task.action==='DECISION_INTENT'&&attempts>=5?'REVIEW':'RETRY';
        row[9]=row[7]==='RETRY'?new Date(stamp.getTime()+delay):'';row[10]='';row[11]=error;
        if(row[7]==='RETRY')retried++;else reviewed++;
      }
      row[13]=stamp;sh.getRange(rowNumber,1,1,row.length).setValues([row]);SpreadsheetApp.flush();
    } finally {finishLock.releaseLock();}
    processed++;
  }
  return {ok:true,processed:processed,completed:completed,retried:retried,reviewed:reviewed};
}

function processMpsVipFollowupQueueScheduled_() {
  return runMpsVipFollowupQueue_(20);
}

function ensureMpsVipFollowupAutomation_() {
  const exists=ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='processMpsVipFollowupQueueScheduled_';});
  if(!exists)ScriptApp.newTrigger('processMpsVipFollowupQueueScheduled_').timeBased().everyMinutes(5).create();
  return !exists;
}

function processMpsVipChatMemberEvent_(update,memberUpdate) {
  const props=PropertiesService.getScriptProperties(),groupId=String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
  const spreadsheetId=String(props.getProperty('MPS_SPREADSHEET_ID')||'');
  if(!groupId)return 'IGNORED';
  if(!spreadsheetId)throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_VIP_TRANSITIONS');
  const ledger=createMpsGasEffectLedger_({spreadsheetId:spreadsheetId});
  const store=createMpsGasVipTransitionStore_({spreadsheetId:spreadsheetId});
  const orchestrator=createMpsGasVipTransitionOrchestrator_({ledger:ledger,store:store,statusWriter:createMpsVipTransitionStatusWriter_()});
  const handler=createMpsGasVipChatMemberHandler_({
    orchestrator:orchestrator,vipChatId:groupId,
    hashEvent:function(event){return sha256_(JSON.stringify(event));},
    resolveTransition:resolveMpsVipChatMemberTransition_,
    afterTransition:function(context){
      const r=context.resolved,intentKey='telegram:'+context.input.epoch+':'+context.input.updateId+':vip_transition';
      if(context.targetState==='ACTIVE'||context.targetState==='LEFT'||context.targetState==='DENIED'){
        removeMpsCacheBestEffort_('mps_public_center_v481','VIP membership transition');
        if(r.memberId&&/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(String(r.memberId)))removeMpsCacheBestEffort_('mps_vipportal_member_'+sha256_(String(r.memberId)).slice(0,40),'VIP membership transition');
      }
      if(context.targetState==='ACTIVE'){
        if(r.inviteToRevoke)enqueueMpsVipFollowup_({taskKey:intentKey+':revoke-invite',intentKey:intentKey,action:'REVOKE_INVITE',groupId:groupId,inviteLink:r.inviteToRevoke});
        if(r.currentTargetState==='DENIED'&&r.kickNeeded)enqueueMpsVipFollowup_({taskKey:intentKey+':remove-member',intentKey:intentKey,action:'REMOVE_MEMBER',groupId:groupId,telegramUserId:r.telegramUserId});
      }else if(context.targetState==='DENIED'){
        if(r.kickNeeded)enqueueMpsVipFollowup_({taskKey:intentKey+':remove-member',intentKey:intentKey,action:'REMOVE_MEMBER',groupId:groupId,telegramUserId:r.telegramUserId});
        else if(r.adminAlert)enqueueMpsVipFollowup_({taskKey:intentKey+':admin-alert',intentKey:intentKey,action:'ADMIN_ALERT',groupId:groupId,telegramUserId:r.telegramUserId,alertText:'⚠️ PERINGATAN KEAMANAN MPS: akun Telegram '+r.telegramUserId+' memiliki status '+r.telegramStatus+' di grup VIP, tetapi tidak cocok dengan member MPS yang disetujui. Bot tidak melakukan demosi otomatis. Admin perlu memeriksa manual.'});
      }
      // Best-effort immediate drain; failures remain durable and the 5-minute trigger retries.
      runMpsVipFollowupQueue_(10);
    }
  });
  return handler.process(update);
}
/**
 * Read-only schema preflight for the explicit v4.8 member-sheet migration.
 * This function never writes, formats, migrates, provisions, or acquires a lock.
 */
/**
 * Read-only validation of every sheet schema required by VIP transition storage.
 * Missing/empty tabs are acceptable because provisioning creates them; existing
 * populated tabs must match exactly. Existing Effect Key values are validated.
 */
function inspectMpsVipTransitionStorageSchemas_(ss,store) {
  const checks=[];
  function check_(name,headers,allowEffectKey) {
    const sh=ss.getSheetByName(name);
    if(!sh){checks.push({name:name,ok:true,state:'MISSING_WILL_CREATE'});return;}
    const lastRow=sh.getLastRow();
    if(lastRow===0){checks.push({name:name,ok:true,state:'EMPTY_WILL_INITIALIZE'});return;}
    const width=sh.getLastColumn();
    if(width!==headers.length&&!(allowEffectKey&&width===headers.length+1)){
      checks.push({name:name,ok:false,state:'COLUMN_COUNT_MISMATCH'});return;
    }
    const actual=sh.getRange(1,1,1,width).getDisplayValues()[0].map(function(v){return String(v==null?'':v);});
    if(headers.some(function(h,i){return actual[i]!==h;})){
      checks.push({name:name,ok:false,state:'HEADER_MISMATCH'});return;
    }
    if(width===headers.length){
      checks.push({name:name,ok:true,state:'LEGACY_READY'});return;
    }
    if(actual[headers.length]!=='Effect Key'){
      checks.push({name:name,ok:false,state:'EFFECT_KEY_HEADER_MISMATCH'});return;
    }
    const last=sh.getLastRow(),seen=Object.create(null);
    if(last>1){
      const keys=sh.getRange(2,headers.length+1,last-1,1).getDisplayValues();
      for(let i=0;i<keys.length;i++){
        const key=String(keys[i][0]==null?'':keys[i][0]);
        if(!key)continue;
        if(!/^[A-Za-z0-9:_-]{1,160}$/.test(key)||seen[key]){
          checks.push({name:name,ok:false,state:'EFFECT_KEY_DATA_INVALID'});return;
        }
        seen[key]=true;
      }
    }
    checks.push({name:name,ok:true,state:'ALREADY_MIGRATED'});
  }
  check_('VIP Access',['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir'],false);
  check_(MPS_VIP_ENTITLEMENTS.sheet,MPS_VIP_ENTITLEMENTS.headers,false);
  check_(MPS_AUDIT_LOGS.sheet,MPS_AUDIT_LOGS.headers,true);
  check_(MPS_VIP_TICKER_EVENTS.sheet,MPS_VIP_TICKER_EVENTS.headers,true);
  check_('MPS Telegram VIP Transition Intents',store.headers.intents,false);
  check_(MPS_VIP_FOLLOWUP_QUEUE.sheet,MPS_VIP_FOLLOWUP_QUEUE.headers,false);
  check_(MPS_TELEGRAM_UPDATE_JOURNAL.sheet,MPS_TELEGRAM_UPDATE_JOURNAL.headers,false);
  check_('MPS Telegram VIP Member Cursor',store.headers.cursor,false);
  const blocked=checks.filter(function(x){return !x.ok;});
  return {ok:blocked.length===0,checks:checks,message:blocked.length?'Storage preflight diblokir: '+blocked.map(function(x){return x.name+' ('+x.state+')';}).join(', '):'Seluruh skema storage transisi cocok atau aman untuk dibuat/migrasi.'};
}

/**
 * Read-only schema preflight for the explicit v4.8 member-sheet migration.
 * This function never writes, formats, migrates, provisions, or acquires a lock.
 */
/**
 * Strict preflight before installing the Telegram webhook.
 * Unlike the read-only UI preflight, this requires every runtime dependency
 * to exist already. It performs no creation, migration, or property writes.
 */
function assertMpsTelegramWebhookStorageReady_() {
  const props=PropertiesService.getScriptProperties();
  const spreadsheetId=String(props.getProperty('MPS_SPREADSHEET_ID')||'').trim();
  if(!spreadsheetId)throw new Error('MPS_SPREADSHEET_ID belum dikonfigurasi; webhook tidak diaktifkan.');
  const ss=SpreadsheetApp.openById(spreadsheetId);
  const memberSheet=ss.getSheetByName(MPS.sheetName);
  if(!memberSheet)throw new Error('Database Member belum tersedia; webhook tidak diaktifkan.');
  if(memberSheet.getLastColumn()!==MPS.headers.length)throw new Error('Database Member harus tepat 30 kolom sebelum webhook diaktifkan.');
  validateHeaders_(memberSheet);
  const required=[MPS_APPLICATIONS,MPS_DEPOSITS,MPS_MEMBER_LINKS,MPS_REQUEST_LEDGER,
    MPS_MEMBERSHIP_PLANS,MPS_REGULAR_PAYMENTS,MPS_REGULAR_RENEWALS,
    MPS_TELEGRAM_UPDATE_JOURNAL,MPS_VIP_FOLLOWUP_QUEUE,MPS_VIP_ENTITLEMENTS];
  required.forEach(function(def){
    const sh=ss.getSheetByName(def.sheet);
    if(!sh||sh.getLastRow()<1)throw new Error('Storage Telegram belum lengkap: '+def.sheet+' belum diprovisikan; webhook tidak diaktifkan.');
    const actual=sh.getRange(1,1,1,def.headers.length).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
    if(def.headers.some(function(h,i){return actual[i]!==h;}))throw new Error('Header storage Telegram tidak cocok: '+def.sheet+'; webhook tidak diaktifkan.');
  });
  const store=createMpsGasVipTransitionStore_({spreadsheetId:spreadsheetId});
  const storage=inspectMpsVipTransitionStorageSchemas_(ss,store);
  if(!storage.ok)throw new Error('Storage transisi VIP tidak valid: '+storage.message+' Webhook tidak diaktifkan.');
  const incomplete=storage.checks.filter(function(item){
    if(!item.ok)return true;
    if(item.name==='MPS Audit Logs'||item.name==='MPS VIP Ticker Events')return item.state!=='ALREADY_MIGRATED';
    if(item.name===MPS_VIP_ENTITLEMENTS.sheet)return item.state!=='LEGACY_READY'&&item.state!=='MISSING_WILL_CREATE';
    return item.state!=='LEGACY_READY';
  });
  if(incomplete.length)throw new Error('Storage webhook/VIP belum selesai dipersiapkan: '+incomplete.map(function(x){return x.name+' ('+x.state+')';}).join(', ')+'. Jalankan PREPARE VIP TRANSITION STORAGE dan ulangi preflight; webhook tidak diaktifkan.');
  const vipAccess=ss.getSheetByName('VIP Access');
  const vipHeaders=['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir'];
  if(!vipAccess||vipAccess.getLastRow()<1||vipAccess.getLastColumn()!==vipHeaders.length)throw new Error('Sheet VIP Access belum siap; webhook tidak diaktifkan.');
  const actualVip=vipAccess.getRange(1,1,1,vipHeaders.length).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  if(vipHeaders.some(function(h,i){return actualVip[i]!==h;}))throw new Error('Header VIP Access tidak cocok; webhook tidak diaktifkan.');
  const telegramLinks=ss.getSheetByName('Telegram Links');
  const telegramHeaders=['Token Hash','Dibuat','Kedaluwarsa','Status','Telegram User ID','Chat ID','Username','Nama Depan','Dikonsumsi'];
  if(!telegramLinks||telegramLinks.getLastRow()<1||telegramLinks.getLastColumn()!==telegramHeaders.length)throw new Error('Sheet Telegram Links belum siap; webhook tidak diaktifkan.');
  const actualLinks=telegramLinks.getRange(1,1,1,telegramHeaders.length).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  if(telegramHeaders.some(function(h,i){return actualLinks[i]!==h;}))throw new Error('Header Telegram Links tidak cocok; webhook tidak diaktifkan.');
  const workerReady=ScriptApp.getProjectTriggers().some(function(trigger){return trigger.getHandlerFunction()==='processMpsVipFollowupQueueScheduled_';});
  if(!workerReady)throw new Error('Worker antrean Telegram 5-menit belum aktif. Jalankan PREPARE VIP TRANSITION STORAGE sebelum mengaktifkan webhook.');
  return true;
}

function apiAdminInspectMemberSchemaV480(session) {
  requireSuperAdmin_(session);
  const ss=openDatabase_();
  const sh=ss.getSheetByName('Database Member');
  if(!sh)return {ok:false,state:'MISSING_SHEET',actualColumns:0,expectedLegacyColumns:18,expectedV480Columns:MPS.headers.length,appendable:false,provisioningReady:false,message:'Sheet Database Member tidak ditemukan. Tidak ada perubahan dilakukan.'};
  const actualColumns=sh.getLastColumn();
  const legacy=MPS.headers.slice(0,18),full=MPS.headers.slice();
  let headers=[];
  if(actualColumns>0)headers=sh.getRange(1,1,1,actualColumns).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  if(actualColumns===18&&legacy.every(function(h,i){return headers[i]===h;})){
    return {ok:true,state:'LEGACY_18_READY',actualColumns:18,expectedLegacyColumns:18,expectedV480Columns:full.length,appendable:true,provisioningReady:false,message:'Skema legacy v4.6.1 cocok. Migrasi append-only 12 kolom dapat dijalankan setelah konfirmasi eksplisit.'};
  }
  if(actualColumns===full.length&&full.every(function(h,i){return headers[i]===h;})){
    const spreadsheetId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
    if(!spreadsheetId)return {ok:false,state:'CONFIGURATION_BLOCKED',actualColumns:actualColumns,expectedLegacyColumns:18,expectedV480Columns:full.length,appendable:false,provisioningReady:false,message:'MPS_SPREADSHEET_ID belum dikonfigurasi. Provisioning dinonaktifkan.'};
    const store=createMpsGasVipTransitionStore_({spreadsheetId:spreadsheetId});
    const storage=inspectMpsVipTransitionStorageSchemas_(ss,store);
    return {ok:true,state:'READY_30',actualColumns:actualColumns,expectedLegacyColumns:18,expectedV480Columns:full.length,appendable:false,provisioningReady:storage.ok,provisioningChecks:storage.checks,message:storage.ok?'Database Member dan seluruh skema storage transisi cocok atau siap diprovision.': 'Database Member cocok 30 kolom, tetapi '+storage.message};
  }
  return {ok:false,state:'SCHEMA_MISMATCH',actualColumns:actualColumns,expectedLegacyColumns:18,expectedV480Columns:full.length,appendable:false,provisioningReady:false,message:'Skema tidak cocok dengan format legacy 18 kolom atau v4.8 30 kolom. Migrasi dan provisioning dinonaktifkan; tidak ada perubahan dilakukan.'};
}

/**
 * Explicit append-only Database Member migration: legacy v4.6.1 (18 columns)
 * to the v4.8 candidate schema (30 columns). Existing first 18 headers and all
 * member rows are preserved; only headers in columns 19-30 are appended.
 * This function is never invoked automatically by a webhook or page load.
 */
function apiAdminMigrateMemberSheetToV480(session) {
  requireSuperAdmin_(session);
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const ss=openDatabase_(),sh=ss.getSheetByName('Database Member');
    if(!sh)throw new Error('Sheet Database Member tidak ditemukan.');
    const legacy=MPS.headers.slice(0,18),full=MPS.headers.slice();
    const last=sh.getLastColumn();
    if(last===18){
      const current=sh.getRange(1,1,1,18).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
      if(legacy.some(function(h,i){return current[i]!==h;}))throw new Error('Skema 18 kolom Database Member tidak cocok; migrasi dibatalkan tanpa perubahan.');
      sh.getRange(1,19,1,12).setValues([full.slice(18)]);
      SpreadsheetApp.flush();
    }else if(last===30){
      const current=sh.getRange(1,1,1,30).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
      if(full.some(function(h,i){return current[i]!==h;}))throw new Error('Skema 30 kolom Database Member tidak cocok; migrasi dibatalkan tanpa perubahan.');
      return {ok:true,migrated:false,columns:30,message:'Database Member sudah memakai skema 30 kolom v4.8.'};
    }else{
      throw new Error('Jumlah kolom Database Member harus tepat 18 atau 30. Tidak ada perubahan dilakukan.');
    }
    const verify=sh.getRange(1,1,1,30).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
    if(full.some(function(h,i){return verify[i]!==h;}))throw new Error('Verifikasi header hasil migrasi gagal.');
    return {ok:true,migrated:true,appendedColumns:12,columns:30,message:'Migrasi header selesai; 18 kolom lama dipertahankan dan 12 header v4.8 ditambahkan di sebelah kanan.'};
  }finally{lock.releaseLock();}
}

/**
 * Explicit admin-only one-time provisioning. Never called by the webhook.
 * Adds Effect Key columns append-only and creates only the two new transition
 * tabs when missing; existing rows are never rewritten or inferred.
 */
function apiAdminPrepareTelegramVipTransitionStorage(session) {
  requireSuperAdmin_(session);
  const spreadsheetId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
  if(!spreadsheetId)throw new Error('MPS_SPREADSHEET_ID belum dikonfigurasi.');
  const ledger=createMpsGasEffectLedger_({spreadsheetId:spreadsheetId});
  const store=createMpsGasVipTransitionStore_({spreadsheetId:spreadsheetId});
  ledger.runExclusive(function(tx){
    const ss=SpreadsheetApp.openById(spreadsheetId);
    const memberSheet=ss.getSheetByName('Database Member');
    if(!memberSheet||memberSheet.getLastColumn()!==MPS.headers.length)throw new Error('Database Member belum memakai skema 30 kolom. Jalankan apiAdminMigrateMemberSheetToV480(session) terlebih dahulu.');
    const memberHeaders=memberSheet.getRange(1,1,1,MPS.headers.length).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
    if(MPS.headers.some(function(h,i){return memberHeaders[i]!==h;}))throw new Error('Database Member memiliki header yang tidak cocok. Provisioning dibatalkan tanpa perubahan.');
    const storage=inspectMpsVipTransitionStorageSchemas_(ss,store);
    if(!storage.ok)throw new Error('VIP_TRANSITION_PREFLIGHT_FAILED: '+storage.message);
    getMemberSheet_();getTelegramAccessSheet_();
    provisionMpsSheets_([{name:MPS_AUDIT_LOGS.sheet,headers:MPS_AUDIT_LOGS.headers},{name:MPS_VIP_TICKER_EVENTS.sheet,headers:MPS_VIP_TICKER_EVENTS.headers},{name:MPS_VIP_ENTITLEMENTS.sheet,headers:MPS_VIP_ENTITLEMENTS.headers}]);
    
    tx.migrate('audit');tx.migrate('ticker');
    function ensure_(name,headers){
      let sh=ss.getSheetByName(name);
      if(!sh)sh=ss.insertSheet(name);
      if(sh.getLastRow()===0){sh.getRange(1,1,1,headers.length).setValues([headers]);SpreadsheetApp.flush();return;}
      const width=sh.getLastColumn(),actual=width?sh.getRange(1,1,1,width).getDisplayValues()[0].map(String):[];
      if(actual.length!==headers.length||headers.some(function(h,i){return actual[i]!==h;}))throw new Error('VIP_TRANSITION_SCHEMA_MISMATCH: '+name);
    }
    ensure_('MPS Telegram VIP Transition Intents',store.headers.intents);
    ensure_(MPS_VIP_FOLLOWUP_QUEUE.sheet,MPS_VIP_FOLLOWUP_QUEUE.headers);
    ensure_(MPS_VIP_ENTITLEMENTS.sheet,MPS_VIP_ENTITLEMENTS.headers);
    ensure_(MPS_TELEGRAM_UPDATE_JOURNAL.sheet,MPS_TELEGRAM_UPDATE_JOURNAL.headers);
    ensure_('MPS Telegram VIP Member Cursor',store.headers.cursor);
  });
  ensureMpsVipFollowupAutomation_();
  return {ok:true,message:'Penyimpanan journal webhook, transisi VIP, dan antrean tindak lanjut siap. Worker otomatis berjalan setiap 5 menit; webhook belum diaktifkan otomatis.'};
}

function kickMpsUnauthorizedUser_(groupId,userId){
  const token=PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_BOT_TOKEN');if(!token)return false;
  try{
    // A replay must not unban a user who was manually banned or has already left.
    const check=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/getChatMember',{method:'post',payload:{chat_id:groupId,user_id:String(userId)},muteHttpExceptions:true});
    const current=parseTelegramResponse_(check),status=current.ok&&current.result?String(current.result.status||''):'';
    if(!current.ok)return false;
    if(status==='left'||status==='kicked'||(status==='restricted'&&current.result.is_member===false))return true;
    if(status!=='member'&&!(status==='restricted'&&current.result.is_member===true))return false;
    const r=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/banChatMember',{method:'post',payload:{chat_id:groupId,user_id:String(userId)},muteHttpExceptions:true});
    const banned=parseTelegramResponse_(r);if(!banned.ok){console.error('MPS unauthorized VIP removal: '+(banned.description||'ban failed'));return false;}
    const u=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/unbanChatMember',{method:'post',payload:{chat_id:groupId,user_id:String(userId),only_if_banned:true},muteHttpExceptions:true});
    const unbanned=parseTelegramResponse_(u);if(!unbanned.ok){console.error('MPS unauthorized VIP temporary ban remains: '+(unbanned.description||'unban failed'));return false;}
    return true;
  }catch(err){console.error('MPS unauthorized VIP removal: '+safeErrorMessage_(err));return false;}
}
function revokeVipInviteLink_(groupId,inviteLink) {
  if(!groupId||!inviteLink)return false;
  const token=PropertiesService.getScriptProperties().getProperty('MPS_TELEGRAM_BOT_TOKEN'); if(!token)return false;
  try {
    const response=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/revokeChatInviteLink',{method:'post',payload:{chat_id:groupId,invite_link:inviteLink},muteHttpExceptions:true});
    const result=parseTelegramResponse_(response);if(result.ok)return true;
    // Telegram reports an already-revoked/expired link as invalid; it is no longer usable.
    return /INVITE_HASH_INVALID|invite.*(?:invalid|revoked|expired|not found|already)/i.test(String(result.description||''));
  }
  catch(err) { console.error('VIP invite revoke: '+safeErrorMessage_(err));return false; }
}
function testTelegram_() {
  const result = sendTelegram_('🧪 TES NOTIFIKASI MARKET PSYCHOLOGY SOCIETY v4');
  if (!result.ok) throw new Error('Tes Telegram gagal: ' + result.error);
  return { ok: true, message: 'Pesan tes berhasil dikirim.' };
}

function sendTelegram_(message) {
  const props=PropertiesService.getScriptProperties(),token=props.getProperty('MPS_TELEGRAM_BOT_TOKEN'),chatId=props.getProperty('MPS_TELEGRAM_CHAT_ID')||props.getProperty('MPS_TELEGRAM_ADMIN_CHAT_ID')||props.getProperty('MPS_ADMIN_TELEGRAM_CHAT_ID');
  if(!token||!chatId)return {ok:false,error:'Token bot atau Chat ID admin belum tersimpan.'};
  try{const response=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'post',payload:{chat_id:chatId,text:String(message||'').slice(0,3900)},muteHttpExceptions:true}),payload=parseTelegramResponse_(response);
    if(response.getResponseCode()<200||response.getResponseCode()>=300||!payload.ok)return {ok:false,error:payload.description||('HTTP '+response.getResponseCode())};return {ok:true};
  }catch(err){console.error('Telegram send failed: '+safeErrorMessage_(err));return {ok:false,error:'Koneksi Telegram gagal.'};}
}

function parseTelegramResponse_(response) {
  try { return JSON.parse(response.getContentText()); }
  catch (err) { return { ok: false, description: 'Respons Telegram tidak terbaca.' }; }
}

/** Formatting only touches the submitted/changed row; filters and charts are preserved. */
function formatMemberRow_(sheet, row) {
  sheet.setHiddenGridlines(true);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, MPS.headers.length)
    .setBackground('#111111').setFontColor('#D4AF37').setFontWeight('bold')
    .setFontSize(10).setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.setRowHeight(1, 42);
  sheet.getRange(row, 1, 1, MPS.headers.length).setVerticalAlignment('middle').setWrap(true).setFontFamily('Arial').setFontSize(10);
  sheet.getRange(row, MPS_COL.registeredAt).setNumberFormat('dd mmm yyyy hh:mm');
  sheet.getRange(row, MPS_COL.amount).setNumberFormat('"Rp" #,##0');
  sheet.getRange(row, MPS_COL.depositDate).setNumberFormat('dd mmm yyyy');
  sheet.getRange(row, MPS_COL.confirmedAt, 1, 2).setNumberFormat('dd mmm yyyy hh:mm');
}

function normalizeTelegram_(value) {
  const v = clean_(value, 40).replace(/^@+/, '').replace(/\s/g, '');
  return v ? '@' + v : '';
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function sheetText_(value) {
  const s = String(value == null ? '' : value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function safeFileName_(value) {
  return String(value || 'bukti-deposit').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 70) || 'bukti-deposit';
}

function cleanRequestId_(value) {
  const id = String(value || '').trim();
  // Awalan PV- (preview) dan WHEEL- (undian) dicadangkan untuk baris ledger yang ditulis server.
  // Klien publik tidak boleh memakainya agar tidak bisa membakar jatah preview atau memblokir undian.
  if (/^(?:PV|WHEEL)-/i.test(id)) return '';
  return /^[A-Za-z0-9_-]{12,80}$/.test(id) ? id : '';
}

function validDate_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isValidImageSignature_(bytes, mime) {
  const b = bytes.slice(0, 12).map(function(x) { return (x + 256) % 256; });
  if (mime === 'image/jpeg') return b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (mime === 'image/png') return b.length >= 8 && b.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10';
  if (mime === 'image/webp') return b.length >= 12 && String.fromCharCode.apply(null, b.slice(0, 4)) === 'RIFF' && String.fromCharCode.apply(null, b.slice(8, 12)) === 'WEBP';
  return false;
}

/**
 * Atomic persistent login limiter. Script Properties survives CacheService eviction.
 * Keys are fixed-size hashes; only known member IDs reach the member limiter.
 * Fail closed on corrupt state or storage/lock errors instead of silently bypassing throttling.
 */
/**
 * Persistent login-only limiter. Isolated from general API throttles so normal
 * traffic limits remain in CacheService and do not consume Script Properties quota.
 * Keys are fixed-size hashes; only known member IDs reach the member limiter.
 */
function consumePersistentLoginRateLimit_(key, maxAttempts, windowSeconds, message) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const propertyKey = 'MPS_LOGIN_LIMIT_' + sha256_(String(key)).slice(0, 32);
    const now = Date.now();
    const windowMs = Math.max(1000, Math.min(21600000, (Number(windowSeconds) || 60) * 1000));
    const raw = props.getProperty(propertyKey);
    let state = raw ? JSON.parse(raw) : null;
    if (state && (!Number.isFinite(Number(state.startedAt)) || !Number.isFinite(Number(state.count)))) {
      throw new Error('Status pembatasan login tidak valid. Login ditahan demi keamanan; hubungi Super Admin.');
    }
    if (!state || now - Number(state.startedAt) >= windowMs || now < Number(state.startedAt)) {
      state = {startedAt: now, count: 0};
    }
    if (Number(state.count) >= maxAttempts) throw new Error(message);
    state.count = Number(state.count) + 1;
    props.setProperty(propertyKey, JSON.stringify(state));
  } finally {
    lock.releaseLock();
  }
}

function clearPersistentLoginRateLimit_(key) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const propertyKey = 'MPS_LOGIN_LIMIT_' + sha256_(String(key)).slice(0, 32);
    PropertiesService.getScriptProperties().deleteProperty(propertyKey);
  } finally {
    lock.releaseLock();
  }
}

/** General non-login throttles remain cache-backed to avoid persistent property churn. */

function consumePersistentBucketRateLimit_(bucket, maxAttempts, windowSeconds, message) {
  // Fixed allow-list prevents attacker-controlled Script Properties growth.
  const allowed=['member_login_global','public_submit_register','public_submit_deposit','public_regular_payment_global','public_regular_renewal_global','ad_request_global','public_status_global'];
  if(allowed.indexOf(String(bucket))<0)throw new Error('Rate-limit bucket tidak dikenal.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const props=PropertiesService.getScriptProperties(),propertyKey='MPS_RATE_BUCKET_'+bucket;
    const now=Date.now(),windowMs=Math.max(1000,Math.min(21600000,(Number(windowSeconds)||60)*1000));
    const raw=props.getProperty(propertyKey);let state=raw?safeParseJson_(raw,null):null;
    if(raw&&!state)throw new Error('Status rate limit tidak valid. Permintaan ditahan demi keamanan; hubungi Super Admin.');
    if(state&&(!Number.isFinite(Number(state.startedAt))||!Number.isFinite(Number(state.count))||Number(state.count)<0))throw new Error('Status rate limit tidak valid. Permintaan ditahan demi keamanan; hubungi Super Admin.');
    if(!state||now<Number(state.startedAt)||now-Number(state.startedAt)>=windowMs)state={startedAt:now,count:0};
    if(Number(state.count)>=maxAttempts)throw new Error(message);
    state.count=Number(state.count)+1;props.setProperty(propertyKey,JSON.stringify(state));
  }finally{lock.releaseLock();}
}

function consumeRateLimit_(key, maxAttempts, windowSeconds, message) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get(key) || 0);
    if (count >= maxAttempts) throw new Error(message);
    cache.put(key, String(count + 1), Math.max(1,Math.min(21600,Number(windowSeconds)||60)));
  } finally {
    lock.releaseLock();
  }
}

function constantTimeEquals_(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function decodeTotpSecret_(secret) {
  const clean=String(secret||'').toUpperCase();
  if(!/^[A-Z2-7]{32,64}$/.test(clean)||clean.length%8!==0)throw new Error('TOTP secret format is invalid.');
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer=0,bits=0,out=[];
  for(let i=0;i<clean.length;i++){
    const value=alphabet.indexOf(clean.charAt(i));
    if(value<0)throw new Error('TOTP secret format is invalid.');
    buffer=(buffer<<5)|value;bits+=5;
    if(bits>=8){bits-=8;out.push((buffer>>bits)&255);}
  }
  if(out.length<20||out.length>40)throw new Error('TOTP secret length is invalid.');
  return out.map(function(v){return v>127?v-256:v;});
}

function isValidTotpSecret_(secret) {
  try { decodeTotpSecret_(secret); return true; } catch(e) { return false; }
}

function totpCodeAt_(secret,timestampSeconds) {
  const seconds=Number(timestampSeconds);
  if(!isValidTotpSecret_(secret)||!Number.isFinite(seconds)||seconds<0)return '';
  let counter=Math.floor(seconds/30);
  const bytes=new Array(8);
  for(let i=7;i>=0;i--){bytes[i]=counter%256;counter=Math.floor(counter/256);}
  const messageBytes=bytes.map(function(v){return v>127?v-256:v;});
  const digest=Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1,messageBytes,decodeTotpSecret_(secret));
  if(!digest||digest.length<20)return '';
  const offset=digest[digest.length-1]&15;
  const binary=((digest[offset]&127)<<24)|((digest[offset+1]&255)<<16)|((digest[offset+2]&255)<<8)|(digest[offset+3]&255);
  return String((binary>>>0)%1000000).padStart(6,'0');
}

function findTotpMatchingStep_(secret,code,timestampSeconds) {
  const supplied=String(code||'').trim();
  if(!/^\d{6}$/.test(supplied)||!isValidTotpSecret_(secret))return -1;
  const now=timestampSeconds===undefined?Date.now()/1000:Number(timestampSeconds);
  if(!Number.isFinite(now)||now<0)return -1;
  let matched=-1;
  for(let offset=-1;offset<=1;offset++){
    const step=Math.floor((now+offset*30)/30);
    const expected=totpCodeAt_(secret,step*30);
    if(expected&&constantTimeEquals_(expected,supplied))matched=Math.max(matched,step);
  }
  return matched;
}

function verifyTotpCode_(secret,code,timestampSeconds) {
  return findTotpMatchingStep_(secret,code,timestampSeconds)>=0;
}

function consumeTotpCode_(role,secret,code,timestampSeconds) {
  const roleText=String(role||'').toUpperCase();
  if(!['ADMIN','SUPER_ADMIN'].includes(roleText))return false;
  const matchedStep=findTotpMatchingStep_(secret,code,timestampSeconds);
  if(matchedStep<0)return false;
  const propertyKey=roleText==='SUPER_ADMIN'?'MPS_SUPER_ADMIN_TOTP_LAST_STEP':'MPS_ADMIN_TOTP_LAST_STEP';
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props=PropertiesService.getScriptProperties(),stored=props.getProperty(propertyKey);
    let previous=-1;
    if(stored!==null){
      if(!/^\d+$/.test(String(stored)))return false;
      previous=Number(stored);
      if(!Number.isInteger(previous)||previous<0)return false;
    }
    if(matchedStep<=previous)return false;
    props.setProperty(propertyKey,String(matchedStep));
    return true;
  } finally { lock.releaseLock(); }
}

function setPinDeliveryState_(memberId,state,expectedPin) {
  if(!['PENDING_DELIVERY','REVIEW_REQUIRED','ACTIVE'].includes(String(state)))throw new Error('Status pengiriman PIN tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const props=PropertiesService.getScriptProperties();
    if(expectedPin){
      const current=props.getProperty(pinPropertyKey_(memberId));
      if(!current||!verifyMemberPin_(memberId,expectedPin,current))return false;
    }
    props.setProperty('MPS_PIN_DELIVERY_STATE_'+memberId,String(state));
    return true;
  }finally{lock.releaseLock();}
}

function markPinDeliveredIfCurrent_(memberId,pin) {
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const props=PropertiesService.getScriptProperties(),record=props.getProperty(pinPropertyKey_(memberId));
    if(!record||!verifyMemberPin_(memberId,pin,record)){return false;}
    props.setProperty('MPS_PIN_DELIVERED_'+memberId,'1');
    props.setProperty('MPS_PIN_DELIVERY_STATE_'+memberId,'ACTIVE');
    return true;
  }finally{lock.releaseLock();}
}

function generatePin_() {
  // UUID digunakan sebagai sumber nilai unik; ini bukan klaim CSPRNG khusus.
  const seed = Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + new Date().getTime();
  const hex = sha256_(seed).slice(0, 12);
  const number = parseInt(hex, 16) % 1000000;
  return String(number).padStart(6, '0');
}

function pinPropertyKey_(memberId) {
  return 'MPS_PIN_' + String(memberId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
}

function storeMemberPin_(memberId, pin) {
  const salt = Utilities.getUuid();
  const hash = sha256_(salt + ':' + memberId + ':' + pin);
  PropertiesService.getScriptProperties().setProperty(pinPropertyKey_(memberId), salt + '$' + hash);
}

function verifyMemberPin_(memberId, pin, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 2) return false;
  return constantTimeEquals_(parts[1], sha256_(parts[0] + ':' + memberId + ':' + pin));
}

function sha256_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8);
  return bytes.map(function(b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function formatDateForClient_(value) {
  if (!(value instanceof Date) || isNaN(value.getTime())) return String(value || '');
  return Utilities.formatDate(value, Session.getScriptTimeZone(), 'dd MMM yyyy');
}

function safeParseJson_(value, fallback) {
  try { return JSON.parse(value); } catch (err) { return fallback; }
}

function safeErrorMessage_(err) {
  const message = String(err && err.message || err || 'Terjadi kesalahan.');
  // Hindari mengembalikan detail token, URL endpoint Telegram, atau stack trace ke browser.
  if (/token|script properties|exception|stack|https:\/\/api\.telegram/i.test(message)) return 'Permintaan gagal diproses. Periksa data atau hubungi admin MPS.';
  return message.slice(0, 300);
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/* ========================================================================
 * MPS PUBLIC & MEMBER INTELLIGENCE CENTER — v4.8.2
 * Semua konten publik dipisahkan dari Database Member dan data Market Pulse.
 * Status akses hanya PUBLIC dan VIP. Admin adalah peran pengelola.
 * ====================================================================== */

const MPS_AUDIT_LOGS = Object.freeze({sheet:'MPS Audit Logs',headers:['Timestamp','Actor Role','Actor Ref','Action','Target Ref','Result','Details']});
const MPS_VIP_TICKER_EVENTS = Object.freeze({sheet:'MPS VIP Ticker Events',headers:['Event ID','Created At','Member ID','Member Name','Event Text','Status']});
const MPS_VIP_ENTITLEMENTS = Object.freeze({sheet:'MPS VIP Entitlements',headers:['Member ID','Status','Granted At','Granted By','Expires At','Revoked At','Reason','Updated At']});
const MPS_LEARNING_CATALOG = Object.freeze({sheet:'MPS Learning Catalog',headers:['File ID','Title','Category','Level','Description','Sort Order','Status','Updated At']});
const MPS_LEARNING_PROGRESS = Object.freeze({sheet:'MPS Learning Progress',headers:['Member ID','File ID','Completed','Completed At','Updated At']});
const MPS_ANNOUNCEMENTS = Object.freeze({
  sheet:'MPS Announcement Center',
  headers:['ID','Created At','Title','Category','Body','Audience','Priority','Start At','End At','Status','Display Type','Image URL','Button Text','Button URL','Frequency','Color Theme','Animation','Updated At']
});
const MPS_SITE_SETTINGS = Object.freeze({sheet:'MPS Website Settings',headers:['Key','Value','Updated At']});
const MPS_NEWS_ANALYSIS = Object.freeze({
  sheet:'MPS News Analysis',
  headers:['News ID','Impact Summary','USD Impact','XAUUSD Bias','Bullish Scenario','Bearish Scenario','Neutral Scenario','Volatility & Risk','Analyst Context','Status','Updated At']
});
const MPS_AD_PACKAGES = Object.freeze({sheet:'MPS Ad Packages',headers:['Package ID','Name','Description','Price IDR','Duration Days','Placement','Status','Updated At']});
const MPS_AD_REQUESTS = Object.freeze({
  sheet:'MPS Advertising Requests',
  headers:['Request ID','Created At','Brand','Contact Name','Email','Contact Handle','Proposal','Material URL','Target URL','Placement','Duration','Offer','Status','Admin Note','Payment Status','Updated At','Package ID']
});
const MPS_APPROVED_ADS = Object.freeze({
  sheet:'MPS Approved Ads',
  headers:['Ad ID','Request ID','Created At','Brand','Title','Description','Image URL','Target URL','Placement','Start At','End At','Approval Status','Payment Status','Clicks','Updated At']
});

const MPS_CONTENT = Object.freeze({
  newsSheet: 'MPS News',
  calendarSheet: 'MPS Economic Calendar',
  announcementSheet: 'MPS Announcements',
  adsSheet: 'MPS Partner Ads',
  activitySheet: 'MPS Community Activity',
  briefingSheet: 'MPS VIP Briefings',
  newsHeaders: ['ID','Published At','Source','Category','Title','Summary','Source URL','Status','Verification','Access','Pinned','Imported At','Updated At'],
  calendarHeaders: ['ID','Event Date','Event Time WIB','Country','Event Name','Impact','Forecast','Previous','Actual','Source URL','Status','Updated At'],
  announcementHeaders: ['ID','Created At','Title','Category','Body','Audience','Priority','Start At','End At','Status','Updated At'],
  adsHeaders: ['ID','Created At','Brand','Title','Description','Image URL','Target URL','Placement','Start At','End At','Status','Clicks','Updated At'],
  activityHeaders: ['ID','Created At','Event Type','Public Alias','Public Text','Status'],
  briefingHeaders: ['ID','Created At','Title','Category','Summary','Body','Source URL','Status','Updated At']
});

/** Public endpoint: hanya konten yang telah dipublikasikan untuk umum. */
function apiGetPublicCenter() {
  // Public content endpoint: throttle before even serving cached responses.
  consumeRateLimit_('mps_public_center_global',1200,60,'Terlalu banyak permintaan konten publik. Coba lagi sebentar.');
  const cache = CacheService.getScriptCache();
  const cached = cache.get('mps_public_center_v481');
  if (cached) {
    const cachedPayload=safeParseJson_(cached,null);
    // v4.8.1 cache contract requires a validated display name; v4.8.0 ID-only
    // payloads are isolated by the versioned key and never reused.
    const cachedTickerSafe=!!cachedPayload&&Array.isArray(cachedPayload.activity)&&cachedPayload.activity.every(function(item){
      return item&&isSafePublicIdentity_(item.MemberName)&&isSafePublicIdentity_(item.PublicText);
    });
    if(cachedTickerSafe)return cachedPayload;
  }
  const news = [] // Premium News & Review is available only through the authenticated member endpoint.
    .sort(function(a,b) { return (Number(!!b.Pinned)-Number(!!a.Pinned)) || (dateMs_(b['Published At']) - dateMs_(a['Published At'])); }).slice(0,30);
  const calendar = []; // Economic calendar details are member-only.
  const announcements = readMpsContentRows_(MPS_ANNOUNCEMENTS.sheet,MPS_ANNOUNCEMENTS.headers)
    .filter(function(r){return r.Status==='Published'&&['PUBLIC','BOTH'].includes(String(r.Audience))&&isWithinWindow_(r['Start At'],r['End At']);})
    .sort(function(a,b){return Number(b.Priority||0)-Number(a.Priority||0)||dateMs_(b['Created At'])-dateMs_(a['Created At']);}).slice(0,12);
  const ads = readMpsContentRows_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers)
    .filter(function(r){return r['Approval Status']==='Approved'&&r['Payment Status']==='Paid'&&['Public Home','Website publik'].includes(String(r.Placement||''))&&isWithinWindow_(r['Start At'],r['End At']);})
    .sort(function(a,b){return dateMs_(a['Created At'])-dateMs_(b['Created At']);}).slice(0,8);
  const activity = readMpsContentRows_(MPS_VIP_TICKER_EVENTS.sheet,MPS_VIP_TICKER_EVENTS.headers)
    .filter(function(r){return r.Status==='Visible'&&/^MPS-(?:[A-F0-9]{8}|[A-F0-9]{10})$/.test(String(r['Member ID']||''))&&isSafePublicIdentity_(r['Member Name'])&&isSafePublicIdentity_(r['Event Text']);})
    .sort(function(a,b){return dateMs_(b['Created At'])-dateMs_(a['Created At']);}).slice(0,30);
  const publicNews = news.map(function(r){return {ID:r.ID,PublishedAt:r['Published At'],Source:r.Source,Category:r.Category,Title:r.Title,Summary:r.Summary,SourceURL:r['Source URL'],Verification:r.Verification,Pinned:!!r.Pinned};});
  const publicCalendar = calendar.map(function(r){return {EventDate:r['Event Date'],EventTimeWIB:r['Event Time WIB'],Country:r.Country,EventName:r['Event Name'],Impact:r.Impact,Forecast:r.Forecast,Previous:r.Previous,Actual:r.Actual,SourceURL:r['Source URL']};});
  const publicAnnouncements = announcements.map(function(r){return {ID:r.ID,Title:r.Title,Category:r.Category,Body:r.Body,Audience:r.Audience,DisplayType:r['Display Type'],ImageURL:r['Image URL'],ButtonText:r['Button Text'],ButtonURL:r['Button URL'],Frequency:r.Frequency,ColorTheme:r['Color Theme'],Animation:r.Animation};});
  const publicAds = ads.map(function(r){return {ID:r['Ad ID'],Brand:r.Brand,Title:r.Title,Description:r.Description,ImageURL:r['Image URL'],TargetURL:r['Target URL'],Placement:r.Placement};});
  const adPackages=readMpsContentRows_(MPS_AD_PACKAGES.sheet,MPS_AD_PACKAGES.headers).filter(function(r){return r.Status==='Active';}).map(function(r){return {id:r['Package ID'],name:r.Name,description:r.Description,price:Number(r['Price IDR']||0),durationDays:Number(r['Duration Days']||0),placement:r.Placement};});
  const publicActivity = activity.map(function(r){return {MemberName:r['Member Name'],PublicText:r['Event Text']};});
  const tickerSettings=readMpsWebsiteSettings_();
  const out = { ok:true, news:publicNews, calendar:publicCalendar, announcements:publicAnnouncements, ads:publicAds, adPackages:adPackages, activity:publicActivity, tickerSettings:tickerSettings,
    updatedAt: PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC') || '',
    syncStatus: PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC_STATUS') || '' };
  cache.put('mps_public_center_v481', JSON.stringify(out), 120);
  return out;
}

/** VIP endpoint: membutuhkan sesi member yang sudah Berhasil dan deposit Disetujui. */
function isMpsNewsAccessible_(access, includeVipContent) {
  const level=String(access||'PUBLIC').trim().toUpperCase();
  return includeVipContent===true?['PUBLIC','MEMBER','VIP'].includes(level):['PUBLIC','MEMBER'].includes(level);
}

function buildMpsMemberIntelligence_(member, includeVipContent) {
  const vip=includeVipContent===true;
  const briefings=vip?readMpsContentRows_(MPS_CONTENT.briefingSheet,MPS_CONTENT.briefingHeaders)
    .filter(function(r){return r.Status==='Published';})
    .sort(function(a,b){return dateMs_(b['Created At'])-dateMs_(a['Created At']);}).slice(0,30):[];
  const announcements=readMpsContentRows_(MPS_ANNOUNCEMENTS.sheet,MPS_ANNOUNCEMENTS.headers)
    .filter(function(r){const audience=String(r.Audience);return r.Status==='Published'&&(audience==='BOTH'||(audience==='VIP'&&vip))&&isWithinWindow_(r['Start At'],r['End At']);})
    .sort(function(a,b){return Number(b.Priority||0)-Number(a.Priority||0);}).slice(0,20);
  const analysisRows=vip?readMpsContentRows_(MPS_NEWS_ANALYSIS.sheet,MPS_NEWS_ANALYSIS.headers).filter(function(r){return r.Status==='Published';}):[];
  const analysisByNews={};analysisRows.forEach(function(r){analysisByNews[String(r['News ID'])]=r;});
  const news=readMpsContentRows_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders)
    .filter(function(r){return r.Status==='Published'&&(vip||['PUBLIC','MEMBER'].includes(String(r.Access||'PUBLIC').toUpperCase()));})
    .sort(function(a,b){return dateMs_(b['Published At'])-dateMs_(a['Published At']);}).slice(0,vip?50:MPS_PUBLIC_NEWS.maxItems)
    .map(function(r){
      if(!vip)return {ID:clean_(r.ID,80),PublishedAt:String(r['Published At']||''),Source:clean_(r.Source,100),Category:clean_(r.Category,80),Title:cleanNewsText_(r.Title,160),Summary:cleanNewsText_(r.Summary,MPS_PUBLIC_NEWS.summaryMaxChars),SourceURL:publicNewsUrl_(r['Source URL']),Verification:clean_(r.Verification,80),Pinned:!!r.Pinned};
      const item=Object.assign({},r);item.Analysis=analysisByNews[String(r.ID)];return item;
    });
  const calendar=vip?readMpsContentRows_(MPS_CONTENT.calendarSheet,MPS_CONTENT.calendarHeaders)
    .filter(function(r){return r.Status==='Published'&&dateMs_(r['Event Date'])>=startOfTodayMs_()-86400000;})
    .sort(function(a,b){return dateMs_(a['Event Date'])-dateMs_(b['Event Date']);}).slice(0,40):[];
  const allAds=readMpsContentRows_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers)
    .filter(function(r){return r['Approval Status']==='Approved'&&r['Payment Status']==='Paid'&&['Member Area','VIP Community'].includes(String(r.Placement||''))&&isWithinWindow_(r['Start At'],r['End At']);})
    .map(function(r){return {ID:r['Ad ID'],Brand:r.Brand,Title:r.Title,Description:r.Description,ImageURL:r['Image URL'],TargetURL:r['Target URL'],Placement:r.Placement};});
  return {ok:true,access:vip?'VIP':'MEMBER',memberId:member.memberId,briefings:briefings,announcements:announcements,news:news,calendar:calendar,memberAds:allAds.filter(function(a){return a.Placement==='Member Area';}).slice(0,20),vipAds:vip?allAds.filter(function(a){return a.Placement==='VIP Community';}).slice(0,20):[]};
}
function apiGetMemberIntelligence(session) {
  const member = requireMember_(session);
  consumeRateLimit_('mps_member_intel_'+sha256_(member.memberId).slice(0,24),20,60,
    'Permintaan Member Intelligence terlalu sering. Tunggu satu menit lalu coba kembali.');
  // Konten member umum tetap tersedia untuk seluruh member aktif, tetapi konten
  // VIP (briefing, pengumuman VIP, dan iklan VIP Community) memakai gate DB + Telegram.
  let vipVerified = false;
  try { requireVipMember_(session); vipVerified = true; } catch (vipErr) { vipVerified = false; }
  return buildMpsMemberIntelligence_(member, vipVerified);
}
function apiAdminGetMemberIntelligence(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_member_intel_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Permintaan intelligence admin terlalu sering. Coba lagi sebentar.');
  // Admin preview is read-only; it can inspect all member modules without a member ID/PIN.
  return buildMpsMemberIntelligence_({memberId:'ADMIN-PREVIEW'},true);
}
function apiAdminInitializeContent(session) {
  requireSuperAdmin_(session);
  const definitions=[];
  Object.keys(MPS_CONTENT).forEach(function(k) {
    if (!/Headers$/.test(k)) definitions.push({name:MPS_CONTENT[k],headers:MPS_CONTENT[k.replace('Sheet','Headers')]});
  });
  [MPS_APPLICATIONS,MPS_DEPOSITS,MPS_MEMBER_LINKS,MPS_REQUEST_LEDGER,MPS_MEMBERSHIP_PLANS,MPS_REGULAR_PAYMENTS,MPS_REGULAR_RENEWALS,MPS_NEWS_ANALYSIS,MPS_ANNOUNCEMENTS,MPS_SITE_SETTINGS,MPS_LEARNING_CATALOG,MPS_LEARNING_PROGRESS,MPS_TRADING_JOURNAL,MPS_AUDIT_LOGS,MPS_VIP_TICKER_EVENTS,MPS_AD_PACKAGES,MPS_AD_REQUESTS,MPS_APPROVED_ADS].forEach(function(def){definitions.push({name:def.sheet,headers:def.headers});});
  definitions.push({name:MPS_VIP_ENTITLEMENTS.sheet,headers:MPS_VIP_ENTITLEMENTS.headers});
  definitions.push({name:'VIP Access',headers:['ID Member','Telegram User ID','Chat ID','Username','Nama Depan','Terhubung','Status VIP','Invite Link','Invite Expiry','Joined At','Error Terakhir']});
  definitions.push({name:'Telegram Links',headers:['Token Hash','Dibuat','Kedaluwarsa','Status','Telegram User ID','Chat ID','Username','Nama Depan','Dikonsumsi']});
  provisionMpsSheets_(definitions);
  return { ok:true, message:'Penyimpanan MPS Core dan Intelligence Center siap. Seluruh 30 kolom Database Member dipertahankan.' };
}

function readMpsWebsiteSettings_() {
  const defaults={enabled:true,speed:34,theme:'Neon',prefix:'VIP LIVE',suffix:'bergabung ke MPS VIP Community'};
  const sh=getMpsContentSheet_(MPS_SITE_SETTINGS.sheet,MPS_SITE_SETTINGS.headers);if(!sh||sh.getLastRow()<2)return defaults;
  const rows=readMpsContentRows_(MPS_SITE_SETTINGS.sheet,MPS_SITE_SETTINGS.headers),out=Object.assign({},defaults);
  rows.forEach(function(r){const k=String(r.Key||'');if(k==='VIP_TICKER_ENABLED')out.enabled=String(r.Value)==='true';if(k==='VIP_TICKER_SPEED')out.speed=Math.max(10,Math.min(120,Number(r.Value)||34));if(k==='VIP_TICKER_THEME'&&['Neon','Gold','Blue','Purple'].includes(String(r.Value)))out.theme=String(r.Value);if(k==='VIP_TICKER_PREFIX'){const v=clean_(r.Value,24);if(v&&isSafePublicIdentity_(v))out.prefix=v;}if(k==='VIP_TICKER_SUFFIX'){const v=clean_(r.Value,100);if(v&&isSafePublicIdentity_(v))out.suffix=v;}});
  return out;
}
function apiAdminGetWebsiteSettings(session) { requireSuperAdmin_(session);return {ok:true,settings:readMpsWebsiteSettings_()}; }
function apiAdminSaveWebsiteSettings(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const speed=Number(payload.speed),theme=String(payload.theme||'Neon');
  if(!Number.isFinite(speed)||speed<10||speed>120||!['Neon','Gold','Blue','Purple'].includes(theme))throw new Error('Pengaturan kecepatan atau tema ticker tidak valid.');
  const prefix=clean_(payload.prefix||'VIP LIVE',24)||'VIP LIVE',suffix=clean_(payload.suffix||'bergabung ke MPS VIP Community',100)||'bergabung ke MPS VIP Community';
  if(!isSafePublicIdentity_(prefix)||!isSafePublicIdentity_(suffix))throw new Error('Label ticker tidak boleh memuat nomor kontak, email, ID member, login MT5, atau tautan pribadi.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=getMpsContentSheet_(MPS_SITE_SETTINGS.sheet,MPS_SITE_SETTINGS.headers);
    const values={VIP_TICKER_ENABLED:String(payload.enabled===true),VIP_TICKER_SPEED:String(Math.round(speed)),VIP_TICKER_THEME:theme,VIP_TICKER_PREFIX:prefix,VIP_TICKER_SUFFIX:suffix};
    const changes=[];
    try{
      Object.keys(values).forEach(function(key){
        const row=findMpsContentRow_(sh,key),data=[key,sheetText_(values[key]),new Date()];
        if(row){const before=sh.getRange(row,1,1,3).getValues()[0];changes.push({row:row,created:false,values:before,key:key});sh.getRange(row,1,1,3).setValues([data]);}
        else{const target=sh.getLastRow()+1;changes.push({row:target,created:true,key:key});sh.appendRow(data);}
      });
    }catch(err){
      const rollbackErrors=[];
      for(let i=changes.length-1;i>=0;i--){const change=changes[i];try{if(change.created){if(change.row<=sh.getLastRow())sh.deleteRow(change.row);}else sh.getRange(change.row,1,1,change.values.length).setValues([change.values]);}catch(e){rollbackErrors.push('pengaturan '+change.key+': '+safeErrorMessage_(e));}}
      if(rollbackErrors.length)throw new Error('Penyimpanan pengaturan ticker gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Periksa Website Settings sebelum mencoba ulang.');
      throw err;
    }
     removeMpsCacheBestEffort_('mps_public_center_v481','website settings update');
  }finally{lock.releaseLock();}
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'VIP_TICKER_SETTINGS_UPDATED','WEBSITE','SUCCESS','Pengaturan ticker VIP diperbarui.');
  return {ok:true,message:'Pengaturan ticker VIP diperbarui.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}
function removeMpsCacheBestEffort_(key,context) {
  try { CacheService.getScriptCache().remove(String(key)); return true; }
  catch(cacheErr) { console.warn('MPS cache invalidation failed ('+clean_(context,80)+').'); return false; }
}
function putMpsCacheBestEffort_(key,value,ttl,context) {
  try { CacheService.getScriptCache().put(String(key),String(value),ttl); return true; }
  catch(cacheErr) { console.warn('MPS cache write failed ('+clean_(context,80)+').'); return false; }
}

function recordMpsAudit_(role,actorRef,action,targetRef,result,details,effectKey,auditAt) {
  try{
    const row=[
      effectKey?(auditAt instanceof Date?auditAt:new Date(auditAt)):new Date(),
      clean_(role,20),sheetText_(clean_(actorRef,60)),clean_(action,60),
      sheetText_(clean_(targetRef,100)),clean_(result,30),sheetText_(cleanNewsText_(details,240))
    ];
    if(effectKey){
      const spreadsheetId=String(PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID')||'');
      if(!spreadsheetId)throw new Error('MPS_SPREADSHEET_ID_REQUIRED_FOR_KEYED_AUDIT');
      const stored=createMpsGasEffectLedger_({spreadsheetId:spreadsheetId}).appendOnce('audit',String(effectKey),row);
      if(!stored||!['APPENDED','ALREADY_APPENDED'].includes(String(stored.outcome)))throw new Error('MPS_AUDIT_EFFECT_KEY_COLLISION_OR_NOT_STORED');
      return true;
    }
    const sh=getMpsContentSheet_(MPS_AUDIT_LOGS.sheet,MPS_AUDIT_LOGS.headers);
    sh.appendRow(row);
    const last=sh.getLastRow();
    if(last>2001){
      const width=sh.getLastColumn(),hasEffectKey=width>=8&&String(sh.getRange(1,8).getDisplayValues()[0][0]||'')==='Effect Key';
      if(!hasEffectKey)sh.deleteRows(2,last-2001);
      else{
        // Keyed rows are the durable deduplication ledger. Prune only older
        // unkeyed audit rows; never delete effect-key rows or the new audit row.
        const oldCount=Math.max(0,last-2),keys=oldCount?sh.getRange(2,8,oldCount,1).getDisplayValues():[];
        const excess=last-2001,remove=[];
        for(let i=0;i<keys.length&&remove.length<excess;i++)if(!String(keys[i][0]||''))remove.push(i+2);
        const runs=[];
        remove.forEach(function(row){const lastRun=runs[runs.length-1];if(lastRun&&row===lastRun.start+lastRun.count)lastRun.count++;else runs.push({start:row,count:1});});
        for(let i=runs.length-1;i>=0;i--)sh.deleteRows(runs[i].start,runs[i].count);
      }
    }
    return true;
  }catch(err){console.error('MPS audit log write failed: '+safeErrorMessage_(err));return false;}
}
function recordMpsTelegramAuditOnce_(sourceKey,effectName,eventAt,role,actorRef,action,targetRef,result,details) {
  const source=String(sourceKey||''),effect=String(effectName||'');
  const timestamp=eventAt instanceof Date?eventAt:new Date(eventAt);
  if(!source||source.length>256||!effect||effect.length>96||!Number.isFinite(timestamp.getTime()))throw new Error('TELEGRAM_AUDIT_EFFECT_IDENTITY_INVALID');
  const key='telegram:audit:'+sha256_(source+':'+effect);
  if(!recordMpsAudit_(role,actorRef,action,targetRef,result,details,key,timestamp))throw new Error('TELEGRAM_AUDIT_EFFECT_NOT_DURABLE');
  return true;
}

function apiAdminCheckSystemConfiguration(session) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_config_check_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),3,60,'Pemeriksaan konfigurasi terlalu sering. Coba lagi sebentar.');
  // This diagnostic is deliberately READ-ONLY: never create missing sheets,
  // folders, properties, or modify the database while an admin is checking setup.
  const props=PropertiesService.getScriptProperties(),checks=[];
  function add(label,ok,detail){checks.push({label:label,ok:!!ok,detail:detail||''});}
  const spreadsheetId=String(props.getProperty('MPS_SPREADSHEET_ID')||'');
  const proofFolderId=String(props.getProperty('MPS_PROOF_FOLDER_ID')||'');
  const learningFolderId=String(props.getProperty('MPS_LEARNING_FOLDER_ID')||'');
  let ss=null;
  if(!spreadsheetId){add('Database spreadsheet ID',false,'MPS_SPREADSHEET_ID belum dikonfigurasi.');}
  else {
    try {
      const file=DriveApp.getFileById(spreadsheetId);
      const isPrivate=String(file.getSharingAccess())===String(DriveApp.Access.PRIVATE);
      add('Database spreadsheet PRIVATE',isPrivate,isPrivate?'Akses umum/non-private tidak terdeteksi.':'Spreadsheet database tidak PRIVATE; hentikan rilis sampai akses diamankan.');
      ss=SpreadsheetApp.openById(spreadsheetId);
      const memberSheet=ss.getSheetByName(MPS.sheetName);
      if(!memberSheet)add('Database Member — 30 kolom',false,'Sheet Database Member tidak ditemukan.');
      else {
        try { validateHeaders_(memberSheet); add('Database Member — 30 kolom',true,'Header cocok; tidak ada perubahan dilakukan.'); }
        catch(e){ add('Database Member — 30 kolom',false,safeErrorMessage_(e)); }
      }
      const depositSheet=ss.getSheetByName(MPS_DEPOSITS.sheet);
      if(!depositSheet)add('Deposit Applications sheet',false,'Sheet belum tersedia. Pemeriksaan tidak membuat sheet otomatis.');
      else {
        try { assertSheetHeaders_(depositSheet,MPS_DEPOSITS.headers,MPS_DEPOSITS.sheet); add('Deposit Applications sheet',true,'Header cocok; tidak ada perubahan dilakukan.'); }
        catch(e){ add('Deposit Applications sheet',false,safeErrorMessage_(e)); }
      }
      const journalSheet=ss.getSheetByName(MPS_TRADING_JOURNAL.sheet);
      if(!journalSheet)add('MPS Trading Journal schema',false,'Sheet jurnal belum diprovisikan. Jalankan inisialisasi konten melalui Super Admin.');
      else { try { assertSheetHeaders_(journalSheet,MPS_TRADING_JOURNAL.headers,MPS_TRADING_JOURNAL.sheet); add('MPS Trading Journal schema',true,'Header cocok; tidak ada perubahan dilakukan.'); } catch(e){ add('MPS Trading Journal schema',false,safeErrorMessage_(e)); } }
      const vipEntitlements=ss.getSheetByName(MPS_VIP_ENTITLEMENTS.sheet);
      if(!vipEntitlements)add('MPS VIP Entitlements schema',false,'Ledger hak VIP belum diprovisikan; undangan VIP harus ditahan.');
      else { try { assertSheetHeaders_(vipEntitlements,MPS_VIP_ENTITLEMENTS.headers,MPS_VIP_ENTITLEMENTS.sheet); add('MPS VIP Entitlements schema',true,'Header cocok; tidak ada perubahan dilakukan.'); } catch(e){ add('MPS VIP Entitlements schema',false,safeErrorMessage_(e)); } }
      const requestLedger=ss.getSheetByName(MPS_REQUEST_LEDGER.sheet);
      if(!requestLedger)add('MPS Request Ledger schema',false,'Sheet belum diprovisikan. Jalankan inisialisasi konten melalui Super Admin sebelum menerima pendaftaran/deposit.');
      else {
        try { assertSheetHeaders_(requestLedger,MPS_REQUEST_LEDGER.headers,MPS_REQUEST_LEDGER.sheet); add('MPS Request Ledger schema',true,'Header cocok; ledger tidak diubah oleh pemeriksaan.'); }
        catch(e){ add('MPS Request Ledger schema',false,safeErrorMessage_(e)); }
      }
    } catch(e) {
      add('Akses database',false,safeErrorMessage_(e));
    }
  }
  if(!proofFolderId)add('Proof Folder',false,'MPS_PROOF_FOLDER_ID belum dikonfigurasi.');
  else {
    try { const folder=DriveApp.getFolderById(proofFolderId);const priv=String(folder.getSharingAccess())===String(DriveApp.Access.PRIVATE);add('Proof Folder PRIVATE',priv,priv?'Folder bukti bersifat private.':'Folder bukti tidak PRIVATE.'); }
    catch(e){add('Proof Folder',false,safeErrorMessage_(e));}
  }
  if(!learningFolderId)add('Learning Folder',false,'MPS_LEARNING_FOLDER_ID belum dikonfigurasi.');
  else if(learningFolderId===proofFolderId)add('Learning Folder terpisah',false,'Folder Learning dan Proof tidak boleh sama.');
  else {
    try { const folder=DriveApp.getFolderById(learningFolderId);const priv=String(folder.getSharingAccess())===String(DriveApp.Access.PRIVATE);add('Learning Folder PRIVATE',priv,priv?'Folder materi bersifat private.':'Folder materi tidak PRIVATE.'); }
    catch(e){add('Learning Folder',false,safeErrorMessage_(e));}
  }
  const adminSecret=String(props.getProperty('MPS_ADMIN_TOKEN')||''),superSecret=String(props.getProperty('MPS_SUPER_ADMIN_TOKEN')||'');
  function credentialStrength(secret){
    if(secret.length<32)return false;
    let classes=0;
    if(/[a-z]/.test(secret))classes++;
    if(/[A-Z]/.test(secret))classes++;
    if(/[0-9]/.test(secret))classes++;
    if(/[^A-Za-z0-9]/.test(secret))classes++;
    return classes>=3;
  }
  add('Admin password',!!adminSecret,'Keberadaan kredensial diperiksa; nilainya tidak ditampilkan.');
  add('Admin password strength',credentialStrength(adminSecret),'Gunakan minimal 32 karakter dan sedikitnya 3 kelompok karakter (huruf kecil, huruf besar, angka, simbol). Nilai rahasia tidak ditampilkan.');
  add('Super Admin password',!!superSecret,'Keberadaan kredensial diperiksa; nilainya tidak ditampilkan.');
  add('Super Admin password strength',credentialStrength(superSecret),'Gunakan minimal 32 karakter dan sedikitnya 3 kelompok karakter (huruf kecil, huruf besar, angka, simbol). Nilai rahasia tidak ditampilkan.');
  const adminTotpSecret=String(props.getProperty('MPS_ADMIN_TOTP_SECRET')||'').trim(),superTotpSecret=String(props.getProperty('MPS_SUPER_ADMIN_TOTP_SECRET')||'').trim();
  const adminMfaReady=isValidTotpSecret_(adminTotpSecret),superMfaReady=isValidTotpSecret_(superTotpSecret);
  add('Admin MFA',adminMfaReady&&superMfaReady&&!constantTimeEquals_(adminTotpSecret,superTotpSecret),
    adminMfaReady&&superMfaReady&&!constantTimeEquals_(adminTotpSecret,superTotpSecret)
      ?'TOTP aktif untuk Admin dan Super Admin; nilai secret tidak ditampilkan.'
      :'Atur MPS_ADMIN_TOTP_SECRET dan MPS_SUPER_ADMIN_TOTP_SECRET sebagai secret Base32 acak yang berbeda (minimal 160 bit) pada Script Properties.');
  const adminMfaLastStep=props.getProperty('MPS_ADMIN_TOTP_LAST_STEP'),superMfaLastStep=props.getProperty('MPS_SUPER_ADMIN_TOTP_LAST_STEP');
  const validMfaReplayState=function(value){return value===null||/^\d+$/.test(String(value));};
  add('Admin MFA replay protection state',validMfaReplayState(adminMfaLastStep)&&validMfaReplayState(superMfaLastStep),
    'Status replay protection diperiksa tanpa menampilkan counter atau secret.');

  add('Telegram webhook secret transport',/^[a-f0-9]{64}$/i.test(String(props.getProperty('MPS_TELEGRAM_WEBHOOK_SECRET')||'')),'Webhook hanya dapat dipasang jika secret 64 karakter heksadesimal tersedia. Jangan gunakan token bot sebagai secret.');
  add('Pemisahan kredensial Admin',!!(adminSecret&&superSecret&&adminSecret!==superSecret),'Token Admin dan Super Admin harus berbeda.');
  const botToken=String(props.getProperty('MPS_TELEGRAM_BOT_TOKEN')||'');
  add('Telegram bot token format',/^\d{5,15}:[A-Za-z0-9_-]{20,}$/.test(botToken),'Format token diperiksa tanpa menampilkan nilainya.');
  const webhookSecret=String(props.getProperty('MPS_TELEGRAM_WEBHOOK_SECRET')||'');
  add('Telegram webhook secret strength',/^[a-f0-9]{64}$/i.test(webhookSecret),'Webhook secret harus berupa 64 karakter heksadesimal acak. Nilai rahasia tidak ditampilkan.');
  add('Telegram admin archive',!!(props.getProperty('MPS_TELEGRAM_CHAT_ID')||props.getProperty('MPS_TELEGRAM_ADMIN_CHAT_ID')||props.getProperty('MPS_ADMIN_TELEGRAM_CHAT_ID')),'Chat ID tidak ditampilkan.');
  const vipGroupId=String(props.getProperty('MPS_TELEGRAM_VIP_CHAT_ID')||'');
  add('VIP group',!!vipGroupId&&/^-?\d+$/.test(vipGroupId),'Group ID wajib dikonfigurasi dan harus berupa angka Telegram yang valid; nilainya tidak ditampilkan.');
  add('Web App deployment',!!ScriptApp.getService().getUrl(),'URL deployment tidak diubah.');
  const failed=checks.filter(function(x){return !x.ok;});
  return {ok:true,checks:checks,failed:failed.length,readOnly:true,message:'Pemeriksaan konfigurasi bersifat read-only; tidak ada sheet, folder, properti, atau data yang dibuat/diubah.'};
}

function apiAdminCheckStorageSecurity(session) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_storage_audit_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),2,60,'Audit akses Drive terlalu sering karena memindai aset penyimpanan. Coba lagi sebentar.');
  const props=PropertiesService.getScriptProperties(),checks=[],risks=[];
  function inspectFile(file,label){
    try{
      const access=String(file.getSharingAccess()),permission=String(file.getSharingPermission());
      const restricted=access===String(DriveApp.Access.PRIVATE);
      // PRIVATE blocks link-wide access, but named collaborators may still have access.
      // Do not expose collaborator identities in the admin UI or audit log.
      const editors=typeof file.getEditors==='function'?file.getEditors():[];
      const viewers=typeof file.getViewers==='function'?file.getViewers():[];
      const collaboratorCount=(editors?editors.length:0)+(viewers?viewers.length:0);
      const safe=restricted&&collaboratorCount===0;
      checks.push({label:label,name:file.getName(),access:access,permission:permission,collaboratorCount:collaboratorCount,safe:safe});
      if(!restricted)risks.push(label+' "'+file.getName()+'" tidak bersifat PRIVATE (akses: '+access+').');
      if(collaboratorCount>0)risks.push(label+' "'+file.getName()+'" memiliki '+collaboratorCount+' akses kolaborator bernama; verifikasi satu per satu melalui Google Drive.');
    }
    catch(e){checks.push({label:label,name:file.getName(),access:'UNKNOWN',safe:false});risks.push('Hak akses '+label+' tidak dapat diverifikasi: '+safeErrorMessage_(e));}
  }
  const spreadsheetId=props.getProperty('MPS_SPREADSHEET_ID'),proofId=props.getProperty('MPS_PROOF_FOLDER_ID'),learningId=props.getProperty('MPS_LEARNING_FOLDER_ID'),backupId=props.getProperty('MPS_LAST_BACKUP_ID');
  if(spreadsheetId)inspectFile(DriveApp.getFileById(spreadsheetId),'Database Spreadsheet');else risks.push('MPS_SPREADSHEET_ID belum dikonfigurasi.');
  if(backupId){try{inspectFile(DriveApp.getFileById(backupId),'Database Backup');}catch(backupErr){risks.push('Database Backup tidak dapat diperiksa: '+safeErrorMessage_(backupErr));}}
  if(proofId&&learningId&&String(proofId)===String(learningId))risks.push('Proof Folder dan Learning Folder menggunakan folder yang sama; dokumen bukti dan materi harus dipisahkan.');
  [['Proof Folder',proofId],['Learning Folder',learningId]].forEach(function(entry){if(!entry[1]){risks.push(entry[0]+' belum dikonfigurasi.');return;}try{const folder=DriveApp.getFolderById(entry[1]);inspectFile(folder,entry[0]);const it=folder.getFiles();let n=0,more=false;while(it.hasNext()){if(n>=100){more=true;break;}inspectFile(it.next(),entry[0]==='Proof Folder'?'Proof File':'Learning File');n++;}if(more)risks.push('Pemindaian '+entry[0]+' mencapai batas 100 file; hasil pemeriksaan belum mencakup seluruh file.');}catch(e){risks.push(entry[0]+' tidak dapat diperiksa: '+safeErrorMessage_(e));}});
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'DRIVE_ACCESS_AUDIT','STORAGE',risks.length?'WARNING':'SUCCESS','Pemeriksaan akses Drive dilakukan.');
  return {ok:true,checks:checks,risks:risks,checkedCount:checks.length,checkedAt:new Date().toISOString(),message:risks.length?'Ditemukan pengaturan akses yang perlu diperiksa.':'Semua aset yang berhasil diperiksa bersifat PRIVATE. Pemindaian file dibatasi 100 file per folder per pemeriksaan; jika folder melebihi batas, hasilnya parsial.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}

function apiAdminGetAuditLogs(session,limit) {
  const admin=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_audit_logs_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Permintaan audit log terlalu sering. Coba lagi sebentar.');
  const n=Math.max(1,Math.min(200,Number(limit)||100));
  const rows=readMpsContentRows_(MPS_AUDIT_LOGS.sheet,MPS_AUDIT_LOGS.headers);
  return {ok:true,logs:rows.slice(-n).reverse()};
}
function apiAdminCreateBackup(session) {
  requireSuperAdmin_(session);
  consumeRateLimit_('mps_backup_global',3,21600,'Backup spreadsheet dibatasi maksimal 3 kali per 6 jam.');
  const id=PropertiesService.getScriptProperties().getProperty('MPS_SPREADSHEET_ID');if(!id)throw new Error('MPS_SPREADSHEET_ID belum dikonfigurasi.');
  const source=DriveApp.getFileById(id);if(String(source.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Database spreadsheet tidak PRIVATE. Amankan file asli sebelum membuat backup.');
  const sourceBook=SpreadsheetApp.openById(id),sourceMembers=sourceBook&&sourceBook.getSheetByName(MPS.sheetName);
  if(!sourceMembers)throw new Error('Sheet Database Member tidak ditemukan pada sumber backup.');
  const sourceColumns=sourceMembers.getLastColumn(),sourceRows=sourceMembers.getLastRow();
  const expectedHeaders=sourceColumns===18?MPS.headers.slice(0,18):(sourceColumns===MPS.headers.length?MPS.headers.slice():null);
  if(!expectedHeaders||sourceRows<1)throw new Error('Skema sumber Database Member harus tepat 18 kolom legacy atau 30 kolom v4.8 dengan header lengkap. Backup dibatalkan.');
  const sourceHeaders=sourceMembers.getRange(1,1,1,sourceColumns).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
  if(expectedHeaders.some(function(header,index){return sourceHeaders[index]!==header;}))throw new Error('Header Database Member sumber tidak cocok. Backup dibatalkan.');
  const sourceSheetMeta=sourceBook.getSheets().map(function(sheet){return {name:sheet.getName(),rows:sheet.getLastRow(),columns:sheet.getLastColumn()};});
  const sourceMemberRange=sourceMembers.getRange(1,1,sourceRows,sourceColumns);
  const sourceMemberFingerprint=sha256_(JSON.stringify({rows:sourceRows,columns:sourceColumns,values:sourceMemberRange.getValues(),formulas:sourceMemberRange.getFormulas()}));
  const stamp=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyyMMdd-HHmmss');
  const copy=source.makeCopy('MPS DATABASE BACKUP '+stamp);
  try{copy.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);if(String(copy.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Backup tidak dapat dipastikan PRIVATE.');}
  catch(permissionErr){let cleanupWarning='';try{copy.setTrashed(true);}catch(cleanupErr){cleanupWarning=' File backup sementara mungkin masih ada; Super Admin wajib memeriksa Drive.';}throw new Error('Backup dibatalkan karena akses file tidak dapat dipastikan PRIVATE: '+safeErrorMessage_(permissionErr)+cleanupWarning);}
  // Verify every tab's identity and used dimensions, then fingerprint all member rows,
  // all 18 legacy columns or all 30 v4.8 columns, before marking the copy successful.
  try{
    if(String(copy.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Akses backup berubah dan tidak lagi PRIVATE.');
    const backupBook=SpreadsheetApp.openById(copy.getId());
    const backupSheets=backupBook.getSheets();
    if(backupSheets.length!==sourceSheetMeta.length)throw new Error('Jumlah sheet pada salinan berbeda dari sumber.');
    sourceSheetMeta.forEach(function(meta){
      const backupSheet=backupBook.getSheetByName(meta.name);
      if(!backupSheet)throw new Error('Sheet '+meta.name+' tidak ditemukan pada salinan.');
      if(backupSheet.getLastRow()!==meta.rows||backupSheet.getLastColumn()!==meta.columns)throw new Error('Dimensi sheet '+meta.name+' berbeda dari sumber.');
    });
    const backupMembers=backupBook.getSheetByName(MPS.sheetName);
    if(!backupMembers)throw new Error('Sheet Database Member tidak ditemukan pada salinan.');
    if(backupMembers.getLastRow()!==sourceRows||backupMembers.getLastColumn()!==sourceColumns)throw new Error('Jumlah baris atau kolom Database Member pada salinan tidak sama dengan sumber.');
    const backupHeaders=backupMembers.getRange(1,1,1,sourceColumns).getDisplayValues()[0].map(function(v){return String(v||'').trim();});
    if(expectedHeaders.some(function(header,index){return backupHeaders[index]!==header;}))throw new Error('Header Database Member pada salinan tidak cocok.');
    const backupRange=backupMembers.getRange(1,1,sourceRows,sourceColumns);
    const backupFingerprint=sha256_(JSON.stringify({rows:backupMembers.getLastRow(),columns:backupMembers.getLastColumn(),values:backupRange.getValues(),formulas:backupRange.getFormulas()}));
    if(backupFingerprint!==sourceMemberFingerprint)throw new Error('Fingerprint isi Database Member pada salinan tidak sama dengan sumber.');
    if(String(copy.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Privasi backup tidak dapat dipastikan setelah verifikasi isi.');
  }catch(verifyErr){
    let cleanupWarning='';
    try{copy.setTrashed(true);}catch(cleanupErr){cleanupWarning=' File backup yang gagal diverifikasi mungkin masih ada di Drive; Super Admin wajib memeriksanya.';}
    throw new Error('Backup tidak ditandai berhasil karena verifikasi isi/privasi gagal: '+safeErrorMessage_(verifyErr)+cleanupWarning);
  }
  const props=PropertiesService.getScriptProperties(),previousId=props.getProperty('MPS_LAST_BACKUP_ID'),previousAt=props.getProperty('MPS_LAST_BACKUP_AT'),backupAt=new Date().toISOString();
  try{props.setProperty('MPS_LAST_BACKUP_ID',copy.getId());props.setProperty('MPS_LAST_BACKUP_AT',backupAt);}
  catch(propertyErr){
    const rollbackErrors=[];
    try{if(previousId)props.setProperty('MPS_LAST_BACKUP_ID',previousId);else props.deleteProperty('MPS_LAST_BACKUP_ID');}catch(e){rollbackErrors.push('MPS_LAST_BACKUP_ID: '+safeErrorMessage_(e));}
    try{if(previousAt)props.setProperty('MPS_LAST_BACKUP_AT',previousAt);else props.deleteProperty('MPS_LAST_BACKUP_AT');}catch(e){rollbackErrors.push('MPS_LAST_BACKUP_AT: '+safeErrorMessage_(e));}
    try{copy.setTrashed(true);}catch(e){rollbackErrors.push('file backup privat: '+safeErrorMessage_(e));}
    if(rollbackErrors.length)throw new Error('Backup dibuat tetapi penyimpanan metadata gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Super Admin perlu memeriksa Drive dan Script Properties.');
    throw new Error('Backup dibatalkan karena metadata Script Properties gagal disimpan; file sementara berhasil dipindahkan ke Trash: '+safeErrorMessage_(propertyErr));
  }
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'DATABASE_BACKUP',copy.getId(),'SUCCESS','Spreadsheet database disalin ke file backup terpisah; nama sheet, dimensi, header, dan fingerprint Database Member telah diverifikasi.');
  return {ok:true,backupId:copy.getId(),name:copy.getName(),url:copy.getUrl(),message:'Backup spreadsheet berhasil dibuat dan integritas Database Member diverifikasi. File asli tidak diubah.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}


/**
 * Creates a private recovery candidate from the last verified database backup.
 * It NEVER changes MPS_SPREADSHEET_ID or overwrites the active database.
 * This restores the spreadsheet only; Drive proof files, Learning assets,
 * Script Properties, Apps Script source, triggers and Telegram webhook require
 * their own recovery procedures.
 */
function apiAdminPrepareDatabaseRestore(session) {
  requireSuperAdmin_(session);
  consumeRateLimit_('mps_restore_candidate_global',1,21600,'Pembuatan kandidat pemulihan dibatasi satu kali per 6 jam.');
  const props=PropertiesService.getScriptProperties();
  const backupId=String(props.getProperty('MPS_LAST_BACKUP_ID')||'').trim();
  const activeId=String(props.getProperty('MPS_SPREADSHEET_ID')||'').trim();
  if(!backupId||!activeId)throw new Error('ID database aktif atau backup terakhir belum tersedia.');
  if(backupId===activeId)throw new Error('Backup ID tidak boleh sama dengan database aktif.');
  const backup=DriveApp.getFileById(backupId);
  if(backup.getMimeType()!=='application/vnd.google-apps.spreadsheet'||!/^MPS DATABASE BACKUP /.test(backup.getName()))throw new Error('File terakhir bukan backup database MPS yang dikenali.');
  if(String(backup.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Backup tidak PRIVATE. Kandidat pemulihan dibatalkan.');
  const backupBook=SpreadsheetApp.openById(backupId),backupMembers=backupBook.getSheetByName(MPS.sheetName);
  if(!backupMembers)throw new Error('Backup tidak memiliki sheet Database Member.');
  const columns=backupMembers.getLastColumn(),rows=backupMembers.getLastRow();
  const expected=columns===18?MPS.headers.slice(0,18):(columns===MPS.headers.length?MPS.headers.slice():null);
  if(!expected||rows<1)throw new Error('Skema backup Database Member harus tepat 18 atau 30 kolom.');
  const headers=backupMembers.getRange(1,1,1,columns).getDisplayValues()[0].map(v=>String(v||'').trim());
  if(expected.some((h,i)=>headers[i]!==h))throw new Error('Header backup tidak cocok; pemulihan dibatalkan.');
  const sheetMeta=backupBook.getSheets().map(sh=>({name:sh.getName(),rows:sh.getLastRow(),columns:sh.getLastColumn()}));
  const range=backupMembers.getRange(1,1,rows,columns);
  const fingerprint=sha256_(JSON.stringify({rows:rows,columns:columns,values:range.getValues(),formulas:range.getFormulas()}));
  const stamp=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyyMMdd-HHmmss');
  const candidate=backup.makeCopy('MPS DATABASE RESTORE CANDIDATE '+stamp);
  try {
    candidate.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
    if(String(candidate.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Kandidat pemulihan tidak dapat dipastikan PRIVATE.');
    const restored=SpreadsheetApp.openById(candidate.getId()),restoredSheets=restored.getSheets();
    if(restoredSheets.length!==sheetMeta.length)throw new Error('Jumlah sheet kandidat berbeda dari backup.');
    sheetMeta.forEach(meta=>{
      const sh=restored.getSheetByName(meta.name);
      if(!sh||sh.getLastRow()!==meta.rows||sh.getLastColumn()!==meta.columns)throw new Error('Dimensi atau identitas sheet '+meta.name+' berbeda dari backup.');
    });
    const restoredMembers=restored.getSheetByName(MPS.sheetName);
    if(!restoredMembers)throw new Error('Database Member tidak ditemukan pada kandidat pemulihan.');
    const restoredHeaders=restoredMembers.getRange(1,1,1,columns).getDisplayValues()[0].map(v=>String(v||'').trim());
    if(expected.some((h,i)=>restoredHeaders[i]!==h))throw new Error('Header kandidat pemulihan tidak cocok.');
    const restoredRange=restoredMembers.getRange(1,1,rows,columns);
    const restoredFingerprint=sha256_(JSON.stringify({rows:restoredMembers.getLastRow(),columns:restoredMembers.getLastColumn(),values:restoredRange.getValues(),formulas:restoredRange.getFormulas()}));
    if(restoredFingerprint!==fingerprint)throw new Error('Fingerprint Database Member kandidat tidak sama dengan backup.');
    if(String(candidate.getSharingAccess())!==String(DriveApp.Access.PRIVATE))throw new Error('Privasi kandidat pemulihan berubah saat verifikasi.');
    if(String(props.getProperty('MPS_SPREADSHEET_ID')||'')!==activeId)throw new Error('Database aktif berubah selama proses. Kandidat tidak diaktifkan.');
  } catch(err) {
    let cleanup='';try{candidate.setTrashed(true);}catch(cleanupErr){cleanup=' File kandidat gagal verifikasi mungkin masih ada di Drive; Super Admin wajib memeriksa.';}
    throw new Error('Kandidat pemulihan tidak lolos verifikasi: '+safeErrorMessage_(err)+cleanup);
  }
  const previousId=props.getProperty('MPS_LAST_RESTORE_CANDIDATE_ID'),previousAt=props.getProperty('MPS_LAST_RESTORE_CANDIDATE_AT');
  try {
    props.setProperty('MPS_LAST_RESTORE_CANDIDATE_ID',candidate.getId());
    props.setProperty('MPS_LAST_RESTORE_CANDIDATE_AT',new Date().toISOString());
  } catch(err) {
    const rollback=[];
    try{if(previousId)props.setProperty('MPS_LAST_RESTORE_CANDIDATE_ID',previousId);else props.deleteProperty('MPS_LAST_RESTORE_CANDIDATE_ID');}catch(e){rollback.push('ID kandidat: '+safeErrorMessage_(e));}
    try{if(previousAt)props.setProperty('MPS_LAST_RESTORE_CANDIDATE_AT',previousAt);else props.deleteProperty('MPS_LAST_RESTORE_CANDIDATE_AT');}catch(e){rollback.push('waktu kandidat: '+safeErrorMessage_(e));}
    try{candidate.setTrashed(true);}catch(e){rollback.push('file kandidat: '+safeErrorMessage_(e));}
    throw new Error('Kandidat dibuat tetapi metadata gagal disimpan. '+(rollback.length?'Rollback perlu rekonsiliasi: '+rollback.join('; '):'File kandidat dipindahkan ke Trash.')+' '+safeErrorMessage_(err));
  }
  const audit=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'DATABASE_RESTORE_CANDIDATE',candidate.getId(),'SUCCESS','Kandidat pemulihan spreadsheet dibuat dari backup terakhir; fingerprint Database Member dan privasi diverifikasi. Database aktif tidak diubah.');
  return {ok:true,candidateId:candidate.getId(),name:candidate.getName(),url:candidate.getUrl(),activeDatabaseChanged:false,message:'Kandidat pemulihan spreadsheet berhasil dibuat dan diverifikasi. Database aktif tetap tidak berubah. Ini bukan pemulihan penuh: file bukti, Learning, Script Properties, source Apps Script, trigger, dan webhook Telegram tidak ikut dipulihkan.',auditWarning:audit?'':'Audit log perlu diperiksa Super Admin.'};
}

function assertSheetHeaders_(sheet,headers,name) {
  if(!sheet)return;
  if(sheet.getLastRow()<1)throw new Error('Header sheet '+name+' belum tersedia. Tidak ada data yang dihapus.');
  const actual=sheet.getRange(1,1,1,headers.length).getDisplayValues()[0];
  if(headers.some(function(h,i){return String(actual[i]||'').trim()!==h;}))throw new Error('Header sheet '+name+' tidak cocok. Tidak ada data yang dihapus.');
}

function clearRowsByColumnsValues_(sheet,columns,matchValues) {
  if(!sheet||sheet.getLastRow()<2||!matchValues||!matchValues.size)return {count:0,snapshots:[]};
  const lastRow=sheet.getLastRow(),lastCol=Math.max(1,sheet.getLastColumn()),range=sheet.getRange(2,1,lastRow-1,lastCol),data=range.getValues(),display=range.getDisplayValues(),formulas=range.getFormulas(),snapshots=[];
  display.forEach(function(row,i){if(columns.some(function(col){return matchValues.has(String(row[col-1]||'').trim());}))snapshots.push({row:i+2,values:data[i],formulas:formulas[i]});});
  try{snapshots.forEach(function(item){sheet.getRange(item.row,1,1,lastCol).clearContent();});}
  catch(err){restoreClearedRows_(sheet,snapshots);throw err;}
  return {count:snapshots.length,snapshots:snapshots};
}

function restoreClearedRows_(sheet,snapshots) {
  if(!sheet||!snapshots)return;
  snapshots.forEach(function(item){try{sheet.getRange(item.row,1,1,item.values.length).setValues([item.values]);(item.formulas||[]).forEach(function(formula,i){if(formula)sheet.getRange(item.row,i+1).setFormula(formula);});}catch(err){console.error('Test cleanup rollback row '+item.row+': '+safeErrorMessage_(err));}});
}



function apiAdminClearTestMemberData(session, confirmation, memberIds) {
  requireSuperAdmin_(session);
  // Fail-closed: destructive cleanup is intentionally disabled until a separately
  // reviewed, explicitly approved maintenance workflow is implemented.
  throw new Error('Pembersihan data uji dinonaktifkan sementara demi keamanan. Tidak ada data yang dihapus.');
}
function apiAdminGetContent(session) {
  const adminInfo=requireSuperAdmin_(session);
  consumeRateLimit_('mps_admin_content_'+sha256_(String(adminInfo.actorId||adminInfo.role)).slice(0,20),20,60,'Permintaan konten admin terlalu sering. Coba lagi sebentar.');
  const isSuperAdmin=adminInfo.role==='SUPER_ADMIN';
  return {
    ok:true,
    news:readMpsContentRows_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders).slice(0,100),
    calendar:readMpsContentRows_(MPS_CONTENT.calendarSheet,MPS_CONTENT.calendarHeaders).slice(0,100),
    announcements:readMpsContentRows_(MPS_ANNOUNCEMENTS.sheet,MPS_ANNOUNCEMENTS.headers).slice(0,100),
    ads:readMpsContentRows_(MPS_CONTENT.adsSheet,MPS_CONTENT.adsHeaders).slice(0,100),
    briefings:readMpsContentRows_(MPS_CONTENT.briefingSheet,MPS_CONTENT.briefingHeaders).slice(0,100),
    newsAnalysis:readMpsContentRows_(MPS_NEWS_ANALYSIS.sheet,MPS_NEWS_ANALYSIS.headers).slice(0,200),
    advertisingRequests:readMpsContentRows_(MPS_AD_REQUESTS.sheet,MPS_AD_REQUESTS.headers).slice(0,200),
    adPackages:readMpsContentRows_(MPS_AD_PACKAGES.sheet,MPS_AD_PACKAGES.headers).slice(0,100),
    approvedAds:readMpsContentRows_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers).slice(0,100),
    websiteSettings:readMpsWebsiteSettings_(),
    learningCatalog:readMpsContentRows_(MPS_LEARNING_CATALOG.sheet,MPS_LEARNING_CATALOG.headers).slice(0,300),
    auditLogs:isSuperAdmin?readMpsContentRows_(MPS_AUDIT_LOGS.sheet,MPS_AUDIT_LOGS.headers).slice(-150).reverse():[],
    vipTickerEvents:readMpsContentRows_(MPS_VIP_TICKER_EVENTS.sheet,MPS_VIP_TICKER_EVENTS.headers).slice(-100).reverse().map(function(r){return {'Event ID':r['Event ID'],'Created At':r['Created At'],'Member ID':r['Member ID'],'Event Text':r['Event Text'],Status:r.Status};}),
    lastBackupId:isSuperAdmin?PropertiesService.getScriptProperties().getProperty('MPS_LAST_BACKUP_ID')||'':'',
    lastBackupAt:isSuperAdmin?PropertiesService.getScriptProperties().getProperty('MPS_LAST_BACKUP_AT')||'':'',
    webAppUrl:ScriptApp.getService().getUrl()||'',
    automation:isSuperAdmin?ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='syncMpsNewsScheduled_';}):false,
    lastSync:PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC') || '',
    lastSyncStatus:PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC_STATUS') || ''
  };
}

function apiAdminSyncNews(session) {
  requireSuperAdmin_(session);
  const result = syncMpsNews_();
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
  return result;
}

/** v4.9 (read-only): alasan menu News kosong. Tidak mengubah data atau aturan akses VIP. */
function apiGetNewsDiagnostic(session) {
  const member = requireMember_(session);
  consumeRateLimit_('mps_news_diag_'+sha256_(member.memberId).slice(0,24),10,60,'Terlalu sering. Tunggu satu menit lalu coba lagi.');
  const out = {ok:true,vip:false,vipReason:'',sheetReady:false,sheetError:'',newsTotal:0,publishedVip:0,publishedOther:0,lastSync:'',lastSyncStatus:''};
  try { requireVipMember_(session); out.vip = true; } catch (vipErr) { out.vipReason = safeErrorMessage_(vipErr); }
  try {
    const sh = getMpsContentSheet_(MPS_CONTENT.newsSheet, MPS_CONTENT.newsHeaders);
    out.sheetReady = !!sh;
    if (sh) readMpsContentRows_(MPS_CONTENT.newsSheet, MPS_CONTENT.newsHeaders).forEach(function(r) {
      out.newsTotal++;
      if (r.Status === 'Published') { if (String(r.Access || '').trim().toUpperCase() === 'VIP') out.publishedVip++; else out.publishedOther++; }
    });
  } catch (sheetErr) { out.sheetError = safeErrorMessage_(sheetErr); }
  const props = PropertiesService.getScriptProperties();
  out.lastSync = props.getProperty('MPS_CONTENT_LAST_SYNC') || '';
  out.lastSyncStatus = props.getProperty('MPS_CONTENT_LAST_SYNC_STATUS') || '';
  return out;
}

function apiAdminSetupContentAutomation(session) {
  requireSuperAdmin_(session);const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{const exists=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncMpsNewsScheduled_');if(!exists)ScriptApp.newTrigger('syncMpsNewsScheduled_').timeBased().everyMinutes(15).create();return {ok:true,message:exists?'Sinkronisasi otomatis 15 menit sudah aktif.':'Sinkronisasi otomatis berita dijadwalkan setiap 15 menit.'};}
  finally{lock.releaseLock();}
}

function syncMpsNewsScheduled_() { syncMpsNews_(); }

/** Official feeds publish as official-source items; GDELT items stay in admin review. */
function syncMpsNews_() {
  const cache=CacheService.getScriptCache(),key='mps_news_sync_lease';
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{if(cache.get(key))return {ok:false,error:'Sinkronisasi berita lain sedang berjalan. Coba lagi setelah proses selesai.'};cache.put(key,'1',600);}finally{lock.releaseLock();}
  try{return syncMpsNewsCore_();}
  finally{const done=LockService.getScriptLock();done.waitLock(10000);try{cache.remove(key);}finally{done.releaseLock();}}
}

function syncMpsNewsCore_() {
  const sh = getMpsContentSheet_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders);
  const existing = {};
  if (sh.getLastRow() > 1) sh.getRange(2,1,sh.getLastRow()-1,1).getDisplayValues().forEach(function(r){existing[String(r[0])]=true;});
  const sources = [
    {name:'BLS',url:'https://www.bls.gov/feed/bls_latest.rss',category:'Ekonomi AS'},
    {name:'Federal Reserve',url:'https://www.federalreserve.gov/feeds/press_monetary.xml',category:'Bank Sentral'},
    {name:'BEA',url:'https://apps.bea.gov/rss/rss.xml',category:'Ekonomi AS'},
    {name:'EIA',url:'https://www.eia.gov/rss/press_rss.xml',category:'Energi'}
  ];
  let imported = 0, reviewed = 0, failed = [];
  sources.forEach(function(src) {
    try {
      const response = UrlFetchApp.fetch(src.url,{muteHttpExceptions:true,followRedirects:true,headers:{'User-Agent':'MPS-Market-Center/4.8.2'}});
      if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) throw new Error('HTTP '+response.getResponseCode());
      const doc = XmlService.parse(response.getContentText());
      const root = doc.getRootElement();
      const channel = root.getName().toLowerCase()==='rss' ? root.getChild('channel') : root;
      let items = channel ? channel.getChildren('item') : [];
      if (!items.length && channel) items = channel.getChildren().filter(function(x){return x.getName().toLowerCase()==='entry';});
      items.slice(0,25).forEach(function(item) {
        const title = cleanNewsText_(xmlChildText_(item,'title'),220);
        const link = xmlChildText_(item,'link') || (item.getChild('link') && item.getChild('link').getAttribute('href') ? item.getChild('link').getAttribute('href').getValue() : '');
        if (!title || !validHttpsUrl_(link)) return;
        const id = 'N-'+sha256_(link).slice(0,18).toUpperCase(); if(existing[id]) return;
        const published = parseFeedDate_(xmlChildText_(item,'pubDate') || xmlChildText_(item,'published') || xmlChildText_(item,'updated')) || new Date();
        const summary = cleanNewsText_(xmlChildText_(item,'description') || xmlChildText_(item,'summary') || '',420);
        const category = classifyMpsNews_(title,src.category);
        sh.appendRow([id,published,sheetText_(src.name),sheetText_(category),sheetText_(title),sheetText_(summary),sheetText_(link),'Published','Official Source','PUBLIC',false,new Date(),new Date()]);
        existing[id]=true; imported++;
      });
    } catch(err) { failed.push(src.name+': '+safeErrorMessage_(err)); }
  });
  // GDELT is a discovery source, not a verification authority. Its items remain unpublished until admin review.
  try {
    const q = '(war OR conflict OR sanctions OR Iran OR Iraq OR Israel OR Ukraine OR oil OR geopolitical)';
    const url = 'https://api.gdeltproject.org/api/v2/doc/doc?query='+encodeURIComponent(q)+'&mode=ArtList&format=json&maxrecords=20&sort=HybridRel';
    const response = UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true,headers:{'User-Agent':'MPS-Market-Center/4.8.2'}});
    if (response.getResponseCode() >= 200 && response.getResponseCode() < 300) {
      const data = JSON.parse(response.getContentText());
      (data.articles || []).forEach(function(a) {
        const title = cleanNewsText_(a.title,220), link = String(a.url || '');
        if (!title || !validHttpsUrl_(link)) return;
        const id = 'N-'+sha256_(link).slice(0,18).toUpperCase(); if(existing[id]) return;
        const published = parseGdeltDate_(a.seendate) || new Date();
        const domain = clean_(a.domain || getHostFromUrl_(link),80);
        const category = classifyMpsNews_(title,'Geopolitik');
        sh.appendRow([id,published,sheetText_('GDELT · '+domain),sheetText_(category),sheetText_(title),sheetText_('Liputan terdeteksi dari agregator berita global. Verifikasi isi dan sumber asli sebelum dipublikasikan.'),sheetText_(link),'Review','Belum Diverifikasi','PUBLIC',false,new Date(),new Date()]);
        existing[id]=true; reviewed++;
      });
    } else failed.push('GDELT: HTTP '+response.getResponseCode());
  } catch(err) { failed.push('GDELT: '+safeErrorMessage_(err)); }
  // Keep sheet bounded; remove oldest rows only from this dedicated news sheet.
  if (sh.getLastRow() > 501) sh.deleteRows(2,sh.getLastRow()-501);
  const now = new Date();
  PropertiesService.getScriptProperties().setProperties({
    MPS_CONTENT_LAST_SYNC: Utilities.formatDate(now,'Asia/Jakarta','dd MMM yyyy HH:mm:ss')+' WIB',
    MPS_CONTENT_LAST_SYNC_STATUS: failed.length ? ('Sebagian sumber gagal: '+failed.join(' | ')) : 'Semua sumber yang dikonfigurasi berhasil diperiksa.'
  });
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
  invalidateMpsPublicNewsCache_();
  return {ok:true,officialImported:imported,globalNewsForReview:reviewed,failed:failed,lastSync:PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC')};
}



function apiAdminSaveNewsAnalysis(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const id=clean_(payload.newsId,60);if(!id)throw new Error('ID berita wajib diisi.');
  const newsSheet=getMpsContentSheet_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders);
  if(!newsSheet||!findMpsContentRow_(newsSheet,id))throw new Error('Berita sumber tidak ditemukan.');
  const impact=cleanNewsText_(payload.impactSummary,700),usd=String(payload.usdImpact||'Mixed'),bias=String(payload.xauusdBias||'Two-way');
  const bull=cleanNewsText_(payload.bullishScenario,700),bear=cleanNewsText_(payload.bearishScenario,700),neutral=cleanNewsText_(payload.neutralScenario,700);
  const risk=cleanNewsText_(payload.volatilityRisk,700),context=cleanNewsText_(payload.analystContext,1000);
  const status=String(payload.status||'Draft');
  if(!['Stronger','Weaker','Mixed','Neutral'].includes(usd)||!['Bullish','Bearish','Neutral','Two-way'].includes(bias)||!['Draft','Published'].includes(status))throw new Error('Pilihan analisis tidak valid.');
  if(status==='Published'&&(!impact||!bull||!bear||!neutral||!risk))throw new Error('Analisis publikasi wajib memuat dampak, skenario bullish/bearish/netral, dan risiko volatilitas.');
  const sh=getMpsContentSheet_(MPS_NEWS_ANALYSIS.sheet,MPS_NEWS_ANALYSIS.headers);
  const row=[id,sheetText_(impact),usd,bias,sheetText_(bull),sheetText_(bear),sheetText_(neutral),sheetText_(risk),sheetText_(context),status,new Date()];upsertMpsContentRow_(sh,id,row);
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'NEWS_ANALYSIS_SAVED',id,'SUCCESS','Analisis berita disimpan dengan status '+status+'.');
  return {ok:true,message:status==='Published'?'Analisis MPS siap dipakai untuk publikasi berita.':'Draft analisis disimpan.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
}

/** Super Admin: menetapkan audiens berita; endpoint publik hanya mengirim PUBLIC. */
function apiAdminSetNewsAccess(session, newsId, access) {
  requireSuperAdmin_(session);
  const id=clean_(newsId,60);
  const audience=String(access||'').trim().toUpperCase();
  if(!id||!['PUBLIC','MEMBER','VIP'].includes(audience)) throw new Error('Akses berita harus PUBLIC, MEMBER, atau VIP.');
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh=getMpsContentSheet_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders);
    const row=sh?findMpsContentRow_(sh,id):0;
    if(!row) throw new Error('Berita tidak ditemukan.');
    const before=sh.getRange(row,1,1,MPS_CONTENT.newsHeaders.length).getValues()[0];
    const next=before.slice();
    next[9]=audience;
    next[12]=new Date();
    try {
      sh.getRange(row,1,1,next.length).setValues([next]);
    } catch(writeErr) {
      try { sh.getRange(row,1,1,before.length).setValues([before]); }
      catch(rollbackErr) { throw new Error('Perubahan akses berita gagal dan rollback tidak lengkap. Periksa baris berita sebelum mencoba ulang.'); }
      throw new Error('Perubahan akses berita gagal; data sebelumnya berhasil dipulihkan: '+safeErrorMessage_(writeErr));
    }
    removeMpsCacheBestEffort_('mps_public_center_v481','news access update');
    invalidateMpsPublicNewsCache_();
    const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'NEWS_ACCESS_CHANGED',id,'SUCCESS','Akses berita diubah menjadi '+audience+'.');
    return {ok:true,access:audience,message:'Akses berita disimpan: '+audience+'.',auditWarning:auditWritten?'':'Audit log perlu diperiksa oleh Super Admin.'};
  } finally {
    lock.releaseLock();
  }
}


function apiSubmitAdvertisingRequest(payload) {
  payload=payload||{};
  if(payload.website)return {ok:true,ignored:true};
  consumePersistentBucketRateLimit_('ad_request_global',30,3600,'Terlalu banyak pengajuan iklan. Coba lagi nanti.');
  const brand=clean_(payload.brand,100),contact=clean_(payload.contactName,80),email=clean_(payload.email,120).toLowerCase();
  const handle=clean_(payload.contactHandle,80),proposal=cleanNewsText_(payload.proposal,1500);
  const material=String(payload.materialUrl||'').trim(),target=String(payload.targetUrl||'').trim();
  if(!brand||!contact||!/^\S+@\S+\.\S+$/.test(email)||!handle||!proposal)throw new Error('Lengkapi brand, kontak, email, dan proposal.');
  if(material&&!validHttpsUrl_(material))throw new Error('URL materi harus menggunakan HTTPS.');
  if(target&&!validHttpsUrl_(target))throw new Error('URL tujuan harus menggunakan HTTPS.');
  consumeRateLimit_('mps_ad_request_'+sha256_(email).slice(0,24),3,86400,'Email ini sudah mengirim beberapa proposal dalam 24 jam terakhir. Hubungi admin MPS.');
  const packageId=clean_(payload.packageId,60);
  if(packageId){const packages=readMpsContentRows_(MPS_AD_PACKAGES.sheet,MPS_AD_PACKAGES.headers);if(!packages.some(function(x){return String(x['Package ID'])===packageId&&x.Status==='Active';}))throw new Error('Paket iklan tidak tersedia. Pilih paket yang masih aktif.');}
  const sh=getMpsContentSheet_(MPS_AD_REQUESTS.sheet,MPS_AD_REQUESTS.headers);
  const id='AR-'+Utilities.getUuid().replace(/-/g,'').slice(0,16).toUpperCase(),now=new Date();
  sh.appendRow([id,now,sheetText_(brand),sheetText_(contact),sheetText_(email),sheetText_(handle),sheetText_(proposal),sheetText_(material),sheetText_(target),sheetText_(clean_(payload.placement||'Belum ditentukan',40)),sheetText_(clean_(payload.duration,60)),sheetText_(cleanNewsText_(payload.offer,1000)),'Pending','','Belum Diverifikasi',now,packageId]);
  recordMpsAudit_('PUBLIC','ADVERTISER','AD_REQUEST_SUBMITTED',id,'SUCCESS','Proposal kerja sama iklan diterima untuk review admin.');
  return {ok:true,requestId:id,message:'Proposal diterima dan menunggu peninjauan admin MPS.'};
}

function apiAdminSaveAdPackage(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const name=clean_(payload.name,100),description=cleanNewsText_(payload.description,500),price=Number(payload.price),days=Number(payload.durationDays),placement=clean_(payload.placement||'Public Home',50),status=String(payload.status||'Draft');
  if(!name||!Number.isSafeInteger(price)||price<0||!Number.isInteger(days)||days<1||days>365||!['Active','Draft','Hidden'].includes(status))throw new Error('Nama, harga, durasi, atau status paket tidak valid.');
  if(!['Public Home','Member Area','VIP Community'].includes(placement))throw new Error('Placement paket iklan tidak valid.');
  const sh=getMpsContentSheet_(MPS_AD_PACKAGES.sheet,MPS_AD_PACKAGES.headers),id=clean_(payload.packageId,60)||('PKG-'+Utilities.getUuid().replace(/-/g,'').slice(0,12).toUpperCase());
  upsertMpsContentRow_(sh,id,[id,sheetText_(name),sheetText_(description),price,days,sheetText_(placement),status,new Date()]);
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');recordMpsAudit_(adminRole_(session),adminActorRef_(session),'AD_PACKAGE_SAVED',id,'SUCCESS','Paket iklan diperbarui.');return {ok:true,packageId:id,message:'Paket iklan disimpan.'};
}

function apiAdminGetAdvertisingRequests(session) {
  requireSuperAdmin_(session);
  return {ok:true,requests:readMpsContentRows_(MPS_AD_REQUESTS.sheet,MPS_AD_REQUESTS.headers).slice(0,200),ads:readMpsContentRows_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers).slice(0,100)};
}

function apiAdminReviewAdvertisingRequest(session,requestId,decision,note,paymentStatus) {
  requireSuperAdmin_(session);
  const id=clean_(requestId,60),choice=String(decision||'').toLowerCase(),payment=String(paymentStatus||'Belum Diverifikasi');
  if(!['review','approve','reject'].includes(choice))throw new Error('Keputusan proposal tidak valid.');
  if(!['Belum Diverifikasi','Menunggu Pembayaran','Paid','Gagal'].includes(payment))throw new Error('Status pembayaran tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=getMpsContentSheet_(MPS_AD_REQUESTS.sheet,MPS_AD_REQUESTS.headers),row=sh?findMpsContentRow_(sh,id):0;
    if(!row)throw new Error('Proposal iklan tidak ditemukan.');
    const status=choice==='review'?'Under Review':choice==='approve'?'Approved':'Rejected';
    sh.getRange(row,13,1,4).setValues([[status,sheetText_(clean_(note,500)),payment,new Date()]]);
    const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'AD_REQUEST_REVIEWED',id,'SUCCESS','Status '+status+'; pembayaran '+payment+'.');
    return {ok:true,message:'Status proposal dan pembayaran diperbarui. Iklan belum tayang sampai materi disiapkan dan pembayaran berstatus Paid.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
  }finally{lock.releaseLock();}
}

function apiAdminPublishAdvertisingRequest(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const requestId=clean_(payload.requestId,60),title=clean_(payload.title,140),description=cleanNewsText_(payload.description,500);
  const image=String(payload.imageUrl||'').trim(),target=String(payload.targetUrl||'').trim();
  if(!requestId||!title||!validHttpsUrl_(target)||(image&&!validHttpsUrl_(image)))throw new Error('Request ID, judul, URL tujuan, dan URL gambar yang valid wajib diisi.');
  const start=parseOptionalDate_(payload.startAt),end=parseOptionalDate_(payload.endAt);if(start&&end&&end.getTime()<start.getTime())throw new Error('Akhir tayang tidak boleh lebih awal dari mulai tayang.');
  const placement=clean_(payload.placement||'Public Home',40);if(!['Public Home','Website publik','Member Area','VIP Community'].includes(placement))throw new Error('Placement iklan tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const req=getMpsContentSheet_(MPS_AD_REQUESTS.sheet,MPS_AD_REQUESTS.headers),rr=req?findMpsContentRow_(req,requestId):0;
    if(!rr)throw new Error('Proposal iklan tidak ditemukan.');
    const request=req.getRange(rr,1,1,MPS_AD_REQUESTS.headers.length).getValues()[0];
    if(String(request[12])!=='Approved'||String(request[14])!=='Paid')throw new Error('Iklan hanya dapat diterbitkan setelah disetujui admin dan pembayaran dikonfirmasi Paid.');
    const ads=getMpsContentSheet_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers);
    const existing=readMpsContentRows_(MPS_APPROVED_ADS.sheet,MPS_APPROVED_ADS.headers).some(function(a){return String(a['Request ID'])===requestId;});
    if(existing)throw new Error('Proposal ini sudah memiliki iklan terbit.');
    const adId='AD-'+Utilities.getUuid().replace(/-/g,'').slice(0,16).toUpperCase(),now=new Date(),requestBefore=request.slice(),previousAdLast=ads.getLastRow();
    try{
      ads.appendRow([adId,requestId,now,sheetText_(String(request[2]||'')),sheetText_(title),sheetText_(description),sheetText_(image),sheetText_(target),placement,start,end,'Approved','Paid',0,now]);
      req.getRange(rr,13).setValue('Published');req.getRange(rr,16).setValue(now);
    }catch(writeErr){
      const rollbackErrors=[];
      try{req.getRange(rr,1,1,requestBefore.length).setValues([requestBefore]);}catch(e){rollbackErrors.push('status proposal: '+safeErrorMessage_(e));}
      try{
        const lastAdRow=ads.getLastRow();
        if(lastAdRow>previousAdLast){
          const lastAdId=String(ads.getRange(lastAdRow,1).getDisplayValue()||'');
          if(lastAdId===adId)ads.deleteRow(lastAdRow);
          else rollbackErrors.push('baris iklan terakhir berubah; tidak dihapus otomatis untuk menghindari penghapusan data lain');
        }
      }catch(e){rollbackErrors.push('baris iklan sementara: '+safeErrorMessage_(e));}
      if(rollbackErrors.length)throw new Error('Publikasi iklan gagal dan rollback tidak lengkap ('+rollbackErrors.join('; ')+'). Periksa proposal dan Approved Ads sebelum mencoba ulang.');
      throw new Error('Publikasi iklan gagal; perubahan proposal dan iklan sementara berhasil dibatalkan: '+safeErrorMessage_(writeErr));
    }
    removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
    const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'AD_PUBLISHED',adId,'SUCCESS','Iklan dipublikasikan setelah status Approved dan Paid.');
    return {ok:true,adId:adId,message:'Iklan diterbitkan setelah persetujuan dan pembayaran terverifikasi.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
  }finally{lock.releaseLock();}
}

function isMpsOfficialNewsUrl_(url) {
  const value=String(url||'').trim().toLowerCase();if(!/^https:\/\//.test(value))return false;
  const host=value.replace(/^https:\/\//,'').split(/[/?#]/)[0].replace(/^www\./,'');
  const domains=['bls.gov','federalreserve.gov','bea.gov','eia.gov','home.treasury.gov','cftc.gov','sec.gov','imf.org','worldbank.org','opec.org','un.org','nato.int','europa.eu','gov.uk'];
  return domains.some(function(d){return host===d||host.endsWith('.'+d);});
}

function apiAdminSaveNewsReview(session, id, decision, category, summary) {
  requireSuperAdmin_(session);
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
  const sh = getMpsContentSheet_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders);
  const row = findMpsContentRow_(sh,id);
  if (!row) throw new Error('Berita tidak ditemukan.');
  const choice = String(decision||'').toLowerCase();
  if (choice !== 'publish' && choice !== 'hide') throw new Error('Keputusan berita tidak valid.');
  if(choice==='publish'){
    const analysisSheet=getMpsContentSheet_(MPS_NEWS_ANALYSIS.sheet,MPS_NEWS_ANALYSIS.headers);
    const analysisRow=analysisSheet?findMpsContentRow_(analysisSheet,id):0;
    if(!analysisRow||String(analysisSheet.getRange(analysisRow,10).getDisplayValue()||'')!=='Published') throw new Error('Lengkapi dan publikasikan analisis dampak USD/XAUUSD sebelum berita diterbitkan.');
  }
  const before=sh.getRange(row,1,1,MPS_CONTENT.newsHeaders.length).getValues()[0];
  const verification=String(before[8]||''),sourceUrl=String(before[6]||'');
  if(choice==='publish'&&!validHttpsUrl_(sourceUrl))throw new Error('Berita tidak dapat dipublikasikan tanpa sumber HTTPS yang dapat diperiksa.');
  if(choice==='publish'&&verification==='Official Source'&&!isMpsOfficialNewsUrl_(sourceUrl))throw new Error('Label Official Source hanya boleh digunakan untuk domain lembaga resmi yang terdaftar. Gunakan Reviewed by MPS Admin untuk media lain yang sudah diperiksa.');
  const next=before.slice();
  if(choice==='publish'&&verification!=='Official Source')next[8]='Reviewed by MPS Admin';
  next[3]=sheetText_(clean_(category||before[3],60));
  if(summary!=null)next[5]=sheetText_(cleanNewsText_(summary,420));
  next[7]=choice==='publish'?'Published':'Hidden';
  next[12]=new Date();
  try{sh.getRange(row,1,1,MPS_CONTENT.newsHeaders.length).setValues([next]);}
  catch(writeErr){
    try{sh.getRange(row,1,1,before.length).setValues([before]);}
    catch(rollbackErr){throw new Error('Review berita gagal dan rollback tidak lengkap: '+safeErrorMessage_(rollbackErr)+'. Periksa baris berita sebelum mencoba ulang.');}
    throw new Error('Review berita gagal; snapshot berita berhasil dipulihkan: '+safeErrorMessage_(writeErr));
  }
  removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');
  invalidateMpsPublicNewsCache_();
  const auditWritten=recordMpsAudit_(adminRole_(session),adminActorRef_(session),'NEWS_REVIEW_'+choice.toUpperCase(),id,'SUCCESS','Status berita diubah oleh admin.');
  return {ok:true,message:choice==='publish'?'Berita dipublikasikan.':'Berita disembunyikan.',auditWarning:auditWritten?'':'Penulisan atau pemeliharaan audit log tidak dapat dikonfirmasi; Super Admin perlu memeriksa MPS Audit Logs.'};
  }finally{lock.releaseLock();}
}

function apiAdminSaveAnnouncement(session,payload) {
  requireSuperAdmin_(session);payload=payload||{};
  const title=clean_(payload.title,140),body=cleanNewsText_(payload.body,1800),audience=String(payload.audience||'PUBLIC').toUpperCase();
  const display=String(payload.displayType||'Popup'),frequency=String(payload.frequency||'Once Per Session');
  const theme=String(payload.colorTheme||'Gold'),animation=String(payload.animation||'Fade');
  const image=String(payload.imageUrl||'').trim(),buttonUrl=String(payload.buttonUrl||'').trim();
  if(!title||!body||!['PUBLIC','VIP','BOTH'].includes(audience))throw new Error('Judul, isi, atau target pengumuman tidak valid.');
  if(!['Popup','Banner','Both'].includes(display)||!['Once Per Session','Once Per Day','Always'].includes(frequency)||!['Gold','Red','Blue','Green','Purple'].includes(theme)||!['Fade','Slide','Pulse'].includes(animation))throw new Error('Pengaturan tampilan pengumuman tidak valid.');
  if(image&&!validHttpsUrl_(image))throw new Error('URL gambar harus menggunakan HTTPS.');
  if(buttonUrl&&!validHttpsUrl_(buttonUrl))throw new Error('URL tombol harus menggunakan HTTPS.');
  const startAt=parseOptionalDate_(payload.startAt),endAt=parseOptionalDate_(payload.endAt),priority=payload.priority==null||payload.priority===''?0:Number(payload.priority);
  if(!Number.isFinite(priority)||priority<0||priority>9)throw new Error('Prioritas pengumuman harus bernilai 0 sampai 9.');
  if(startAt&&endAt&&endAt.getTime()<startAt.getTime())throw new Error('Akhir tayang tidak boleh lebih awal dari mulai tayang.');
  const status=String(payload.status||'Draft');if(!['Draft','Published','Hidden'].includes(status))throw new Error('Status pengumuman tidak valid.');
  const sh=getMpsContentSheet_(MPS_ANNOUNCEMENTS.sheet,MPS_ANNOUNCEMENTS.headers),id=clean_(payload.id,60)||('A-'+Utilities.getUuid().slice(0,12).toUpperCase());
  const existing=findMpsContentRow_(sh,id),created=existing?sh.getRange(existing,2).getValue():new Date();
  const row=[id,created,sheetText_(title),sheetText_(clean_(payload.category||'Pengumuman',50)),sheetText_(body),audience,Math.round(priority),startAt,endAt,status,display,sheetText_(image),sheetText_(clean_(payload.buttonText||'',50)),sheetText_(buttonUrl),frequency,theme,animation,new Date()];
  upsertMpsContentRow_(sh,id,row);removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');recordMpsAudit_(adminRole_(session),adminActorRef_(session),'ANNOUNCEMENT_SAVED',id,'SUCCESS','Pengumuman '+audience+' diperbarui.');
  return {ok:true,id:id,message:'Pengumuman berhasil disimpan.'};
}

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
    sh.getRange(row, cfg[2]).setValue(status);removeMpsCacheBestEffort_('mps_public_center_v481','public center content update');if(type==='news')invalidateMpsPublicNewsCache_();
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

function findMpsJournalRowsByValue_(sheet,column,value) {
  const last=sheet.getLastRow();if(last<2)return [];
  return sheet.getRange(2,column,last-1,1).createTextFinder(String(value)).matchEntireCell(true).matchCase(true).findAll().map(function(cell){return cell.getRow();});
}

function apiGetTradingJournal(session) {
  const member=requireVipPortal_(session,'Trading Journal');
  consumeRateLimit_('mps_journal_get_'+sha256_(member.memberId).slice(0,24),30,60,'Jurnal dimuat terlalu sering. Tunggu satu menit lalu coba lagi.');
  const sh=getMpsTradingJournalSheet_(),width=MPS_TRADING_JOURNAL.headers.length;
  const rows=findMpsJournalRowsByValue_(sh,2,member.memberId).map(function(row){return sh.getRange(row,1,1,width).getValues()[0];})
    .filter(function(r){return String(r[1]||'')===member.memberId&&String(r[17]||'')==='Aktif';});
  rows.sort(function(a,b){const ta=a[3] instanceof Date?a[3].getTime():0,tb=b[3] instanceof Date?b[3].getTime():0;return tb-ta;});
  const shown=rows.slice(0,MPS_TRADING_JOURNAL.maxList);let audit=false;try{audit=recordMpsAudit_('VIP',member.memberId,'JOURNAL_READ','TRADING_JOURNAL','SUCCESS','Jumlah catatan yang dibaca: '+rows.length+'. Isi jurnal tidak dicatat.');}catch(e){audit=false;}
  return {ok:true,entries:shown.map(journalEntryFromRow_),total:rows.length,truncated:rows.length>shown.length,auditWarning:audit?'':'Audit baca jurnal tidak dapat dikonfirmasi.'};
}
function apiSaveTradingJournal(session,data) {
  const member=requireVipPortal_(session,'Trading Journal');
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
  const risk=Number(riskRaw),reason=cleanJournalText_(data.setupReason,2000);
  if(!reason)throw new Error('Alasan dan konfirmasi setup wajib diisi.');
  const emotion=clean_(data.emotion,80);if(!emotion)throw new Error('Kondisi emosi wajib dipilih.');
  const result=clean_(data.result,20);if(!MPS_TRADING_JOURNAL.results.includes(result))throw new Error('Hasil transaksi tidak valid.');
  const lesson=cleanJournalText_(data.lesson,3000);
  if(journalId&&!/^JRN-[A-F0-9]{20}$/.test(journalId))throw new Error('ID jurnal tidak valid.');
  if(!journalId&&!/^[A-F0-9]{32}$/.test(clientRequestId))throw new Error('Kunci permintaan jurnal tidak valid. Muat ulang halaman lalu coba lagi.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);let out=null;
  try{
    const sh=getMpsTradingJournalSheet_(),width=MPS_TRADING_JOURNAL.headers.length,now=new Date();
    if(journalId){
      const matches=findMpsJournalRowsByValue_(sh,1,journalId);
      if(matches.length!==1)throw new Error('Catatan jurnal tidak ditemukan atau ID jurnal duplikat.');
      const row=matches[0],old=sh.getRange(row,1,1,width).getValues()[0];
      if(String(old[1])!==member.memberId||String(old[17])!=='Aktif')throw new Error('Catatan jurnal tidak ditemukan.');
      const updated=[journalId,member.memberId,old[2],old[3],now,tradeDate,sheetText_(instrument),direction,sessionName,entry,stop,target,risk,sheetText_(reason),sheetText_(emotion),result,sheetText_(lesson),'Aktif'];
      try{sh.getRange(row,1,1,width).setValues([updated]);SpreadsheetApp.flush();}
      catch(writeErr){try{sh.getRange(row,1,1,width).setValues([old]);SpreadsheetApp.flush();}catch(rollbackErr){throw new Error('Perubahan jurnal gagal dan rollback tidak lengkap. Hentikan percobaan ulang dan minta Admin merekonsiliasi catatan jurnal.');}throw writeErr;}
      out={ok:true,journalId:journalId,message:'Perubahan jurnal tersimpan.',action:'UPDATED'};
    }else{
      const requestRows=findMpsJournalRowsByValue_(sh,3,clientRequestId);
      if(requestRows.length){
        if(requestRows.length!==1)throw new Error('Kunci permintaan jurnal duplikat. Hubungi Admin MPS.');
        const replay=sh.getRange(requestRows[0],1,1,width).getValues()[0];
        if(String(replay[1])!==member.memberId)throw new Error('Kunci permintaan jurnal sudah digunakan.');
        out={ok:true,journalId:String(replay[0]),replayed:true,message:'Jurnal sudah tersimpan.',action:'REPLAY'};
      }else{
        const memberRows=findMpsJournalRowsByValue_(sh,2,member.memberId).map(function(row){return sh.getRange(row,18).getDisplayValue();});
        const active=memberRows.filter(function(status){return String(status)==='Aktif';}).length;
        if(active>=MPS_TRADING_JOURNAL.maxActivePerMember)throw new Error('Batas catatan jurnal aktif tercapai. Hapus catatan lama terlebih dahulu.');
        const newId='JRN-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase();
        try{sh.appendRow([newId,member.memberId,clientRequestId,now,now,tradeDate,sheetText_(instrument),direction,sessionName,entry,stop,target,risk,sheetText_(reason),sheetText_(emotion),result,sheetText_(lesson),'Aktif']);SpreadsheetApp.flush();}
        catch(writeErr){try{const created=findMpsJournalRowsByValue_(sh,1,newId);if(created.length===1)sh.deleteRow(created[0]);SpreadsheetApp.flush();}catch(rollbackErr){throw new Error('Penyimpanan jurnal gagal dan rollback tidak lengkap. Hentikan percobaan ulang dan periksa sheet MPS Trading Journal.');}throw writeErr;}
        out={ok:true,journalId:newId,message:'Jurnal tersimpan.',action:'CREATED'};
      }
    }
  }finally{try{lock.releaseLock();}catch(ignored){}}
  if(out&&out.action!=='REPLAY'){
    let audit=false;try{audit=recordMpsAudit_('VIP',member.memberId,'JOURNAL_'+out.action,out.journalId,'SUCCESS','Perubahan metadata jurnal disimpan; isi transaksi tidak dicatat.');}catch(e){audit=false;}
    if(!audit)out.auditWarning='Audit perubahan jurnal tidak dapat dikonfirmasi.';
  }
  if(out)delete out.action;
  return out;
}
function apiDeleteTradingJournal(session,journalId) {
  const member=requireVipPortal_(session,'Trading Journal');
  consumeRateLimit_('mps_journal_delete_'+sha256_(member.memberId).slice(0,24),20,60,'Penghapusan jurnal terlalu sering. Tunggu satu menit lalu coba lagi.');
  const id=clean_(journalId,40).toUpperCase();
  if(!/^JRN-[A-F0-9]{20}$/.test(id))throw new Error('ID jurnal tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);let deleted=false;
  try{
    const sh=getMpsTradingJournalSheet_(),matches=findMpsJournalRowsByValue_(sh,1,id);
    if(matches.length!==1)throw new Error('Catatan jurnal tidak ditemukan atau ID jurnal duplikat.');
    const row=matches[0],values=sh.getRange(row,1,1,MPS_TRADING_JOURNAL.headers.length).getValues()[0];
    if(String(values[1])!==member.memberId||String(values[17])!=='Aktif')throw new Error('Catatan jurnal tidak ditemukan.');
    try{sh.getRange(row,5).setValue(new Date());sh.getRange(row,18).setValue('Dihapus');SpreadsheetApp.flush();deleted=true;}
    catch(writeErr){try{sh.getRange(row,1,1,values.length).setValues([values]);SpreadsheetApp.flush();}catch(rollbackErr){throw new Error('Penghapusan jurnal gagal dan rollback tidak lengkap. Minta Admin memeriksa sheet sebelum mencoba lagi.');}throw writeErr;}
  }finally{try{lock.releaseLock();}catch(ignored){}}
  let audit=false;try{audit=recordMpsAudit_('VIP',member.memberId,'JOURNAL_DELETED',id,'SUCCESS','Catatan dihapus secara soft-delete; isi transaksi tidak dicatat.');}catch(e){audit=false;}
  return {ok:deleted,message:'Jurnal dihapus dari daftar Anda.',auditWarning:audit?'':'Audit penghapusan jurnal tidak dapat dikonfirmasi.'};
}

/** Konten disiplin jurnal; hanya dikirim setelah sesi VIP tervalidasi. */
function apiGetJournalReminders(session) {
  const member=requireVipPortal_(session,'Kata-Kata Menampar MPS');
  consumeRateLimit_('mps_journal_reminders_'+sha256_(member.memberId).slice(0,24),12,60,'Pengingat jurnal dimuat terlalu sering. Tunggu sebentar.');
  const items=[["MARKET TIDAK PEDULI KAMU SEDANG BUTUH UANG.","Market tidak tahu kamu punya cicilan, keluarga, target, atau baru saja rugi. Ia tidak punya kewajiban mengembalikan uangmu.","Jangan paksa market membayar kebutuhan hidupmu. Trading tanpa rencana bukan jalan keluar."],["UANG YANG KAMU PERTARUHKAN ADALAH HASIL KERJA NYATA.","Bagi pedagang kecil, buruh, petugas kebersihan, pengemudi, dan pemulung, uang dikumpulkan lewat waktu dan tenaga.","Sebelum klik, bayangkan berapa jam atau hari orang harus bekerja untuk mendapatkan nominal itu."],["KAMU BOLEH KEHILANGAN PELUANG. JANGAN KEHILANGAN KENDALI.","Tidak semua candle harus dikejar. Tidak semua pergerakan adalah kesempatan yang layak diambil.","Peluang berikutnya masih ada. Modal yang habis tidak otomatis kembali."],["STOP LOSS ADALAH BATAS PERLINDUNGAN, BUKAN MUSUH.","Menggeser batas rugi hanya karena tidak rela salah dapat mengubah kerugian terukur menjadi kerusakan besar.","Jika batas rugi tersentuh, hormati rencanamu. Jangan bernegosiasi dengan ego."],["JANGAN BALAS KERUGIAN DENGAN LOT LEBIH BESAR.","Dorongan untuk segera mengembalikan uang sering menyamar sebagai keyakinan atau strategi baru.","Itu alarm emosi. Berhenti, menjauh dari layar, dan jangan tambah risiko."],["BOSAN BUKAN ALASAN UNTUK MEMBUKA POSISI.","Trading bukan hiburan dan kamu tidak dibayar untuk menekan tombol setiap hari.","Tidak ada setup yang jelas? Tidak perlu masuk. Tidak trading juga keputusan."],["JANGAN REMEHKAN NOMINAL KECIL.","Rp50.000, Rp100.000, atau Rp500.000 bisa berarti kebutuhan makan, ongkos, dan hasil kerja seseorang.","Apakah analisismu benar-benar layak mempertaruhkan uang itu?"],["MARGIN CALL BUKAN KEJUTAN TANPA SEBAB.","Ukuran posisi berlebihan, batas rugi yang diabaikan, dan keputusan emosional dapat memperbesar risiko akun.","Pahami risikonya sebelum masuk. Jangan menunggu akun memberi pelajaran dengan cara paling mahal."],["UANG KEBUTUHAN HIDUP BUKAN MODAL SPEKULASI.","Uang makan, sewa, sekolah, cicilan, dan dana darurat punya tujuan yang tidak boleh dikorbankan untuk trading.","Pisahkan kebutuhan hidup dari modal berisiko. Jika tidak bisa, jangan trading."],["KALAU RENCANA BATAL, BATALKAN POSISI.","Jangan mengubah aturan di tengah jalan hanya karena kamu tidak mau mengakui analisis yang salah.","Menjaga modal dan keluar sesuai rencana lebih penting daripada membuktikan ego."],["BERHENTI MENYALAHKAN MARKET ATAS KEBODOHANMU SENDIRI.","Market tidak pernah memaksamu menekan tombol BUY atau SELL. Tidak ada yang menyuruhmu masuk tanpa analisis, melawan tren, atau mengabaikan batas kerugian.","Kalau kamu masuk sembarangan lalu rugi, jangan sok menjadi korban. Akui kesalahanmu. Yang harus diperbaiki bukan market-nya, tetapi cara berpikirmu."],["KALAU MASIH SERAKAH, JANGAN MIMPI JADI TRADER PROFESIONAL.","Profit sedikit tidak puas. Profit banyak ingin lebih banyak. Begitu harga berbalik, malah berharap keajaiban.","Sampai kapan mau diperbudak keserakahan sendiri? Kalau tidak bisa mengendalikan nafsu, jangan heran kalau saldo akunmu terus menjadi korban."],["JANGAN JADI BADUT DI DEPAN CHART SENDIRI.","Sudah punya trading plan, tetapi dilanggar. Sudah punya stop loss, tetapi digeser. Sudah tahu risikonya, tetapi tetap nekat. Lalu setelah rugi, mengeluh dan berjanji tidak mengulanginya.","Omong kosong kalau besok masih melakukan hal yang sama. Buktikan dengan tindakan, bukan janji murahan."],["AKUNMU BUKAN TEMPAT MELAMPIASKAN EMOSI DAN KEGAGALAN HIDUP.","Dimarahi atasan, bertengkar dengan keluarga, sedang banyak utang, atau habis kehilangan uang? Jangan bawa semua kekacauan itu ke dalam trading.","Market bukan psikolog pribadimu. Jangan gunakan akun trading untuk melampiaskan amarah atau mengejar harga diri yang terluka. Kalau kepala sedang kacau, tutup chart. Jangan bertingkah seperti orang yang kehilangan akal."],["KALAU TIDAK BISA BERHENTI, BERARTI KAMU BUKAN SEDANG TRADING—KAMU SEDANG DIPERBUDAK MARKET.","Satu posisi rugi, buka posisi lagi. Rugi lagi, tambah lot. Kena margin call, deposit lagi. Begitu terus seperti lingkaran setan.","Jangan bangga menyebut dirimu pejuang. Kalau tidak mampu berhenti, mengevaluasi, dan menjaga modal, kamu hanya sedang menghancurkan dirimu sendiri. Trader hebat tahu kapan masuk, keluar, dan diam."],["JANGAN SOK JAGO KALAU SETIAP KALI LOSS KAMU KAYAK ORANG KESURUPAN!","Baru kena satu SL, langsung ngamuk. Buka posisi tanpa otak, tambah lot seenaknya, lalu menyalahkan broker, market, bahkan bandar.","Tai kucing dengan trading plan kalau cuma jadi pajangan di kepala! Kalau aturan sendiri saja tidak sanggup kamu patuhi, jangan sok bicara soal profesionalisme."],["BERHENTI JADI BUDAK NAFSU, BANGSAT!","Melihat candle bergerak sedikit langsung gatal ingin entry. Melihat orang lain profit langsung panas. Melihat harga naik, takut ketinggalan. Melihat harga turun, panik setengah mati.","Kamu itu trader atau cuma manusia yang dikendalikan tombol BUY dan SELL? Kalau setiap gerakan harga bisa mengendalikan emosimu, jangan heran akunmu jadi tempat pembuangan uang."],["JANGAN PUNYA MULUT SEBESAR GUNUNG, TAPI DISIPLIN SEBESAR TAI CICAK!","Di grup paling lantang bicara analisis. Di depan teman paling hebat membahas strategi. Tapi begitu masuk market, aturan sendiri diinjak-injak.","Omonganmu boleh setinggi langit, tetapi hasil akhirnya tetap ditentukan tindakanmu. Berhenti bacot soal strategi kalau menjalankannya saja kamu tidak becus!"],["MARKET BUKAN TEMPAT BUAT MEMBAYAR KEBODOHANMU BERULANG KALI!","Sudah pernah margin call, masih mengulang kesalahan yang sama. Sudah kehilangan uang, masih masuk dengan lot lebih besar. Sudah tahu akibatnya, tetapi tetap nekat.","Berapa kali harus dihajar market sampai kamu sadar? Kalau kesalahan yang sama terus diulang, jangan sebut itu nasib buruk. Itu kebiasaan buruk yang kamu pelihara sendiri!"],["KALAU TIDAK BISA MENGENDALIKAN JARI, JAUHKAN TANGANMU DARI MOUSE, ANJING!","Tidak ada kewajiban entry setiap hari. Tidak ada yang akan memberimu medali karena membuka 20 posisi dalam sehari.","Berhenti mencari alasan untuk berjudi dengan dalih analisis. Tutup chart kalau tidak punya kendali. Lebih baik kehilangan satu peluang daripada kehilangan seluruh modal hanya karena egomu tidak tahu kapan harus berhenti."]];
  let audit=false;try{audit=recordMpsAudit_('VIP',member.memberId,'JOURNAL_REMINDERS_READ','TRADING_JOURNAL','SUCCESS','20 pengingat disiplin dikirim; isi tidak dicatat pada audit.');}catch(e){audit=false;}
  return {ok:true,items:items.map(function(x,i){return {number:i+1,title:x[0],body:x[1],closing:x[2]};}),auditWarning:audit?'':'Audit pembacaan pengingat tidak dapat dikonfirmasi.'};
}

function apiAdminGetTradingJournalPreview(session) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_journal_preview_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Permintaan preview Jurnal admin terlalu sering.');
  const ss=openDatabase_(),sh=ss.getSheetByName(MPS_TRADING_JOURNAL.sheet);
  let schemaReady=false;
  if(sh){try{assertSheetHeaders_(sh,MPS_TRADING_JOURNAL.headers,MPS_TRADING_JOURNAL.sheet);schemaReady=true;}catch(e){}}
  return {ok:true,preview:true,fields:MPS_TRADING_JOURNAL.headers.slice(5,17),schemaReady:schemaReady,privacy:'Admin preview tidak mengembalikan catatan pribadi member.'};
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

function apiAdminGetTradingSignalsPreview(session,filters) {
  const admin=requireAdmin_(session);
  consumeRateLimit_('mps_admin_signal_preview_'+sha256_(String(admin.actorId||admin.role)).slice(0,20),20,60,'Permintaan preview Trading Signals admin terlalu sering.');
  const sheets=getTradingSignalsSheets_(),last=sheets.signals.getLastRow(),rows=last>1?sheets.signals.getRange(2,1,last-1,MPS_TRADING_SIGNALS.headers.signals.length).getValues():[];
  const f=filters||{},botFilter=String(f.botId||'').toUpperCase(),instrumentFilter=String(f.instrument||'').toUpperCase(),statusFilter=String(f.status||'').toUpperCase(),tfFilter=String(f.timeframe||'').toUpperCase();
  const bots=sheets.bots.getLastRow()>1?sheets.bots.getRange(2,1,sheets.bots.getLastRow()-1,2).getDisplayValues():[],botNames={};
  bots.forEach(function(b){botNames[String(b[0])]=String(b[1]||b[0]);});
  const signals=rows.map(function(r){return {signalId:String(r[0]),botId:String(r[1]),botName:botNames[String(r[1])]||String(r[1]),instrument:String(r[2]),side:String(r[3]),timeframe:String(r[4]),entry:Number(r[5]),stopLoss:Number(r[6]),takeProfit1:Number(r[7]),takeProfit2:Number(r[8]),status:String(r[9]),signalTime:String(r[10]),updatedAt:formatDateForClient_(r[11])};})
    .filter(function(x){return (!botFilter||x.botId===botFilter)&&(!instrumentFilter||x.instrument===instrumentFilter)&&(!statusFilter||x.status===statusFilter)&&(!tfFilter||x.timeframe===tfFilter);})
    .sort(function(a,b){return String(b.signalTime).localeCompare(String(a.signalTime));});
  const stats={total:signals.length,active:signals.filter(function(x){return x.status==='ACTIVE'||x.status==='TP1_HIT';}).length,tp2:signals.filter(function(x){return x.status==='TP2_HIT';}).length,sl:signals.filter(function(x){return x.status==='SL_HIT';}).length,timeout:signals.filter(function(x){return x.status==='TIMEOUT';}).length};
  return {ok:true,signals:signals.slice(0,200),stats:stats,generatedAt:new Date().toISOString(),preview:true};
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
      const memberId='';
      plans.getRange(planRow,8).setValue('Menunggu Validasi Pembayaran');
      plans.getRange(planRow,12).setValue(now);
      apps.getRange(appRow,8).setValue('Pembayaran Dikirim');
      apps.getRange(appRow,11).setValue(String(appBefore[10]||'')==='Terverifikasi'?'Terverifikasi':'Menunggu Verifikasi Telegram');
      apps.getRange(appRow,15).setValue(now);
      try{recordMpsAudit_('PUBLIC','APPLICATION','REGULAR_PAYMENT_SUBMITTED',ref,'SUCCESS','Bukti QRIS Rp100.000 tersimpan privat; terpisah dari deposit Exness.');}catch(auditErr){console.warn('Regular QRIS audit write deferred: '+safeErrorMessage_(auditErr));}
      committedResult={ok:true,applicationRef:ref,paymentRef:paymentRef,memberId:'',status:'Bukti QRIS tersimpan. Pembayaran menunggu pemeriksaan Admin. ID Member diterbitkan setelah persetujuan Admin.',telegramUrl:telegramLink?telegramLink.url:'',telegramExpiresAt:telegramLink?telegramLink.expiresAt:''};
      adminTelegramMessage='💳 PEMBAYARAN REGULAR MPS\nApplication Ref: '+ref+'\nPayment Ref: '+paymentRef+'\nMember ID: belum diterbitkan; menunggu persetujuan Admin\nNama: '+String(appBefore[2]||'')+'\nTelegram: '+String(appBefore[3]||'')+'\nNominal: Rp100.000\nStatus: Menunggu Validasi Admin';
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
  seconds: 600,                 // lama tampil preview (hanya tampilan di klien)
  hourlyGlobalCap: 200,         // total percobaan klaim per jam (semua pengunjung)
  perDeviceHourly: 6,           // percobaan per perangkat per jam
  perRefHourly: 6,              // percobaan per Application Ref per jam
  blockedApplicantStatus: ['Ditolak', 'Disetujui', 'Aktif', 'Berhasil', 'Menunggu Aktivasi', 'Menunggu Undangan'],
  allowedApplicantStatus: ['Menunggu Deposit', 'Menunggu Pembayaran', 'Deposit Dikirim', 'Pembayaran Dikirim', 'Menunggu Validasi Admin', 'Deposit Ditolak', 'Pembayaran Ditolak'],
  submittedApplicantStatus: ['Deposit Dikirim', 'Pembayaran Dikirim', 'Menunggu Validasi Admin'],
  requireTelegramUsername: false,  // Telegram User ID hasil verifikasi bot adalah identitas utama
  applicantNeedsSubmission: false  // true = calon member wajib sudah kirim deposit/bukti QRIS (identitas Telegram terverifikasi, paling kuat)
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

/**
 * Endpoint publik. Preview calon member TEPAT 1 kali.
 * Kunci satu-kali disimpan di MPS Request Ledger yang sudah ada (tanpa tab baru, tanpa migrasi, tanpa hapus data):
 *   PV-APP-<hash Application Ref>, PV-TG-<hash username Telegram>, PV-TGID-<hash Telegram User ID terverifikasi>,
 *   PV-DEV-<hash perangkat>. Salah satu kunci yang sudah ada = ditolak. Identitas utama adalah pendaftaran
 *   (Application Ref + username Telegram); perangkat hanya lapisan tambahan, bukan satu-satunya.
 * Pemeriksaan dan penulisan terjadi di dalam ScriptLock yang sama, sehingga request paralel tidak menggandakan jatah.
 * Respons hanya ringkasan aman: tanpa ID Member, PIN, status VIP, PDF, Pulse, Signals, analisis, Calculator, atau jurnal.
 */
function apiClaimPreview(payload) {
  const deny = function (message) { return { ok: false, error: message }; };
  payload = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const ref = clean_(payload.applicationRef, 40).toUpperCase();
  if (!/^MPS-APP-[A-F0-9]{20}$/.test(ref)) return deny('Isi Application Ref dari pendaftaran Anda untuk membuka preview. Preview hanya bisa dibuka 1 kali.');
  const typedUser = previewNormUser_(payload.telegram);
  const deviceRaw = String(payload.deviceId || '').trim();
  const device = /^[A-Za-z0-9_-]{16,64}$/.test(deviceRaw) ? deviceRaw : '';
  const generic = 'Preview tidak tersedia untuk data ini. Pastikan Application Ref dan Username Telegram sesuai pendaftaran, dan akun belum disetujui.';
  const hash = function (kind, value) { return sha256_('mps-preview-v1|' + kind + '|' + String(value)).slice(0, 40); };

  // Pembatas cepat berbasis cache (upaya terbaik). Penentu satu-kali tetap ledger di bawah.
  consumeRateLimit_('mps_preview_global', MPS_PREVIEW.hourlyGlobalCap, 3600, 'Permintaan preview sedang ramai. Coba lagi beberapa menit.');
  consumeRateLimit_('mps_preview_ref_' + hash('ratelimit-ref', ref).slice(0, 24), MPS_PREVIEW.perRefHourly, 3600, 'Terlalu banyak percobaan preview. Coba lagi nanti.');
  if (device) consumeRateLimit_('mps_preview_dev_' + hash('ratelimit-dev', device).slice(0, 24), MPS_PREVIEW.perDeviceHourly, 3600, 'Terlalu banyak percobaan preview dari perangkat ini. Coba lagi nanti.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let plan = 'APPLICANT', claimedKeys = 0;
  try {
    const apps = getMpsApplicationsSheet_(), appRow = findMpsApplicationRow_(apps, ref);
    if (!appRow) return deny(generic);
    const app = apps.getRange(appRow, 1, 1, MPS_APPLICATIONS.headers.length).getValues()[0];
    const status = String(app[7] || '').trim(), storedUser = previewNormUser_(app[3]);
    if (String(app[8] || '').trim()) return deny(generic);                       // sudah punya ID Member (sementara/aktif)
    if (MPS_PREVIEW.blockedApplicantStatus.indexOf(status) >= 0) return deny(generic);
    if (MPS_PREVIEW.allowedApplicantStatus.indexOf(status) < 0) return deny(generic);   // fail-closed untuk status tak dikenal
    if (MPS_PREVIEW.applicantNeedsSubmission && MPS_PREVIEW.submittedApplicantStatus.indexOf(status) < 0) return deny('Preview dibuka setelah Anda mengirim konfirmasi deposit atau pembayaran.');
    const verifiedTelegramUserId=String(app[11]||'').trim();
    if(String(app[10]||'')!=='Terverifikasi'||!/^\d{3,20}$/.test(verifiedTelegramUserId))
      return deny('Selesaikan verifikasi Telegram melalui bot MPS terlebih dahulu sebelum membuka Preview.');
    if (storedUser && typedUser && typedUser !== storedUser) return deny(generic);
    if (storedUser && findMemberRow_(getMemberSheet_(), '@' + storedUser)) return deny(generic);   // sudah tercatat sebagai member
    try {
      const plans = getMpsMembershipPlansSheet_(), planRow = findMpsPlanRow_(plans, ref);
      const p = planRow ? String(plans.getRange(planRow, 2).getDisplayValue() || '').toUpperCase() : '';
      if (p === 'REGULAR' || p === 'ACTIVE_IB') plan = p;
    } catch (planErr) { /* label saja; tidak memengaruhi keamanan */ }

    const tgUserId = verifiedTelegramUserId;
    const keys = ['PV-APP-' + hash('app', ref)];
    if (storedUser) keys.push('PV-TG-' + hash('tg', storedUser));
    keys.push('PV-TGID-' + hash('tgid', tgUserId));
    if (device) keys.push('PV-DEV-' + hash('dev', device));

    const ledger = getMpsRequestLedgerSheet_(), last = ledger.getLastRow();
    const existing = {};
    if (last >= 2) ledger.getRange(2, 1, last - 1, 1).getDisplayValues().forEach(function (r) { existing[String(r[0] || '')] = true; });
    for (let i = 0; i < keys.length; i++) {
      if (existing[keys[i]]) return deny('Preview 1× untuk pendaftaran atau perangkat ini sudah digunakan. Lanjutkan pendaftaran untuk akses penuh.');
    }
    // Tulis kunci SEBELUM data apa pun dikembalikan; verifikasi hasil tulis (fail-closed).
    const now = new Date(), fingerprint = sha256_('preview-claim|' + ref);
    const rows = keys.map(function (k) { return [k, fingerprint, 'COMPLETED', now, now, 'PREVIEW_CLAIM', ref, '', 'Preview 1x digunakan']; });
    const start = ledger.getLastRow() + 1;
    ledger.getRange(start, 1, rows.length, MPS_REQUEST_LEDGER.headers.length).setValues(rows);
    SpreadsheetApp.flush();
    const written = ledger.getRange(start, 1, rows.length, 1).getDisplayValues();
    for (let j = 0; j < rows.length; j++) {
      if (String(written[j][0] || '') !== rows[j][0]) throw new Error('Jatah preview tidak dapat dipastikan tercatat. Tidak ada data dikirim. Hubungi admin MPS.');
    }
    claimedKeys = rows.length;
  } finally { try { lock.releaseLock(); } catch (e) {} }

  let pack;
  try { pack = buildMpsPreviewPack_(plan); }
  catch (buildErr) { pack = { ok: true, tier: plan, menus: [] }; }
  pack.ok = true; pack.oneTime = true; pack.seconds = MPS_PREVIEW.seconds;
  try { recordMpsAudit_('PUBLIC', 'APPLICATION', 'PREVIEW_CLAIMED', ref, 'SUCCESS', 'Preview 1x digunakan (' + claimedKeys + ' kunci). Tidak ada ID Member, PIN, atau akses VIP yang diberikan.'); } catch (auditErr) {}
  return pack;
}


function previewCut_(value, max) { const s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1) + '…' : s; }

function buildMpsPreviewPack_(tier) {
  const menus = [];
  // Dashboard: hanya agregat yang memang sudah publik.
  let dash = { samples: [], stats: [] };
  try {
    const d = buildMpsDashboard_();
    dash.stats = [{ label: 'Member terverifikasi', value: String(d.totalSuccessful || 0) }, { label: 'Negara', value: String((d.countries || []).length) }];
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
 * Endpoint publik tanpa login hanya mengirim berita Published dengan Access=PUBLIC.
 * Access kosong tetap dianggap PUBLIC untuk kompatibilitas data lama; MEMBER/VIP tidak dikirim.
 * Endpoint member memisahkan PUBLIC/MEMBER, sedangkan konten VIP memerlukan verifikasi VIP.
 * TIDAK memuat: VIP Briefings, pengumuman VIP, iklan VIP, kalender ekonomi, data member.
 * ====================================================================== */
const MPS_PUBLIC_NEWS = Object.freeze({ maxItems: 12, cacheTtl: 120, summaryMaxChars: 280, cacheKey: 'mps_public_news_v483_public_access_filter' });
function invalidateMpsPublicNewsCache_() { removeMpsCacheBestEffort_(MPS_PUBLIC_NEWS.cacheKey,'public news teaser update'); }

function publicNewsUrl_(value) { const u = String(value || '').trim(); return /^https:\/\//i.test(u) && u.length <= 500 ? u : ''; }

function apiGetPublicNews() {
  consumeRateLimit_('mps_public_news_global',1200,60,'Terlalu banyak permintaan berita. Coba lagi sebentar.');
  const cache=CacheService.getScriptCache(),cached=safeParseJson_(cache.get(MPS_PUBLIC_NEWS.cacheKey)||'',null);
  if(cached&&cached.ok===true&&Array.isArray(cached.news))return cached;
  const news=readMpsContentRows_(MPS_CONTENT.newsSheet,MPS_CONTENT.newsHeaders,300)
    .filter(function(r){return r.Status==='Published'&&String(r.Access||'PUBLIC').trim().toUpperCase()==='PUBLIC';})
    .sort(function(a,b){return (Number(!!b.Pinned)-Number(!!a.Pinned))||(dateMs_(b['Published At'])-dateMs_(a['Published At']));})
    .slice(0,MPS_PUBLIC_NEWS.maxItems)
    .map(function(r){
      return {
        ID:clean_(r.ID,80),
        PublishedAt:String(r['Published At']||''),
        Source:clean_(r.Source,100),
        Category:clean_(r.Category,80),
        Title:cleanNewsText_(r.Title,160),
        Summary:cleanNewsText_(r.Summary,MPS_PUBLIC_NEWS.summaryMaxChars),
        SourceURL:publicNewsUrl_(r['Source URL']),
        Verification:clean_(r.Verification,80),
        Pinned:!!r.Pinned
      };
    });
  const out={ok:true,news:news,updatedAt:PropertiesService.getScriptProperties().getProperty('MPS_CONTENT_LAST_SYNC')||''};
  try{cache.put(MPS_PUBLIC_NEWS.cacheKey,JSON.stringify(out),MPS_PUBLIC_NEWS.cacheTtl);}catch(e){}
  return out;
}
function mpsSelfTestPremiumGates() {
  requireMpsOwnerCaller_();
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
