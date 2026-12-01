import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('../../candidates/Code.gs',import.meta.url),'utf8');
function fn(name){
  const start=code.indexOf('function '+name+'(');
  assert.ok(start>=0,'missing '+name);
  const next=code.indexOf('\nfunction ',start+10);
  return code.slice(start,next<0?code.length:next);
}
test('01 complete candidate backend parses as V8',()=>assert.doesNotThrow(()=>new vm.Script(code)));
test('02 preview endpoint exists',()=>assert.match(code,/function apiClaimPreview\(payload\)/));
test('03 Application Ref format is strictly validated',()=>assert.match(fn('apiClaimPreview'),/MPS-APP-\[A-F0-9\]\{20\}/));
test('04 Telegram username is normalized and validated',()=>assert.match(fn('previewNormUser_'),/\[a-z0-9_\]\{5,32\}/));
test('05 preview is configured as a ten-minute one-time view',()=>{assert.match(code,/seconds:\s*600/);assert.match(fn('apiClaimPreview'),/pack\.oneTime\s*=\s*true/);});
test('06 preview applicant status uses an explicit allow-list',()=>assert.match(code,/allowedApplicantStatus:\s*\[/));
test('07 approved and active statuses are blocked',()=>assert.match(code,/blockedApplicantStatus:\s*\[[^\]]*'Berhasil'/));
test('08 Telegram username is optional after bot verification',()=>assert.match(code,/requireTelegramUsername:\s*false/));
test('08b Telegram bot verification and numeric Telegram User ID are mandatory before preview',()=>{const f=fn('apiClaimPreview');assert.match(f,/app\[10\].*!==\s*'Terverifikasi'/);assert.match(f,/app\[11\]/);assert.match(f,/PV-TGID-/);});
test('08c Telegram verification accepts an initial application before payment',()=>{const f=fn('verifyTelegramApplication_');assert.match(f,/Menunggu Pembayaran/);assert.match(f,/Menunggu Deposit/);assert.match(f,/isPrePaymentStatus/);});
test('08d initial registration issues a bot verification link',()=>{const f=fn('registerMember_');assert.match(f,/createMemberTelegramLink_\('',applicationRef/);assert.match(f,/telegramUrl:telegramLink\.url/);});
test('09 applicants with an issued Member ID are rejected',()=>assert.match(fn('apiClaimPreview'),/if\s*\(String\(app\[8\]\s*\|\|\s*''\)\.trim\(\)\)\s*return deny/));
test('10 server ledger keys include application and Telegram identity',()=>{const f=fn('apiClaimPreview');assert.match(f,/PV-APP-/);assert.match(f,/PV-TG-/);});
test('11 verified Telegram identity and device can add anti-reuse keys',()=>{const f=fn('apiClaimPreview');assert.match(f,/PV-TGID-/);assert.match(f,/PV-DEV-/);});
test('12 claim check and write are protected by ScriptLock',()=>{const f=fn('apiClaimPreview');assert.match(f,/LockService\.getScriptLock\(\)/);assert.match(f,/lock\.waitLock\(/);assert.match(f,/lock\.releaseLock\(\)/);});
test('13 server rate limits cover global, application and device attempts',()=>{const f=fn('apiClaimPreview');assert.match(f,/mps_preview_global/);assert.match(f,/mps_preview_ref_/);assert.match(f,/mps_preview_dev_/);});
test('14 ledger is checked and written before preview payload is returned',()=>{const f=fn('apiClaimPreview');assert.ok(f.indexOf('getDisplayValues')<f.indexOf('setValues'));assert.ok(f.indexOf('setValues')<f.indexOf('return pack'));assert.match(f,/SpreadsheetApp\.flush\(\)/);});
test('15 client request IDs cannot forge server-reserved PV or WHEEL keys',()=>{const source=fn('cleanRequestId_');const context={};vm.createContext(context);vm.runInContext(source,context);assert.equal(context.cleanRequestId_('PV-FAKE-123456789'), '');assert.equal(context.cleanRequestId_('WHEEL-FAKE-123456789'), '');assert.equal(context.cleanRequestId_('CLIENT-REQUEST-123456'), 'CLIENT-REQUEST-123456');});
