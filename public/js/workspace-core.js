/* ZeppLine · Tadbirlar, Vazifalar va Eslatmalar: umumiy yordamchilar.
   Ma'lumotlar mavjud localStorage kalitlarida (zl_events, zl_tasks, zl_notes) saqlanadi,
   shuning uchun eski ma'lumotlar o'zgarishsiz ishlayveradi. */
(function () {
  "use strict";
  const WS = (window.ZLWS = window.ZLWS || {});
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  /* ---------- Tarjima (uz / en / ru) ---------- */
  const W = {
    uz: {
      evNext: "Keyingi tadbir", evNone: "Yaqinlashayotgan tadbir yo‘q", evAdd: "Tadbir qo‘shish", evEdit: "Tadbirni tahrirlash",
      evStart: "Boshlanishi", evEnd: "Tugashi", evLocation: "Joy", evRepeat: "Takrorlanish", evRemind: "Eslatma",
      evParticipants: "Ishtirokchilar", evPartPh: "Ism yoki username…", evColor: "Rang", evNotes: "Izoh",
      evSave: "Saqlash", evDelete: "Tadbirni o‘chirish", evDeleteAsk: "Bu tadbir o‘chirilsinmi? Suhbat ham o‘chadi.",
      evChat: "Tadbir suhbati", evChatPh: "Xabar yozing…", evChatNone: "Hali xabar yo‘q", evSend: "Yuborish",
      evDay: "Kun", evWeek: "Hafta", evMonth: "Oy", evAgenda: "Ro‘yxat", today: "Bugun",
      evDayEmpty: "Bu kunda tadbir yo‘q", evAgendaEmpty: "Yaqin 60 kunda tadbir yo‘q", evSelected: "Tanlangan kun",
      evNotifyBtn: "Bildirishnomalarni yoqish", evNotifyOn: "Bildirishnomalar yoqilgan", evNotifyNo: "Brauzer bildirishnomasi ruxsat berilmagan",
      evRecurNote: "Takrorlanuvchi tadbir: barcha takrorlar birga tahrirlanadi.", evStartsIn: "Boshlanishiga",
      evPast: "O‘tgan", evLive: "Hozir davom etmoqda", evOn: "Keyingi", evTitleReq: "Tadbir nomini kiriting",
      evDateReq: "Boshlanish vaqtini kiriting", evEndBad: "Tugash vaqti boshlanishdan keyin bo‘lsin",
      rep0: "Takrorlanmaydi", repDaily: "Har kuni", repWeekly: "Har hafta", repMonthly: "Har oy", repYearly: "Har yil",
      rem0: "Vaqtida", rem5: "5 daqiqa oldin", rem15: "15 daqiqa oldin", rem60: "1 soat oldin", rem1440: "1 kun oldin",
      remBody: "{t} da boshlanadi", remNow: "Tadbir hozir boshlanmoqda",
      cdNow: "Boshlandi", cdDH: "{d} kun {h} soat", cdHM: "{h} soat {m} daq", cdMS: "{m} daq {s} son",
      tkTotal: "Jami", tkDone: "Bajarildi", tkOverdue: "Muddati o‘tgan", tkDoing: "Jarayonda", tkSearch: "Vazifalarni qidirish…",
      tkBoard: "Doska", tkList: "Ro‘yxat", tkMine: "Mening vazifalarim", tkHigh: "Yuqori muhimlik", tkWeek: "Shu hafta",
      st_todo: "Rejalashtirilgan", st_doing: "Jarayonda", st_review: "Tekshiruvda", st_done: "Bajarildi",
      prio_high: "Yuqori", prio_medium: "O‘rta", prio_low: "Past", prio_none: "Muhimlik yo‘q",
      tkDue: "Muddat", tkNoDue: "Muddatsiz", tkAssignees: "Mas’ul shaxslar", tkAssignPh: "Ism yoki username…",
      tkSubtasks: "Kichik vazifalar", tkSubPh: "Kichik vazifa…", tkProgress: "Bajarilish", tkStatus: "Holat",
      tkPriority: "Muhimlik", tkEdit: "Vazifani tahrirlash", tkDrop: "Bu yerga tashlang", tkEmptyCol: "Vazifa yo‘q",
      tkSave: "Saqlash", tkCancel: "Bekor qilish", tkDeleteAsk: "Bu vazifa o‘chirilsinmi?", tkDeadlineSoon: "Muddat yaqinlashmoqda · {t}",
      tkOverdueTag: "Muddati o‘tgan", tkAdd: "Qo‘shish", tkNoResults: "Mos vazifa topilmadi", tkCount: "{d}/{t}",
      nAll: "Barchasi", nPinned: "Mahkamlangan", nFolders: "Papkalar", nNewFolder: "Yangi papka", nFolderPh: "Papka nomi",
      nNoFolder: "Papkasiz", nTags: "Teglar", nAddTag: "Teg qo‘shish", nTagPh: "Teg…", nTitlePh: "Sarlavha",
      nPin: "Mahkamlash", nUnpin: "Mahkamdan chiqarish", nTemplate: "Shablon", nTplBlank: "Bo‘sh eslatma",
      nTplMeeting: "Yig‘ilish qaydlari", nTplTodo: "Vazifalar ro‘yxati", nTplJournal: "Kunlik jurnal", nTplBrief: "Loyiha brifi",
      nBold: "Qalin", nItalic: "Kursiv", nUnder: "Tagiga chizilgan", nH: "Sarlavha", nBullets: "Ro‘yxat",
      nNumbers: "Raqamli ro‘yxat", nCheck: "Chek-ro‘yxat", nQuote: "Iqtibos", nCode: "Kod blok", nClear: "Formatni tozalash",
      nAttach: "Fayl biriktirish", nAttachments: "Biriktirmalar", nVoice: "Ovozli yozuv", nRec: "Yozish", nStop: "To‘xtatish",
      nVoices: "Ovozli yozuvlar", nNoMic: "Mikrofonga ruxsat berilmadi", nTooBig: "Fayl 15 MB dan katta",
      nNoStore: "Biriktirma saqlash uchun cookie ruxsati kerak", nDelAsk: "Bu eslatma o‘chirilsinmi?",
      nSaved: "Saqlandi", nUpdated: "Yangilangan: {t}", nEmpty: "Eslatmalar yo‘q", nSearch: "Eslatmalarni qidirish…",
      nDownload: "Yuklab olish", nRemove: "Olib tashlash", nChecked: "{d}/{t} bajarildi", nTitle: "Eslatma",
      nNoMatch: "Mos eslatma topilmadi", nFolderMove: "Papka", nSearchTags: "Teglar bo‘yicha", nSaveVoice: "Ovozli yozuv saqlandi",
      nTagCount: "{n} ta", nMore: "yana {n}", nDiscuss: "Muhokama", nNext: "Keyingi qadamlar", nWhat: "Bugun nima bo‘ldi?", nGrate: "Minnatdorchilik", nTomorrow: "Ertaga", nGoal: "Maqsad", nAudience: "Auditoriya", nDeadlines: "Muddatlar", nSuccess: "Muvaffaqiyat mezonlari", nDate: "Sana",
      ask: "Tasdiqlash", ok: "OK", cancel: "Bekor qilish", delete: "O‘chirish"
    },
    en: {
      evNext: "Next event", evNone: "No upcoming events", evAdd: "Add event", evEdit: "Edit event",
      evStart: "Starts", evEnd: "Ends", evLocation: "Location", evRepeat: "Repeat", evRemind: "Reminder",
      evParticipants: "Participants", evPartPh: "Name or username…", evColor: "Colour", evNotes: "Notes",
      evSave: "Save", evDelete: "Delete event", evDeleteAsk: "Delete this event? Its chat will be removed too.",
      evChat: "Event chat", evChatPh: "Write a message…", evChatNone: "No messages yet", evSend: "Send",
      evDay: "Day", evWeek: "Week", evMonth: "Month", evAgenda: "Agenda", today: "Today",
      evDayEmpty: "No events on this day", evAgendaEmpty: "No events in the next 60 days", evSelected: "Selected day",
      evNotifyBtn: "Turn on notifications", evNotifyOn: "Notifications are on", evNotifyNo: "Browser notifications are not allowed",
      evRecurNote: "Recurring event: all repeats are edited together.", evStartsIn: "Starts in",
      evPast: "Ended", evLive: "Happening now", evOn: "Upcoming", evTitleReq: "Enter an event name",
      evDateReq: "Enter a start time", evEndBad: "End time must be after the start",
      rep0: "Does not repeat", repDaily: "Every day", repWeekly: "Every week", repMonthly: "Every month", repYearly: "Every year",
      rem0: "At time of event", rem5: "5 minutes before", rem15: "15 minutes before", rem60: "1 hour before", rem1440: "1 day before",
      remBody: "Starts at {t}", remNow: "The event is starting now",
      cdNow: "Started", cdDH: "{d} d {h} h", cdHM: "{h} h {m} min", cdMS: "{m} min {s} s",
      tkTotal: "Total", tkDone: "Completed", tkOverdue: "Overdue", tkDoing: "In progress", tkSearch: "Search tasks…",
      tkBoard: "Board", tkList: "List", tkMine: "My tasks", tkHigh: "High priority", tkWeek: "Due this week",
      st_todo: "To do", st_doing: "In progress", st_review: "In review", st_done: "Done",
      prio_high: "High", prio_medium: "Medium", prio_low: "Low", prio_none: "No priority",
      tkDue: "Deadline", tkNoDue: "No deadline", tkAssignees: "Assignees", tkAssignPh: "Name or username…",
      tkSubtasks: "Subtasks", tkSubPh: "Subtask…", tkProgress: "Progress", tkStatus: "Status",
      tkPriority: "Priority", tkEdit: "Edit task", tkDrop: "Drop here", tkEmptyCol: "No tasks",
      tkSave: "Save", tkCancel: "Cancel", tkDeleteAsk: "Delete this task?", tkDeadlineSoon: "Deadline soon · {t}",
      tkOverdueTag: "Overdue", tkAdd: "Add", tkNoResults: "No matching tasks", tkCount: "{d}/{t}",
      nAll: "All", nPinned: "Pinned", nFolders: "Folders", nNewFolder: "New folder", nFolderPh: "Folder name",
      nNoFolder: "No folder", nTags: "Tags", nAddTag: "Add tag", nTagPh: "Tag…", nTitlePh: "Title",
      nPin: "Pin", nUnpin: "Unpin", nTemplate: "Template", nTplBlank: "Blank note",
      nTplMeeting: "Meeting notes", nTplTodo: "Checklist", nTplJournal: "Daily journal", nTplBrief: "Project brief",
      nBold: "Bold", nItalic: "Italic", nUnder: "Underline", nH: "Heading", nBullets: "Bulleted list",
      nNumbers: "Numbered list", nCheck: "Checklist", nQuote: "Quote", nCode: "Code block", nClear: "Clear formatting",
      nAttach: "Attach file", nAttachments: "Attachments", nVoice: "Voice note", nRec: "Record", nStop: "Stop",
      nVoices: "Voice notes", nNoMic: "Microphone access was denied", nTooBig: "File is larger than 15 MB",
      nNoStore: "Storing attachments needs cookie consent", nDelAsk: "Delete this note?",
      nSaved: "Saved", nUpdated: "Updated: {t}", nEmpty: "No notes yet", nSearch: "Search notes…",
      nDownload: "Download", nRemove: "Remove", nChecked: "{d}/{t} done", nTitle: "Note",
      nNoMatch: "No matching notes", nFolderMove: "Folder", nSearchTags: "By tag", nSaveVoice: "Voice note saved",
      nTagCount: "{n}", nMore: "+{n} more", nDiscuss: "Discussion", nNext: "Next steps", nWhat: "What happened today?", nGrate: "Gratitude", nTomorrow: "Tomorrow", nGoal: "Goal", nAudience: "Audience", nDeadlines: "Deadlines", nSuccess: "Success criteria", nDate: "Date",
      ask: "Confirm", ok: "OK", cancel: "Cancel", delete: "Delete"
    },
    ru: {
      evNext: "Ближайшее событие", evNone: "Нет ближайших событий", evAdd: "Добавить событие", evEdit: "Редактировать событие",
      evStart: "Начало", evEnd: "Конец", evLocation: "Место", evRepeat: "Повтор", evRemind: "Напоминание",
      evParticipants: "Участники", evPartPh: "Имя или username…", evColor: "Цвет", evNotes: "Заметки",
      evSave: "Сохранить", evDelete: "Удалить событие", evDeleteAsk: "Удалить это событие? Его чат тоже будет удалён.",
      evChat: "Чат события", evChatPh: "Напишите сообщение…", evChatNone: "Сообщений пока нет", evSend: "Отправить",
      evDay: "День", evWeek: "Неделя", evMonth: "Месяц", evAgenda: "Список", today: "Сегодня",
      evDayEmpty: "В этот день событий нет", evAgendaEmpty: "В ближайшие 60 дней событий нет", evSelected: "Выбранный день",
      evNotifyBtn: "Включить уведомления", evNotifyOn: "Уведомления включены", evNotifyNo: "Уведомления браузера не разрешены",
      evRecurNote: "Повторяющееся событие: все повторы редактируются вместе.", evStartsIn: "Начнётся через",
      evPast: "Завершено", evLive: "Идёт сейчас", evOn: "Предстоит", evTitleReq: "Введите название события",
      evDateReq: "Введите время начала", evEndBad: "Конец должен быть позже начала",
      rep0: "Не повторяется", repDaily: "Каждый день", repWeekly: "Каждую неделю", repMonthly: "Каждый месяц", repYearly: "Каждый год",
      rem0: "В момент события", rem5: "За 5 минут", rem15: "За 15 минут", rem60: "За 1 час", rem1440: "За 1 день",
      remBody: "Начнётся в {t}", remNow: "Событие начинается сейчас",
      cdNow: "Началось", cdDH: "{d} д {h} ч", cdHM: "{h} ч {m} мин", cdMS: "{m} мин {s} с",
      tkTotal: "Всего", tkDone: "Выполнено", tkOverdue: "Просрочено", tkDoing: "В работе", tkSearch: "Поиск задач…",
      tkBoard: "Доска", tkList: "Список", tkMine: "Мои задачи", tkHigh: "Высокий приоритет", tkWeek: "На этой неделе",
      st_todo: "К выполнению", st_doing: "В работе", st_review: "На проверке", st_done: "Готово",
      prio_high: "Высокий", prio_medium: "Средний", prio_low: "Низкий", prio_none: "Без приоритета",
      tkDue: "Срок", tkNoDue: "Без срока", tkAssignees: "Исполнители", tkAssignPh: "Имя или username…",
      tkSubtasks: "Подзадачи", tkSubPh: "Подзадача…", tkProgress: "Прогресс", tkStatus: "Статус",
      tkPriority: "Приоритет", tkEdit: "Редактировать задачу", tkDrop: "Перетащите сюда", tkEmptyCol: "Задач нет",
      tkSave: "Сохранить", tkCancel: "Отмена", tkDeleteAsk: "Удалить эту задачу?", tkDeadlineSoon: "Срок скоро · {t}",
      tkOverdueTag: "Просрочено", tkAdd: "Добавить", tkNoResults: "Подходящих задач нет", tkCount: "{d}/{t}",
      nAll: "Все", nPinned: "Закреплённые", nFolders: "Папки", nNewFolder: "Новая папка", nFolderPh: "Название папки",
      nNoFolder: "Без папки", nTags: "Теги", nAddTag: "Добавить тег", nTagPh: "Тег…", nTitlePh: "Заголовок",
      nPin: "Закрепить", nUnpin: "Открепить", nTemplate: "Шаблон", nTplBlank: "Пустая заметка",
      nTplMeeting: "Заметки встречи", nTplTodo: "Список дел", nTplJournal: "Дневник дня", nTplBrief: "Бриф проекта",
      nBold: "Жирный", nItalic: "Курсив", nUnder: "Подчёркнутый", nH: "Заголовок", nBullets: "Маркированный список",
      nNumbers: "Нумерованный список", nCheck: "Чек-лист", nQuote: "Цитата", nCode: "Блок кода", nClear: "Очистить формат",
      nAttach: "Прикрепить файл", nAttachments: "Вложения", nVoice: "Голосовая заметка", nRec: "Запись", nStop: "Стоп",
      nVoices: "Голосовые заметки", nNoMic: "Доступ к микрофону запрещён", nTooBig: "Файл больше 15 МБ",
      nNoStore: "Для хранения вложений нужно согласие на cookie", nDelAsk: "Удалить эту заметку?",
      nSaved: "Сохранено", nUpdated: "Обновлено: {t}", nEmpty: "Заметок пока нет", nSearch: "Поиск заметок…",
      nDownload: "Скачать", nRemove: "Убрать", nChecked: "{d}/{t} выполнено", nTitle: "Заметка",
      nNoMatch: "Подходящих заметок нет", nFolderMove: "Папка", nSearchTags: "По тегу", nSaveVoice: "Голосовая заметка сохранена",
      nTagCount: "{n}", nMore: "ещё {n}", nDiscuss: "Обсуждение", nNext: "Следующие шаги", nWhat: "Что произошло сегодня?", nGrate: "Благодарность", nTomorrow: "Завтра", nGoal: "Цель", nAudience: "Аудитория", nDeadlines: "Сроки", nSuccess: "Критерии успеха", nDate: "Дата",
      ask: "Подтвердить", ok: "OK", cancel: "Отмена", delete: "Удалить"
    }
  };
  const wt = (k, v) => {
    const L = W[prefs.lang] || W.uz;
    let s = L[k] != null ? L[k] : (W.uz[k] != null ? W.uz[k] : k);
    if (v) for (const x in v) s = s.split("{" + x + "}").join(v[x]);
    return s;
  };
  const LOCALE = { uz: "uz-Latn", en: "en-US", ru: "ru-RU" };
  const loc = () => LOCALE[prefs.lang] || "uz-Latn";
  const weekStart = () => (prefs.lang === "en" ? 0 : 1); // en: yakshanba, uz/ru: dushanba

  /* ---------- Sana va vaqt ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const startOfDay = (ts) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const toLocalInput = (ts) => { if (!ts) return ""; const d = new Date(ts); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const fromLocalInput = (s) => { if (!s) return null; const v = new Date(s).getTime(); return isNaN(v) ? null : v; };
  /* Chrome'ning ba'zi versiyalarida uz-Latn oy/hafta nomlari yo'q, shuning uchun ularni o'zimiz beramiz */
  const UZ_M = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  const UZ_WD_L = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
  const UZ_WD_S = ["Yak", "Dush", "Sesh", "Chor", "Pay", "Juma", "Shan"];
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const fmt = (ts, o) => {
    o = o || {};
    const d = new Date(ts);
    if (prefs.lang !== "uz" || !(o.month || o.weekday)) return new Intl.DateTimeFormat(loc(), o).format(d);
    const parts = [];
    if (o.weekday) parts.push(o.weekday === "long" ? UZ_WD_L[d.getDay()] : UZ_WD_S[d.getDay()]);
    if (o.month) {
      const mn = UZ_M[d.getMonth()];
      const name = o.month === "long" ? mn : mn.slice(0, 3) + ".";
      parts.push((o.day ? d.getDate() + " " : "") + (o.day ? name : cap(name)) + (o.year ? " " + d.getFullYear() : ""));
    } else if (o.day) parts.push(String(d.getDate()));
    const time = (o.hour || o.minute) ? new Intl.DateTimeFormat("en-GB", { hour: o.hour ? "2-digit" : undefined, minute: o.minute ? "2-digit" : undefined }).format(d) : "";
    return [parts.join(", "), time].filter(Boolean).join(" ");
  };
  const fmtDT = (ts) => fmt(ts, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fmtD = (ts) => fmt(ts, { day: "numeric", month: "short", year: "numeric" });
  const fmtMonth = (ts) => fmt(ts, { month: "long", year: "numeric" });
  const fmtHM = (ts) => fmt(ts, { hour: "2-digit", minute: "2-digit" });
  const shift = (base, unit, k) => {
    const d = new Date(base);
    if (unit === "daily") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, d.getHours(), d.getMinutes()).getTime();
    if (unit === "weekly") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * k, d.getHours(), d.getMinutes()).getTime();
    if (unit === "monthly") return new Date(d.getFullYear(), d.getMonth() + k, d.getDate(), d.getHours(), d.getMinutes()).getTime();
    return new Date(d.getFullYear() + k, d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()).getTime();
  };
  const cdText = (ms) => {
    if (ms <= 0) return wt("cdNow");
    const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.floor((ms % HOUR) / MIN), s = Math.floor((ms % MIN) / 1000);
    if (d > 0) return wt("cdDH", { d, h });
    if (h > 0) return wt("cdHM", { h, m });
    return wt("cdMS", { m, s });
  };

  /* ---------- DOM yordamchisi ---------- */
  const h = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "value") n.value = v;
      else if (k === "checked") n.checked = !!v;
      else if (k === "style" && typeof v === "object") { for (const sk in v) { if (sk.startsWith("--")) n.style.setProperty(sk, v[sk]); else n.style[sk] = v[sk]; } }
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  };
  const svg = (paths, size) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    if (size) { s.setAttribute("width", size); s.setAttribute("height", size); }
    s.innerHTML = paths;
    return s;
  };
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>', chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>', pin: '<path d="M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', clip: '<path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', check: '<path d="M5 12l5 5 9-10"/>',
    bell: '<path d="M18 16V11a6 6 0 0 0-12 0v5l-2 2h16zM10 21h4"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>', download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>', italic: '<path d="M19 4h-9M14 20H5M15 4L9 20"/>',
    under: '<path d="M6 4v7a6 6 0 0 0 12 0V4M4 21h16"/>', h1: '<path d="M4 6v12M4 12h8M12 6v12M16 10l2-1v9"/>',
    bullets: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', numbers: '<path d="M10 6h10M10 12h10M10 18h10M4 5l1-1v4M4 15h2l-2 3h2"/>',
    quote: '<path d="M7 17h3l2-4V7H6v6h3zM15 17h3l2-4V7h-6v6h3z"/>', code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
    eraser: '<path d="M20 20H9L4 15l9-9 7 7-5 5"/><path d="M7 13l4 4"/>', checklist: '<rect x="3" y="4" width="6" height="6" rx="1.5"/><path d="M4.5 7l1.5 1.5L8.5 6M12 7h9M3 16h6M12 16h9M3 20h6M12 20h9" />',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 12V3h9l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
  };
  const icon = (name, size) => svg(ICONS[name] || "", size || 18);

  /* ---------- Modal dialog ---------- */
  function dialog(title, body, actions, cls) {
    const d = h("dialog", { class: "ws-dlg " + (cls || "") });
    const close = () => { try { d.close(); } catch (e) { /* ochilmagan */ } };
    d.addEventListener("close", () => d.remove());
    d.addEventListener("click", (e) => { if (e.target === d) close(); });
    const head = h("div", { class: "dlg-head" }, h("h2", { text: title }),
      h("button", { class: "x", type: "button", "aria-label": wt("cancel"), onclick: close, text: "×" }));
    d.append(h("div", { class: "dlg ws-dlg-body" }, head, body, h("div", { class: "acts ws-acts" }, ...(actions ? actions(close) : []))));
    document.body.append(d);
    d.showModal();
    return { dlg: d, close };
  }
  function confirmDlg(msg) {
    return new Promise((resolve) => {
      let done = false;
      const r = dialog(wt("ask"), h("p", { class: "ws-lead", text: msg }), (c) => [
        h("button", { class: "btn btn-t", type: "button", onclick: () => { done = true; resolve(false); c(); }, text: wt("cancel") }),
        h("button", { class: "btn btn-p", type: "button", onclick: () => { done = true; resolve(true); c(); }, text: wt("delete") })
      ], "ws-small");
      r.dlg.addEventListener("close", () => { if (!done) resolve(false); });
    });
  }

  /* ---------- Chip kiritish (ishtirokchilar, mas'ullar) ---------- */
  function candidateNames() {
    const set = new Set();
    if (me) { if (me.username) set.add(me.username); if (me.name) set.add(me.name); }
    Object.keys(people || {}).forEach((k) => set.add(k));
    (chats || []).forEach((c) => (c.members || []).forEach((m) => set.add(m)));
    return [...set].filter(Boolean);
  }
  function isMine(name) {
    if (!me || !name) return false;
    const n = String(name).trim().toLowerCase();
    return n === String(me.username || "").toLowerCase() || n === String(me.name || "").trim().toLowerCase();
  }
  function chipInput(values, placeholder, onChange) {
    let list = [...values];
    const listId = "dl" + Math.random().toString(36).slice(2, 8);
    const box = h("div", { class: "ws-chips" });
    const input = h("input", { class: "ws-chip-input", placeholder, list: listId, maxlength: 40, autocomplete: "off" });
    const dl = h("datalist", { id: listId });
    const refreshDl = () => { dl.replaceChildren(...candidateNames().filter((n) => !list.includes(n)).map((n) => h("option", { value: n }))); };
    const paint = () => {
      box.replaceChildren(...list.map((v) => h("span", { class: "ws-chip" }, h("span", { text: v }),
        h("button", { type: "button", class: "ws-chip-x", "aria-label": wt("nRemove"), onclick: () => { list = list.filter((x) => x !== v); paint(); onChange(list); } }, icon("x", 12)))), input, dl);
      refreshDl();
    };
    const add = (raw) => {
      const v = String(raw || "").trim().replace(/^@/, "");
      if (!v || list.includes(v)) return;
      list = [...list, v]; input.value = ""; paint(); onChange(list); input.focus();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(input.value); }
      else if (e.key === "Backspace" && !input.value && list.length) { list = list.slice(0, -1); paint(); onChange(list); }
    });
    input.addEventListener("change", () => add(input.value));
    paint();
    return { node: box, get: () => list, set: (v) => { list = [...v]; paint(); } };
  }

  /* ---------- Tadbir takrorlari ---------- */
  function evNorm(x) {
    const at = Number(x.at) || Date.now();
    return {
      id: x.id, title: x.title || "", at,
      end: x.end && Number(x.end) > at ? Number(x.end) : null,
      location: x.location || "", color: x.color || ACCENTS[1], repeat: x.repeat || "none",
      reminders: Array.isArray(x.reminders) ? x.reminders : [], participants: Array.isArray(x.participants) ? x.participants : [],
      notes: x.notes || ""
    };
  }
  function evOccurrences(ev, from, to) {
    const dur = ev.end ? ev.end - ev.at : HOUR;
    const out = [];
    if (ev.repeat === "none" || !ev.repeat) {
      if (ev.at < to && ev.at + dur >= from) out.push({ ev, at: ev.at, end: ev.at + dur });
      return out;
    }
    for (let k = 0; k < 5000; k++) {
      const at = shift(ev.at, ev.repeat, k);
      if (at >= to) break;
      if (at + dur >= from) out.push({ ev, at, end: at + dur });
    }
    return out;
  }
  function nextEventOccurrence(now) {
    const evs = (load("zl_events") || []).map(evNorm);
    let best = null;
    for (const ev of evs) {
      for (const occ of evOccurrences(ev, now - HOUR, now + 400 * DAY)) {
        if (occ.end < now) continue;
        if (!best || occ.at < best.at) best = occ;
        break;
      }
    }
    return best;
  }

  /* ---------- Vazifa va eslatma normalizatsiyasi ---------- */
  function taskNorm(x) {
    const status = x.status || (x.done ? "done" : "todo");
    return {
      id: x.id, text: x.text || "", status, done: status === "done",
      priority: x.priority || "none", due: x.due ? Number(x.due) : null,
      assignees: Array.isArray(x.assignees) ? x.assignees : [],
      subtasks: Array.isArray(x.subtasks) ? x.subtasks : []
    };
  }
  function taskProgress(t) {
    if (t.subtasks.length) return Math.round((t.subtasks.filter((s) => s.done).length / t.subtasks.length) * 100);
    return { todo: 0, doing: 40, review: 80, done: 100 }[t.status] || 0;
  }
  const PRIO_COLOR = { high: "#f43f5e", medium: "#f59e0b", low: "#10b981", none: "#94a3b8" };
  const STATUS_COLOR = { todo: "#94a3b8", doing: "#3b82f6", review: "#8b5cf6", done: "#10b981" };
  const STATUS_ORDER = ["todo", "doing", "review", "done"];

  function notify(title, body) {
    try { toast(title + (body ? " · " + body : "")); } catch (e) { /* toast yo'q */ }
    try {
      if ("Notification" in window && Notification.permission === "granted") new Notification("ZeppLine · " + title, { body: body || "" });
    } catch (e) { /* brauzer ruxsat bermadi */ }
  }
  function checkReminders() {
    const now = Date.now();
    const fired = load("zl_ev_fired") || {};
    let dirty = false;
    for (const ev0 of (load("zl_events") || [])) {
      const ev = evNorm(ev0);
      if (!ev.reminders.length) continue;
      for (const occ of evOccurrences(ev, now - HOUR, now + DAY)) {
        for (const off of ev.reminders) {
          const trig = occ.at - off * MIN;
          if (now >= trig && now - trig < 30 * MIN) {
            const k = "e|" + ev.id + "|" + occ.at + "|" + off;
            if (!fired[k]) { fired[k] = now; dirty = true; notify(ev.title, off ? wt("remBody", { t: fmtHM(occ.at) }) : wt("remNow")); }
          }
        }
      }
    }
    for (const t0 of (load("zl_tasks") || [])) {
      const t = taskNorm(t0);
      if (t.done || !t.due) continue;
      if (t.due > now && t.due - now <= HOUR) {
        const k = "t|" + t.id + "|" + t.due;
        if (!fired[k]) { fired[k] = now; dirty = true; notify(t.text, wt("tkDeadlineSoon", { t: fmtHM(t.due) })); }
      }
    }
    for (const k in fired) if (now - fired[k] > 3 * DAY) { delete fired[k]; dirty = true; }
    if (dirty) save("zl_ev_fired", fired);
  }

  /* ---------- Rich text: xavfsiz tozalash ---------- */
  const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "NOSCRIPT", "TEMPLATE", "LINK", "META", "SVG", "MATH"]);
  const ALLOW = new Set(["B", "STRONG", "I", "EM", "U", "S", "H1", "H2", "H3", "P", "DIV", "SPAN", "BR", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "CODE", "INPUT", "A"]);
  function sanitize(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(html || "");
    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) continue;
        if (child.nodeType !== 1) { child.remove(); continue; }
        const tag = child.tagName;
        if (DROP.has(tag)) { child.remove(); continue; }
        if (!ALLOW.has(tag)) { walk(child); const f = document.createDocumentFragment(); while (child.firstChild) f.append(child.firstChild); child.replaceWith(f); continue; }
        if (tag === "INPUT" && child.getAttribute("type") !== "checkbox") { child.remove(); continue; }
        for (const a of [...child.attributes]) {
          const n = a.name.toLowerCase(), v = a.value;
          let ok = false;
          if (n === "class" && (tag === "DIV" || tag === "SPAN") && v === "ck") ok = true;
          if (tag === "INPUT" && (n === "type" || n === "checked")) ok = true;
          if (tag === "A" && (n === "href" && /^https?:\/\//i.test(v) || n === "target" && v === "_blank")) ok = true;
          if (!ok) child.removeAttribute(a.name);
        }
        if (tag === "INPUT") { child.setAttribute("type", "checkbox"); }
        if (tag === "A") child.setAttribute("rel", "noopener noreferrer");
        walk(child);
      }
    };
    walk(tpl.content);
    return tpl.innerHTML;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function textToHtml(text) {
    const lines = String(text || "").split("\n");
    if (!text) return "<div><br></div>";
    return lines.map((l) => "<div>" + (l ? esc(l) : "<br>") + "</div>").join("");
  }
  function htmlToText(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(html || "").replace(/<\/(div|p|li|h[1-3]|blockquote|pre)>/gi, "</$1>\n").replace(/<br\s*\/?>/gi, "\n");
    return (tpl.content.textContent || "").replace(/\n+$/, "");
  }

  /* ---------- Biriktirmalar: IndexedDB ---------- */
  const DBN = "zeppline-workspace", STORE = "blobs";
  let dbPromise = null;
  function idb() {
    if (!dbPromise) dbPromise = new Promise((res, rej) => {
      const r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbPromise;
  }
  async function blobPut(id, blob) {
    const db = await idb();
    return new Promise((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(blob, id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  }
  async function blobGet(id) {
    const db = await idb();
    return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); });
  }
  async function blobDel(id) {
    const db = await idb();
    return new Promise((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  }
  window.zlWsPurge = async () => {
    try { if (dbPromise) (await dbPromise).close(); } catch (e) { /* yopilgan */ }
    dbPromise = null;
    await new Promise((res) => { const r = indexedDB.deleteDatabase(DBN); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  };

  /* ---------- Eksport ---------- */
  Object.assign(WS, {
    W, wt, loc, weekStart, pad, startOfDay, dayKey, toLocalInput, fromLocalInput, fmt, fmtDT, fmtD, fmtMonth, fmtHM, shift,
    cdText, h, svg, icon, dialog, confirmDlg, chipInput, candidateNames, isMine, evNorm, evOccurrences, nextEventOccurrence,
    taskNorm, taskProgress, PRIO_COLOR, STATUS_COLOR, STATUS_ORDER, checkReminders, sanitize, textToHtml, htmlToText, esc,
    blobPut, blobGet, blobDel, MIN, HOUR, DAY
  });

  /* Jonli hisoblagichlar: [data-cd] elementlari har soniyada yangilanadi */
  setInterval(() => {
    const now = Date.now();
    document.querySelectorAll("[data-cd]").forEach((n) => { n.textContent = cdText(Number(n.dataset.cd) - now); });
  }, 1000);
  setInterval(checkReminders, 15000);
  setTimeout(checkReminders, 2000);
})();
