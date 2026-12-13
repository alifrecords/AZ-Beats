# AZ BEATS — Azimxodjayev Music

DAW ichida ishlaydigan onlayn loop va sample kutubxonasi (VST3 / AU instrument).
Admin yangi loop'larni yuklaydi, obunachilar ularni Cubase, FL Studio, Ableton va
boshqa DAW'larda tempo'ga moslab darhol ishlatadi.

![Kutubxona](docs/kutubxona.png)
![AZ Modernize](docs/modernize.png)

## Imkoniyatlar

| Bo'lim | Nima qiladi |
|---|---|
| Kutubxona | Onlayn katalog, qidiruv, kategoriya, janr, "Yangi", "Bepul namunalar", "Eng yaxshilar" |
| Tempo sync | Loop DAW tempo'siga avtomatik cho'ziladi (sifatli time-stretch), choksiz aylanadi |
| Pitch | ±12 yarim ton, tonallik nomi avtomatik o'zgaradi |
| DAW'ga sudrash | Tayyor loop WAV bo'lib trekka sudrab tashlanadi |
| Pad rejimi | 8 ta pad (MIDI C1–G1), DAW bilan taktma-takt sinxron |
| AZ Modernize | O'z audiongizni import qilish → tashxis jadvali → avto sozlama → sub, EQ, tranzient, parallel kompressiya, LUFS, True Peak limiter → A/B → eksport |
| Oflayn kesh | Yuklangan loop'lar internetsiz ham ishlaydi |

## Tariflar

| Tarif | Narx | Imkoniyat |
|---|---|---|
| Bepul | 0 | Hamma narsani tinglash, 10 tagacha loop DAW'da, "Bepul" belgili loop'lar cheksiz, Modernize: faqat tashxis |
| Start | 25 000 so'm / oy | Butun kutubxona, Modernize oyiga 5 fayl |
| PRO | 50 000 so'm / oy | Hammasi cheksiz, yangiliklarga 3 kun oldin kirish |
| PRO yillik | 300 000 so'm | PRO, 365 kun |

## Plaginni o'rnatish (Windows)

1. GitHub → **Actions** → oxirgi yashil "Build AZ BEATS plug-in" → pastdagi **AZ-BEATS-Windows** arxivini yuklab oling.
2. `AZ BEATS.vst3` papkasini `C:\Program Files\Common Files\VST3\` ga ko'chiring.
3. DAW'da plaginlarni qayta skanerlang va **instrument trek** sifatida "AZ BEATS"ni oching.

macOS uchun **AZ-BEATS-macOS** arxivi: `.vst3` → `~/Library/Audio/Plug-Ins/VST3/`, `.component` → `~/Library/Audio/Plug-Ins/Components/`.

## Admin: birinchi sozlash (bir marta)

1. **Repo Public bo'lsin** — plagin kutubxonani `raw.githubusercontent.com` orqali yuklaydi.
2. **GitHub Pages**: Settings → Pages → Branch `main` / `(root)` → Save.
   Admin panel manzili: `https://alifrecords.github.io/AZ-Beats/admin/`
3. **Token**: GitHub → Settings → Developer settings → Fine-grained tokens →
   faqat `AZ-Beats` repo, **Contents: Read and write**. Admin panel → Sozlamalar → tokenni qo'ying.
4. **Kalitlar juftligi**: Admin panel → Kalitlar → "Yangi juftlik yaratish".
   - Maxfiy kalit faqat brauzeringizda qoladi, zaxira JSON fayli yuklab olinadi — **xavfsiz saqlang**.
   - Ochiq kalit `config/license_public_key.txt` ga yoziladi va plagin avtomatik qayta yig'iladi.

## Admin: har kungi ish

| Ish | Qayerda |
|---|---|
| Yangi loop yuklash | Admin panel → Yuklash (kategoriya, janr, Bepul / Namuna belgilari) |
| BPM, tonallik, takt | GitHub Actions o'zi aniqlaydi (fayl nomida bo'lsa, o'sha olinadi: `Az - Doira 104 Am.wav`) |
| Bepul qilish / namunaga qo'yish | Admin panel → Kutubxona → katakchalar → "O'zgarishlarni saqlash" |
| Bepul limitni o'zgartirish | Admin panel → Sozlamalar |
| To'lovdan keyin kalit berish | Admin panel → Kalitlar → foydalanuvchi, tarif, muddat → "Telegram xabari bilan nusxa" |

Kalit 30 kun (yillik — 365 kun) amal qiladi. Muddat tugasa, plagin avtomatik Bepul tarifga o'tadi.

## Obuna serveri (AZ BEAT va AZ BEATS) — to'lov, avtomatik faollashtirish, statistika

Ish tartibi: foydalanuvchi plaginda **DEMO** tugmasi → tarif → to'lov sahifasi (`/pay/`) → ism, aloqa, Qurilma ID →
admin panel **Obunalar** bo'limida so'rov paydo bo'ladi (Telegram ulangan bo'lsa xabar ham keladi) → pul tushgach **Tasdiqlash** →
kalit ism bilan yaratiladi (`BT-ALIJON-2612-7F3A`) va brauzerda imzolanadi → plagin 1 daqiqa ichida o'zi PRO bo'ladi.

| Bo'lim | Nima bor |
|---|---|
| Obunalar | To'lov so'rovlari, obunachilar (faol / tugayapti / tugagan / bekor), uzaytirish, bekor qilish, CSV, narxlar va karta rekvizitlari |
| Tahlil | Faol obunachi, oylik daromad (MRR), konversiya, kunlik faol foydalanuvchilar, eng ko'p ishlatiladigan funksiyalar (o'sish/pasayish), DEMO qulflari (nimaga pul to'lashga tayyor), kam ishlatiladigan funksiyalar, DAW'lar, versiyalar, fikrlar, avtomatik xulosa |

Bir martalik sozlash:

1. Cloudflare → My Profile → API Tokens → **Create Token** → "Edit Cloudflare Workers" shabloni, ruxsatlarga **D1: Edit** qo'shing.
2. AZ-Beats repo → Settings → Secrets and variables → Actions → yangi sirlar:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ADMIN_TOKEN` (o'zingiz o'ylagan uzun parol),
   ixtiyoriy: `TG_BOT_TOKEN` + `TG_CHAT_ID` (so'rov va fikrlar Telegramga keladi).
3. Actions → **AZ server (Cloudflare Worker)** → Run workflow. Server manzili `config/server.json` ga o'zi yoziladi.
4. Admin panel → Sozlamalar → Obuna serveri → admin paroli (`ADMIN_TOKEN`) → Saqlash.
5. Obunalar → Narxlar va to'lov rekvizitlari → karta raqami → Saqlash.

AZ BEAT DEMO: 8 pad, 2 pattern sloti, 8 ta uslub. PRO: 20 pad, Slice, Pattern → MIDI, MIDI sudrash, Humanize, M.A.R.I.O.,
barcha uslublar, o'z sample'lari, kit ochish/saqlash, 12 slot. Statistika anonim, plagin Akkaunt oynasida o'chiriladi.

## Texnik

- JUCE 8.0.4, C++17, CMake. Time-stretch: Signalsmith Stretch (MIT).
- Litsenziya: RSA-2048 imzo (SHA-256), plagin faqat ochiq kalit bilan tekshiradi.
- Kutubxona: `library/files/<Kategoriya>/<fayl>.flac`, `library/meta.json` (admin), `library/catalog.json` (avto).
- Lokal test: `cmake -B build -DAZ_BUILD_TESTS=ON && cmake --build build --target AZBetasTest`
  - `AZBetasTest analyse file.wav` — tashxis
  - `AZBetasTest modernize in.wav out.wav [uslub 0-5]`
  - `AZBetasTest verify <kalit>`

## Cheklovlar (hozirgi versiya)

- Loop fayllari public repoda turadi: tinglash bepul bo'lgani uchun bu maqsadga mos, lekin texnik biluvchi odam fayllarni to'g'ridan-to'g'ri yuklab olishi mumkin.
- Bepul limit hisoblagichi foydalanuvchi kompyuterida saqlanadi.
- Kalitlar oflayn tekshiriladi: obunani muddatidan oldin bekor qilish imkoni yo'q, kalit muddati tugashini kutish kerak.
- macOS versiyasi imzolanmagan (Apple Developer kerak).

Kuchliroq himoya kerak bo'lsa (fayllarni yopiq serverda saqlash, onlayn tekshiruv) — keyingi bosqichda Cloudflare Worker qo'shiladi.
