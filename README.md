# ZeppLine (1-bosqich)

Node.js 22.13+ kerak. Tashqi paket o‘rnatish shart emas.

    cd zeppline
    npm start

Brauzerda http://localhost:3000 ni oching. Ma’lumotlar `data/zeppline.db` (SQLite) faylida saqlanadi.

Hozirgi imkoniyatlar: ro‘yxatdan o‘tish va kirish, shaxsiy chatlar, real vaqt xabarlari (SSE), tanlovlar (ovoz berish, muddat, sabablar).
Keyingi bosqichlar: hikoyalar, guruhlar, fayllar, bildirishnomalar, ZeppLine’ning qolgan funksiyalari.

Asosiy sahifa: `public/index.html` (ZeppLine-1212). Eski 1-bosqich interfeysi `public/legacy.html` da (http://localhost:3000/legacy.html).

Yangi interfeys (`public/index.html`) ma’lumotlarni shu serverdagi SQLite ga yozadi: `public/js/claude-local.js` sahifadagi `claude.use('db')` / `claude.use('assets')` ni `server/docstore.js` ga ulaydi. Yuklangan fayllar `data/assets/` da. Server odatda faqat `127.0.0.1` da tinglaydi; boshqa qurilmadan ochish uchun `HOST=0.0.0.0 npm start`.

## Tadbirlar, vazifalar va eslatmalar

Bu bo‘limlar `public/js/workspace-*.js` va `public/css/workspace.css` da. Mavjud ma’lumotlar va kalitlar o‘zgarishsiz ishlaydi.

- **Tadbirlar**: oy / hafta / kun / ro‘yxat ko‘rinishlari, keyingi tadbir uchun teskari hisob, ishtirokchilar, tadbir chati, takrorlanuvchi tadbirlar (kunlik / haftalik / oylik / yillik), eslatmalar (brauzer bildirishnomasi + ogohlantirish).
- **Vazifalar**: Doska (4 ustun, sudrab-tashlash) va ro‘yxat ko‘rinishi, pastki vazifalar, ustuvorlik, muddat, mas’ul shaxslar, bajarilish foizi.
- **Eslatmalar**: boy matn muharriri, papkalar, teglar, qadalgan eslatmalar, chek-ro‘yxatlar, ilovalar (15 MB gacha), ovozli eslatmalar, shablonlar.

Qo‘shimcha saqlash joylari:
- `localStorage`: `zl_note_folders`, `zl_ev_chat` (tadbir chati, faqat shu qurilmada), `zl_ev_fired` (yuborilgan eslatmalar), `zl_ws_prefs` (ko‘rinish sozlamalari).
- IndexedDB `zeppline-workspace` (`blobs` do‘koni): ilova fayllari va ovozli eslatmalar. Bular faqat cookie rozilik `all` bo‘lganda saqlanadi.

Ma’lum cheklovlar: tadbir chati hozircha brauzer ichida saqlanadi va foydalanuvchilar o‘rtasida real vaqtda sinxronlanmaydi; takrorlanuvchi tadbirni tahrirlash butun seriyaga ta’sir qiladi.

## Do‘stlar, tavsiyalar va bildirishnomalar

`public/js/friends.js` (sahifaning oxirida yuklanadi). Bu yerda:

- **Sizni tanishi mumkin**: quyidagilar asosida tavsiya beriladi — siz kontaktga saqlagan email yoki username (odam hali ro‘yxatdan o‘tmagan bo‘lsa ham, u ro‘yxatdan o‘tganda darhol ko‘rinadi), sizni kontaktiga qo‘shgan odamlar, umumiy do‘stlar va umumiy guruhlar. Hech narsa qidirilmaydi.
- **Do‘stlik so‘rovi**: yuborilganda qabul qiluvchida qo‘ng‘iroq (bildirishnoma) belgisi paydo bo‘ladi va sahifani yangilamasdan ko‘rinadi. Qabul/rad etish mumkin.
- Kontakt emaillari xesh (SHA-256) ko‘rinishida saqlanadi. Eslatma: `users` hujjatlaridagi email ochiq bo‘lgani uchun bu maxfiylik vositasi emas.

Ma’lumotlar hujjat omborida: `contacts/<username>`, `friendreqs/<from>~<to>`, `friendships/<a>~<b>`, `notifs/<id>`.

Testlar (server 127.0.0.1:3200 da ishlab turgan bo‘lishi kerak):

    BASE=http://127.0.0.1:3200 node tests/e2e-friends.js

### Render’da “Ulanish yo‘q” xatosi

Server `HOST` muhit o‘zgaruvchisi bo‘lmasa `127.0.0.1` ga bog‘lanadi va hujjat ombori faqat localhost so‘rovlarini qabul qiladi. Render’da sayt boshqa manzil (`*.onrender.com`) orqali ochiladi, shuning uchun so‘rovlar 403 (“Forbidden host”) bilan rad etiladi va sahifa “Ulanish yo‘q” deydi.

Yechim: Render’da servis → **Environment** → `HOST` = `0.0.0.0` qo‘shing va qayta deploy qiling.
