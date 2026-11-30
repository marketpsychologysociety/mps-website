import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const source=readFileSync(fileURLToPath(new URL('../../candidates/Code.gs',import.meta.url)),'utf8');
new vm.Script(source,{filename:'candidate/Code.gs'});
const start=source.indexOf('function isSafePublicIdentity_(value) {');
const end=source.indexOf('\nfunction createMpsVipTransitionStatusWriter_(',start+1);
assert.ok(start>=0&&end>start,'public identity guard boundaries must exist');
const guardSource=source.slice(start,end);
const context={};
vm.createContext(context);vm.runInContext(guardSource,context,{timeout:1000});
const settingsStart=source.indexOf('function apiAdminSaveWebsiteSettings(session,payload) {');
const settingsEnd=source.indexOf('\nfunction ',settingsStart+1);
assert.ok(settingsStart>=0&&settingsEnd>settingsStart,'ticker settings API boundaries must exist');
context.requireSuperAdmin_=()=>true;
context.clean_=(value,max)=>String(value??'').trim().slice(0,max);
context.getMpsContentSheet_=()=>{throw new Error('INVALID_LABEL_MUST_BE_REJECTED_BEFORE_STORAGE_ACCESS');};
vm.runInContext(source.slice(settingsStart,settingsEnd),context,{timeout:1000});
const readSettingsStart=source.indexOf('function readMpsWebsiteSettings_() {');
const readSettingsEnd=source.indexOf('\nfunction ',readSettingsStart+1);
assert.ok(readSettingsStart>=0&&readSettingsEnd>readSettingsStart,'ticker settings read API boundaries must exist');
context.MPS_SITE_SETTINGS={sheet:'MPS Website Settings',headers:['Key','Value','Updated At']};
context.getMpsContentSheet_=()=>({getLastRow:()=>2});
context.readMpsContentRows_=()=>[];
let tickerLockDepth=0;
context.LockService={getScriptLock:()=>({waitLock:()=>{assert.equal(tickerLockDepth,0);tickerLockDepth++;},releaseLock:()=>{tickerLockDepth--;}})};
context.findMpsContentRow_=()=>0;
context.sheetText_=v=>String(v??'');
context.CacheService={getScriptCache:()=>({remove:()=>{}})};
const cacheHelperStart=source.indexOf('function removeMpsCacheBestEffort_(');
const cacheHelperEnd=source.indexOf('\nfunction ',cacheHelperStart+1);
assert.ok(cacheHelperStart>=0&&cacheHelperEnd>cacheHelperStart,'cache helper boundaries must exist');
vm.runInContext(source.slice(cacheHelperStart,cacheHelperEnd),context,{timeout:1000});
context.recordMpsAudit_=()=>true;
context.adminRole_=()=> 'SUPER_ADMIN';
context.adminActorRef_=()=> 'SUPER_ADMIN';
vm.runInContext(source.slice(readSettingsStart,readSettingsEnd),context,{timeout:1000});



test('public VIP ticker identity is a validated real member name; internal Member ID is not projected',()=>{
  const start=source.indexOf('function apiGetPublicCenter() {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'public Center endpoint boundaries must exist');
  const body=source.slice(start,end);
  assert.ok(body.includes("MemberName:r['Member Name']"));
  assert.ok(body.includes("r['Member ID']"));
  assert.ok(!body.includes('MemberId:'));
  assert.ok(!body.includes('PublicAlias'));
  assert.ok(body.includes("isSafePublicIdentity_(r['Member Name'])"));
});
test('ordinary real member names are allowed while empty, oversized, and identifier-like values are denied',()=>{
  for(const value of ['Budi Santoso','John Doe','Trader MPS']) assert.equal(context.isSafePublicIdentity_(value),true,value);
  for(const value of ['', '   ', 'A'.repeat(101), 'MPS-ABCDEF1234', 'MPS-APP-0123456789ABCDEF', '@trader_mps', 'Telegram username: trader_mps', 'Telegram ID: 12345678', 'MT5 Login: 12345678', 'LOGIN 12345678']) {
    assert.equal(context.isSafePublicIdentity_(value),false,String(value));
  }
});
test('contact details, payment amounts, and links are denied from public ticker fields',()=>{
  for(const value of ['member@example.com','+62 812-3456-7890','081234567890','RP 1.500.000','IDR 250000','https://example.com/proof','www.example.com']) {
    assert.equal(context.isSafePublicIdentity_(value),false,value);
  }
});
test('public activity projection exposes safe member name and event text, never internal Member ID',()=>{
  assert.ok(source.includes("const publicActivity = activity.map(function(r){return {MemberName:r['Member Name'],PublicText:r['Event Text']};});"));
  assert.ok(source.includes("isSafePublicIdentity_(r['Member Name'])"));
  const publicStart=source.indexOf('function apiGetPublicCenter() {');
  const publicEnd=source.indexOf(String.fromCharCode(10)+'function ',publicStart+1);
  const publicBody=source.slice(publicStart,publicEnd);
  assert.ok(!publicBody.includes('MemberId:'));
  assert.ok(!/MemberId:r\\['Member Name'\\]/.test(source));
});
test('public website ticker renders validated real names and never renders Member IDs',()=>{
  const renderer=readFileSync(fileURLToPath(new URL('../../js/public-center.js',import.meta.url)),'utf8');
  assert.ok(renderer.includes('item.MemberName'));
  assert.ok(renderer.includes('item.PublicText'));
  assert.ok(renderer.includes('memberName +'));
  assert.ok(renderer.includes('TELEGRAM'));
  assert.ok(renderer.includes('MPS-(?:APP-)?'));
  assert.ok(renderer.includes('https?:\\/\\/'));
  assert.doesNotMatch(renderer,/item\.MemberId|Member ID |MaskedMemberId|PublicAlias/);
});

test('public website ticker actually suppresses unsafe identities at render time',()=>{
  const renderer=readFileSync(fileURLToPath(new URL('../../js/public-center.js',import.meta.url)),'utf8');
  const start=renderer.indexOf('const renderTicker = data => {');
  const end=renderer.indexOf('\n  const renderAnnouncements',start+1);
  assert.ok(start>=0&&end>start,'renderTicker function boundaries must exist');
  const track={children:[],style:{},replaceChildren(){this.children=[];},appendChild(node){this.children.push(node);}};
  const label={textContent:''};
  const ticker={hidden:false,classList:{remove(){}},querySelector(selector){return selector==='.ticker-track'?track:label;},setAttribute(){}};
  const isolated={
    safeText:value=>String(value??'').slice(0,500),
    document:{querySelector:()=>ticker,createElement:tag=>({tag,textContent:'',className:''})}
  };
  vm.createContext(isolated);
  vm.runInContext(renderer.slice(start,end)+'\nglobalThis.testRenderTicker=renderTicker;',isolated,{timeout:1000});
  isolated.testRenderTicker({
    tickerSettings:{enabled:true,speed:34},
    announcements:[],
    activity:[
      {MemberName:'Budi Santoso',PublicText:'bergabung'},
      {MemberName:'John Doe',PublicText:'bergabung'},
      {MemberName:'@trader_mps',PublicText:'bergabung'},
      {MemberName:'Telegram username: trader_mps',PublicText:'bergabung'},
      {MemberName:'Telegram ID: 12345678',PublicText:'bergabung'},
      {MemberName:'MPS-APP-0123456789ABCDEF',PublicText:'bergabung'},
      {MemberName:'+62 812-3456-7890',PublicText:'bergabung'},
      {MemberName:'person@example.com',PublicText:'bergabung'},
      {MemberName:'https://example.com/proof',PublicText:'bergabung'}
    ]
  });
  const rendered=track.children.filter(node=>node.tag==='span').map(node=>node.textContent);
  assert.ok(rendered.length>0);
  assert.ok(rendered.every(value=>value.startsWith('Budi Santoso')||value.startsWith('John Doe')));
  for(const forbidden of ['@trader_mps','Telegram username','Telegram ID','MPS-APP-','+62 812','person@example.com','https://example.com']) {
    assert.ok(!rendered.join(' ').includes(forbidden),forbidden);
  }
});

test('public Center rejects stale ID-only cache payloads after the real-name ticker change',()=>{
  const start=source.indexOf('function apiGetPublicCenter() {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start);
  const body=source.slice(start,end);
  assert.ok(body.includes("cache.get('mps_public_center_v481')"));
  assert.ok(body.includes('cachedPayload.activity.every'));
  assert.ok(body.includes("item.MemberName"));
  assert.ok(body.includes("isSafePublicIdentity_(item.MemberName)"));
  assert.ok(body.indexOf('cachedTickerSafe')<body.indexOf('if(cachedTickerSafe)return cachedPayload'));
});

test('Admin ticker API remains restricted to approved event fields and omits stored member names',()=>{
  const start=source.indexOf('function apiAdminGetContent(session) {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'admin content endpoint boundaries must exist');
  const body=source.slice(start,end);
  assert.ok(body.includes("'Member ID':r['Member ID']"));
  assert.ok(body.includes("'Event Text':r['Event Text']"));
  assert.ok(!body.includes("'Member Name':r['Member Name']"));
  assert.ok(body.includes("Status:r.Status"));
});

test('publicCenter GET bridge returns a text-only strict data envelope without executing remote JavaScript',()=>{
  const start=source.indexOf('function doGet(e) {');
  const end=source.indexOf(String.fromCharCode(10)+'function doPost(e)',start+1);
  assert.ok(start>=0&&end>start,'doGet boundaries must exist');
  const gateStart=source.indexOf('function isMpsPublicCenterEnabled_()');
  const gateEnd=source.indexOf(String.fromCharCode(10)+'function ',gateStart+1);
  assert.ok(gateStart>=0&&gateEnd>gateStart,'backend Public Center gate boundaries must exist');
  const payload={ok:true,activity:[{MemberName:'Budi Santoso',PublicText:'telah bergabung ke MPS VIP Community'}],announcements:[]};
  const isolated={
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>key==='MPS_PUBLIC_CENTER_ENABLED'?'true':null})},
    apiGetPublicCenter:()=>payload,
    ContentService:{
      MimeType:{TEXT:'text/plain'},
      createTextOutput:body=>({body,mime:'',setMimeType(value){this.mime=value;return this;}})
    }
  };
  vm.createContext(isolated);
  vm.runInContext(source.slice(gateStart,gateEnd)+'\n'+source.slice(start,end),isolated,{timeout:1000});
  const response=isolated.doGet({parameter:{publicCenter:'1'}});
  assert.equal(response.mime,'text/plain');
  assert.equal(response.body,'window.MPS_PUBLIC_CENTER_DATA='+JSON.stringify(payload)+';');
  const parsed=JSON.parse(response.body.slice('window.MPS_PUBLIC_CENTER_DATA='.length,-1));
  assert.equal(parsed.activity[0].MemberName,'Budi Santoso');
  assert.ok(!Object.hasOwn(parsed.activity[0],'MemberId'));
  assert.ok(!response.body.includes('MPS-ABCDEF12'));
  assert.ok(!response.body.includes('eval('));
  assert.ok(!response.body.includes('<script'));
  assert.ok(!response.body.toLowerCase().includes('javascript:'));
});

test('public Center does not project Market Pulse or premium calendar/news payloads',()=>{
  const start=source.indexOf('function apiGetPublicCenter() {');
  const end=source.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'public Center endpoint boundaries must exist');
  const body=source.slice(start,end);
  assert.ok(body.includes('const news = []'),'public news payload must remain empty');
  assert.ok(body.includes('const calendar = [];'),'public calendar payload must remain empty');
  assert.doesNotMatch(body,/getMarketPulseData_|MarketPulseData|pulseData|marketPulse:/i);
});
test('direct Market Pulse endpoint requires a verified VIP session before reading data',()=>{
  const start=source.indexOf('function apiGetMarketPulse(session) {');
  const end=source.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'Market Pulse endpoint boundaries must exist');
  const body=source.slice(start,end);
  assert.match(body,/^function apiGetMarketPulse\(session\) \{\s*const member\s*=\s*requireVipPortal_\(session,'Market Pulse'\);\s*\/\/ Dataset historis berukuran hingga 1 MB; batasi pembacaan Drive per member\.\s*consumeRateLimit_\('mps_market_pulse_'.*?return getMarketPulseData_\(\);/s);
});

test('Market Pulse refuses a publicly shared parent folder before enumerating the data file',()=>{
  const start=source.indexOf('function getMarketPulseData_() {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'Market Pulse data helper boundaries must exist');
  const calls={folder:0,files:0};
  const isolated={
    MPS:{maxPulseDataBytes:1024*1024},
    DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>{calls.folder++;return{
      getSharingAccess:()=> 'ANYONE',
      getFilesByName:()=>{calls.files++;return{hasNext:()=>false};}
    };}},
    getLearningFolderId_:()=>'learning-folder'
  };
  vm.createContext(isolated);
  vm.runInContext(source.slice(start,end),isolated,{timeout:1000});
  assert.throws(()=>isolated.getMarketPulseData_(),/Folder Learning tidak PRIVATE/);
  assert.equal(calls.folder,1);
  assert.equal(calls.files,0,'must fail before listing Pulse files');
});

test('Market Pulse keeps its file-level PRIVATE check after the parent folder check',()=>{
  const start=source.indexOf('function getMarketPulseData_() {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  const file={isTrashed:()=>false,getSize:()=>100,getMimeType:()=>'text/html',getSharingAccess:()=>'ANYONE'};
  const isolated={
    MPS:{maxPulseDataBytes:1024*1024},
    DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>({
      getSharingAccess:()=>'PRIVATE',
      getFilesByName:()=>{let first=true;return{hasNext:()=>first,next:()=>{first=false;return file;}};}
    })},
    getLearningFolderId_:()=>'learning-folder'
  };
  vm.createContext(isolated);
  vm.runInContext(source.slice(start,end),isolated,{timeout:1000});
  assert.throws(()=>isolated.getMarketPulseData_(),/File Market Pulse tidak PRIVATE/);
});

test('all VIP-only data APIs enforce the server-side VIP portal gate',()=>{
  const functions=[...source.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{const i=functions.findIndex(m=>m[1]===name);assert.ok(i>=0,name);return source.slice(functions[i].index,functions[i+1]?.index??source.length);};
  for(const name of ['apiGetLearningList','apiGetLearningFile','apiGetMarketPulse','apiGetDashboard','apiGetHeatmap']) {
    assert.match(body(name),/requireVipPortal_\(/,name);
  }
  assert.match(body('apiGetMemberIntelligence'),/requireMember_\(/,'general member intelligence remains available to approved members');
  assert.match(body('apiGetMemberIntelligence'),/requireVipMember_\(/,'VIP-only intelligence payload must be independently gated');
});
test('direct Market Pulse member API rejects forged or missing sessions before reading Drive data',()=>{
  const start=source.indexOf('function apiGetMarketPulse(session) {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start);
  let pulseReads=0;
  const isolated={
    requireVipPortal_:session=>{if(session==='regular-member-session')throw new Error('VIP_MEMBER_REQUIRED');throw new Error('Sesi member berakhir.');},
    consumeRateLimit_:()=>{throw new Error('rate limiter must not run before authentication');},
    getMarketPulseData_:()=>{pulseReads++;return{ok:true};}
  };
  vm.createContext(isolated);
  vm.runInContext(source.slice(start,end),isolated,{timeout:1000});
  assert.throws(()=>isolated.apiGetMarketPulse('attacker-controlled-session'),/Sesi member berakhir/);
  assert.throws(()=>isolated.apiGetMarketPulse('regular-member-session'),/VIP_MEMBER_REQUIRED/);
  assert.equal(pulseReads,0);
});

test('direct Market Pulse Admin API rejects an unauthenticated role before reading Drive data',()=>{
  const start=source.indexOf('function apiAdminGetMarketPulse(session) {');
  const end=source.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start);
  let pulseReads=0;
  const isolated={
    requireAdmin_:()=>{throw new Error('Sesi admin berakhir.');},
    consumeRateLimit_:()=>{throw new Error('rate limiter must not run before authentication');},
    getMarketPulseData_:()=>{pulseReads++;return{ok:true};}
  };
  vm.createContext(isolated);
  vm.runInContext(source.slice(start,end),isolated,{timeout:1000});
  assert.throws(()=>isolated.apiAdminGetMarketPulse('forged-admin-session'),/Sesi admin berakhir/);
  assert.equal(pulseReads,0);
});

test('VIP calculator HTML and access-check APIs enforce the paid-VIP server gate',()=>{
  const functions=[...source.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{const i=functions.findIndex(m=>m[1]===name);assert.ok(i>=0,name);return source.slice(functions[i].index,functions[i+1]?.index??source.length);};
  for(const name of ['apiGetVipCalculatorHtml','apiCheckVipCalculatorAccess'])assert.match(body(name),/requireVipMember_\(/,name);
});

test('Super Admin cannot publish personal contact or account identifiers in ticker labels',()=>{
  const base={enabled:true,speed:34,theme:'Neon',prefix:'VIP LIVE',suffix:'bergabung ke MPS VIP Community'};
  for(const [field,value] of [
    ['prefix','support@example.com'],
    ['prefix','MPS-ABCDEF1234'],
    ['suffix','+62 812-3456-7890'],
    ['suffix','MT5 Login: 12345678'],
    ['suffix','https://example.com/proof']
  ]) {
    assert.throws(()=>context.apiAdminSaveWebsiteSettings('session',{...base,[field]:value}),/Label ticker tidak boleh memuat/);
  }
});

test('unsafe legacy ticker settings fall back to safe public defaults at read time',()=>{
  context.readMpsContentRows_=()=>[
    {Key:'VIP_TICKER_PREFIX',Value:'support@example.com'},
    {Key:'VIP_TICKER_SUFFIX',Value:'+62 812-3456-7890'}
  ];
  const settings=context.readMpsWebsiteSettings_();
  assert.equal(settings.prefix,'VIP LIVE');
  assert.equal(settings.suffix,'bergabung ke MPS VIP Community');
});
test('safe existing ticker settings remain configurable',()=>{
  context.readMpsContentRows_=()=>[
    {Key:'VIP_TICKER_PREFIX',Value:'MPS VIP'},
    {Key:'VIP_TICKER_SUFFIX',Value:'bergabung ke komunitas trader'}
  ];
  const settings=context.readMpsWebsiteSettings_();
  assert.equal(settings.prefix,'MPS VIP');
  assert.equal(settings.suffix,'bergabung ke komunitas trader');
});

test('valid ticker settings are serialized and persisted with a released script lock',()=>{
  const rows=[['Key','Value','Updated At']];
  context.getMpsContentSheet_=()=>({
    getLastRow:()=>rows.length,
    appendRow:row=>rows.push(row.slice())
  });
  const result=context.apiAdminSaveWebsiteSettings('session',{enabled:true,speed:34,theme:'Neon',prefix:'VIP LIVE',suffix:'bergabung ke MPS VIP Community'});
  assert.equal(result.ok,true);
  assert.equal(tickerLockDepth,0);
  assert.equal(rows.length,6);
  assert.ok(rows.some(r=>r[0]==='VIP_TICKER_PREFIX'&&r[1]==='VIP LIVE'));
  assert.ok(rows.some(r=>r[0]==='VIP_TICKER_SUFFIX'&&r[1]==='bergabung ke MPS VIP Community'));
});
