const fs = require('fs');
const buf = fs.readFileSync('dist/base.exe');
const P = 57213440, RVA = 60125184, RS_END = P + 142336;
const rs = buf.slice(P, P + 141944);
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
const bmp = fs.readFileSync('icon32.bmp');
const dirE = Buffer.alloc(18);
dirE.writeUInt16LE(32, 0); dirE.writeUInt16LE(32, 2); dirE.writeUInt16LE(1, 6); dirE.writeUInt16LE(32, 8);
dirE.writeUInt32LE(bmp.length, 10); dirE.writeUInt32LE(22, 14);
const iconData = Buffer.concat([dirE.slice(0, 16), bmp]);
const root = readDir(0);
const icons = {};
let grpDe = null;
for (const t of root) {
  if (!t.off) continue;
  for (const n of readDir(t.off)) {
    const de = readDir(n.off)[0].off;
    if (t.id === 3) icons[n.id] = de;
    if (t.id === 14) grpDe = de;
  }
}
// 1) icon 6 = BMP 32x32 tai slot hien tai (40138B du), data nam ngay sau data entry
const de6 = icons[6];
const rva6 = rs.readUInt32LE(de6);
const foff6 = P + (rva6 - RVA);
out.writeUInt32LE(iconData.length, de6 + 4);
iconData.copy(out, foff6);
console.log('icon6 data ghi tai file off', foff6, 'len', iconData.length, 'con trong:', RS_END - (foff6 + iconData.length));
// 2) group data: ghi vung TRONG CUNG resource section, ngay sau data icon6 neu du, khong thi tai rsc end-200
const grp = Buffer.alloc(18);
grp.writeUInt16LE(1, 0); grp.writeUInt16LE(0, 2); grp.writeUInt32LE(6, 4); grp.writeUInt16LE(1, 8); grp.writeUInt16LE(0, 10); grp.writeUInt32LE(30, 12);
const grpData = Buffer.concat([grp, dirE.slice(0, 16), bmp]);
// tim vung trong: bat dau tu cuoi resource section lui
const grpFOff = RS_END - 4096; // 4KB truoc het rsrc
// dam bao khong trung data hien tai (icon6 ket thuc o foff6+len)
if (grpFOff < foff6 + iconData.length) throw new Error('het cho');
out.writeUInt32LE(grpData.length, grpDe + 4);
const deBuf = Buffer.alloc(16);
deBuf.writeUInt32LE((RVA + (grpFOff - P)) >>> 0, 0);
deBuf.writeUInt32LE(grpData.length, 4);
deBuf.copy(out, grpDe + 16);
grpData.copy(out, grpFOff);
// 3) zero 5 icon khac
for (const id of [1, 2, 3, 4, 5]) out.writeUInt32LE(0, icons[id] + 4);
fs.writeFileSync('dist/vip-unlock.exe', out);
console.log('done');
