// CI: patch icon VIP vao exe pkg (rcedit lam hong payload, patch resource section truc tiep)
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
    rsrc = { rp: buf.readUInt32LE(o + 20), rs: buf.readUInt32LE(o + 16), vs: buf.readUInt32LE(o + 8), va: buf.readUInt32LE(o + 12) };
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
// BMP 32x32 tu icon.png (PNG-in-ICO khong duoc Windows loader chiu voi pkg exe)
const { execSync } = require('child_process');
execSync('powershell -NoProfile -ExecutionPolicy Bypass -File mkbmp-ci.ps1');
const bmp = fs.readFileSync('icon32.bmp');
const dirE = Buffer.alloc(18);
dirE.writeUInt16LE(32, 0); dirE.writeUInt16LE(32, 2); dirE.writeUInt16LE(1, 6); dirE.writeUInt16LE(32, 8);
dirE.writeUInt32LE(bmp.length, 10); dirE.writeUInt32LE(22, 14);
const iconData = Buffer.concat([dirE.slice(0, 16), bmp]);
const root = readDir(0);
const icons = {}; let grpDe = null;
for (const t of root) {
  if (!t.off) continue;
  for (const n of readDir(t.off)) {
    const de = readDir(n.off)[0].off;
    if (t.id === 3) icons[n.id] = { de, rva: rs.readUInt32LE(de), size: rs.readUInt32LE(de + 4) };
    if (t.id === 14) grpDe = { de, rva: rs.readUInt32LE(de), size: rs.readUInt32LE(de + 4) };
  }
}
if (!icons[6]) throw new Error('icon slot 6 missing');
const ic6 = icons[6];
// ghi BMP vao data that cua icon6 (foff = P + (rva - RVA))
out.writeUInt32LE(iconData.length, ic6.de + 4);
iconData.copy(out, P + (ic6.rva - RVA));
// group 1 icon -> id 6; group data dat trong vung data icon6 (khong dong manifest)
const grp = Buffer.alloc(18);
grp.writeUInt16LE(1, 0); grp.writeUInt16LE(0, 2); grp.writeUInt32LE(6, 4); grp.writeUInt16LE(1, 8); grp.writeUInt16LE(0, 10); grp.writeUInt32LE(30, 12);
const grpData = Buffer.concat([grp, dirE.slice(0, 16), bmp]);
const grpOff = P + (ic6.rva - RVA) + iconData.length;
out.writeUInt32LE(grpData.length, grpDe.de + 4);
const deBuf = Buffer.alloc(16);
deBuf.writeUInt32LE((RVA + (grpOff - P)) >>> 0, 0);
deBuf.writeUInt32LE(grpData.length, 4);
deBuf.copy(out, grpDe.de + 16);
grpData.copy(out, grpOff);
for (const id of [1, 2, 3, 4, 5]) if (icons[id]) out.writeUInt32LE(0, icons[id].de + 4);
fs.writeFileSync(f, out);
// ép subsystem ve 3 (console) — pkg tren runner Windows sinh exe subsystem 0
out.writeUInt16LE(3, out.readUInt32LE(0x3C) + 24 + 68);
console.log('icon patched, subsystem:', out.readUInt16LE(out.readUInt32LE(0x3C) + 24 + 68));

