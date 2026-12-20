// CI: patch icon VIP + subsystem console vao exe pkg (rcedit lam hong payload, patch .rsrc truc tiep)
const fs = require('fs');
const f = 'dist/vip-unlock.exe';
const buf = fs.readFileSync(f);
const pe = buf.readUInt32LE(0x3C);
const nSec = buf.readUInt16LE(pe + 6), opt = buf.readUInt16LE(pe + 20);
const secStart = pe + 24 + opt;
let rsrc = null;
for (let i = 0; i < nSec; i++) {
  const o = secStart + i * 40;
  if (buf.slice(o, o + 8).toString().replace(/\0/g, '') === '.rsrc') {
    rsrc = { rp: buf.readUInt32LE(o + 20), vs: buf.readUInt32LE(o + 16), va: buf.readUInt32LE(o + 12) };
  }
}
if (!rsrc) throw new Error('no .rsrc section');
const P = rsrc.rp, RVA = rsrc.va;
const rs = buf.slice(P, P + rsrc.vs);
function readDir(off) {
  const named = rs.readUInt16LE(off + 12), unnamed = rs.readUInt16LE(off + 14);
  const out = [];
  for (let i = 0; i < named + unnamed; i++) {
    const e = off + 16 + i * 8;
    out.push({ id: rs.readUInt32LE(e), off: rs.readUInt32LE(e + 4) & 0x7fffffff });
  }
  return out;
}
const out = Buffer.from(buf);
const { execSync } = require('child_process');
execSync('powershell -NoProfile -ExecutionPolicy Bypass -File mkbmp-ci.ps1');
const dib = fs.readFileSync('icon32.bmp'); // BITMAPINFOHEADER(40) + pixels 32x32x4 + AND mask = 4264B

const root = readDir(0);
const icons = {}; let grpDe = null;
for (const t of root) {
  if (!t.off) continue;
  for (const n of readDir(t.off)) {
    const de = readDir(n.off)[0].off; // data entry phang: rva@de, size@de+4 (offset trong .rsrc)
    if (t.id === 3) icons[n.id] = de;
    if (t.id === 14) grpDe = de;
  }
}
if (!icons[6]) throw new Error('icon slot 6 missing');

// 1) icon 6: ghi DIB vung data hien tai (40138B du cho 4264B), cap nhat size o P+de+4
const ic6 = icons[6];
const foff6 = P + (rs.readUInt32LE(ic6) - RVA);
if (foff6 + dib.length > P + rsrc.vs) throw new Error('khong du cho trong .rsrc');
out.writeUInt32LE(dib.length, P + ic6 + 4);
dib.copy(out, foff6);

// 2) zero size icon 1-5 de Windows chi con icon 6
for (const id of [1, 2, 3, 4, 5]) if (icons[id]) out.writeUInt32LE(0, P + icons[id] + 4);

// 3) group icon (RT_GROUP_ICON): viet lai ICO directory 1 entry tro den icon 6 ngay tai data cu
const grpSize = rs.readUInt32LE(grpDe + 4);
const foffG = P + (rs.readUInt32LE(grpDe) - RVA);
const g = Buffer.alloc(grpSize);
g.writeUInt16LE(0, 0); g.writeUInt16LE(1, 2); g.writeUInt16LE(1, 4); // reserved, type=icon, count=1
g.writeUInt8(32, 6); g.writeUInt8(32, 7);   // width, height
g.writeUInt16LE(1, 10);                      // planes
g.writeUInt16LE(32, 12);                     // bit count
g.writeUInt32LE(dib.length, 14);             // bytes in resource
g.writeUInt16LE(6, 18);                      // icon resource id
out.writeUInt32LE(g.length, P + grpDe + 4);
g.copy(out, foffG);

// 4) ép subsystem ve 3 (console) — pkg tren runner Windows sinh exe subsystem 0
out.writeUInt16LE(3, pe + 24 + 68);
fs.writeFileSync(f, out);
console.log('icon patched: icon6@' + foff6 + ' len ' + dib.length + ', group@' + foffG + ', subsystem ' + out.readUInt16LE(pe + 24 + 68));
