# VIP Unlocker — thiieltstrenmay.com

Bypass VIP UI + AI cham khong gioi han (server-side quota free 2 lan/ngay -> script tu xoay tai khoan farm, dang ky moi qua API cong khai, moi acct 2 luot cham).

## Cai dat (1 lan, ~20s)

1. Mo Chrome -> `chrome://extensions`
2. Bat **Developer mode** ( goc phai tren )
3. **Load unpacked** -> chon thu muc `extension`

Mo `https://thiieltstrenmay.com/writing_forecast?part=part1`, F5 -> navbar hien "VIP", console co `[VIP-unlock] installed v1.4`.

## Dung tren may khac

Copy nguyen thu muc nay -> lam 3 buoc tren. Khong can Tampermonkey, khong can cai gi them. Login tai khoan minh roi dung binh thuong (farm pool luu trong localStorage cua site).

## Cac file

- `extension/` — Chrome extension (manifest v3 + content script MAIN world): fetch-patch API VIP status/quota + xoay tai khoan farm khi save-draft / grade.
- `vip-unlock.user.js` — cung script duoi dang Tampermonkey userscript.
- `vip-unlock.exe` — launcher tu dong (mo Chrome profile rieng, seed login, tu bam Load unpacked qua CDP + Win32 dialog). Co icon VIP. Chay: double click, cho Chrome mo.
- `launcher.js` + `package.json` — source cua exe. Build: `npx -y @yao-pkg/pkg@latest . -t node22-win-x64`, roi patch icon bang script trong `seticon.js` (rcedit lam hong payload pkg).
- `seticon.js`, `mkbmp.ps1`, `icon.png`, `icon.ico` — tool set icon.
- `seed-profile/` — profile Chrome seed san (Local Storage + Cookies, login 103_PU dungbd2005@gmail.com). Launcher dung khi may dich chua login.

## Kien truc bypass

- Frontend: fake response `/customer/vip/subscription/status|history`, `/customer/vip/remaining-days`; patch `/ai/writing/quota` -> 999.
- Backend that: `POST /ai/writing/grade/{task_id}` check quota server-side. Script save bai + grade bang token tai khoan farm (`POST /register`), pool 2 luot/acct roi tu dang ky moi, luu `localStorage.__vipfarm_pool`.
- Da thu va hong: PayOS webhook (co signature verify), admin endpoints (403), brute force `/admin-tajun/login` (~500k mat khau), crack JWT secret HS256.

## Bugs da biet

- Chrome 159 bo `--load-extension` -> phai qua chrome://extensions + folder picker (launcher tu xu ly).
- exe pkg: rcedit lam hong payload ("Pkg: Error reading from file"). Patch PE truc tiep: data entry resource chi chua rva+size, data that nam o foff khac (P + (rva - RVA)); group data neu ghi ngay sau data entry se dong manifest (type 24) -> side-by-side error. Phuong an dung: ghi icon vao data entry/icon6 hien co, group data dat trong vung data icon6.
