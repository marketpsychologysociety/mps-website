import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';

const code=readFileSync(fileURLToPath(new URL('../../candidates/Code.gs',import.meta.url)),'utf8');
const html=readFileSync(fileURLToPath(new URL('../../candidates/Index.html',import.meta.url)),'utf8');
const definitions=new Set([...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]));
const calls=[...new Set([...html.matchAll(/\bapi\(\s*['"]([A-Za-z_$][\w$]*)['"]/g)].map(m=>m[1]))].sort();

test('member self-service recovery is MT5-bound, Telegram-confirmed, rate-limited and never discloses Member ID to browser',()=>{
  const body=name=>{const start=code.indexOf('function '+name+'(');const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);assert.ok(start>=0&&end>start,'missing '+name);return code.slice(start,end);};
  const start=body('apiMemberRecoveryStart');
  const complete=body('apiMemberRecoveryComplete');
  assert.match(start,/findActiveMemberForRecovery_\(sheet,\s*mt5\)/);
  assert.match(start,/getTelegramAccessSheet_\(\)/);
  assert.match(start,/findUniqueTelegramAccessForRecovery_\(access,\s*member\.memberId\)/);
  assert.match(start,/telegramSendToChat_\(chatId/);
  assert.match(start,/mps_member_recovery_target_/);
  assert.match(complete,/findUniqueTelegramAccessForRecovery_\(getTelegramAccessSheet_\(\),\s*member\.memberId\)/);
  assert.match(complete,/currentTelegramLink\.chatId\s*!==\s*String\(challenge\.chatId/);
  assert.match(complete,/constantTimeEquals_\(/);
  assert.match(complete,/attempts\s*>=\s*5/);
  assert.match(complete,/storeMemberPin_\(/);
  assert.match(complete,/MPS_PIN_DELIVERED_/);
  assert.match(complete,/telegramSendToChat_\(String\(challenge\.chatId\)/);
  assert.equal(complete.includes('return {ok:true,memberId:'),false,'Member ID must never be returned to the browser');
  assert.match(html,/LUPA PIN \/ ID MEMBER\?/);
  assert.match(html,/apiMemberRecoveryStart/);
  assert.match(html,/apiMemberRecoveryComplete/);
  assert.doesNotMatch(html,/https:\/\/t\.me\/Ndhisolasi/i,'recovery flow must not expose a personal Telegram handle');
});
test('recovery Telegram destination requires one unique private-chat link with a verified link timestamp',()=>{
  const name='findUniqueTelegramAccessForRecovery_';
  const start=code.indexOf('function '+name+'('),end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'unique Telegram recovery helper must exist');
  const context={String,Date,isNaN,Array};
  runInNewContext(code.slice(start,end),context);
  const makeSheet=rows=>({
    getLastRow:()=>rows.length+1,
    getRange:(row,col,numRows,numCols)=>({
      getValues:()=>rows.slice(row-2,row-2+numRows).map(r=>r.slice(0,6))
    })
  });
  const valid=['MPS-ABCDEF12','12345678','12345678','@member','Member',new Date()];
  const result=context.findUniqueTelegramAccessForRecovery_(makeSheet([valid]),'MPS-ABCDEF12');
  assert.equal(result.row,2);
  assert.equal(result.userId,'12345678');
  assert.equal(result.chatId,'12345678');
  assert.equal(context.findUniqueTelegramAccessForRecovery_(makeSheet([valid,valid]),'MPS-ABCDEF12'),null,'duplicate member links must fail closed');
  const wrongChat=valid.slice();wrongChat[2]='87654321';
  assert.equal(context.findUniqueTelegramAccessForRecovery_(makeSheet([wrongChat]),'MPS-ABCDEF12'),null,'group or mismatched chat must fail closed');
  const noTimestamp=valid.slice();noTimestamp[5]='';
  assert.equal(context.findUniqueTelegramAccessForRecovery_(makeSheet([noTimestamp]),'MPS-ABCDEF12'),null,'unverified link timestamp must fail closed');
  assert.equal(context.findUniqueTelegramAccessForRecovery_(makeSheet([]),'MPS-ABCDEF12'),null,'missing link must fail closed');
});
test('MT5 recovery lookup accepts only one active approved canonical member record',()=>{
  const name='findActiveMemberForRecovery_';
  const start=code.indexOf('function '+name+'('),end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'recovery lookup helper must exist');
  const context={
    MPS_COL:{mt5:10,id:1,registrationStatus:8,depositStatus:15},
    MPS:{headers:Array(30).fill('column')},
    String:String,Number:Number,Array:Array,RegExp:RegExp
  };
  runInNewContext(code.slice(start,end),context);
  const makeSheet=(entries)=>({
    getLastRow:()=>entries.length+1,
    getRange:(row,col,numRows,numCols)=>({
      getDisplayValues:()=>entries.slice(row-2,row-2+numRows).map(x=>[x.mt5]),
      getValues:()=>[entries[row-2].record]
    })
  });
  const approved=Array(30).fill('');
  approved[0]='MPS-ABCDEF12';approved[7]='Berhasil';approved[14]='Disetujui';
  const found=context.findActiveMemberForRecovery_(makeSheet([{mt5:'12345678',record:approved}]),'12345678');
  assert.equal(found.memberId,'MPS-ABCDEF12');
  assert.equal(found.row,2);
  assert.equal(context.findActiveMemberForRecovery_(makeSheet([{mt5:'12345678',record:approved},{mt5:'12345678',record:approved}]),'12345678'),null);
  const pending=approved.slice();pending[7]='Menunggu Aktivasi';
  assert.equal(context.findActiveMemberForRecovery_(makeSheet([{mt5:'12345678',record:pending}]),'12345678'),null);
  assert.equal(context.findActiveMemberForRecovery_(makeSheet([{mt5:'12345678',record:approved}]),'87654321'),null);
});
test('Public Center direct route is default-deny unless an exact backend Script Property enables it',()=>{
  const gateStart=code.indexOf('function isMpsPublicCenterEnabled_()');
  const gateEnd=code.indexOf('\nfunction ',gateStart+1);
  const routeStart=code.indexOf('function doGet(e)');
  const routeEnd=code.indexOf('\nfunction ',routeStart+1);
  assert.ok(gateStart>=0&&gateEnd>gateStart,'backend Public Center gate must exist');
  assert.ok(routeStart>=0&&routeEnd>routeStart,'doGet route boundaries must exist');
  const gate=code.slice(gateStart,gateEnd);
  const route=code.slice(routeStart,routeEnd);
  assert.match(gate,/getProperty\('MPS_PUBLIC_CENTER_ENABLED'\)\s*===\s*'true'/);
  assert.match(gate,/catch\s*\([^)]*\)\s*\{\s*return false;/);
  assert.match(route,/if\s*\(!isMpsPublicCenterEnabled_\(\)\)/);
  assert.match(route,/createTextOutput\('Not Found'\)/);

  for(const propertyValue of [null,'false','TRUE','1','', 'unexpected']) {
    let publicCalls=0;
    const context={
      PropertiesService:{getScriptProperties:()=>({getProperty:key=>{assert.equal(key,'MPS_PUBLIC_CENTER_ENABLED');return propertyValue;}})},
      ContentService:{MimeType:{TEXT:'text'},createTextOutput:value=>({value,setMimeType(type){this.mimeType=type;return this;}})},
      apiGetPublicCenter:()=>{publicCalls++;return {ok:true};},
      json_:value=>({json:value})
    };
    runInNewContext(gate+'\n'+route,context);
    const response=context.doGet({parameter:{publicCenter:'1'}});
    assert.equal(response.value,'Not Found','unexpectedly accepted property '+String(propertyValue));
    assert.equal(publicCalls,0,'public data handler must not run when disabled');
  }

  let publicCalls=0;
  const context={
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>key==='MPS_PUBLIC_CENTER_ENABLED'?'true':null})},
    ContentService:{MimeType:{TEXT:'text'},createTextOutput:value=>({value,setMimeType(type){this.mimeType=type;return this;}})},
    apiGetPublicCenter:()=>{publicCalls++;return {ok:true};},
    json_:value=>({json:value})
  };
  runInNewContext(gate+'\n'+route,context);
  const response=context.doGet({parameter:{publicCenter:'1'}});
  assert.equal(publicCalls,1,'exact explicit backend enable should reach public handler in isolated test');
  assert.match(response.value,/MPS_PUBLIC_CENTER_DATA/);
});

test('every literal frontend google.script.run API call has a matching backend function',()=>{
  assert.match(html,/Trading Journal|Trading Journal Member|journal-workspace/i,'member-facing Trading Journal UI remains present');
  assert.ok(calls.length>=40,'expected the complete frontend API inventory');
  const missing=calls.filter(name=>!definitions.has(name));
  assert.deepEqual(missing,[]);
});

test('every administrator API except login/logout enforces a backend role guard',()=>{
  const matches=[...code.matchAll(/\bfunction\s+(apiAdmin[A-Za-z0-9_$]*)\s*\(/g)];
  const body=name=>{
    const i=matches.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(matches[i].index,matches[i+1]?.index??code.length);
  };
  for(const match of matches) {
    const name=match[1];
    if(['apiAdminLogin','apiAdminLogout'].includes(name))continue;
    assert.match(body(name),/require(?:Super)?Admin_\(/,name+' must enforce server-side admin authorization');
  }
});

test('ordinary Admin retains member-workflow permissions while content and file management stay Super Admin only',()=>{
  const matches=[...code.matchAll(/\bfunction\s+(apiAdmin[A-Za-z0-9_$]*)\s*\(/g)];
  const body=name=>{
    const i=matches.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(matches[i].index,matches[i+1]?.index??code.length);
  };
  for(const name of ['apiAdminList','apiAdminVerify','apiAdminIssuePin','apiAdminRetryVipInvite','apiAdminResendRegistrationNotice','apiAdminGetDashboard','apiAdminGetHeatmap','apiAdminGetMarketPulse','apiAdminGetMemberIntelligence','apiAdminGetLearningList']) {
    assert.match(body(name),/^function [^{]+\{\s*(?:const\s+[A-Za-z_$][\w$]*\s*=\s*)?requireAdmin_\(/,name);
  }
  for(const name of ['apiAdminSaveLearningCatalog','apiAdminUploadLearningFile','apiAdminDeleteLearningFile','apiAdminMigrateMemberSheetToV480','apiAdminSaveWebsiteSettings','apiAdminCheckSystemConfiguration','apiAdminCreateBackup','apiAdminGetContent','apiAdminSaveAnnouncement']) {
    assert.match(body(name),/^function [^{]+\{\s*(?:const\s+[A-Za-z_$][\w$]*\s*=\s*)?requireSuperAdmin_\(/,name);
  }
});
test('database backup verifies private access and core member-sheet headers before recording success',()=>{
  const start=code.indexOf('function apiAdminCreateBackup(session)');
  const end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'backup function boundaries must exist');
  const body=code.slice(start,end);
  assert.match(body,/requireSuperAdmin_\(session\)/);
  assert.match(body,/source\.getSharingAccess\(\)[^;]*DriveApp\.Access\.PRIVATE/);
  assert.match(body,/copy\.setSharing\(DriveApp\.Access\.PRIVATE,DriveApp\.Permission\.NONE\)/);
  assert.match(body,/SpreadsheetApp\.openById\(copy\.getId\(\)\)/);
  assert.match(body,/backupBook\.getSheetByName\(MPS\.sheetName\)/);
  assert.match(body,/MPS\.headers\.slice\(0,18\)/);
  assert.match(body,/backupHeaders\[index\][^;]*!==header/);
  assert.match(body,/copy\.setTrashed\(true\)/);
  assert.ok(body.indexOf('Verifikasi isi salinan')<body.indexOf('MPS_LAST_BACKUP_ID'),'backup content must be checked before success metadata');
});

test('all frontend API calls route through the guarded google.script.run wrapper',()=>{
  assert.match(html,/function api\(method,\.\.\.args\)[\s\S]{0,500}runner\[method\]\(\.\.\.args\)/);
});

test('public Telegram token checks and unknown member IDs are covered by aggregate throttles',()=>{
  const body=name=>{const start=code.indexOf('function '+name+'(');const end=code.indexOf('\nfunction ',start+1);assert.ok(start>=0&&end>start,'missing '+name);return code.slice(start,end);};
  const telegram=body('apiCheckTelegramLink');
  assert.match(telegram,/consumeRateLimit_\('mps_tg_link_check_global',600,60/);
  assert.ok(telegram.indexOf('consumeRateLimit_')<telegram.indexOf('getMpsMemberLinksSheet_'),'throttle must run before Telegram link sheet access');
  const member=body('apiMemberLogin');
  assert.match(member,/consumePersistentBucketRateLimit_\('member_login_global',600,60/);
  assert.ok(member.indexOf('consumePersistentBucketRateLimit_')<member.indexOf('getMemberSheet_'),'persistent aggregate throttle must run before member lookup');
});

test('public submission idempotency is durable and dashboard cache is best effort',()=>{
  const start=code.indexOf('function submitCore_(data) {');
  const end=code.indexOf('function registerMember_(',start+1);
  assert.ok(start>=0&&end>start,'submitCore_ boundaries must exist');
  const body=code.slice(start,end);
  assert.match(body,/Persistent business writes and the durable request ledger have completed/);
  assert.match(body,/ledger\.getRange\(ledgerRow,3,1,7\)\.setValues/);
  assert.doesNotMatch(body,/telegramUrl:String\(saved\[/);
  assert.doesNotMatch(body,/telegramExpiresAt:String\(saved\[/);
  assert.match(body,/ledger\.appendRow\(\[requestId,requestFingerprint,'PENDING'/);
  assert.match(body,/PENDING is fail-closed/);
  assert.doesNotMatch(body,/cache\.put\('mps_req_/);
});
test('Telegram webhook secret uses the dedicated mpsw parameter and is validated before processing',()=>{
  const start=code.indexOf('function doPost(e)');
  const end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'doPost boundaries must exist');
  const body=code.slice(start,end);
  assert.match(body,/e\s*&&\s*e\.parameter\s*&&\s*e\.parameter\.mpsw/);
  assert.match(body,/constantTimeEquals_\(webhookPath,\s*expected\)/);
  assert.match(code,/webAppUrl\.replace\([^;]+\)\s*\+\s*'\?mpsw='\s*\+\s*encodeURIComponent\(webhookSecret\)/);
  assert.doesNotMatch(code,/webAppUrl\s*\+\s*'\?tg='/);
});
test('read-only system diagnostics match the dedicated Telegram webhook secret transport',()=>{
  assert.match(code,/add\('Telegram webhook secret transport',\/\^\[a-f0-9\]\{64\}\$\/i\.test\(String\(props\.getProperty\('MPS_TELEGRAM_WEBHOOK_SECRET'\)\|\|''\)\),'Webhook hanya dapat dipasang jika secret 64 karakter heksadesimal tersedia\./);
  assert.match(code,/e\.parameter\.mpsw/,'webhook secret must use the dedicated mpsw parameter');
});
test('backend router does not expose a generic unauthenticated doPost method dispatcher',()=>{
  const doPost=code.slice(code.indexOf('function doPost(e)'),code.indexOf('\nfunction doGet(e)'));
  assert.doesNotMatch(doPost,/data\.method|data\.action|this\[|globalThis\[|eval\s*\(/);
});

test('every public admin API except login/logout has an explicit backend role guard',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const adminFunctions=functions.map((m,i)=>({name:m[1],start:m.index,end:functions[i+1]?.index??code.length}))
    .filter(x=>x.name.startsWith('apiAdmin'));
  assert.ok(adminFunctions.length>=30,'expected the full admin API inventory');
  const unguarded=adminFunctions.filter(x=>!['apiAdminLogin','apiAdminLogout'].includes(x.name))
    .filter(x=>!/require(?:Super)?Admin_\(/.test(code.slice(x.start,x.end)));
  assert.deepEqual(unguarded.map(x=>x.name),[]);
});
test('member workflow remains available to Admin while privileged content management is Super Admin only',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{const i=functions.findIndex(m=>m[1]===name);assert.ok(i>=0,name);return code.slice(functions[i].index,functions[i+1]?.index??code.length);};
  for(const name of ['apiAdminVerify','apiAdminIssuePin','apiAdminRetryVipInvite'])assert.match(body(name),/requireAdmin_\(/,name);
  for(const name of ['apiAdminSaveLearningCatalog','apiAdminUploadLearningFile','apiAdminDeleteLearningFile','apiAdminMigrateMemberSheetToV480','apiAdminCreateBackup','apiAdminCheckSystemConfiguration'])assert.match(body(name),/requireSuperAdmin_\(/,name);
});

test('Market Pulse upload verifies the created Drive file is PRIVATE before reporting success',()=>{
  const start=code.indexOf('function adminUploadMarketPulseCore_(');
  const end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'Market Pulse upload core boundaries must exist');
  const body=code.slice(start,end);
  assert.ok(body.includes('folder.getSharingAccess()'));
  assert.ok(body.includes('folder.getSharingAccess())!==String(DriveApp.Access.PRIVATE)'));
  assert.ok(body.includes('newFile.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE)'));
  assert.ok(body.includes('newFile.getSharingAccess()'));
  assert.ok(body.includes('DriveApp.Access.PRIVATE'));
});

test('Market Pulse member and admin endpoints enforce backend authorization and per-principal throttling',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const member=body('apiGetMarketPulse');
  assert.match(member,/requireVipPortal_\(session,'Market Pulse'\)/);
  assert.match(member,/mps_market_pulse_/);
  assert.match(member,/consumeRateLimit_\(/);
  const admin=body('apiAdminGetMarketPulse');
  assert.match(admin,/requireAdmin_\(session\)/);
  assert.match(admin,/mps_market_pulse_admin_/);
  assert.match(admin,/consumeRateLimit_\(/);
});

test('Learning PDF upload verifies the folder and every ancestor are private before creation',()=>{
  const uploadStart=code.indexOf('function apiAdminUploadLearningFile(session,payload) {');
  const uploadEnd=code.indexOf('\\nfunction ',uploadStart+1);
  assert.ok(uploadStart>=0&&uploadEnd>uploadStart,'Learning upload function boundaries must exist');
  const upload=code.slice(uploadStart,uploadEnd);
  assert.ok(upload.includes("assertMpsDriveFileTreePrivate_(folder,'Folder Learning')"),'upload must verify the configured Learning folder tree before file creation');
  assert.ok(upload.includes('file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE)'));
  assert.ok(upload.includes('file.getSharingAccess()'));
  const helperStart=code.indexOf('function assertMpsDriveFileTreePrivate_(file,label) {');
  const helperEnd=code.indexOf('\\nfunction ',helperStart+1);
  assert.ok(helperStart>=0&&helperEnd>helperStart,'private ancestry helper boundaries must exist');
  const helper=code.slice(helperStart,helperEnd);
  assert.ok(helper.includes('file.getSharingAccess()'));
  assert.ok(helper.includes('folder.getSharingAccess()'),'every parent folder must be verified PRIVATE');
  assert.ok(helper.includes('folder.getParents()'),'all ancestor folders must be traversed');
});

test('deposit proof upload requires a private folder and verifies the uploaded file privacy',()=>{
  const start=code.indexOf('function saveDeposit_(sheet, data, onFileCreated, onProofLinked, onCommitStarted) {');
  const end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'deposit proof upload function boundaries must exist');
  const body=code.slice(start,end);
  assert.ok(body.includes("assertMpsDriveFolderTreePrivate_(folder,'bukti deposit')"));
  assert.ok(body.includes('file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE)'));
  assert.ok(body.includes('file.getSharingAccess()'));
});

test('Apps Script source contains no literal Telegram token, Google API key, or PEM private key',()=>{
  assert.doesNotMatch(code,/\b\d{5,15}:[A-Za-z0-9_-]{20,}\b/);
  assert.doesNotMatch(code,/AIza[0-9A-Za-z_-]{35}/);
  assert.doesNotMatch(code,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/);
});

test('portal frontend avoids unsafe HTML injection and dynamic code execution sinks',()=>{
  assert.doesNotMatch(html,/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/);
  assert.doesNotMatch(html,/\beval\s*\(|\bnew\s+Function\s*\(/);
  assert.doesNotMatch(html,/document\.write\s*\(/);
});


test('administrator sessions are role-bound, hashed at rest, and invalidated by credential rotation',()=>{
  const body=name=>{
    const start=code.indexOf('function '+name+'(');
    const end=code.indexOf('\nfunction ',start+1);
    assert.ok(start>=0&&end>start,'missing function boundary for '+name);
    return code.slice(start,end);
  };
  const login=body('apiAdminLogin');
  const session=body('getAdminSession_');
  assert.ok(login.includes("['ADMIN','SUPER_ADMIN'].includes(role)"));
  assert.ok(login.includes('constantTimeEquals_(expected, supplied)'));
  assert.ok(login.includes("sha256_(session)"));
  assert.ok(login.includes('credentialHash:sha256_(expected)'));
  assert.ok(session.includes("sha256_(s)"));
  assert.ok(session.includes('constantTimeEquals_(data.credentialHash,sha256_(expected).slice(0,32))'));
  assert.ok(session.includes("data.role==='SUPER_ADMIN'?'MPS_SUPER_ADMIN_TOKEN':'MPS_ADMIN_TOKEN'"));
});

test('member PIN records are salted hashes and verification uses constant-time comparison',()=>{
  const body=name=>{
    const start=code.indexOf('function '+name+'(');
    const end=code.indexOf('\nfunction ',start+1);
    assert.ok(start>=0&&end>start,'missing function boundary for '+name);
    return code.slice(start,end);
  };
  const store=body('storeMemberPin_');
  const verify=body('verifyMemberPin_');
  assert.ok(store.includes('const salt = Utilities.getUuid()'));
  assert.ok(store.includes("sha256_(salt + ':' + memberId + ':' + pin)"));
  assert.ok(store.includes("salt + '$' + hash"));
  assert.ok(verify.includes('constantTimeEquals_(parts[1], sha256_('));
  assert.ok(body('apiAdminIssuePin').includes('requireAdmin_(session)'));
});

test('PIN generator security limitation remains explicit and must not be represented as a CSPRNG',()=>{
  const start=code.indexOf('function generatePin_(');
  const end=code.indexOf('\nfunction ',start+1);
  assert.ok(start>=0&&end>start,'PIN generator function boundaries must exist');
  const body=code.slice(start,end);
  assert.match(body,/bukan klaim CSPRNG/i);
  assert.ok(body.includes("padStart(6, '0')"));
});

test('admin and member login attempts use atomic persistent throttles isolated from general API limits',()=>{
  const body=name=>{
    const start=code.indexOf('function '+name+'(');
    const end=code.indexOf('\nfunction ',start+1);
    assert.ok(start>=0&&end>start,'missing function boundary for '+name);
    return code.slice(start,end);
  };
  const admin=body('apiAdminLogin');
  const member=body('apiMemberLogin');
  const limiter=body('consumePersistentLoginRateLimit_');
  const clear=body('clearPersistentLoginRateLimit_');
  const general=body('consumeRateLimit_');
  assert.ok(admin.includes("consumePersistentLoginRateLimit_(key, MPS.adminMaxAttempts, MPS.adminWindowSeconds"));
  assert.ok(admin.includes("clearPersistentLoginRateLimit_(key)"));
  assert.ok(member.includes("consumePersistentLoginRateLimit_(key,MPS.loginMaxAttempts,MPS.loginWindowSeconds"));
  assert.ok(member.includes("clearPersistentLoginRateLimit_(key)"));
  assert.ok(!member.includes("recordMemberLoginFailure_"));
  assert.ok(limiter.includes("LockService.getScriptLock()"));
  assert.ok(limiter.includes("PropertiesService.getScriptProperties()"));
  assert.ok(limiter.includes("props.getProperty(propertyKey)"));
  assert.ok(limiter.includes("props.setProperty(propertyKey, JSON.stringify(state))"));
  assert.ok(limiter.includes("state.count = Number(state.count) + 1"));
  assert.ok(limiter.includes("state.startedAt"));
  assert.ok(clear.includes("deleteProperty(propertyKey)"));
  assert.ok(!limiter.includes("CacheService.getScriptCache"));
  assert.ok(general.includes("CacheService.getScriptCache()"),"non-login throttles must retain cache-backed behavior");
  assert.ok(general.includes("cache.put(key, String(count + 1)"));
});

test('admin and member sessions have explicit bounded cache lifetimes and credential/PIN revocation checks',()=>{
  assert.match(code,/adminSessionSeconds:\s*3600/);
  assert.match(code,/sessionSeconds:\s*21600/);
  const adminStart=code.indexOf('function apiAdminLogin('),adminEnd=code.indexOf('\nfunction ',adminStart+1);
  const admin=code.slice(adminStart,adminEnd);
  assert.ok(admin.includes('MPS.adminSessionSeconds'));
  const memberStart=code.indexOf('function apiMemberLogin('),memberEnd=code.indexOf('\nfunction ',memberStart+1);
  const member=code.slice(memberStart,memberEnd);
  assert.ok(member.includes('MPS.sessionSeconds'));
  const guardStart=code.indexOf('function requireMember_('),guardEnd=code.indexOf('\nfunction ',guardStart+1);
  const guard=code.slice(guardStart,guardEnd);
  assert.ok(guard.includes("sha256_(pinRecord).slice(0,32)"));
  assert.ok(guard.includes("memberHasActiveEntitlement_"),"pending deposits must be evaluated against the active membership entitlement");
});

test('member-only Learning and VIP endpoints enforce authorization in backend, not only frontend',()=>{
  const names=['apiGetLearningList','apiGetLearningFile','apiMemberSetLearningProgress','apiGetVipCalculatorHtml','apiCheckVipCalculatorAccess'];
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  for(const name of ['apiGetLearningList','apiGetLearningFile','apiMemberSetLearningProgress']) assert.ok(body(name).includes("requireVipPortal_(session,'Learning Room')"),name+' must enforce the VIP Learning Room gate');
  for(const name of ['apiGetVipCalculatorHtml','apiCheckVipCalculatorAccess']) assert.match(body(name),/requireVipMember_\(/,name+' must enforce database and Telegram VIP authorization');
});


test('member Learning and analytics endpoints enforce per-member request throttles',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const expected={
    apiGetLearningList:'mps_learning_list_',
    apiGetLearningFile:'mps_learning_file_',
    apiMemberSetLearningProgress:'mps_learning_progress_',
    apiGetDashboard:'mps_dashboard_',
    apiGetHeatmap:'mps_heatmap_',
    apiGetMemberIntelligence:'mps_member_intel_'
  };
  for(const [name,key] of Object.entries(expected)){
    const source=body(name);
    const feature={apiGetLearningList:'Learning Room',apiGetLearningFile:'Learning Room',apiMemberSetLearningProgress:'Learning Room',apiGetDashboard:'Dashboard',apiGetHeatmap:'Heatmap'}[name];
    if(feature) assert.ok(source.includes("requireVipPortal_(session,'"+feature+"')"),name+' must authorize its VIP feature first');
    else assert.match(source,/requireMember_\(/,name+' must authorize the member first');
    assert.ok(source.includes(key),name+' must use a per-member throttle key');
    assert.match(source,/consumeRateLimit_\(/,name+' must enforce a request limit');
  }
});


test('public center and high-cost admin read endpoints are throttled after authorization',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const publicCenter=body('apiGetPublicCenter');
  assert.ok(publicCenter.indexOf('consumeRateLimit_')<publicCenter.indexOf('cache.get('),'public throttle must run before cache reads');
  for(const [name,key] of [
    ['apiAdminList','mps_admin_list_'],
    ['apiAdminGetDashboard','mps_admin_dashboard_'],
    ['apiAdminGetHeatmap','mps_admin_heatmap_'],
    ['apiAdminGetMemberIntelligence','mps_admin_member_intel_']
  ]){
    const source=body(name);
    assert.ok(source.indexOf('requireAdmin_(')<source.indexOf('consumeRateLimit_('),name+' must authorize before throttling');
    assert.ok(source.includes(key),name+' must have an actor-scoped throttle');
    assert.ok(source.includes('sha256_(String(admin.actorId||admin.role)).slice(0,20)'),name+' throttle must isolate authenticated admin actors');
  }
});

test('member activation uses best-effort cache invalidation after committed writes',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const i=functions.findIndex(m=>m[1]==='activateMemberAfterPin_');
  assert.ok(i>=0,'activation function must exist');
  const body=code.slice(functions[i].index,functions[i+1]?.index??code.length);
  assert.match(body,/removeMpsCacheBestEffort_\('mps_public_dashboard_v480','member activation'\)/);
  assert.doesNotMatch(body,/CacheService\.getScriptCache\(\)\.remove\(/);
});

test('admin approval and website settings do not roll back committed business writes on cache failure',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const approval=body('adminVerifyApplication_');
  const settings=body('apiAdminSaveWebsiteSettings');
  const catchAt=approval.indexOf('}catch(err){');
  const invalidationAt=approval.indexOf('post-commit admin verification cache invalidation');
  assert.ok(catchAt>0&&invalidationAt>catchAt,'approval cache invalidation must occur after transactional catch');
  assert.match(approval,/catch\(cacheErr\)\s*\{\s*console\.warn\('MPS post-commit admin verification cache invalidation failed/);
  assert.match(settings,/removeMpsCacheBestEffort_\('mps_public_center_v481','website settings update'\)/);
  const legacy=body('adminVerifyLegacy_');
  const legacyCatch=legacy.indexOf('}catch(err){');
  const legacyInvalidation=legacy.indexOf('post-commit legacy verification cache invalidation');
  assert.ok(legacyCatch>0&&legacyInvalidation>legacyCatch,'legacy approval cache invalidation must occur after transactional catch');
  assert.match(legacy,/catch\(cacheErr\)\s*\{\s*console\.warn\('MPS post-commit legacy verification cache invalidation failed/);
});

test('public partner click global throttle runs before reads and per-ad throttle after access checks',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const i=functions.findIndex(m=>m[1]==='apiTrackPartnerClick');
  assert.ok(i>=0,'partner click endpoint must exist');
  const body=code.slice(functions[i].index,functions[i+1]?.index??code.length);
  const globalAt=body.indexOf("consumeRateLimit_('mps_ad_click_global'");
  const sheetAt=body.indexOf('getMpsContentSheet_(');
  const accessAt=body.indexOf("if(['Member Area','VIP Community'].includes(placement))");
  const placementAt=body.indexOf("if(!['Public Home','Website publik','Member Area','VIP Community'].includes(placement))");
  const perAdAt=body.indexOf("consumeRateLimit_('mps_ad_click_'+sha256_(adId)");
  const lockAt=body.indexOf('LockService.getScriptLock()');
  assert.ok(globalAt>=0&&sheetAt>globalAt,'aggregate throttle must run before spreadsheet access');
  assert.ok(accessAt>sheetAt&&placementAt>accessAt&&perAdAt>placementAt&&lockAt>perAdAt,'per-ad throttle must run only after placement and member authorization checks, but before counter writes');
});

test('post-commit cache invalidation and Telegram/PIN cache hints fail safely',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const remove=body('removeMpsCacheBestEffort_');
  const put=body('putMpsCacheBestEffort_');
  assert.match(remove,/catch\(cacheErr\)[\s\S]*return false/);
  assert.match(put,/catch\(cacheErr\)[\s\S]*return false/);
  assert.match(body('processMpsVipChatMemberEvent_'),/removeMpsCacheBestEffort_\('mps_public_center_v481'/);
  assert.match(body('markTelegramLinkConsumed_'),/putMpsCacheBestEffort_\('mps_tg_link_'/);
  assert.match(body('apiAdminIssuePin'),/removeMpsCacheBestEffort_\(pendingKey/);
  assert.doesNotMatch(code,/CacheService\.getScriptCache\(\)\.remove\('mps_public_center_v481'\)/);
});

test('public VIP ticker rejects short numeric identifiers, Telegram handles and embedded @usernames',()=>{
  const start=code.indexOf('function isSafePublicIdentity_(');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'public identity filter must exist');
  const body=code.slice(start,end),slash=String.fromCharCode(92);
  assert.ok(body.includes(slash+'d['+slash+'d ()-]{5,}'),'numeric identifiers of six or more digits must be filtered');
  assert.ok(body.includes('@[A-Z0-9_]{5,32}'+slash+'b'),'@usernames must be filtered regardless of preceding punctuation');
  assert.ok(body.includes('TELEGRAM'+slash+'s*(?:ID|USERNAME|USER(?:NAME)?)'),'labelled Telegram identifiers must be filtered');
});

test('expensive Super Admin reads and validation endpoints are actor-throttled after authorization',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{
    const i=functions.findIndex(m=>m[1]===name);
    assert.ok(i>=0,'missing '+name);
    return code.slice(functions[i].index,functions[i+1]?.index??code.length);
  };
  const expected={
    apiAdminGetLearningList:'mps_admin_learning_list_',
    apiAdminGetLearningFile:'mps_admin_learning_file_',
    apiAdminValidateMarketPulseUpload:'mps_admin_pulse_validate_',
    apiAdminCheckSystemConfiguration:'mps_admin_config_check_',
    apiAdminCheckStorageSecurity:'mps_admin_storage_audit_',
    apiAdminGetAuditLogs:'mps_admin_audit_logs_',
    apiAdminGetContent:'mps_admin_content_'
  };
  for(const [name,key] of Object.entries(expected)){
    const source=body(name);
    assert.match(source,['apiAdminGetLearningList','apiAdminGetLearningFile'].includes(name)?/requireAdmin_\(session\)/:/requireSuperAdmin_\(session\)/,name+' must use the correct Admin role guard');
    assert.ok(source.includes(key),name+' must use a per-actor throttle key');
    assert.match(source,/consumeRateLimit_\(/,name+' must be throttled');
    assert.ok(source.indexOf('requireSuperAdmin_')<source.indexOf('consumeRateLimit_'),name+' must authorize before consuming the throttle');
  }
});

test('deposit proof is delivered only through authenticated rate-limited Admin API, not queue URLs',()=>{
  const functions=[...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)];
  const body=name=>{const i=functions.findIndex(m=>m[1]===name);assert.ok(i>=0,'missing '+name);return code.slice(functions[i].index,functions[i+1]?.index??code.length);};
  const endpoint=body('apiAdminGetDepositProof');
  assert.match(endpoint,/requireAdmin_\(session\)/);
  assert.match(endpoint,/consumeRateLimit_\('mps_admin_proof_/);
  assert.match(endpoint,/validateProofFileForApproval_\(proofUrl\)/);
  assert.match(endpoint,/proof\.fileId!==expectedFileId/);
  assert.match(endpoint,/Utilities\.base64Encode\(bytes\)/);
  assert.doesNotMatch(endpoint,/return \{[^}]*url:/);
  const queue=body('apiAdminList');
  assert.doesNotMatch(queue,/proofUrl:/);
  assert.doesNotMatch(html,/proof\.href=m\.proofUrl/);
  assert.match(html,/api\('apiAdminGetDepositProof'/);
});

test('Admin historical member directory omits deposit proof, MT5 and internal row identifiers',()=>{
  const start=code.indexOf('function apiAdminList(session)');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'apiAdminList boundaries must exist');
  const body=code.slice(start,end);
  const historyStart=body.indexOf('history.push({');
  const historyEnd=body.indexOf('});',historyStart);
  assert.ok(historyStart>=0&&historyEnd>historyStart,'history response must use a minimized projection');
  const projection=body.slice(historyStart,historyEnd);
  for(const field of ['proofUrl','mt5Login','accountName','accountType','applicationRef','row','depositDate','confirmedAt','vipStatus']) {
    assert.ok(!projection.includes(field),field+' must not be sent in historical member directory');
  }
  assert.ok(body.includes("if(member.depositStatus==='Menunggu verifikasi')deposits.push(member)"),'pending deposit queue must retain its review details');
});

test('public VIP ticker identity filter rejects representative private identifiers at runtime',()=>{
  const start=code.indexOf('function isSafePublicIdentity_(');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'public identity filter boundaries must exist');
  const isSafe=runInNewContext('('+code.slice(start,end)+')');
  for(const name of ['Andi Pratama','Siti Rahma','MPS VIP Member'])assert.equal(isSafe(name),true,name+' should remain displayable');
  for(const value of ['Andi (@andi_123)','Telegram ID: 12345','TG ID 123456','MT5 Login: 12345678','andi@example.com','MPS-APP-ABCDEF1234567890','Deposit IDR 5000000','https://example.com'])assert.equal(isSafe(value),false,value+' must be filtered');
});

test('VIP-tagged news is withheld from non-VIP members while MEMBER/PUBLIC news remains available',()=>{
  const start=code.indexOf('function isMpsNewsAccessible_(');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'news access guard boundaries must exist');
  const canAccess=runInNewContext('('+code.slice(start,end)+')');
  assert.equal(canAccess('VIP',false),false);
  assert.equal(canAccess('VIP',true),true);
  assert.equal(canAccess('PUBLIC',false),true);
  assert.equal(canAccess('MEMBER',false),true);
  assert.equal(canAccess('',false),true,'legacy blank access defaults to MEMBER');
  assert.equal(canAccess('UNKNOWN',true),false,'unknown access values fail closed');
  const builderStart=code.indexOf('function buildMpsMemberIntelligence_(');
  const builderEnd=code.indexOf(String.fromCharCode(10)+'function ',builderStart+1);
  assert.ok(code.slice(builderStart,builderEnd).includes("['PUBLIC','MEMBER'].includes(String(r.Access||'PUBLIC').toUpperCase())"),'non-VIP member projection must include PUBLIC and MEMBER news but exclude VIP news');
});

test('Admin intelligence preview can inspect VIP-only content without member credentials',()=>{
  const start=code.indexOf('function apiAdminGetMemberIntelligence(session)');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'admin intelligence endpoint boundaries must exist');
  const body=code.slice(start,end);
  assert.match(body,/requireAdmin_\(session\)/);
  assert.ok(body.includes("buildMpsMemberIntelligence_({memberId:'ADMIN-PREVIEW'},true)"),'authenticated Admin preview can inspect all modules');
});

test('Market Pulse data reader fails closed on a shared parent folder or shared file before reading content',()=>{
  const start=code.indexOf('function getMarketPulseData_() {');
  const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'Market Pulse reader boundaries must exist');
  const reader=code.slice(start,end);
  function harness({folderAccess='PRIVATE',fileAccess='PRIVATE',duplicate=false}={}){
    let enumerations=0,blobReads=0;
    const file={
      isTrashed:()=>false,getSize:()=>128,getMimeType:()=> 'text/html',
      getSharingAccess:()=>fileAccess,
      getBlob:()=>({getDataAsString:()=>{blobReads++;return 'validated-source';}})
    };
    const folder={
      getSharingAccess:()=>folderAccess,
      getFilesByName:()=>{enumerations++;let index=0;return{hasNext:()=>index<(duplicate?2:1),next:()=>{index++;return file;}};}
    };
    const context={
      MPS:{maxPulseDataBytes:1024*1024},
      DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>folder},
      getLearningFolderId_:()=> 'learning-folder',
      validateMarketPulseSource_:value=>({ok:true,source:value})
    };
    const read=runInNewContext('('+reader+')',context);
    return {read,stats:()=>({enumerations,blobReads})};
  }
  const sharedFolder=harness({folderAccess:'ANYONE'});
  assert.throws(()=>sharedFolder.read(),/Folder Learning tidak PRIVATE/);
  assert.deepEqual(sharedFolder.stats(),{enumerations:0,blobReads:0});
  const sharedFile=harness({fileAccess:'ANYONE'});
  assert.throws(()=>sharedFile.read(),/File Market Pulse tidak PRIVATE/);
  assert.deepEqual(sharedFile.stats(),{enumerations:1,blobReads:0});
  const privateSource=harness();
  const valid=privateSource.read();
  assert.equal(valid.ok,true);
  assert.equal(valid.source,'validated-source');
  assert.deepEqual(privateSource.stats(),{enumerations:1,blobReads:1});
  const duplicate=harness({duplicate:true});
  assert.throws(()=>duplicate.read(),/lebih dari satu file data Pulse/);
  assert.deepEqual(duplicate.stats(),{enumerations:1,blobReads:0});
});

test('direct Market Pulse API calls reject missing or invalid member/Admin sessions before Drive access',()=>{
  const names=['getMarketPulseData_','apiGetMarketPulse','apiAdminGetMarketPulse'];
  const bodies=names.map(name=>{
    const start=code.indexOf('function '+name+'(');
    const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
    assert.ok(start>=0&&end>start,name+' boundaries must exist');
    return code.slice(start,end);
  }).join('\n');
  let folderLookups=0,rateCalls=0;
  const context={
    MPS:{maxPulseDataBytes:1024*1024},
    DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>{folderLookups++;throw Error('Drive must not be reached');}},
    getLearningFolderId_:()=> 'learning-folder',
    requireVipPortal_:()=>{throw Error('MEMBER_AUTH_REQUIRED');},
    requireAdmin_:()=>{throw Error('ADMIN_AUTH_REQUIRED');},
    consumeRateLimit_:()=>{rateCalls++;},
    sha256_:()=> 'a'.repeat(64)
  };
  runInNewContext(bodies,context,{timeout:1000});
  assert.throws(()=>context.apiGetMarketPulse('missing-session'),/MEMBER_AUTH_REQUIRED/);
  assert.throws(()=>context.apiAdminGetMarketPulse('missing-session'),/ADMIN_AUTH_REQUIRED/);
  assert.equal(folderLookups,0,'unauthenticated direct API calls must not reach Drive');
  assert.equal(rateCalls,0,'authorization must run before the per-principal throttle');
});

test('Trading Journal sheet is provisioned and all direct APIs require verified Telegram VIP membership',()=>{
  const provisionStart=code.indexOf('function apiAdminInitializeContent(session) {');
  const provisionEnd=code.indexOf(String.fromCharCode(10)+'function ',provisionStart+1);
  assert.ok(provisionStart>=0&&provisionEnd>provisionStart,'content provisioning function boundaries must exist');
  assert.ok(code.slice(provisionStart,provisionEnd).includes('MPS_TRADING_JOURNAL'),'Trading Journal must be included in explicit content-sheet provisioning');
  assert.match(code,/const MPS_TRADING_JOURNAL\s*=\s*Object\.freeze\(/,'Trading Journal schema must be defined');
  const names=['apiGetTradingJournal','apiSaveTradingJournal','apiDeleteTradingJournal'];
  const bodies=names.map(name=>{
    const start=code.indexOf('function '+name+'(');
    const end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
    assert.ok(start>=0&&end>start,name+' boundaries must exist');
    const body=code.slice(start,end);
    assert.ok(body.includes("requireVipPortal_(session,'Trading Journal')"),name+' must require verified VIP portal access');
    return body;
  }).join(String.fromCharCode(10));
  assert.ok(bodies.includes('String(r[1]||\'\')===member.memberId'),'journal listing must remain scoped to the authenticated member');
  assert.ok(bodies.includes('String(old[1])!==member.memberId'),'journal updates must reject another member\'s rows');
  assert.ok(bodies.includes('String(values[1])!==member.memberId'),'journal deletion must reject another member\'s rows');
  let sheetCalls=0,rateCalls=0;
  const context={
    requireVipPortal_:()=>{throw new Error('VIP_TELEGRAM_MEMBERSHIP_REQUIRED');},
    getMpsTradingJournalSheet_:()=>{sheetCalls++;throw new Error('sheet must not be reached');},
    consumeRateLimit_:()=>{rateCalls++;},
    sha256_:()=> 'a'.repeat(64)
  };
  runInNewContext(bodies,context,{timeout:1000});
  for(const name of names)assert.throws(()=>context[name]('member-session',{}),/VIP_TELEGRAM_MEMBERSHIP_REQUIRED/,name+' must fail closed for non-VIP member sessions');
  assert.equal(sheetCalls,0,'unauthorized requests must not access the journal sheet');
  assert.equal(rateCalls,0,'VIP authorization must run before rate-limit accounting');
});

test('VIP entitlement validation rejects every duplicate VIP Access Member ID',()=>{
  const name='isVerifiedVipDatabaseState_';
  const start=code.indexOf('function '+name+'('),end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'VIP entitlement validator boundaries must exist');
  const context={Array,Date,String,Number,RegExp};
  runInNewContext(code.slice(start,end),context,{timeout:1000});
  const record=Array(30).fill('');
  record[27]=new Date();record[28]='12345678';record[29]='Aktif';
  const access=['MPS-ABCDEF12','12345678','12345678','','','', 'Aktif'];
  assert.equal(context.isVerifiedVipDatabaseState_(record,'MPS-ABCDEF12',[access]),true);
  assert.equal(context.isVerifiedVipDatabaseState_(record,'MPS-ABCDEF12',[access,access]),false,'duplicate exact rows must fail closed');
  const conflicting=['MPS-ABCDEF12','99999999','99999999','','','', 'Nonaktif'];
  assert.equal(context.isVerifiedVipDatabaseState_(record,'MPS-ABCDEF12',[access,conflicting]),false,'a conflicting duplicate Member ID must fail closed');
  assert.equal(context.isVerifiedVipDatabaseState_(record,'MPS-ABCDEF12',[]),false);
});

test('VIP journal reminders remain VIP-gated, rate-limited, and return exactly 20 structured items',()=>{
  const name='apiGetJournalReminders';
  const start=code.indexOf('function '+name+'('),end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'journal reminder API boundaries must exist');
  const body=code.slice(start,end);
  assert.ok(body.includes("requireVipPortal_(session,'Kata-Kata Menampar MPS')"));
  assert.ok(body.indexOf('requireVipPortal_')<body.indexOf('consumeRateLimit_'),'VIP authorization must precede rate limiting');
  const context={
    requireVipPortal_:()=>{throw new Error('VIP_TELEGRAM_MEMBERSHIP_REQUIRED');},
    consumeRateLimit_:()=>{throw new Error('RATE_LIMIT_SHOULD_NOT_RUN');},
    sha256_:()=> 'a'.repeat(64),
    recordMpsAudit_:()=>true
  };
  runInNewContext(body,context,{timeout:1000});
  assert.throws(()=>context.apiGetJournalReminders('public-session'),/VIP_TELEGRAM_MEMBERSHIP_REQUIRED/);
  let throttleArgs=null;
  const vipContext={
    requireVipPortal_:()=>({memberId:'MPS-ABCDEF12'}),
    consumeRateLimit_:(...args)=>{throttleArgs=args;},
    sha256_:()=> 'b'.repeat(64),
    recordMpsAudit_:()=>true
  };
  runInNewContext(body,vipContext,{timeout:1000});
  const result=vipContext.apiGetJournalReminders('verified-vip-session');
  assert.equal(result.ok,true);
  assert.equal(result.items.length,20);
  assert.deepEqual(Object.keys(result.items[0]),['number','title','body','closing']);
  assert.equal(result.items[0].number,1);
  assert.equal(result.items[19].number,20);
  assert.equal(throttleArgs[1],12);
  assert.equal(throttleArgs[2],60);
  assert.match(result.items[0].title,/MARKET TIDAK PEDULI/);
  assert.equal(result.auditWarning,'');
});

test('existing VIP restoration preflight is read-only and requires verified Telegram group membership',()=>{
  const name='assertMpsExistingVipTelegramMember_';
  const start=code.indexOf('function '+name+'('),end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'existing VIP Telegram preflight must exist');
  const body=code.slice(start,end);
  let fetchCalls=0,writeCalls=0;
  const access={
    getLastRow:()=>2,
    getRange:(row,col,count,width)=>({getDisplayValues:()=>[['MPS-ABCDEF12','12345678','12345678','','','','Aktif']]})
  };
  const context={
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>key==='MPS_TELEGRAM_BOT_TOKEN'?'test-token':'-1001234567890'})},
    getTelegramAccessSheet_:()=>access,
    findTelegramAccessByMemberId_:()=>2,
    isVerifiedVipDatabaseState_:()=>true,
    UrlFetchApp:{fetch:(url,options)=>{fetchCalls++;assert.match(url,/api\.telegram\.org\/bottest-token\/getChatMember$/);assert.equal(options.method,'post');return {response:true};}},
    parseTelegramResponse_:()=>({ok:true,result:{status:'member',is_member:true}}),
    isTelegramVipStatusActive_:(status,isMember)=>status==='member'||isMember===true
  };
  runInNewContext(body,context,{timeout:1000});
  const member=Array(30).fill('');member[28]='12345678';
  assert.deepEqual({...context.assertMpsExistingVipTelegramMember_('MPS-ABCDEF12',member)},{verified:true,telegramUserId:'12345678',status:'member'});
  assert.equal(fetchCalls,1);
  assert.equal(writeCalls,0,'read-only preflight must not write VIP Access or Database Member');
  const denied={...context,parseTelegramResponse_:()=>({ok:true,result:{status:'left',is_member:false}})};
  runInNewContext(body,denied,{timeout:1000});
  assert.throws(()=>denied.assertMpsExistingVipTelegramMember_('MPS-ABCDEF12',member),/belum terbukti menjadi anggota/);
});

test('GRANT_EXISTING requires Super Admin read-only preflight and never sends a new invite',()=>{
  const name='apiAdminSetVipEntitlement';
  const start=code.indexOf('function '+name+'('),end=code.indexOf(String.fromCharCode(10)+'function ',start+1);
  assert.ok(start>=0&&end>start,'VIP entitlement API boundaries must exist');
  const body=code.slice(start,end);
  assert.ok(body.includes("requestedAction==='GRANT_EXISTING'"));
  assert.ok(body.indexOf('assertMpsExistingVipTelegramMember_')<body.indexOf('LockService.getScriptLock()'),'existing-member Telegram preflight must run before entitlement writes');
  const db={},entitlements={rows:[],appendRow(row){this.rows.push(row);},getRange(){return {setValues(){}};}};
  const member=Array(30).fill('');member[0]='MPS-ABCDEF12';member[7]='Berhasil';
  let preflightCalls=0,inviteCalls=0;
  const context={
    requireSuperAdmin_:()=>({role:'SUPER_ADMIN',actorId:'owner'}),
    clean_:(v,n)=>String(v||'').trim().slice(0,n),
    validDate_:()=>false,
    getMemberSheet_:()=>db,
    findUniqueMpsTransitionRow_:(sheet)=>sheet===db?2:0,
    getMpsVipEntitlementsSheet_:()=>entitlements,
    MPS_COL:{id:1,registrationStatus:8},
    MPS:{headers:Array(30).fill('')},
    MPS_VIP_ENTITLEMENTS:{headers:Array(8).fill('')},
    memberHasActiveEntitlement_:()=>true,
    assertMpsExistingVipTelegramMember_:()=>{preflightCalls++;},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    SpreadsheetApp:{flush(){}},
    sheetText_:v=>v,
    removeMpsCacheBestEffort_:()=>{},
    sha256_:()=> 'a'.repeat(64),
    ensureMpsVipEntitlementExpiryAutomation_:()=>{},
    sendVipInvite_:()=>{inviteCalls++;return {ok:true,queued:true};},
    recordMpsAudit_:()=>true,
    safeErrorMessage_:e=>String(e),
    console
  };
  context.getMemberSheet_=()=>({getRange:()=>({getValues:()=>[member]})});
  runInNewContext(body,context,{timeout:1000});
  const result=context.apiAdminSetVipEntitlement('admin-session','MPS-ABCDEF12','GRANT_EXISTING','',
    'Pemulihan akun VIP lama yang sudah diverifikasi');
  assert.equal(result.ok,true);
  assert.equal(result.status,'Aktif');
  assert.equal(result.telegramInviteSkipped,true);
  assert.equal(result.inviteQueued,false);
  assert.equal(preflightCalls,1);
  assert.equal(inviteCalls,0,'GRANT_EXISTING must never call sendVipInvite_');
  assert.equal(entitlements.rows.length,1);
  const blocked={...context,assertMpsExistingVipTelegramMember_:()=>{throw new Error('Telegram preflight rejected');}};
  blocked.getMpsVipEntitlementsSheet_=()=>({rows:[],appendRow(row){this.rows.push(row);}});
  runInNewContext(body,blocked,{timeout:1000});
  assert.throws(()=>blocked.apiAdminSetVipEntitlement('admin-session','MPS-ABCDEF12','GRANT_EXISTING','',
    'Pemulihan akun VIP lama yang sudah diverifikasi'),/Telegram preflight rejected/);
  assert.equal(blocked.getMpsVipEntitlementsSheet_().rows.length,0,'failed preflight must not write entitlement');
});
