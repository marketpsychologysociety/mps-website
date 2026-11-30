import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const pages = [
  'about.html','announcements.html','contact.html','deposit-confirmation.html','education.html',
  'heatmap.html','index.html','join.html','news-review.html','member-portal.html','membership.html',
  'privacy.html','rebate.html','rewards.html','system.html','terms.html','journal.html'
];
const errors = [];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = file => fs.existsSync(path.join(root, file));
const check = (condition, message) => { if (!condition) errors.push(message); };

const publicConfigText = read('config.js');
check(!/(?:bot\d+:[A-Za-z0-9_-]{20,}|(?:BOT_TOKEN|WEBHOOK_SECRET|ADMIN_TOKEN|SUPER_ADMIN_TOKEN|PASSWORD|API_KEY)\s*[:=]\s*["'][^"']+["'])/i.test(publicConfigText),
  'Public config.js must not contain bot tokens, webhook secrets, admin credentials, passwords, or API keys');
const configSandbox = { window: {} };
try { new vm.Script(read('config.js'), { filename: 'config.js' }).runInNewContext(configSandbox); }
catch (error) { errors.push('config.js syntax error: ' + error.message); }
check(configSandbox.window.MPS_CONFIG?.publicCenter?.enabled === false,
  'Public Center feature flag must remain disabled until the data-only CORS transport is verified against an isolated Apps Script deployment');
const publicCenterLoader = read('js/public-center.js');
const publicCenterGuard = publicCenterLoader.indexOf('config.publicCenter.enabled !== true');
const publicCenterFetch = publicCenterLoader.indexOf('window.fetch(url.href');
const publicCenterJsonParse = publicCenterLoader.indexOf('JSON.parse(body.slice(prefix.length, -1))');
const publicCenterScriptInjection = publicCenterLoader.includes('document.createElement("script")') ||
  publicCenterLoader.includes('appendChild(script)');
check(publicCenterGuard >= 0 && publicCenterFetch > publicCenterGuard &&
  publicCenterJsonParse > publicCenterFetch && !publicCenterScriptInjection,
  'Public Center loader must fail closed and parse data-only JSON without executing cross-origin scripts');

let manifest;
try { manifest = JSON.parse(read('manifest.webmanifest')); }
catch (error) { errors.push('manifest.webmanifest is invalid JSON: ' + error.message); }

if (manifest) {
  check(manifest.name === 'Market Psychology Society', 'Manifest name is unexpected');
  check(manifest.display === 'standalone', 'Manifest display must be standalone');
  check(manifest.scope === './', 'Manifest scope must remain repository-root relative');
  check(manifest.start_url === './index.html?source=pwa', 'Manifest start_url changed unexpectedly');
  check(Array.isArray(manifest.icons) && manifest.icons.some(icon => icon.src === './assets/mps-app-icon-512.png' && icon.sizes === '512x512'), '512px PNG app icon is missing from manifest');
  for (const icon of manifest.icons || []) check(exists(icon.src.replace(/^\.\//, '')), 'Manifest icon file missing: ' + icon.src);
}

for (const page of pages) {
  if (!exists(page)) { errors.push('Missing page: ' + page); continue; }
  const html = read(page);
  check(!html.includes("\\\\n"), page + ': iOS install instructions contain a double-escaped newline');
  check((html.match(/rel=["']manifest["']/gi) || []).length === 1, page + ': expected exactly one manifest link');
  const appleTouchLinks = [...html.matchAll(/<link\b[^>]*rel=["']apple-touch-icon["'][^>]*>/gi)];
  check(appleTouchLinks.length === 1, page + ': expected exactly one Apple touch icon link');
  if (appleTouchLinks.length === 1) {
    const iconHref = appleTouchLinks[0][0].match(/href=["']([^"']+)["']/i)?.[1] || '';
    check(iconHref === './assets/mps-app-icon-512.png' && exists(iconHref.replace(/^\.\//, '')),
      page + ': Apple touch icon must reference the existing 512px MPS PNG icon');
  }
  check((html.match(/id=["']installMpsApp["']/gi) || []).length === 1, page + ': expected exactly one install button');
  check((html.match(/serviceWorker\.register\(/g) || []).length === 1, page + ': expected exactly one service worker registration');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(match => match[1]);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  check(duplicateIds.length === 0, page + ': duplicate IDs: ' + [...new Set(duplicateIds)].join(', '));

  const blankLinks = [...html.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)];
  for (const link of blankLinks) check(/rel=["'][^"']*noreferrer[^"']*["']/i.test(link[0]), page + ': target=_blank link missing noreferrer');

  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]).filter(code => code.trim());
  scripts.forEach((code, index) => {
    try { new vm.Script(code, { filename: page + ':inline-script-' + (index + 1) }); }
    catch (error) { errors.push(page + ': inline script ' + (index + 1) + ' syntax error: ' + error.message); }
  });

  for (const match of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)) {
    const value = match[1].trim();
    if (!value || /^(?:https?:|mailto:|tel:|javascript:|data:|#|\/\/)/i.test(value)) continue;
    const clean = value.split(/[?#]/)[0].replace(/^\.\//, '');
    if (!clean) continue;
    check(exists(clean), page + ': local asset/reference missing: ' + value);
  }
}

const legacyNewsNavPages = ['about.html','contact.html','education.html','member-portal.html','membership.html','rebate.html','rewards.html','system.html','terms.html','privacy.html'];
for (const page of legacyNewsNavPages) {
  const html = read(page);
  check(!html.includes('href="announcements.html">Market News'), page + ': legacy Market News navigation must not point to announcements');
  check(!html.includes('href="announcements.html">Economic Calendar'), page + ': static announcements page must not be labeled as a live economic calendar');
  check(html.includes('href="news-review.html"'), page + ': News & Review navigation link missing');
}

const newsReview = read('news-review.html');
check(newsReview.includes('FOMC') && newsReview.includes('CPI') && newsReview.includes('NFP'), 'News & Review must cover FOMC, CPI, and NFP macro drivers');
check(newsReview.includes('federalreserve.gov') && newsReview.includes('bls.gov') && newsReview.includes('bea.gov'), 'News & Review must link primary Fed, BLS, and BEA sources');
check(/bukan feed berita real-time/i.test(newsReview), 'News & Review must disclose that no live news feed is connected');
check(/bukan rekomendasi transaksi/i.test(newsReview), 'News & Review must include a trading-risk disclaimer');


const mainJs = read('js/main.js');
try { new vm.Script(mainJs, { filename: 'js/main.js' }); }
catch (error) { errors.push('js/main.js syntax error: ' + error.message); }
check(mainJs.includes('data-mps-session-clocks') && mainJs.includes('Asia/Tokyo') &&
  mainJs.includes('Europe/London') && mainJs.includes('America/New_York'),
  'Live session clock mounting and all three market time zones must exist');
check(mainJs.includes('mps:verified-high-impact-event') &&
  mainJs.includes("event.verified === true") && mainJs.includes("event.impact === 'high'"),
  'High-impact alarm must require an explicitly verified high-impact event');
check(mainJs.includes("event.target.closest('.mps-session-board, [data-mps-private-preview]')") &&
  mainJs.includes("['p'].includes(key)"),
  'Browser-only screenshot/print deterrents must remain scoped and present');
const journalHtml = read('journal.html');
check(journalHtml.includes('<html lang="id">') &&
  journalHtml.includes('Jurnal Perdagangan MPS') &&
  journalHtml.includes('Belum terhubung ke penyimpanan anggota'),
  'Journal landing page must be Indonesian and clearly disclose that member storage is not connected');
check(journalHtml.includes('href="member-portal.html"') &&
  journalHtml.includes('js/main.js'),
  'Journal landing page must provide a return path to the member portal and load shared navigation code');

for (const page of ['join.html', 'deposit-confirmation.html']) {
  const html = read(page);
  check(!/<form\b/i.test(html), page + ': legacy HTML form must not return');
  check(!/js\/(?:join|deposit)\.js/i.test(html), page + ': legacy form script must not return');
}

const sw = read('sw.js');
try { new vm.Script(sw, { filename: 'sw.js' }); }
catch (error) { errors.push('sw.js syntax error: ' + error.message); }
check(/const isCode=url\.pathname===/.test(sw) && /url\.pathname==='\/config\.js'/.test(sw), 'sw.js must identify only allowlisted code assets for network-first updates');
check(/if\(isCode\)[\s\S]*?await fetch\(request\)[\s\S]*?cache\.put\(request,response\.clone\(\)\)/.test(sw), 'sw.js CSS/JS network-first cache update missing');
check(/request\.method!=='GET'/.test(sw), 'sw.js must bypass non-GET requests');
check(/url\.origin!==self\.location\.origin/.test(sw), 'sw.js must bypass cross-origin requests');
check(/request\.mode==='navigate'[\s\S]*?fetch\(request\)\.catch/.test(sw), 'sw.js navigation must not use cache-first');
check(sw.indexOf("if(request.mode==='navigate')") >= 0 && sw.indexOf("if(request.mode==='navigate')") < sw.indexOf('if(url.search&&!isVersionedPublicAsset)'), 'sw.js must handle navigations before query-string cache guards');
check(/if\(url\.hash\)return/.test(sw) && /isVersionedPublicAsset/.test(sw) && /url\.searchParams\.has\('v'\)/.test(sw), 'sw.js must allow only versioned public assets while bypassing other query URLs');
check(/const PUBLIC_ASSET_PATHS=new Set\(/.test(sw) && /if\(!isPublicAsset\)return/.test(sw), 'sw.js must use an explicit public-asset path allowlist');
check(/Cache-Control/.test(sw) && /private\|no-store/.test(sw) && !/private\|no-store\|no-cache/.test(sw), 'sw.js must reject private/no-store responses while allowing network-first revalidation of public no-cache assets');
check(/keys\.filter\(key=>key\.startsWith\(CACHE_PREFIX\)&&key!==CACHE_NAME\)/.test(sw), 'sw.js must clean up only old MPS cache namespaces');

if (errors.length) {
  console.error('MPS PWA validation FAILED');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}
console.log('MPS PWA validation PASSED');
console.log('Checked ' + pages.length + ' public pages, manifest/icons, inline JavaScript, links, Join/Deposit regressions, and service-worker privacy/update rules.');
