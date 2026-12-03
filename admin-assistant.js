/**
 * Помощник админки АФЛ — команды по сайту
 * Показывается только после входа админа (см. admin.js gate)
 */
(function () {
  "use strict";

  const SUGGESTIONS = [
    { label: "Помощь", text: "помощь" },
    { label: "Результат", text: "результат " },
    { label: "Финал", text: "финал " },
    { label: "Пенки", text: "пенки " },
    { label: "Матч", text: "матч " },
    { label: "Гол", text: "гол " },
    { label: "Ассист", text: "ассист " },
    { label: "Фото игроку", text: "фото игроку " },
    { label: "Новость", text: "новость " },
    { label: "Команда", text: "команда " },
    { label: "Игрок", text: "игрок " },
    { label: "Турнир", text: "турнир " },
    { label: "Звёзды", text: "звёзды " },
    { label: "Список", text: "список команд" }
  ];

  let openedOnce = false;
  let pendingPhotoFile = null;

  function chatEl() { return document.getElementById("assistantChat"); }
  function inputEl() { return document.getElementById("assistantInput"); }

  function addMsg(text, who) {
    const box = chatEl();
    if (!box) return;
    const div = document.createElement("div");
    div.className = "assistant-msg " + (who === "user" ? "user" : "bot");
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    const pre = document.createElement("pre");
    pre.textContent = text;
    bubble.appendChild(pre);
    div.appendChild(bubble);
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function requireAdminLive() {
    if (typeof isAdminUser === "function" && auth?.currentUser && isAdminUser(auth.currentUser)) return true;
    throw new Error("Нужен вход админа");
  }

  function findTeam(name) {
    const q = (name || "").toLowerCase().trim();
    if (!q) return null;
    const list = (window.cache && cache.teams) || [];
    return list.find(x => (x.name || "").toLowerCase() === q) ||
      list.find(x => (x.name || "").toLowerCase().includes(q)) || null;
  }

  function findPlayer(name) {
    const q = (name || "").toLowerCase().trim();
    if (!q) return null;
    const list = (window.cache && cache.players) || [];
    return list.find(x => (x.name || "").toLowerCase() === q) ||
      list.find(x => (x.name || "").toLowerCase().includes(q)) || null;
  }

  function findTournament(name) {
    const q = (name || "").toLowerCase().trim();
    if (!q) return null;
    const list = (window.cache && cache.tournaments) || [];
    return list.find(x => (x.name || "").toLowerCase() === q) ||
      list.find(x => (x.name || "").toLowerCase().includes(q)) || null;
  }

  function findMatchByTeams(a, b) {
    const list = (window.cache && cache.matches) || [];
    return list.find(m =>
      (m.homeId === a.id && m.awayId === b.id) ||
      (m.homeId === b.id && m.awayId === a.id)
    ) || null;
  }

  function splitTwoTeams(left) {
    const parts = left.trim().split(/\s+/);
    for (let i = 1; i < parts.length; i++) {
      const t1 = findTeam(parts.slice(0, i).join(" "));
      const t2 = findTeam(parts.slice(i).join(" "));
      if (t1 && t2) return [t1, t2];
    }
    return [null, null];
  }

  async function setPlayerStat(player, field, delta) {
    requireAdminLive();
    const cur = Number(player[field]) || 0;
    const next = Math.max(0, cur + delta);
    await db.ref("players/" + player.id).update({ [field]: next });
    player[field] = next;
    return next;
  }

  function helpText() {
    return [
      "Команды помощника АФЛ:",
      "",
      "МАТЧИ",
      "• результат КомандаА КомандаБ 2:1",
      "• финал КомандаА КомандаБ 2:1 [турнир Имя]",
      "• пенки КомандаА КомандаБ 4:3",
      "• матч КомандаА - КомандаБ",
      "• стадия финал у КомандаА КомандаБ",
      "• турнир у матча КомандаА КомандаБ = ИмяТурнира",
      "",
      "ИГРОКИ",
      "• гол Фамилия  /  гол Фамилия +2",
      "• ассист Фамилия",
      "• игрок Имя | команда Название | 2005",
      "• фото игроку Фамилия  (сначала выберите файл)",
      "• согласие Фамилия да|нет",
      "",
      "КОМАНДЫ / ТУРНИРЫ",
      "• команда Название | Город",
      "• турнир Название | 2026",
      "• список команд / список игроков / список турниров",
      "",
      "НОВОСТИ / САЙТ",
      "• новость Заголовок | Текст",
      "• звёзды email@mail.ru +100",
      "• обновить  — перезагрузить данные админки",
      "",
      "Важно: в финале указывайте турнир, чтобы на сайте было «Чемпион турнира …»."
    ].join("\n");
  }

  async function handleCommand(raw) {
    const text = (raw || "").trim();
    if (!text) return;
    const low = text.toLowerCase();

    if (low === "помощь" || low === "help" || low === "?") {
      return addMsg(helpText(), "bot");
    }

    if (low === "обновить" || low === "reload") {
      if (typeof loadAdminData === "function") await loadAdminData();
      return addMsg("Данные админки обновлены.", "bot");
    }

    if (low === "список команд") {
      const list = (cache.teams || []).map(t => "• " + t.name + (t.city ? " (" + t.city + ")" : "")).join("\n") || "Пусто";
      return addMsg(list, "bot");
    }
    if (low === "список игроков") {
      const list = (cache.players || []).slice(0, 40).map(p => {
        const team = (cache.teams || []).find(t => t.id === p.teamId);
        return "• " + p.name + (team ? " — " + team.name : "");
      }).join("\n") || "Пусто";
      return addMsg(list, "bot");
    }
    if (low === "список турниров") {
      const list = (cache.tournaments || []).map(t => "• " + t.name + (t.season ? " · " + t.season : "")).join("\n") || "Пусто";
      return addMsg(list, "bot");
    }

    let m;

    // финал А Б 2:1 [турнир Name]
    m = text.match(/^финал\s+(.+)$/i);
    if (m) {
      let rest = m[1].trim();
      let tourName = "";
      const tm = rest.match(/\s+турнир\s+(.+)$/i);
      if (tm) {
        tourName = tm[1].trim();
        rest = rest.slice(0, tm.index).trim();
      }
      const scoreM = rest.match(/(\d+)\s*[:\-]\s*(\d+)\s*$/);
      if (!scoreM) return addMsg("Формат: финал КомандаА КомандаБ 2:1 турнир Название", "bot");
      const hs = Number(scoreM[1]), as_ = Number(scoreM[2]);
      const left = rest.slice(0, scoreM.index).trim();
      const [t1, t2] = splitTwoTeams(left);
      if (!t1 || !t2) return addMsg("Не нашёл команды", "bot");
      requireAdminLive();
      let tournamentId = null;
      if (tourName) {
        const tr = findTournament(tourName);
        if (!tr) return addMsg("Турнир не найден: " + tourName + "\nСначала создайте: турнир Название | 2026", "bot");
        tournamentId = tr.id;
      }
      let match = findMatchByTeams(t1, t2);
      const payload = {
        homeScore: match && match.homeId === t2.id ? as_ : hs,
        awayScore: match && match.homeId === t2.id ? hs : as_,
        status: "finished",
        stage: "final"
      };
      if (tournamentId) payload.tournamentId = tournamentId;
      if (match) {
        if (match.homeId === t2.id) {
          payload.homeScore = as_;
          payload.awayScore = hs;
        } else {
          payload.homeScore = hs;
          payload.awayScore = as_;
        }
        await db.ref("matches/" + match.id).update(payload);
      } else {
        await db.ref("matches").push({
          homeId: t1.id, awayId: t2.id,
          homeScore: hs, awayScore: as_,
          status: "finished", stage: "final",
          tournamentId: tournamentId || null,
          date: new Date().toISOString().slice(0, 16)
        });
      }
      const tLabel = tourName ? (" · турнир «" + tourName + "»") : " · ⚠ укажите турнир, чтобы на сайте было название";
      addMsg("Финал сохранён: " + t1.name + " " + hs + ":" + as_ + " " + t2.name + tLabel, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // пенки
    m = text.match(/^пенки\s+(.+)$/i);
    if (m) {
      const rest = m[1].trim();
      const scoreM = rest.match(/(\d+)\s*[:\-]\s*(\d+)\s*$/);
      if (!scoreM) return addMsg("Формат: пенки КомандаА КомандаБ 4:3", "bot");
      const hp = Number(scoreM[1]), ap = Number(scoreM[2]);
      const left = rest.slice(0, scoreM.index).trim();
      const [t1, t2] = splitTwoTeams(left);
      if (!t1 || !t2) return addMsg("Не нашёл команды", "bot");
      requireAdminLive();
      let match = findMatchByTeams(t1, t2);
      if (!match) return addMsg("Сначала создайте/найдите матч этих команд", "bot");
      const homeIsT1 = match.homeId === t1.id;
      await db.ref("matches/" + match.id).update({
        homePenalties: homeIsT1 ? hp : ap,
        awayPenalties: homeIsT1 ? ap : hp,
        status: "finished"
      });
      addMsg("Пенальти записаны: " + hp + ":" + ap, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // результат
    m = text.match(/^результат\s+(.+)$/i);
    if (m) {
      const rest = m[1].trim();
      const scoreM = rest.match(/(\d+)\s*[:\-]\s*(\d+)\s*$/);
      if (!scoreM) return addMsg("Формат: результат КомандаА КомандаБ 2:1", "bot");
      const hs = Number(scoreM[1]), as_ = Number(scoreM[2]);
      const left = rest.slice(0, scoreM.index).trim();
      const [t1, t2] = splitTwoTeams(left);
      if (!t1 || !t2) return addMsg("Не нашёл команды", "bot");
      requireAdminLive();
      let match = findMatchByTeams(t1, t2);
      if (match) {
        const homeIsT1 = match.homeId === t1.id;
        await db.ref("matches/" + match.id).update({
          homeScore: homeIsT1 ? hs : as_,
          awayScore: homeIsT1 ? as_ : hs,
          status: "finished"
        });
        addMsg("Обновлено: " + t1.name + " " + hs + ":" + as_ + " " + t2.name, "bot");
      } else {
        await db.ref("matches").push({
          homeId: t1.id, awayId: t2.id,
          homeScore: hs, awayScore: as_,
          status: "finished",
          date: new Date().toISOString().slice(0, 16),
          stage: "regular"
        });
        addMsg("Матч создан и завершён: " + t1.name + " " + hs + ":" + as_ + " " + t2.name, "bot");
      }
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // турнир у матча А Б = Имя
    m = text.match(/^турнир\s+у\s+матча\s+(.+?)\s*=\s*(.+)$/i);
    if (m) {
      const [t1, t2] = splitTwoTeams(m[1].trim());
      const tr = findTournament(m[2].trim());
      if (!t1 || !t2) return addMsg("Команды не найдены", "bot");
      if (!tr) return addMsg("Турнир не найден", "bot");
      requireAdminLive();
      const match = findMatchByTeams(t1, t2);
      if (!match) return addMsg("Матч не найден", "bot");
      await db.ref("matches/" + match.id).update({ tournamentId: tr.id });
      addMsg("Матчу назначен турнир «" + tr.name + "»", "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // стадия финал у А Б
    m = text.match(/^стадия\s+(final|финал|1\/2|sf|1\/4|qf|1\/8|r16|third|3)\s+у\s+(.+)$/i);
    if (m) {
      let stage = m[1].toLowerCase();
      const map = { "финал": "final", "final": "final", "1/2": "sf", "sf": "sf", "1/4": "qf", "qf": "qf", "1/8": "r16", "r16": "r16", "third": "third", "3": "third" };
      stage = map[stage] || stage;
      const [t1, t2] = splitTwoTeams(m[2].trim());
      if (!t1 || !t2) return addMsg("Команды не найдены", "bot");
      requireAdminLive();
      const match = findMatchByTeams(t1, t2);
      if (!match) return addMsg("Матч не найден", "bot");
      await db.ref("matches/" + match.id).update({ stage: stage });
      addMsg("Стадия матча: " + stage, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    m = text.match(/^матч\s+(.+?)\s*[-–—]\s*(.+)$/i);
    if (m) {
      const t1 = findTeam(m[1]);
      const t2 = findTeam(m[2].trim());
      if (!t1 || !t2) return addMsg("Команды не найдены", "bot");
      requireAdminLive();
      await db.ref("matches").push({
        homeId: t1.id, awayId: t2.id,
        homeScore: 0, awayScore: 0,
        status: "scheduled",
        date: new Date().toISOString().slice(0, 16),
        stage: "regular"
      });
      addMsg("Матч создан: " + t1.name + " — " + t2.name, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // гол / ассист
    m = text.match(/^(гол|ассист)\s+(.+?)(?:\s+([+\-]?\d+))?$/i);
    if (m) {
      const field = m[1].toLowerCase() === "гол" ? "goals" : "assists";
      const pl = findPlayer(m[2].replace(/\s+[+\-]?\d+$/, "").trim());
      if (!pl) return addMsg("Игрок не найден", "bot");
      const delta = m[3] ? Number(m[3]) : 1;
      const next = await setPlayerStat(pl, field, delta);
      addMsg(pl.name + ": " + field + " = " + next, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // согласие
    m = text.match(/^согласие\s+(.+)\s+(да|нет)$/i);
    if (m) {
      const pl = findPlayer(m[1].trim());
      if (!pl) return addMsg("Игрок не найден", "bot");
      requireAdminLive();
      const ok = m[2].toLowerCase() === "да";
      await db.ref("players/" + pl.id).update({ consent: ok });
      addMsg("Согласие на фото для " + pl.name + ": " + (ok ? "да" : "нет"), "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // фото игроку
    m = text.match(/^фото\s+игроку\s+(.+)$/i);
    if (m) {
      const pl = findPlayer(m[1].trim());
      if (!pl) return addMsg("Игрок не найден", "bot");
      if (!pendingPhotoFile) return addMsg("Сначала нажмите 📎 и выберите файл, потом снова: фото игроку Имя", "bot");
      requireAdminLive();
      addMsg("Загружаю фото…", "bot");
      const url = await uploadToImgbb(pendingPhotoFile);
      pendingPhotoFile = null;
      const nameEl = document.getElementById("assistantPhotoName");
      if (nameEl) nameEl.textContent = "";
      if (!url) return addMsg("Не удалось загрузить фото", "bot");
      await db.ref("players/" + pl.id).update({ photo: url });
      addMsg("Фото установлено для " + pl.name, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // игрок Имя | команда X | 2005
    m = text.match(/^игрок\s+(.+?)(?:\s*\|\s*команда\s+(.+?))?(?:\s*\|\s*(\d{4}))?$/i);
    if (m && !text.match(/^игроку/i)) {
      requireAdminLive();
      const name = m[1].trim();
      const team = m[2] ? findTeam(m[2].trim()) : null;
      const birth = m[3] ? Number(m[3]) : null;
      const data = { name: name, goals: 0, assists: 0, consent: false };
      if (team) data.teamId = team.id;
      if (birth) data.birthYear = birth;
      await db.ref("players").push(data);
      addMsg("Игрок добавлен: " + name + (team ? " → " + team.name : ""), "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // команда Name | City
    m = text.match(/^команда\s+(.+?)(?:\s*\|\s*(.+))?$/i);
    if (m) {
      requireAdminLive();
      const name = m[1].trim();
      const city = (m[2] || "").trim();
      await db.ref("teams").push({ name: name, city: city, logo: "" });
      addMsg("Команда добавлена: " + name, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // турнир Name | 2026
    m = text.match(/^турнир\s+(.+?)(?:\s*\|\s*(.+))?$/i);
    if (m) {
      requireAdminLive();
      const name = m[1].trim();
      const season = (m[2] || "").trim();
      await db.ref("tournaments").push({ name: name, season: season, active: true, teamIds: [], groups: [] });
      addMsg("Турнир создан: " + name + (season ? " · " + season : ""), "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // новость
    m = text.match(/^новость\s+(.+?)\s*\|\s*(.+)$/is);
    if (m) {
      requireAdminLive();
      await db.ref("news").push({
        title: m[1].trim().slice(0, 120),
        text: m[2].trim().slice(0, 2000),
        date: new Date().toISOString()
      });
      addMsg("Новость добавлена: «" + m[1].trim() + "»", "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    // звёзды email +100
    m = text.match(/^звёзды\s+(\S+)\s+([+\-]?\d+)$/i);
    if (m) {
      requireAdminLive();
      const email = m[1].trim().toLowerCase();
      const delta = Number(m[2]);
      const snap = await db.ref("users").once("value");
      const all = snap.val() || {};
      let uid = null, profile = null;
      Object.entries(all).forEach(([id, u]) => {
        if ((u.email || "").toLowerCase() === email) { uid = id; profile = u; }
      });
      if (!uid) return addMsg("Пользователь с email не найден", "bot");
      const cur = Number(profile.stars) || 0;
      const next = Math.max(0, cur + delta);
      await db.ref("users/" + uid + "/stars").set(next);
      addMsg("Звёзды " + email + ": " + cur + " → " + next, "bot");
      if (typeof loadAdminData === "function") await loadAdminData();
      return;
    }

    addMsg("Не понял.\nНапишите «помощь» — полный список команд.", "bot");
  }

  function fillSuggestions() {
    const wrap = document.getElementById("assistantSuggestions");
    if (!wrap) return;
    wrap.innerHTML = "";
    SUGGESTIONS.forEach(s => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "afl-bot-chip";
      b.textContent = s.label;
      b.addEventListener("click", () => {
        const inp = inputEl();
        if (!inp) return;
        if (s.text === "помощь") {
          inp.value = s.text;
          document.getElementById("assistantSend")?.click();
        } else {
          inp.value = s.text;
          inp.focus();
        }
      });
      wrap.appendChild(b);
    });
  }

  window.openAflBot = openBot;
  function openBot() {
    const panel = document.getElementById("aflBotPanel");
    if (!panel) return;
    panel.hidden = false;
    fillSuggestions();
    if (!openedOnce) {
      openedOnce = true;
      if (chatEl() && !chatEl().dataset.welcomed) {
        addMsg("Привет! Помогу с матчами, финалами, игроками, турнирами и звёздами.\nНапишите «помощь» или выберите подсказку.\n\nДля чемпиона на сайте:\nфинал КомандаА КомандаБ 2:1 турнир НазваниеТурнира", "bot");
        chatEl().dataset.welcomed = "1";
      }
    }
    setTimeout(() => inputEl()?.focus(), 100);
  }

  function closeBot() {
    const panel = document.getElementById("aflBotPanel");
    if (panel) panel.hidden = true;
  }

  function init() {
    const fab = document.getElementById("aflBotFab");
    const close = document.getElementById("aflBotClose");
    const send = document.getElementById("assistantSend");
    const input = inputEl();
    const file = document.getElementById("assistantPhotoFile");
    if (!fab) return;

    fab.onclick = () => {
      const panel = document.getElementById("aflBotPanel");
      if (panel && !panel.hidden) closeBot();
      else openBot();
    };
    close?.addEventListener("click", closeBot);

    const run = async () => {
      const text = input?.value.trim();
      if (!text) return;
      input.value = "";
      addMsg(text, "user");
      try { await handleCommand(text); }
      catch (err) { addMsg("Ошибка: " + (err.message || err), "bot"); }
    };
    send?.addEventListener("click", run);
    input?.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); run(); }
    });
    file?.addEventListener("change", () => {
      const f = file.files?.[0];
      pendingPhotoFile = f || null;
      const nameEl = document.getElementById("assistantPhotoName");
      if (nameEl) nameEl.textContent = f ? f.name : "";
      if (f) {
        openBot();
        addMsg("Фото выбрано. Напишите: фото игроку Фамилия", "bot");
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.openAflBot = function () {
    const fab = document.getElementById("aflBotFab");
    if (fab) { fab.classList.add("is-visible"); fab.style.display = "flex"; }
    document.body.classList.add("admin-ready");
    try { openBot(); } catch (e) { console.warn(e); }
  };
})();
