// VIP Unlock Launcher v2.1 — exe tu dong: mo Chrome, cai extension vao profile rieng, mo site.
const { execSync, spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const PORT = 9222;
const URL = 'https://thiieltstrenmay.com/writing_forecast?part=part1';
const APPDIR = path.join(process.env.LOCALAPPDATA || '.', 'vip-unlock');
const UDDIR = path.join(APPDIR, 'UserData');
const VERFILE = path.join(APPDIR, 'version.txt');
const VERSION = '1.4.1';

function chromePath() {
  const cands = [
    (process.env['PROGRAMFILES'] || '') + '\\Google\\Chrome\\Application\\chrome.exe',
    (process.env['PROGRAMFILES(X86)'] || '') + '\\Google\\Chrome\\Application\\chrome.exe',
    (process.env.LOCALAPPDATA || '') + '\\Google\\Chrome\\Application\\chrome.exe',
    (process.env['PROGRAMFILES'] || '') + '\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of cands) if (c && fs.existsSync(c)) return c;
  console.error('Khong tim thay Chrome/Edge.');
  process.exit(1);
}
function killChrome() {
  try { execSync('taskkill /IM chrome.exe /F', { stdio: 'ignore' }); } catch (e) {}
}
function copyTree(src, dest) {
  if (!fs.existsSync(src)) return;
  if (fs.statSync(src).isFile()) { fs.mkdirSync(path.dirname(dest), { recursive: true }); try { fs.copyFileSync(src, dest); } catch (e) {} return; }
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) copyTree(path.join(src, e.name), path.join(dest, e.name));
}
function httpGet(p) {
  return new Promise((res, rej) => http.get({ host: '127.0.0.1', port: PORT, path: p, timeout: 3000 }, r => {
    let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
  }).on('error', rej));
}

async function cdpEval(wsUrl, expression, awaitPromise) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = {};
  const send = (method, params) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  ws.onmessage = m => { let j; try { j = JSON.parse(m.data); } catch (e) { return; } if (j.id && pend[j.id]) { pend[j.id](j.result || j); delete pend[j.id]; } };
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: !!awaitPromise });
  ws.close();
  return r;
}

// tu dong dien vao hop thoại chon thu muc cua Chrome
const PICK_PS = `
Add-Type @"
using System;using System.Text;using System.Runtime.InteropServices;
public class PK {
  public delegate bool EnumDll(IntPtr h, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int SetWindowText(IntPtr h, string s);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, EnumDll cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumDll cb, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int msg, IntPtr w, IntPtr l);
}
"@
$extdir = $args[0]
$dialogs = New-Object Collections.ArrayList
$topCb = [PK+EnumDll]{ param($h,$l)
  $cls = New-Object Text.StringBuilder 64; [void][PK]::GetClassName($h,$cls,64)
  if ($cls.ToString() -eq '#32770') {
    $txt = New-Object Text.StringBuilder 512; [void][PK]::GetWindowText($h,$txt,512)
    if ($txt.ToString() -like '*extension directory*') { [void]$dialogs.Add($h) } }
  return $true }
[void][PK]::EnumWindows($topCb, [IntPtr]::Zero)
foreach ($dlg in $dialogs) {
  $editH = [IntPtr]::Zero; $btnH = [IntPtr]::Zero; $inFolder = $false
  $childCb = [PK+EnumDll]{ param($h,$l)
    $cls = New-Object Text.StringBuilder 64; [void][PK]::GetClassName($h,$cls,64)
    $txt = New-Object Text.StringBuilder 512; [void][PK]::GetWindowText($h,$txt,512)
    $cn = $cls.ToString(); $tn = $txt.ToString()
    if ($cn -eq 'Static' -and $tn -eq 'Folder:') { $script:inFolder = $true }
    if ($cn -eq 'Edit' -and $tn -eq '' -and $script:inFolder -and $script:editH -eq [IntPtr]::Zero) { $script:editH = $h }
    if ($cn -eq 'Button' -and $tn -like '*Select Folder*') { $script:btnH = $h }
    return $true }
  [void][PK]::EnumChildWindows($dlg, $childCb, [IntPtr]::Zero)
  if ($editH -ne [IntPtr]::Zero) {
    [void][PK]::SetForegroundWindow($dlg); Start-Sleep -Milliseconds 300
    [void][PK]::SetWindowText($editH, $extdir); Start-Sleep -Milliseconds 300
    [void][PK]::SendMessage($btnH, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) }
}`;

(async () => {
  // 1) cai/cap nhat extension (manifest + content.js nam ngay trong APPDIR)
  let curVer = '';
  try { curVer = fs.readFileSync(VERFILE, 'utf8').trim(); } catch (e) {}
  if (curVer !== VERSION) {
    copyTree(path.join(__dirname, 'vip-ext', 'manifest.json'), path.join(APPDIR, 'manifest.json'));
    copyTree(path.join(__dirname, 'vip-ext', 'content.js'), path.join(APPDIR, 'content.js'));
    fs.writeFileSync(VERFILE, VERSION);
    console.log('Da cai extension v' + VERSION);
  }

  killChrome();
  execSync('ping -n 3 127.0.0.1 >nul', { stdio: 'ignore' });

  // 2) seed profile lan dau (login + farm pool)
  if (!fs.existsSync(path.join(UDDIR, 'Default', 'Local Storage'))) {
    const real = path.join(process.env.LOCALAPPDATA || '.', 'Google', 'Chrome', 'User Data');
    const src = fs.existsSync(path.join(real, 'Default', 'Local Storage')) ? real : path.join(__dirname, 'seed');
    copyTree(path.join(src, 'Local State'), path.join(UDDIR, 'Local State'));
    copyTree(path.join(src, 'Default', 'Local Storage'), path.join(UDDIR, 'Default', 'Local Storage'));
    copyTree(path.join(src, 'Default', 'Network', 'Cookies'), path.join(UDDIR, 'Default', 'Network', 'Cookies'));
    console.log('Da seed profile (login) tu: ' + src);
  }

  // 3) mo Chrome
  spawn(chromePath(), [
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + UDDIR,
    '--profile-directory=Default',
    '--no-first-run',
    '--no-default-browser-check',
    'chrome://extensions',
  ], { detached: true, stdio: 'ignore' }).unref();

  // cho CDP len
  let ok = false;
  for (let i = 0; i < 20 && !ok; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try { await httpGet('/json/version'); ok = true; } catch (e) {}
  }
  if (!ok) { console.log('Chrome khong len. Thu chay lai.'); process.exit(1); }

  // 4) tim tab chrome://extensions, bat dev mode, mo picker
  // 4) tim tab chrome://extensions (neu khong co, dieu huong tab bat ky vao do), bat dev mode
  let tabs = [], extTab = null;
  for (let i = 0; i < 30 && !extTab; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try { tabs = await httpGet('/json/list'); } catch (e) { continue; }
    extTab = tabs.find(t => t.url.startsWith('chrome://extensions'));
    if (extTab) break;
    const anyPage = tabs.find(t => t.type === 'page');
    if (anyPage) {
      const ws2 = new WebSocket(anyPage.webSocketDebuggerUrl);
      await new Promise(rr => { ws2.onopen = rr; });
      ws2.send(JSON.stringify({ id: 1, method: 'Page.enable' }));
      ws2.send(JSON.stringify({ id: 2, method: 'Page.navigate', params: { url: 'chrome://extensions' } }));
      ws2.close();
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  if (!extTab) { console.log('Khong mo duoc tab Chrome.'); process.exit(1); }
  await cdpEval(extTab.webSocketDebuggerUrl, `document.querySelector('extensions-manager') ? (()=>{const tb=document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-toolbar');const d=tb.shadowRoot.querySelector('#devMode');if(!d.checked)d.click();})() : 'wait'`);

  // kiem tra extension da tai chua (lan chay sau se co san, khong can picker)
  let loaded = await cdpEval(extTab.webSocketDebuggerUrl, `chrome.developerPrivate.getExtensionsInfo({}).then(infos => infos.some(i => i.path && i.path.indexOf('vip-unlock') !== -1) ? 'YES' : 'NO')`, true);
  if (loaded.result.value !== 'YES') {
    let pos = null;
    for (let i = 0; i < 10 && !pos; i++) {
      const r = await cdpEval(extTab.webSocketDebuggerUrl, `(() => { try { const btn = document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-toolbar').shadowRoot.querySelector('#loadUnpacked'); if (!btn) return null; const rect = btn.getBoundingClientRect(); return JSON.stringify({x: rect.x + rect.width/2, y: rect.y + rect.height/2}); } catch (e) { return null; } })()`);
      if (r && r.result && r.result.value) { try { pos = JSON.parse(r.result.value); } catch (e) {} }
      if (!pos) await new Promise(rr => setTimeout(rr, 1500));
    }
    if (!pos) { console.log('Khong tim thay nut Load unpacked.'); process.exit(1); }
    const ws = new WebSocket(extTab.webSocketDebuggerUrl);
    await new Promise(rr => { ws.onopen = rr; });
    let id = 0; const pend = {};
    const send = (method, params) => new Promise(rr => { const i = ++id; pend[i] = rr; ws.send(JSON.stringify({ id: i, method, params })); });
    ws.onmessage = m => { let j; try { j = JSON.parse(m.data); } catch (e) { return; } if (j.id && pend[j.id]) { pend[j.id](j.result || j); delete pend[j.id]; } };
    await send('Page.enable');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
    ws.close();
    await new Promise(r => setTimeout(r, 2500));
    spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', PICK_PS, APPDIR], { encoding: 'utf8' });
    await new Promise(r => setTimeout(r, 3000));
  }

  // 5) retry neu load fail (phong when), roi mo site
  tabs = await httpGet('/json/list');
  extTab = tabs.find(t => t.url.startsWith('chrome://extensions')) || extTab;
  await cdpEval(extTab.webSocketDebuggerUrl, `(() => {
    function findRetry(root) {
      for (const e of root.querySelectorAll('*')) {
        if (e.shadowRoot) { const f = findRetry(e.shadowRoot); if (f) return f; }
        if ((e.tagName === 'CR-BUTTON' || e.tagName === 'BUTTON') && e.textContent.trim().toLowerCase() === 'retry') return e;
      }
      return null;
    }
    const b = findRetry(document); if (b) b.click();
  })()`);
  await new Promise(r => setTimeout(r, 2000));

  // tim tab site hoac mo moi
  tabs = await httpGet('/json/list');
  const siteTab = tabs.find(t => t.type === 'page' && t.url.includes('thiieltstrenmay'));
  if (siteTab) {
    await cdpEval(siteTab.webSocketDebuggerUrl, 'location.reload()');
  } else {
    const ws = new WebSocket(extTab.webSocketDebuggerUrl);
    await new Promise(rr => { ws.onopen = rr; });
    let id = 0; const pend = {};
    const send = (method, params) => new Promise(rr => { const i = ++id; pend[i] = rr; ws.send(JSON.stringify({ id: i, method, params })); });
    ws.onmessage = m => { let j; try { j = JSON.parse(m.data); } catch (e) { return; } if (j.id && pend[j.id]) { pend[j.id](j.result || j); delete pend[j.id]; } };
    await send('Page.enable');
    await send('Page.navigate', { url: URL });
    ws.close();
  }

  // 6) verify script chay
  let verified = 'CHUA';
  for (let i = 0; i < 10; i++) {
    await new Promise(r => setTimeout(r, 1500));
    tabs = await httpGet('/json/list');
    const st = tabs.find(t => t.type === 'page' && t.url.includes('thiieltstrenmay'));
    if (!st) continue;
    const vr = await cdpEval(st.webSocketDebuggerUrl, 'String(!!window.__vipUnlockLoaded)');
    if (vr.result.value === 'true') { verified = 'OK'; break; }
  }
  console.log('Xong. Script VIP: ' + (verified === 'OK' ? 'DANG CHAY — F5 trang site neu can.' : 'KHONG chay duoc — mo chrome://extensions xem loi.'));
  process.exit(0);
})().catch(e => { console.log('Loi: ' + e.message + '\\n' + e.stack); process.exit(1); });








