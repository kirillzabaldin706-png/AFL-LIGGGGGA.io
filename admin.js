window.AFL_DEBUG = false;
if (!window.AFL_DEBUG) { const _c = console.log; console.log = function(){}; }
let currentUser = null;

/** Строгая проверка: в админку только email из списка. */
function checkIsAdmin(user) {
  if (!user || !user.email) return false;
  const email = String(user.email).trim().toLowerCase();
  // Единственный источник правды — isAdminUser из firebase-config.js
  if (typeof isAdminUser === "function") {
    const ok = isAdminUser(user);
    if (!ok) console.warn("[AFL Admin] отказ: не админ:", email);
    return ok;
  }
  const list = ["afl-liga@mail.ru", "admin@afl-league.ru", "admin@afl.ru"];
  return list.includes(email);
}

function requireAdminLive() {
  const u = auth.currentUser;
  if (!u || (typeof isAdminUser === "function" && !isAdminUser(u))) {
    showToast("Сессия админа недействительна", true);
    throw new Error("not admin");
  }
}

let cache = { teams: [], matches: [], players: [], news: [], ads: [], tournaments: [], totw: [], staff: [], suggestions: [] };

document.addEventListener("DOMContentLoaded", () => {
  // Мобильное меню админки
  const menuBtn = document.getElementById("adminMenuToggle");
  const adminNav = document.getElementById("adminNav");
  if (menuBtn && adminNav) {
    menuBtn.addEventListener("click", () => {
      adminNav.classList.toggle("open");
      menuBtn.textContent = adminNav.classList.contains("open") ? "✕" : "☰";
    });
    adminNav.querySelectorAll("button[data-panel]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (window.innerWidth <= 900) {
          adminNav.classList.remove("open");
          menuBtn.textContent = "☰";
        }
      });
    });
  }

  auth.onAuthStateChanged(async user => {
  if (user && typeof isAdminUser === "function" && isAdminUser(user) && window.__aflShowAssistant) {
    window.__aflShowAssistant();
  }
    currentUser = user;
    if (user) {
      if (!checkIsAdmin(user)) {
        await auth.signOut();
        showLogin();
        showToast("Доступ только для администратора", true);
        return;
      }
      showAdmin();
      loadAdminData();
    } else {
      showLogin();
    }
  });

  document.getElementById("loginForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    try {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      if (!checkIsAdmin(cred.user)) {
        await auth.signOut();
        showToast("Этот аккаунт не админ. Регистрация болельщиков — на главной странице.", true);
        return;
      }
      showToast("Вход в админку выполнен");
    } catch (err) {
      let msg = err.message || "Ошибка входа";
      if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password") msg = "Неверный email или пароль";
      if (err.code === "auth/user-not-found") msg = "Пользователь не найден. Создайте админа в Firebase Authentication";
      if (err.code === "auth/too-many-requests") msg = "Слишком много попыток. Подождите";
      showToast(msg, true);
    }
  });

  document.getElementById("logoutBtn")?.addEventListener("click", async () => {
    await auth.signOut();
    showToast("Вы вышли");
  });

  document.querySelectorAll(".admin-nav button[data-panel]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-nav button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".admin-panel").forEach(p => p.classList.remove("active"));
      document.getElementById("panel-" + btn.dataset.panel)?.classList.add("active");
      document.getElementById("adminTitle").textContent = btn.textContent.trim();
    });
  });

  setupTeamForm();
  setupMatchForm();
  setupPlayerForm();
  setupNewsForm();
  setupAchForm();
  setupAdForm();
  setupTournamentForm();
  setupTotwForm();
  setupPhotoPreviews();
  setupStaffForm();
  setupSettingsForm();
  setupShopForm();
  setupAdminSearch();
  setupStarsForm();
  setupAdminBetsPanel();
});

function showLogin() {
  document.getElementById("loginScreen").style.display = "block";
  document.getElementById("adminLayout").style.display = "none";
  document.body.classList.remove("admin-ready");
  const fab = document.getElementById("aflBotFab");
  if (fab) fab.style.display = "none";
  const panel = document.getElementById("aflBotPanel");
  if (panel) panel.hidden = true;
}
function showAdmin() {
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("adminLayout").style.display = "flex";
  document.body.classList.add("admin-ready");
  const fab = document.getElementById("aflBotFab");
  if (fab) {
    fab.style.cssText = "display:flex !important;visibility:visible !important;opacity:1 !important;position:fixed !important;right:20px !important;bottom:20px !important;z-index:2147483647 !important;width:64px;height:64px;border-radius:50%;border:none;background:linear-gradient(135deg,#e11d48,#0ea5e9);color:#fff;font-size:1.7rem;cursor:pointer;box-shadow:0 8px 28px rgba(225,29,72,.5);align-items:center;justify-content:center;";
  }
  if (typeof window.__aflShowAssistant === "function") window.__aflShowAssistant();
}

async function loadPath(path) {
  try {
    const snap = await db.ref(path).once("value");
    return snap.val() || {};
  } catch (err) {
    console.warn("loadPath failed:", path, err.message || err);
    return {};
  }
}

async function loadAdminData() {
  try {
    const [
      teamsVal, matchesVal, playersVal, newsVal, adsVal,
      tournamentsVal, totwVal, staffVal, settingsVal, achVal
    ] = await Promise.all([
      loadPath("teams"),
      loadPath("matches"),
      loadPath("players"),
      loadPath("news"),
      loadPath("ads"),
      loadPath("tournaments"),
      loadPath("teamOfTheRound"),
      loadPath("staff"),
      loadPath("settings"),
      loadPath("achievements")
    ]);

    cache.teams = Object.entries(teamsVal).map(([id, v]) => ({ id, ...v }));
    cache.matches = Object.entries(matchesVal).map(([id, v]) => ({ id, ...v }));
    cache.players = Object.entries(playersVal).map(([id, v]) => ({ id, ...v }));
    cache.news = Object.entries(newsVal).map(([id, v]) => ({ id, ...v }));
    cache.achievements = Object.entries(achVal || {}).map(([id, v]) => ({ id, ...v }));
    cache.ads = Object.entries(adsVal).map(([id, v]) => ({ id, ...v }));
    cache.tournaments = Object.entries(tournamentsVal).map(([id, v]) => {
      const t = { id, ...v };
      if (t.teamIds && !Array.isArray(t.teamIds)) t.teamIds = Object.values(t.teamIds).filter(Boolean);
      if (!Array.isArray(t.teamIds)) t.teamIds = [];
      return t;
    });
    cache.totw = Object.entries(totwVal).map(([id, v]) => ({ id, ...v }));
    window.cache = cache;
    cache.staff = Object.entries(staffVal).map(([id, v]) => ({ id, ...v }));
    cache.suggestions = [];

    if (document.getElementById("settingsTitle")) {
      document.getElementById("settingsTitle").value = settingsVal.siteTitle || "";
      const uo = document.getElementById("settingsUpcomingOn");
      if (uo) uo.checked = settingsVal.upcomingOn !== false;
      const ut = document.getElementById("settingsUpcomingTitle");
      if (ut) ut.value = settingsVal.upcomingTitle || "Ближайшие матчи";
      const um = document.getElementById("settingsUpcomingMax");
      if (um) um.value = settingsVal.upcomingMax || 8;
      document.getElementById("settingsEmblemUrl").value = settingsVal.emblemUrl || "";
    }

    renderAdminTeams();
    renderAdminMatches();
    renderAdminPlayers();
    renderAdminNews();
    renderAdminAchievements();
    fillAchSelects();
    renderAdminAds();
    renderAdminTournaments();
    renderAdminTotw();
    renderAdminStaff();
    renderAdminSuggestions();
    try {
      await loadAdminShop();
      renderAdminShop();
    } catch (e) { console.warn("shop", e); }
    fillTeamSelects();
    fillTotwCheckboxes();
    await loadAdminUsers();
    await loadAdminBets();
  } catch (err) {
    console.error(err);
    showToast("Ошибка загрузки: " + (err.message || ""), true);
  }
}

function fillTeamSelects() {
  document.querySelectorAll(".team-select").forEach(sel => {
    const cur = sel.value;
    sel.innerHTML = '<option value="">— выберите —</option>' +
      cache.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join("");
    if (cur) sel.value = cur;
  });
  const mt = document.getElementById("matchTournament");
  if (mt) {
    const cur = mt.value;
    mt.innerHTML = '<option value="">— Без турнира —</option>' +
      cache.tournaments.map(t => `<option value="${t.id}">${t.name}${t.season ? " (" + t.season + ")" : ""}</option>`).join("");
    if (cur) mt.value = cur;
  }
}

// ===== КОМАНДЫ =====
function setupTeamForm() {
  document.getElementById("teamForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("teamId").value;
    const name = document.getElementById("teamName").value.trim();
    const city = document.getElementById("teamCity").value.trim();
    const file = document.getElementById("teamLogo").files[0];
    if (!name) return showToast("Введите название", true);
    let logo = document.getElementById("teamLogoUrl").value;
    if (file) { showToast("Загрузка..."); logo = await uploadToImgbb(file) || logo; }
    const data = { name, city, logo: logo || "" };
    try {
      if (id) { requireAdminLive(); await db.ref("teams/" + id).update(data); showToast("Обновлено"); }
      else { requireAdminLive(); await db.ref("teams").push(data); showToast("Добавлено"); }
      resetTeamForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminTeams() {
  const tbody = document.querySelector("#adminTeamsTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.teams.map(t => `
    <tr>
      <td><img src="${t.logo || "https://via.placeholder.com/36"}" onerror="this.src='https://via.placeholder.com/36'"></td>
      <td>${t.name}</td>
      <td>${t.city || "—"}</td>
      <td>
        <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editTeam('${t.id}')">✎</button>
        <button class="btn-danger" onclick="deleteItem('teams','${t.id}')">✕</button>
      </td>
    </tr>
  `).join("") || "<tr><td colspan='4' style='text-align:center;opacity:0.5'>Нет команд</td></tr>";
}

function editTeam(id) {
  const t = cache.teams.find(x => x.id === id);
  if (!t) return;
  document.getElementById("teamId").value = t.id;
  document.getElementById("teamName").value = t.name;
  document.getElementById("teamCity").value = t.city || "";
  document.getElementById("teamLogoUrl").value = t.logo || "";
  document.getElementById("teamFormTitle").textContent = "Редактировать команду";
}

function resetTeamForm() {
  document.getElementById("teamForm").reset();
  document.getElementById("teamId").value = "";
  document.getElementById("teamLogoUrl").value = "";
  document.getElementById("teamFormTitle").textContent = "Добавить команду";
}

// ===== МАТЧИ =====
function setupMatchForm() {
  document.getElementById("matchForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("matchId").value;
    const homeId = document.getElementById("matchHome").value;
    const awayId = document.getElementById("matchAway").value;
    const homeScore = document.getElementById("matchHomeScore").value;
    const awayScore = document.getElementById("matchAwayScore").value;
    const date = document.getElementById("matchDate").value;
    const status = document.getElementById("matchStatus").value;
    if (!homeId || !awayId) return showToast("Выберите команды", true);
    if (homeId === awayId) return showToast("Команды должны быть разными", true);
    const num = id => {
      const el = document.getElementById(id);
      if (!el || el.value === "") return null;
      return Number(el.value);
    };
    const data = {
      homeId, awayId,
      homeScore: status === "finished" ? Number(homeScore) || 0 : 0,
      awayScore: status === "finished" ? Number(awayScore) || 0 : 0,
      date: date || new Date().toISOString().slice(0, 16),
      status,
      homePossession: num("matchHomePoss"),
      awayPossession: num("matchAwayPoss"),
      homeShots: num("matchHomeShots"),
      awayShots: num("matchAwayShots"),
      homeShotsOn: num("matchHomeShotsOn"),
      awayShotsOn: num("matchAwayShotsOn"),
      homeCorners: num("matchHomeCorners"),
      awayCorners: num("matchAwayCorners"),
      homeYellow: num("matchHomeYellow"),
      awayYellow: num("matchAwayYellow"),
      homeRed: num("matchHomeRed"),
      awayRed: num("matchAwayRed"),
      scorers: document.getElementById("matchScorers")?.value?.trim() || "",
      tournamentId: document.getElementById("matchTournament")?.value || "",
      stage: document.getElementById("matchStage")?.value,
      groupId: document.getElementById("matchGroupId")?.value || "" || "regular",
      streamUrl: document.getElementById("matchStreamUrl")?.value?.trim() || "",
      featured: !!document.getElementById("matchFeatured")?.checked,
      homePenalties: num("matchHomePen"),
      awayPenalties: num("matchAwayPen")
    };
    if (!data.tournamentId) data.tournamentId = null;
    try {
      if (id) { requireAdminLive(); await db.ref("matches/" + id).update(data); showToast("Обновлено"); }
      else { requireAdminLive(); await db.ref("matches").push(data); showToast("Добавлено"); }
      resetMatchForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminMatches() {
  const tbody = document.querySelector("#adminMatchesTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.matches
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(m => {
      const home = cache.teams.find(t => t.id === m.homeId)?.name || "?";
      const away = cache.teams.find(t => t.id === m.awayId)?.name || "?";
      let score = m.status === "finished" ? `${m.homeScore}:${m.awayScore}` : "—";
      if (m.status === "finished" && (m.homePenalties != null || m.awayPenalties != null) && (m.homePenalties !== "" || m.awayPenalties !== "")) {
        const hp = m.homePenalties, ap = m.awayPenalties;
        if (hp != null && ap != null) score += ` (пен. ${hp}:${ap})`;
      }
      const tn = cache.tournaments.find(t => t.id === m.tournamentId)?.name || "—";
      const stMap = {regular:"Группа",r16:"1/8",qf:"1/4",sf:"1/2",final:"Финал",third:"3-е",group:"Группа"};
      const st = stMap[m.stage] || m.stage || "—";
      return `<tr>
        <td>${m.date ? new Date(m.date).toLocaleString("ru-RU") : "—"}</td>
        <td>${home}</td><td>${score}</td><td>${away}</td>
        <td>${tn}<br><small style="opacity:0.7">${st}</small></td>
        <td>${m.status === "finished" ? "Завершён" : "Скоро"}</td>
        <td>
          <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editMatch('${m.id}')">✎</button>
          <button class="btn-danger" onclick="deleteItem('matches','${m.id}')">✕</button>
        </td>
      </tr>`;
    }).join("") || "<tr><td colspan='7' style='text-align:center;opacity:0.5'>Нет матчей</td></tr>";
}

function editMatch(id) {
  const m = cache.matches.find(x => x.id === id);
  if (!m) return;
  document.getElementById("matchId").value = m.id;
  document.getElementById("matchHome").value = m.homeId;
  document.getElementById("matchAway").value = m.awayId;
  document.getElementById("matchHomeScore").value = m.homeScore ?? 0;
  document.getElementById("matchAwayScore").value = m.awayScore ?? 0;
  document.getElementById("matchDate").value = m.date ? m.date.slice(0, 16) : "";
  document.getElementById("matchStatus").value = m.status || "scheduled";
  const mt = document.getElementById("matchTournament");
  if (mt) mt.value = m.tournamentId || "";
  const ms = document.getElementById("matchStage");
  if (ms) ms.value = m.stage || "regular";
  const msu = document.getElementById("matchStreamUrl");
  if (msu) msu.value = m.streamUrl || "";
  const mf = document.getElementById("matchFeatured");
  if (mf) mf.checked = !!m.featured;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ""; };
  set("matchHomePoss", m.homePossession);
  set("matchAwayPoss", m.awayPossession);
  set("matchHomeShots", m.homeShots);
  set("matchAwayShots", m.awayShots);
  set("matchHomeShotsOn", m.homeShotsOn);
  set("matchAwayShotsOn", m.awayShotsOn);
  set("matchHomeCorners", m.homeCorners);
  set("matchAwayCorners", m.awayCorners);
  set("matchHomeYellow", m.homeYellow);
  set("matchAwayYellow", m.awayYellow);
  set("matchHomeRed", m.homeRed);
  set("matchAwayRed", m.awayRed);
  set("matchScorers", m.scorers);
  set("matchHomePen", m.homePenalties);
  set("matchAwayPen", m.awayPenalties);
  document.getElementById("matchFormTitle").textContent = "Редактировать матч";
}

function resetMatchForm() {
  document.getElementById("matchForm").reset();
  document.getElementById("matchId").value = "";
  document.getElementById("matchFormTitle").textContent = "Добавить матч";
}

// ===== ИГРОКИ (с согласием и фото) =====
function setupPlayerForm() {
  document.getElementById("playerForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("playerId").value;
    const name = document.getElementById("playerName").value.trim();
    const teamId = document.getElementById("playerTeam").value;
    const goals = Number(document.getElementById("playerGoals").value) || 0;
    const gamesPlayed = Number(document.getElementById("playerGames")?.value) || 0;
    const teamHistoryRaw = (document.getElementById("playerTeamHistory")?.value || "").trim();
    const teamHistory = teamHistoryRaw ? teamHistoryRaw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean) : [];
    const assists = Number(document.getElementById("playerAssists").value) || 0;
    const birthYear = Number(document.getElementById("playerBirthYear").value) || null;
    const position = document.getElementById("playerPosition").value.trim();
    const number = Number(document.getElementById("playerNumber").value) || null;
    const consent = document.getElementById("playerConsent").checked;
    const file = document.getElementById("playerPhoto").files[0];

    if (!name) return showToast("Введите имя", true);

    let photo = document.getElementById("playerPhotoUrl").value;
    if (file) {
      showToast("Загрузка фото...");
      photo = await uploadToImgbb(file) || photo;
    }

    const data = { name, teamId, goals, assists, gamesPlayed, teamHistory, birthYear, position, number, consent, photo: photo || "" };

    try {
      if (id) { await db.ref("players/" + id).update(data); showToast("Игрок обновлён"); }
      else { await db.ref("players").push(data); showToast("Игрок добавлен"); }
      resetPlayerForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminPlayers() {
  const tbody = document.querySelector("#adminPlayersTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.players.map(p => {
    const team = cache.teams.find(t => t.id === p.teamId)?.name || "—";
    const blurClass = p.consent ? "" : "blurred";
    return `<tr>
      <td><img src="${p.photo || "https://via.placeholder.com/36?text=?"}" class="${blurClass}"
               onerror="this.src='https://via.placeholder.com/36?text=?'"></td>
      <td>${p.name}</td>
      <td>${team}</td>
      <td>${p.goals || 0}</td>
      <td>${p.assists || 0}</td>
      <td>${p.consent ? "✅" : "❌"}</td>
      <td>
        <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editPlayer('${p.id}')">✎</button>
        <button class="btn-danger" onclick="deleteItem('players','${p.id}')">✕</button>
      </td>
    </tr>`;
  }).join("") || "<tr><td colspan='7' style='text-align:center;opacity:0.5'>Нет игроков</td></tr>";
}

function editPlayer(id) {
  const p = cache.players.find(x => x.id === id);
  if (!p) return;
  document.getElementById("playerId").value = p.id;
  document.getElementById("playerName").value = p.name;
  document.getElementById("playerTeam").value = p.teamId || "";
  document.getElementById("playerGoals").value = p.goals || 0;
  if (document.getElementById("playerGames")) document.getElementById("playerGames").value = p.gamesPlayed || 0;
  if (document.getElementById("playerTeamHistory")) {
    const th = p.teamHistory;
    document.getElementById("playerTeamHistory").value = Array.isArray(th) ? th.join("\n") : (th || "");
  }
  document.getElementById("playerAssists").value = p.assists || 0;
  document.getElementById("playerBirthYear").value = p.birthYear || "";
  document.getElementById("playerPosition").value = p.position || "";
  document.getElementById("playerNumber").value = p.number || "";
  document.getElementById("playerConsent").checked = !!p.consent;
  document.getElementById("playerPhotoUrl").value = p.photo || "";
  document.getElementById("playerFormTitle").textContent = "Редактировать игрока";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetPlayerForm() {
  document.getElementById("playerForm").reset();
  document.getElementById("playerId").value = "";
  document.getElementById("playerPhotoUrl").value = "";
  document.getElementById("playerConsent").checked = false;
  document.getElementById("playerFormTitle").textContent = "Добавить игрока";
}

// ===== НОВОСТИ =====
function setupNewsForm() {
  document.getElementById("newsForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("newsId").value;
    const title = document.getElementById("newsTitle").value.trim();
    const text = document.getElementById("newsText").value.trim();
    const date = document.getElementById("newsDate").value;
    const file = document.getElementById("newsImage").files[0];
    if (!title) return showToast("Введите заголовок", true);
    let image = document.getElementById("newsImageUrl").value;
    if (file) { showToast("Загрузка..."); image = await uploadToImgbb(file) || image; }
    const data = { title, text, image: image || "", date: date || new Date().toISOString().slice(0, 10) };
    try {
      if (id) { await db.ref("news/" + id).update(data); showToast("Обновлено"); }
      else { await db.ref("news").push(data); showToast("Добавлено"); }
      resetNewsForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminNews() {
  const tbody = document.querySelector("#adminNewsTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.news
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(n => `<tr>
      <td><img src="${n.image || "https://via.placeholder.com/36"}" style="border-radius:6px" onerror="this.src='https://via.placeholder.com/36'"></td>
      <td>${n.title}</td>
      <td>${n.date || "—"}</td>
      <td>
        <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editNews('${n.id}')">✎</button>
        <button class="btn-danger" onclick="deleteItem('news','${n.id}')">✕</button>
      </td>
    </tr>`).join("") || "<tr><td colspan='4' style='text-align:center;opacity:0.5'>Нет новостей</td></tr>";
}

function editNews(id) {
  const n = cache.news.find(x => x.id === id);
  if (!n) return;
  document.getElementById("newsId").value = n.id;
  document.getElementById("newsTitle").value = n.title;
  document.getElementById("newsText").value = n.text || "";
  document.getElementById("newsDate").value = n.date || "";
  document.getElementById("newsImageUrl").value = n.image || "";
  document.getElementById("newsFormTitle").textContent = "Редактировать новость";
}

function resetNewsForm() {
  document.getElementById("newsForm").reset();
  document.getElementById("newsId").value = "";
  document.getElementById("newsImageUrl").value = "";
  document.getElementById("newsFormTitle").textContent = "Добавить новость";
}

// ===== РЕКЛАМА =====
function setupAdForm() {
  document.getElementById("adForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("adId").value;
    const link = document.getElementById("adLink").value.trim();
    const file = document.getElementById("adImage").files[0];
    let image = document.getElementById("adImageUrl").value;
    if (file) { showToast("Загрузка..."); image = await uploadToImgbb(file) || image; }
    if (!image) return showToast("Нужно изображение", true);
    const data = { image, link: link || "#" };
    try {
      if (id) { await db.ref("ads/" + id).update(data); showToast("Обновлено"); }
      else { await db.ref("ads").push(data); showToast("Добавлено"); }
      resetAdForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminAds() {
  const tbody = document.querySelector("#adminAdsTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.ads.map(a => `<tr>
    <td><img src="${a.image}" style="width:80px;height:40px;object-fit:cover;border-radius:6px"></td>
    <td><a href="${a.link}" target="_blank" style="color:#60a5fa">${a.link || "—"}</a></td>
    <td>
      <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editAd('${a.id}')">✎</button>
      <button class="btn-danger" onclick="deleteItem('ads','${a.id}')">✕</button>
    </td>
  </tr>`).join("") || "<tr><td colspan='3' style='text-align:center;opacity:0.5'>Нет рекламы</td></tr>";
}

function editAd(id) {
  const a = cache.ads.find(x => x.id === id);
  if (!a) return;
  document.getElementById("adId").value = a.id;
  document.getElementById("adLink").value = a.link || "";
  document.getElementById("adImageUrl").value = a.image || "";
  document.getElementById("adFormTitle").textContent = "Редактировать рекламу";
}

function resetAdForm() {
  document.getElementById("adForm").reset();
  document.getElementById("adId").value = "";
  document.getElementById("adImageUrl").value = "";
  document.getElementById("adFormTitle").textContent = "Добавить рекламу";
}

// ===== ТУРНИРЫ =====

// ===== Группы турнира =====
let tournamentGroupsState = [];

function uidGroup() {
  return "g_" + Math.random().toString(36).slice(2, 9);
}

function normalizeGroups(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(g => ({
    id: g.id || uidGroup(),
    name: g.name || "Группа",
    teamIds: Array.isArray(g.teamIds) ? g.teamIds : Object.values(g.teamIds || {}).filter(Boolean)
  }));
  return Object.entries(raw).map(([id, g]) => ({
    id: g.id || id,
    name: (g && g.name) || "Группа",
    teamIds: Array.isArray(g?.teamIds) ? g.teamIds : Object.values(g?.teamIds || {}).filter(Boolean)
  }));
}

function renderTournamentGroupsEditor() {
  const box = document.getElementById("tournamentGroupsEditor");
  if (!box) return;
  if (!tournamentGroupsState.length) {
    box.innerHTML = '<p style="font-size:0.85rem;opacity:0.65">Групп нет — будет одна общая таблица. Нажмите «+ Группа».</p>';
    return;
  }
  const teamOpts = (cache.teams || []).map(t => `<option value="${t.id}">${t.name}</option>`).join("");
  box.innerHTML = tournamentGroupsState.map((g, idx) => {
    const selected = new Set(g.teamIds || []);
    const checks = (cache.teams || []).map(t => {
      const c = selected.has(t.id) ? " checked" : "";
      return `<label style="display:flex;gap:6px;align-items:center;font-size:0.82rem"><input type="checkbox" data-gidx="${idx}" value="${t.id}"${c} style="width:auto;margin:0"> ${t.name}</label>`;
    }).join("");
    return `<div class="group-editor-card" data-idx="${idx}">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
        <input type="text" value="${(g.name || "").replace(/"/g, "&quot;")}" data-gname="${idx}" placeholder="Группа A" style="flex:1">
        <button type="button" class="btn-delete" data-gdel="${idx}">Удалить</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px;max-height:140px;overflow:auto">${checks || "Нет команд"}</div>
    </div>`;
  }).join("");

  box.querySelectorAll("[data-gname]").forEach(inp => {
    inp.addEventListener("input", () => {
      const i = +inp.getAttribute("data-gname");
      if (tournamentGroupsState[i]) tournamentGroupsState[i].name = inp.value;
    });
  });
  box.querySelectorAll("[data-gdel]").forEach(btn => {
    btn.addEventListener("click", () => {
      const i = +btn.getAttribute("data-gdel");
      tournamentGroupsState.splice(i, 1);
      renderTournamentGroupsEditor();
    });
  });
  box.querySelectorAll("input[type=checkbox][data-gidx]").forEach(cb => {
    cb.addEventListener("change", () => {
      const i = +cb.getAttribute("data-gidx");
      const ids = Array.from(box.querySelectorAll(`input[data-gidx="${i}"]:checked`)).map(x => x.value);
      if (tournamentGroupsState[i]) tournamentGroupsState[i].teamIds = ids;
    });
  });
}

function collectTournamentGroups() {
  return tournamentGroupsState.map(g => ({
    id: g.id || uidGroup(),
    name: (g.name || "Группа").trim() || "Группа",
    teamIds: Array.isArray(g.teamIds) ? g.teamIds : []
  })).filter(g => g.name);
}


function getSelectedTournamentTeamIds() {
  return Array.from(document.querySelectorAll("#tournamentTeamsBox input[type=checkbox]:checked"))
    .map(cb => cb.value)
    .filter(Boolean);
}

function fillTournamentTeamsBox(selectedIds) {
  const box = document.getElementById("tournamentTeamsBox");
  if (!box) return;
  let ids = selectedIds || [];
  if (!Array.isArray(ids)) ids = Object.values(ids || {}).filter(Boolean);
  const selected = new Set(ids);
  if (!cache.teams.length) {
    box.innerHTML = '<span style="opacity:0.6;font-size:0.9rem">Сначала добавьте команды в разделе «Команды»</span>';
    return;
  }
  box.innerHTML =
    `<div style="grid-column:1/-1;display:flex;gap:8px;margin-bottom:4px;flex-wrap:wrap">
      <button type="button" class="btn-reset" style="padding:4px 10px;font-size:0.8rem" onclick="tournamentSelectAllTeams(true)">Выбрать все</button>
      <button type="button" class="btn-reset" style="padding:4px 10px;font-size:0.8rem" onclick="tournamentSelectAllTeams(false)">Снять все</button>
      <span style="font-size:0.8rem;opacity:0.7;align-self:center">Отметьте команды — они сразу появятся в таблице турнира</span>
    </div>` +
    cache.teams.map(t => {
      const checked = selected.has(t.id) ? " checked" : "";
      return `<label style="display:flex;align-items:center;gap:8px;font-size:0.9rem;cursor:pointer;padding:4px 2px">
        <input type="checkbox" value="${t.id}"${checked} style="width:auto;margin:0">
        <span>${t.name}</span>
      </label>`;
    }).join("");
}

function tournamentSelectAllTeams(on) {
  document.querySelectorAll("#tournamentTeamsBox input[type=checkbox]").forEach(cb => { cb.checked = !!on; });
}

function setupTournamentForm() {
  document.getElementById("tournamentForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("tournamentId").value;
    const name = document.getElementById("tournamentName").value.trim();
    const season = document.getElementById("tournamentSeason").value.trim();
    const active = document.getElementById("tournamentActive").checked;
    const teamIds = getSelectedTournamentTeamIds();
    if (!name) return showToast("Введите название", true);
    let logo = document.getElementById("tournamentLogoUrl")?.value?.trim() || "";
    const file = document.getElementById("tournamentLogo")?.files?.[0];
    try {
      if (file) {
        showToast("Загрузка эмблемы...");
        logo = await uploadToImgbb(file) || logo;
      }
      let bgImage = document.getElementById("tournamentBgImageUrl")?.value?.trim() || "";
      const bgFile = document.getElementById("tournamentBgFile")?.files?.[0];
      if (bgFile) {
        showToast("Загрузка фона...");
        bgImage = await uploadToImgbb(bgFile) || bgImage;
      }
      const bgValue = document.getElementById("tournamentBgValue")?.value?.trim() || "";
      const bgLive = !!document.getElementById("tournamentBgLive")?.checked;
      const groups = typeof collectTournamentGroups === "function" ? collectTournamentGroups() : [];
      let allIds = teamIds;
      if (groups.length) {
        const set = new Set(teamIds);
        groups.forEach(g => (g.teamIds || []).forEach(tid => set.add(tid)));
        allIds = Array.from(set);
      }
      const data = {
        name, season, active,
        teamIds: allIds,
        logo: logo || "",
        bgImage: bgImage || "",
        bgValue: bgValue || "",
        bgLive: bgLive,
        groups: groups
      };
      if (id) { await db.ref("tournaments/" + id).update(data); showToast("Обновлено"); }
      else { await db.ref("tournaments").push(data); showToast("Добавлено"); }
      resetTournamentForm(); await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminTournaments() {
  const tbody = document.querySelector("#adminTournamentsTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.tournaments.map(t => {
    const n = Array.isArray(t.teamIds) ? t.teamIds.length : 0;
    const names = (Array.isArray(t.teamIds) ? t.teamIds : [])
      .map(id => cache.teams.find(x => x.id === id)?.name)
      .filter(Boolean)
      .slice(0, 4)
      .join(", ");
    const more = n > 4 ? ` +${n - 4}` : "";
    const logo = t.logo ? `<img src="${t.logo}" alt="" style="width:28px;height:28px;border-radius:6px;object-fit:cover;vertical-align:middle;margin-right:8px" onerror="this.style.display='none'">` : "";
    return `<tr>
    <td>${logo}${t.name}</td>
    <td>${t.season || "—"}</td>
    <td title="${names}${more}">${n}${names ? " · " + names + more : ""}</td>
    <td>${t.active ? "✅ Активен" : "—"}</td>
    <td>
      <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editTournament('${t.id}')">✎</button>
      <button class="btn-danger" onclick="deleteItem('tournaments','${t.id}')">✕</button>
    </td>
  </tr>`;
  }).join("") || "<tr><td colspan='5' style='text-align:center;opacity:0.5'>Нет турниров</td></tr>";
  fillTournamentTeamsBox([]);
}

function editTournament(id) {
  const t = cache.tournaments.find(x => x.id === id);
  if (!t) return;
  document.getElementById("tournamentId").value = t.id;
  document.getElementById("tournamentName").value = t.name;
  document.getElementById("tournamentSeason").value = t.season || "";
  document.getElementById("tournamentActive").checked = !!t.active;
  const tlu = document.getElementById("tournamentLogoUrl");
  if (tlu) tlu.value = t.logo || "";
  const tlf = document.getElementById("tournamentLogo");
  if (tlf) tlf.value = "";
  const bgVal = document.getElementById("tournamentBgValue");
  if (bgVal) bgVal.value = t.bgValue || "";
  const bgImg = document.getElementById("tournamentBgImageUrl");
  if (bgImg) bgImg.value = t.bgImage || "";
  const bgLive = document.getElementById("tournamentBgLive");
  if (bgLive) bgLive.checked = !!t.bgLive;
  if (typeof normalizeGroups === "function") {
    tournamentGroupsState = normalizeGroups(t.groups);
    renderTournamentGroupsEditor();
  }
  fillTournamentTeamsBox(Array.isArray(t.teamIds) ? t.teamIds : []);
  document.getElementById("tournamentFormTitle").textContent = "Редактировать турнир";
}

function resetTournamentForm() {
  document.getElementById("tournamentForm").reset();
  document.getElementById("tournamentId").value = "";
  document.getElementById("tournamentFormTitle").textContent = "Добавить турнир";
  const tlu = document.getElementById("tournamentLogoUrl");
  if (tlu) tlu.value = "";
  const bgVal = document.getElementById("tournamentBgValue");
  if (bgVal) bgVal.value = "";
  const bgImg = document.getElementById("tournamentBgImageUrl");
  if (bgImg) bgImg.value = "";
  const bgLive = document.getElementById("tournamentBgLive");
  if (bgLive) bgLive.checked = false;
  if (typeof tournamentGroupsState !== "undefined") {
    tournamentGroupsState = [];
    if (typeof renderTournamentGroupsEditor === "function") renderTournamentGroupsEditor();
  }
  fillTournamentTeamsBox([]);
}

async function deleteItem(path, id) {
  if (!confirm("Удалить запись?")) return;
  try {
    await db.ref(`${path}/${id}`).remove();
    showToast("Удалено");
    await loadAdminData();
  } catch (err) { showToast(err.message, true); }
}

// ===== ПРЕВЬЮ ФОТО =====
function setupPhotoPreviews() {
  const map = [
    { input: "playerPhoto", preview: "playerPhotoPreview", nameId: null },
    { input: "teamLogo", preview: "teamLogoPreview", nameId: null },
    { input: "newsImage", preview: null, nameId: null },
    { input: "adImage", preview: null, nameId: null }
  ];
  map.forEach(({ input, preview }) => {
    const el = document.getElementById(input);
    if (!el) return;
    // Ensure click works: if parent is label, fine; also allow button click
    const wrap = el.closest(".upload-btn");
    if (wrap) {
      wrap.addEventListener("click", e => {
        // let the input receive the click via opacity overlay
      });
    }
    el.addEventListener("change", () => {
      const file = el.files[0];
      if (!file) return;
      showToast("Файл выбран: " + file.name);
      if (preview) {
        const prev = document.getElementById(preview);
        if (prev) {
          prev.src = URL.createObjectURL(file);
          prev.style.display = "block";
          if (!document.getElementById("playerConsent")?.checked && input === "playerPhoto") {
            prev.classList.add("blurred");
          } else {
            prev.classList.remove("blurred");
          }
        }
      }
      // show filename next to button
      let nameEl = el.closest(".upload-btn-wrap")?.querySelector(".upload-filename");
      if (!nameEl && el.closest(".upload-btn-wrap")) {
        nameEl = document.createElement("span");
        nameEl.className = "upload-filename";
        el.closest(".upload-btn-wrap").appendChild(nameEl);
      }
      if (nameEl) nameEl.textContent = file.name;
    });
  });

  // Consent toggle updates preview blur
  document.getElementById("playerConsent")?.addEventListener("change", e => {
    const prev = document.getElementById("playerPhotoPreview");
    if (prev) prev.classList.toggle("blurred", !e.target.checked);
  });
}

// ===== КОМАНДА ТУРА =====
function fillTotwCheckboxes(selectedIds = []) {
  const box = document.getElementById("totwPlayersCheckboxes");
  if (!box) return;
  const selected = new Set(selectedIds);
  box.innerHTML = cache.players
    .slice()
    .sort((a, b) => ((b.goals || 0) + (b.assists || 0)) - ((a.goals || 0) + (a.assists || 0)))
    .map(p => {
      const team = cache.teams.find(t => t.id === p.teamId)?.name || "";
      const checked = selected.has(p.id) ? "checked" : "";
      return `
        <label style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:pointer;background:rgba(255,255,255,0.03);font-size:0.85rem">
          <input type="checkbox" name="totwPlayer" value="${p.id}" ${checked} style="width:auto">
          <span>${p.name} <small style="opacity:0.5">(${team}) ${p.goals || 0}Г ${p.assists || 0}П</small></span>
        </label>
      `;
    }).join("") || "<p style='opacity:0.5'>Сначала добавьте игроков</p>";
}

function setupTotwForm() {
  document.getElementById("totwForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("totwId").value;
    const title = document.getElementById("totwTitle").value.trim();
    const round = Number(document.getElementById("totwRound").value) || 1;
    const players = [...document.querySelectorAll('input[name="totwPlayer"]:checked')].map(c => c.value);

    if (!title) return showToast("Введите название", true);
    if (!players.length) return showToast("Выберите хотя бы одного игрока", true);

    const tournamentId = document.getElementById("totwTournament")?.value || "";
    const kind = document.getElementById("totwKind")?.value || "round";
    const data = {
      title,
      round,
      players,
      tournamentId: tournamentId || null,
      kind
    };

    try {
      if (id) {
        await db.ref("teamOfTheRound/" + id).update(data);
        showToast("Состав обновлён");
      } else {
        await db.ref("teamOfTheRound").push(data);
        showToast("Состав добавлен");
      }
      resetTotwForm();
      await loadAdminData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

function renderAdminTotw() {
  const tbody = document.querySelector("#adminTotwTable tbody");
  if (!tbody) return;
  const kindLabel = { round: "Тур", season: "Год/сезон", tournament: "Турнир" };
  tbody.innerHTML = cache.totw
    .sort((a, b) => (b.round || 0) - (a.round || 0))
    .map(t => {
      const tn = cache.tournaments.find(x => x.id === t.tournamentId)?.name || "—";
      return `<tr>
        <td>${t.round || "—"}</td>
        <td>${t.title || "—"}<br><small style="opacity:0.65">${kindLabel[t.kind] || "Тур"} · ${tn}</small></td>
        <td>${(t.players || []).length}</td>
        <td>
          <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editTotw('${t.id}')">✎</button>
          <button class="btn-danger" onclick="deleteItem('teamOfTheRound','${t.id}')">✕</button>
        </td>
      </tr>`;
    }).join("") || "<tr><td colspan='4' style='text-align:center;opacity:0.5'>Нет составов</td></tr>";
}

function editTotw(id) {
  const t = cache.totw.find(x => x.id === id);
  if (!t) return;
  document.getElementById("totwId").value = t.id;
  document.getElementById("totwTitle").value = t.title || "";
  document.getElementById("totwRound").value = t.round || 1;
  const tt = document.getElementById("totwTournament");
  if (tt) tt.value = t.tournamentId || "";
  const tk = document.getElementById("totwKind");
  if (tk) tk.value = t.kind || "round";
  fillTotwCheckboxes(t.players || []);
  document.getElementById("totwFormTitle").textContent = "Редактировать состав";
  document.querySelectorAll(".admin-nav button").forEach(b => b.classList.remove("active"));
  document.querySelector('[data-panel="totw"]')?.classList.add("active");
  document.querySelectorAll(".admin-panel").forEach(p => p.classList.remove("active"));
  document.getElementById("panel-totw")?.classList.add("active");
  document.getElementById("adminTitle").textContent = "⭐ Команда тура";
}

function resetTotwForm() {
  document.getElementById("totwForm")?.reset();
  document.getElementById("totwId").value = "";
  document.getElementById("totwFormTitle").textContent = "Добавить лучший состав";
  fillTotwCheckboxes([]);
}


function setupStaffForm() {
  document.getElementById("staffForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("staffId").value;
    const name = document.getElementById("staffName").value.trim();
    const role = document.getElementById("staffRole").value;
    const teamId = document.getElementById("staffTeam")?.value || "";
    const file = document.getElementById("staffPhoto")?.files[0];
    if (!name) return showToast("Введите имя", true);
    let photo = document.getElementById("staffPhotoUrl").value;
    if (file) { showToast("Загрузка..."); photo = await uploadToImgbb(file) || photo; }
    const data = { name, role, teamId, photo: photo || "" };
    try {
      if (id) await db.ref("staff/" + id).update(data);
      else await db.ref("staff").push(data);
      showToast("Сохранено");
      document.getElementById("staffForm").reset();
      document.getElementById("staffId").value = "";
      await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminStaff() {
  const tbody = document.querySelector("#adminStaffTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.staff.map(s => `
    <tr>
      <td><img src="${s.photo || "https://via.placeholder.com/34"}"></td>
      <td>${s.name}</td>
      <td>${s.role || ""}</td>
      <td>
        <button class="btn-danger" onclick="deleteItem('staff','${s.id}')">✕</button>
      </td>
    </tr>
  `).join("") || "<tr><td colspan='4' style='text-align:center;opacity:.5'>Пусто</td></tr>";
}

function setupSettingsForm() {
  document.getElementById("settingsEmblem")?.addEventListener("change", e => {
    const f = e.target.files[0];
    if (f) {
      const prev = document.getElementById("settingsEmblemPreview");
      if (prev) { prev.src = URL.createObjectURL(f); prev.style.display = "block"; }
    }
  });
  document.getElementById("settingsForm") /* palette hook */?.addEventListener("submit", async e => {
    e.preventDefault();
    const siteTitle = document.getElementById("settingsTitle").value.trim();
    const upcomingOn = document.getElementById("settingsUpcomingOn")?.checked !== false;
    const upcomingTitle = document.getElementById("settingsUpcomingTitle")?.value?.trim() || "Ближайшие матчи";
    const upcomingMax = Math.min(20, Math.max(1, Number(document.getElementById("settingsUpcomingMax")?.value) || 8));
    const file = document.getElementById("settingsEmblem")?.files[0];
    let emblemUrl = document.getElementById("settingsEmblemUrl").value;
    if (file) {
      showToast("Загрузка эмблемы...");
      emblemUrl = await uploadToImgbb(file) || emblemUrl;
    }
    try {
      await db.ref("settings").update({
        siteTitle,
        emblemUrl: emblemUrl || "",
        upcomingOn,
        upcomingTitle,
        upcomingMax
      });
      document.getElementById("settingsEmblemUrl").value = emblemUrl || "";
      showToast("Оформление сохранено");
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminSuggestions() {
  const tbody = document.querySelector("#adminSuggestionsTable tbody");
  if (!tbody) return;
  tbody.innerHTML = cache.suggestions
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(s => `
      <tr>
        <td>${s.date ? new Date(s.date).toLocaleString("ru-RU") : "—"}</td>
        <td>${s.name || ""}</td>
        <td>${s.contact || ""}</td>
        <td style="max-width:240px;white-space:normal">${s.text || ""}</td>
        <td><button class="btn-danger" onclick="deleteItem('suggestions','${s.id}')">✕</button></td>
      </tr>
    `).join("") || "<tr><td colspan='5' style='text-align:center;opacity:.5'>Нет предложений</td></tr>";
}


function filterAdminTable(tableId, query) {
  const q = (query || "").trim().toLowerCase();
  const tbody = document.querySelector("#" + tableId + " tbody");
  if (!tbody) return;
  let visible = 0;
  tbody.querySelectorAll("tr").forEach(tr => {
    // skip empty placeholder rows with colspan
    const text = tr.textContent.toLowerCase();
    const show = !q || text.includes(q);
    tr.style.display = show ? "" : "none";
    if (show) visible++;
  });
}

function setupAdminSearch() {
  const binds = [
    ["adminTeamSearch", "adminTeamsTable"],
    ["adminPlayerSearch", "adminPlayersTable"],
    ["adminMatchSearch", "adminMatchesTable"],
    ["adminNewsSearch", "adminNewsTable"],
    ["adminStaffSearch", "adminStaffTable"],
    ["adminShopSearch", "adminShopTable"],
    ["adminUserSearch", "adminUsersTable"],
    ["adminBetsSearch", "adminBetsTable"]
  ];
  binds.forEach(([inputId, tableId]) => {
    const input = document.getElementById(inputId);
    if (!input) return;
    const run = () => filterAdminTable(tableId, input.value);
    input.addEventListener("input", run);
    input.addEventListener("search", run); // clear button in some browsers
  });
}


let adminShop = [];
async function loadAdminShop() {
  const snap = await db.ref("shop").once("value");
  adminShop = Object.entries(snap.val() || {}).map(([id, v]) => ({ id, ...v }));
}

function renderAdminShop() {
  const tbody = document.querySelector("#adminShopTable tbody");
  if (!tbody) return;
  tbody.innerHTML = adminShop.map(p => `
    <tr>
      <td><img src="${p.image || "https://via.placeholder.com/34"}"></td>
      <td>${p.name}</td>
      <td>${p.price || 0} ⭐</td>
      <td><button class="btn-danger" onclick="deleteItem('shop','${p.id}')">✕</button></td>
    </tr>
  `).join("") || "<tr><td colspan='4' style='text-align:center;opacity:.5'>Пусто</td></tr>";
}

function setupShopForm() {
  document.getElementById("shopForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("shopId").value;
    const name = document.getElementById("shopName").value.trim();
    const price = Number(document.getElementById("shopPrice").value) || 0;
    const description = document.getElementById("shopDesc").value.trim();
    const file = document.getElementById("shopImage")?.files[0];
    let image = document.getElementById("shopImageUrl").value;
    if (!name) return showToast("Введите название", true);
    if (file) {
      showToast("Загрузка...");
      image = await uploadToImgbb(file) || image;
    }
    const data = { name, price, description, image: image || "" };
    try {
      if (id) await db.ref("shop/" + id).update(data);
      else await db.ref("shop").push(data);
      showToast("Товар сохранён");
      document.getElementById("shopForm").reset();
      document.getElementById("shopId").value = "";
      await loadAdminShop();
      renderAdminShop();
    } catch (err) { showToast(err.message, true); }
  });
}


// ========== ПОЛЬЗОВАТЕЛИ / ЗВЁЗДЫ ==========
let adminUsers = [];
let adminBetsCache = [];

async function loadAdminUsers() {
  try {
    const snap = await db.ref("users").once("value");
    adminUsers = Object.entries(snap.val() || {}).map(([id, v]) => ({ id, ...v }));
    renderAdminUsers();
  } catch (e) {
    console.warn("users", e);
    adminUsers = [];
    renderAdminUsers();
  }
}

function renderAdminUsers() {
  const tbody = document.querySelector("#adminUsersTable tbody");
  if (!tbody) return;
  if (!adminUsers.length) {
    tbody.innerHTML = "<tr><td colspan='5' style='text-align:center;opacity:.5'>Нет пользователей (или нет прав на чтение /users)</td></tr>";
    return;
  }
  const sorted = [...adminUsers].sort((a, b) => (b.stars || 0) - (a.stars || 0));
  tbody.innerHTML = sorted.map(u => `
    <tr>
      <td>${u.email || "—"}</td>
      <td>${u.displayName || "—"}</td>
      <td><strong>${u.stars ?? 0}</strong> ⭐</td>
      <td style="font-size:.75rem;max-width:120px;overflow:hidden;text-overflow:ellipsis" title="${u.id}">${u.id}</td>
      <td><button type="button" class="btn-save" style="padding:6px 10px;font-size:.8rem"
        onclick="selectUserForStars('${u.id}')">Выбрать</button></td>
    </tr>
  `).join("");
}

window.selectUserForStars = function(uid) {
  const u = adminUsers.find(x => x.id === uid);
  if (!u) return;
  document.getElementById("starsUserId").value = uid;
  document.getElementById("starsUserEmail").value = u.email || "";
  document.getElementById("starsCurrent").value = (u.stars ?? 0) + " ⭐";
  document.getElementById("starsDelta").focus();
  // switch panel if needed
  document.querySelector('[data-panel="users"]')?.click();
};

function setupStarsForm() {
  document.getElementById("starsAdjustForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const uid = document.getElementById("starsUserId").value.trim();
    const delta = Math.floor(Number(document.getElementById("starsDelta").value));
    const note = document.getElementById("starsNote").value.trim();
    if (!uid) return showToast("Укажите UID", true);
    if (!delta || isNaN(delta)) return showToast("Укажите изменение (+ или −)", true);
    try {
      const ref = db.ref("users/" + uid);
      const snap = await ref.once("value");
      if (!snap.exists()) return showToast("Пользователь не найден", true);
      const cur = Number(snap.val().stars) || 0;
      const next = Math.max(0, cur + delta);
      await ref.update({
        stars: next,
        lastStarsAdjust: {
          delta,
          from: cur,
          to: next,
          note: note || "",
          at: new Date().toISOString(),
          by: (currentUser && currentUser.email) || "admin"
        }
      });
      showToast((delta > 0 ? "Начислено +" : "Списано ") + delta + " ⭐ → баланс " + next);
      document.getElementById("starsDelta").value = "";
      document.getElementById("starsNote").value = "";
      await loadAdminUsers();
      const u = adminUsers.find(x => x.id === uid);
      if (u) selectUserForStars(uid);
    } catch (err) {
      showToast("Ошибка: " + (err.message || err), true);
    }
  });
}

async function loadAdminBets() {
  try {
    const [betsSnap, usersSnap] = await Promise.all([
      db.ref("bets").once("value"),
      db.ref("users").once("value")
    ]);
    const users = usersSnap.val() || {};
    adminBetsCache = Object.entries(betsSnap.val() || {}).map(([id, v]) => {
      const u = users[v.userId] || {};
      return { id, ...v, userEmail: u.email || v.userId, userName: u.displayName || "" };
    }).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    renderAdminBets();
  } catch (e) {
    console.warn("bets", e);
    adminBetsCache = [];
    renderAdminBets();
  }
}

function renderAdminBets() {
  const tbody = document.querySelector("#adminBetsTable tbody");
  if (!tbody) return;
  if (!adminBetsCache.length) {
    tbody.innerHTML = "<tr><td colspan='7' style='text-align:center;opacity:.5'>Ставок нет</td></tr>";
    return;
  }
  tbody.innerHTML = adminBetsCache.map(b => {
    const m = cache.matches.find(x => x.id === b.matchId);
    const home = cache.teams.find(t => t.id === m?.homeId)?.name || "?";
    const away = cache.teams.find(t => t.id === m?.awayId)?.name || "?";
    const pickL = b.pick === "home" ? "П1" : b.pick === "away" ? "П2" : "X";
    const st = b.status === "open" ? "⏳ open" : b.status === "won" ? "✅ won" : "❌ lost";
    return `<tr>
      <td>${b.userEmail || b.userId}<br><small>${b.userName || ""}</small></td>
      <td>${home} — ${away}</td>
      <td>${pickL}</td>
      <td>${b.amount || 0}⭐</td>
      <td>${b.odds || "—"}</td>
      <td>${st}${b.payout ? " · " + b.payout + "⭐" : ""}</td>
      <td>${b.status === "open" ? `<button type="button" class="btn-danger" style="padding:4px 8px" onclick="adminCancelBet('${b.id}')">Отмена</button>` : ""}</td>
    </tr>`;
  }).join("");
}

window.adminCancelBet = async function(betId) {
  if (!confirm("Отменить ставку и вернуть сумму игроку?")) return;
  try {
    if (!auth.currentUser) return showToast("Нет сессии админа — войдите снова", true);
    const snap = await db.ref("bets/" + betId).once("value");
    const bet = snap.val();
    if (!bet || bet.status !== "open") return showToast("Ставка уже закрыта", true);
    const amount = Number(bet.amount) || 0;
    // Сначала статус ставки, потом возврат звёзд
    await db.ref("bets/" + betId).update({
      status: "cancelled",
      payout: amount,
      settledAt: new Date().toISOString()
    });
    if (bet.userId && amount > 0) {
      const starRef = db.ref("users/" + bet.userId + "/stars");
      const us = await starRef.once("value");
      const cur = Number(us.val()) || 0;
      await starRef.set(cur + amount);
    }
    showToast("Ставка отменена, +" + amount + " ⭐ возвращено");
    await loadAdminBets();
    await loadAdminUsers();
  } catch (e) {
    console.error("adminCancelBet", e);
    const msg = (e && e.message) || String(e);
    if (String(msg).indexOf("PERMISSION") >= 0) {
      showToast("Нет прав в Rules. Publish правила и войди как afl-liga@mail.ru", true);
    } else {
      showToast(msg, true);
    }
  }
};

function setupAdminBetsPanel() {
  document.getElementById("adminSettleAllBtn")?.addEventListener("click", adminSettleAllBets);
}

async function adminSettleAllBets() {
  showToast("Пересчёт...");
  try {
    const [betsSnap, matchesSnap] = await Promise.all([
      db.ref("bets").once("value"),
      db.ref("matches").once("value")
    ]);
    const matches = matchesSnap.val() || {};
    const bets = betsSnap.val() || {};
    let settled = 0;
    let paid = 0;

    for (const [id, bet] of Object.entries(bets)) {
      if (!bet || bet.status !== "open") continue;
      const m = matches[bet.matchId];
      if (!m || m.status !== "finished") continue;

      const hs = Number(m.homeScore ?? 0) || 0;
      const as = Number(m.awayScore ?? 0) || 0;
      let result = "draw";
      if (hs > as) result = "home";
      else if (hs < as) result = "away";

      const pick = String(bet.pick || "").toLowerCase();
      if (pick === result) {
        const win = Math.floor(Number(bet.amount || 0) * Number(bet.odds || 2));
        const uref = db.ref("users/" + bet.userId);
        const us = await uref.once("value");
        const cur = Number(us.val()?.stars) || 0;
        await uref.update({ stars: cur + win });
        await db.ref("bets/" + id).update({ status: "won", payout: win, settledAt: new Date().toISOString() });
        paid += win;
      } else {
        await db.ref("bets/" + id).update({ status: "lost", payout: 0, settledAt: new Date().toISOString() });
      }
      settled++;
    }
    showToast("Закрыто ставок: " + settled + (paid ? ", выплачено " + paid + " ⭐" : ""));
    await loadAdminBets();
    await loadAdminUsers();
  } catch (e) {
    showToast("Ошибка: " + (e.message || e), true);
  }
}


// Tournament UI extras
document.getElementById("tournamentAddGroupBtn")?.addEventListener("click", () => {
  const n = tournamentGroupsState.length;
  const letter = String.fromCharCode(65 + (n % 26));
  tournamentGroupsState.push({ id: uidGroup(), name: "Группа " + letter, teamIds: [] });
  renderTournamentGroupsEditor();
});

document.getElementById("tournamentBgPalette")?.querySelectorAll(".swatch").forEach(btn => {
  btn.addEventListener("click", () => {
    const v = btn.getAttribute("data-bg") || "";
    const inp = document.getElementById("tournamentBgValue");
    if (inp) inp.value = v;
  });
});
document.getElementById("tournamentBgColorPick")?.addEventListener("input", e => {
  const inp = document.getElementById("tournamentBgValue");
  if (inp) inp.value = e.target.value;
});

const _origResetTournament = typeof resetTournamentForm === "function" ? resetTournamentForm : null;
window.resetTournamentForm = function() {
  document.getElementById("tournamentId") && (document.getElementById("tournamentId").value = "");
  document.getElementById("tournamentName") && (document.getElementById("tournamentName").value = "");
  document.getElementById("tournamentSeason") && (document.getElementById("tournamentSeason").value = "");
  document.getElementById("tournamentActive") && (document.getElementById("tournamentActive").checked = true);
  document.getElementById("tournamentLogoUrl") && (document.getElementById("tournamentLogoUrl").value = "");
  document.getElementById("tournamentLogo") && (document.getElementById("tournamentLogo").value = "");
  document.getElementById("tournamentBgValue") && (document.getElementById("tournamentBgValue").value = "");
  document.getElementById("tournamentBgImageUrl") && (document.getElementById("tournamentBgImageUrl").value = "");
  document.getElementById("tournamentBgFile") && (document.getElementById("tournamentBgFile").value = "");
  document.getElementById("tournamentBgLive") && (document.getElementById("tournamentBgLive").checked = false);
  tournamentGroupsState = [];
  renderTournamentGroupsEditor();
  fillTournamentTeamsBox([]);
  const title = document.getElementById("tournamentFormTitle");
  if (title) title.textContent = "Добавить турнир";
};

window.editTournament = function(id) {
  const t = (cache.tournaments || []).find(x => x.id === id);
  if (!t) return;
  document.getElementById("tournamentId").value = t.id;
  document.getElementById("tournamentName").value = t.name || "";
  document.getElementById("tournamentSeason").value = t.season || "";
  document.getElementById("tournamentActive").checked = t.active !== false;
  document.getElementById("tournamentLogoUrl").value = t.logo || "";
  const bgVal = document.getElementById("tournamentBgValue");
  if (bgVal) bgVal.value = t.bgValue || "";
  const bgImg = document.getElementById("tournamentBgImageUrl");
  if (bgImg) bgImg.value = t.bgImage || "";
  const bgLive = document.getElementById("tournamentBgLive");
  if (bgLive) bgLive.checked = !!t.bgLive;
  tournamentGroupsState = normalizeGroups(t.groups);
  renderTournamentGroupsEditor();
  fillTournamentTeamsBox(t.teamIds || []);
  const title = document.getElementById("tournamentFormTitle");
  if (title) title.textContent = "Редактировать турнир";
  document.getElementById("panel-tournaments")?.scrollIntoView({ behavior: "smooth" });
};

// Settings palette
document.getElementById("settingsPresetPalette")?.querySelectorAll(".preset").forEach(btn => {
  btn.addEventListener("click", () => {
    const p = document.getElementById("settingsPrimary");
    const a = document.getElementById("settingsAccent");
    const b = document.getElementById("settingsPageBg");
    if (p) p.value = btn.getAttribute("data-primary") || p.value;
    if (a) a.value = btn.getAttribute("data-accent") || a.value;
    if (b) b.value = btn.getAttribute("data-bg") || b.value;
  });
});


// Оформление: палитра + hero
(function enhanceSettingsForm() {
  const form = document.getElementById("settingsForm");
  if (!form || form.dataset.palette === "1") return;
  form.dataset.palette = "1";
  form.addEventListener("submit", async function (e) {
    // runs in addition — merge via timeout after default handler may race; better patch data in capture
  }, true);
})();

async function saveSettingsExtras(base) {
  const primary = document.getElementById("settingsPrimary")?.value || "#1e3a5f";
  const accent = document.getElementById("settingsAccent")?.value || "#e11d48";
  const pageBg = document.getElementById("settingsPageBg")?.value || "#f1f5f9";
  let heroBg = document.getElementById("settingsHeroBgUrl")?.value?.trim() || "";
  const heroFile = document.getElementById("settingsHeroBgFile")?.files?.[0];
  if (heroFile) {
    heroBg = await uploadToImgbb(heroFile) || heroBg;
  }
  const heroLive = !!document.getElementById("settingsHeroLive")?.checked;
  return Object.assign({}, base || {}, { primary, accent, pageBg, heroBg, heroLive });
}

// Monkey-patch settings submit if exists
(function() {
  const form = document.getElementById("settingsForm");
  if (!form) return;
  form.addEventListener("submit", async e => {
    // Let existing listener run; we also write palette keys
    setTimeout(async () => {
      try {
        const primary = document.getElementById("settingsPrimary")?.value;
        const accent = document.getElementById("settingsAccent")?.value;
        const pageBg = document.getElementById("settingsPageBg")?.value;
        let heroBg = document.getElementById("settingsHeroBgUrl")?.value?.trim() || "";
        const heroFile = document.getElementById("settingsHeroBgFile")?.files?.[0];
        if (heroFile) heroBg = await uploadToImgbb(heroFile) || heroBg;
        const heroLive = !!document.getElementById("settingsHeroLive")?.checked;
        const patch = {};
        if (primary) patch.primary = primary;
        if (accent) patch.accent = accent;
        if (pageBg) patch.pageBg = pageBg;
        if (heroBg) patch.heroBg = heroBg;
        patch.heroLive = heroLive;
        await db.ref("settings").update(patch);
      } catch (err) { console.error(err); }
    }, 800);
  });
})();

// Помощник: только после входа админа, когда FAB уже в DOM
(function gateAssistant() {
  function show() {
    document.body.classList.add("admin-ready");
    const fab = document.getElementById("aflBotFab");
    if (fab) {
      fab.style.display = "flex";
      fab.style.visibility = "visible";
      fab.style.opacity = "1";
    }
  }
  function hide() {
    document.body.classList.remove("admin-ready");
    const fab = document.getElementById("aflBotFab");
    const panel = document.getElementById("aflBotPanel");
    if (fab) fab.style.display = "none";
    if (panel) panel.hidden = true;
  }
  function sync(user) {
    try {
      if (user && typeof isAdminUser === "function" && isAdminUser(user)) show();
      else if (user && user.email && /afl-liga@mail\.ru/i.test(user.email)) show();
      else hide();
    } catch (e) { console.warn("assistant gate", e); }
  }
  function bind() {
    if (typeof auth === "undefined") return;
    auth.onAuthStateChanged(sync);
    if (auth.currentUser) sync(auth.currentUser);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
  // ещё раз чуть позже — на случай позднего auth
  setTimeout(function () {
    if (typeof auth !== "undefined" && auth.currentUser) sync(auth.currentUser);
  }, 1500);
  window.__aflShowAssistant = show;
  window.__aflHideAssistant = hide;
})();


// Группы в форме матча
function fillMatchGroups(tournamentId, selected) {
  const sel = document.getElementById("matchGroupId");
  if (!sel) return;
  const t = (cache.tournaments || []).find(x => x.id === tournamentId);
  const groups = t ? (Array.isArray(t.groups) ? t.groups : Object.values(t.groups || {})) : [];
  sel.innerHTML = '<option value="">— не указана —</option>' +
    groups.map(g => `<option value="${g.id}" ${selected === g.id ? "selected" : ""}>${g.name || g.id}</option>`).join("");
}
document.getElementById("matchTournament")?.addEventListener("change", e => {
  fillMatchGroups(e.target.value, "");
});


// ===== ДОСТИЖЕНИЯ =====
function fillAchSelects() {
  const ps = document.getElementById("achPlayer");
  const ts = document.getElementById("achTeam");
  if (ps) {
    const cur = ps.value;
    ps.innerHTML = '<option value="">— выбрать —</option>' +
      (cache.players || []).map(p => `<option value="${p.id}">${p.name}</option>`).join("");
    if (cur) ps.value = cur;
  }
  if (ts) {
    const cur = ts.value;
    ts.innerHTML = '<option value="">— команда —</option>' +
      (cache.teams || []).map(t => `<option value="${t.id}">${t.name}</option>`).join("");
    if (cur) ts.value = cur;
  }
}

function setupAchForm() {
  document.getElementById("achForm")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id = document.getElementById("achId").value;
    const text = document.getElementById("achText").value.trim();
    const playerId = document.getElementById("achPlayer").value || null;
    const teamId = document.getElementById("achTeam").value || null;
    let playerName = document.getElementById("achPlayerName").value.trim();
    const date = document.getElementById("achDate").value || new Date().toISOString().slice(0, 10);
    const file = document.getElementById("achPhoto").files[0];
    if (!text) return showToast("Введите текст", true);
    let photo = document.getElementById("achPhotoUrl").value || "";
    if (playerId) {
      const pl = (cache.players || []).find(p => p.id === playerId);
      if (pl) {
        if (!playerName) playerName = pl.name;
        if (!photo && pl.photo) photo = pl.photo;
        if (!teamId && pl.teamId) {
          /* keep optional */
        }
      }
    }
    if (file) {
      showToast("Загрузка фото...");
      photo = await uploadToImgbb(file) || photo;
    }
    const teamName = teamId ? ((cache.teams || []).find(t => t.id === teamId) || {}).name || "" : "";
    const data = {
      text,
      playerId: playerId || null,
      teamId: teamId || (playerId ? ((cache.players || []).find(p => p.id === playerId) || {}).teamId || null : null),
      playerName: playerName || "",
      teamName,
      date,
      photo: photo || "",
      consent: true
    };
    if (!data.teamId && playerId) {
      const pl = (cache.players || []).find(p => p.id === playerId);
      if (pl && pl.teamId) data.teamId = pl.teamId;
      if (pl && !data.teamName) {
        data.teamName = ((cache.teams || []).find(t => t.id === pl.teamId) || {}).name || "";
      }
    }
    try {
      if (id) { await db.ref("achievements/" + id).update(data); showToast("Достижение обновлено"); }
      else { await db.ref("achievements").push(data); showToast("Достижение добавлено"); }
      resetAchForm();
      await loadAdminData();
    } catch (err) { showToast(err.message, true); }
  });
}

function renderAdminAchievements() {
  const tbody = document.querySelector("#adminAchTable tbody");
  if (!tbody) return;
  const list = (cache.achievements || []).slice().sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  tbody.innerHTML = list.map(a => {
    const pl = (cache.players || []).find(p => p.id === a.playerId);
    const photo = a.photo || (pl && pl.photo) || "https://via.placeholder.com/36";
    return `<tr>
      <td><img src="${photo}" style="border-radius:6px;width:36px;height:36px;object-fit:cover" onerror="this.src='https://via.placeholder.com/36'"></td>
      <td>${a.playerName || (pl && pl.name) || "—"}</td>
      <td>${a.text || ""}</td>
      <td>${a.date || "—"}</td>
      <td>
        <button class="btn-save" style="padding:6px 10px;font-size:0.8rem" onclick="editAch('${a.id}')">✎</button>
        <button class="btn-danger" onclick="deleteItem('achievements','${a.id}')">✕</button>
      </td>
    </tr>`;
  }).join("") || "<tr><td colspan='5' style='text-align:center;opacity:0.5'>Нет достижений</td></tr>";
}

window.editAch = function(id) {
  const a = (cache.achievements || []).find(x => x.id === id);
  if (!a) return;
  fillAchSelects();
  document.getElementById("achId").value = a.id;
  document.getElementById("achText").value = a.text || "";
  document.getElementById("achPlayer").value = a.playerId || "";
  document.getElementById("achTeam").value = a.teamId || "";
  document.getElementById("achPlayerName").value = a.playerName || "";
  document.getElementById("achDate").value = a.date || "";
  document.getElementById("achPhotoUrl").value = a.photo || "";
  document.getElementById("achFormTitle").textContent = "Редактировать достижение";
};

window.resetAchForm = function() {
  document.getElementById("achForm")?.reset();
  document.getElementById("achId").value = "";
  document.getElementById("achPhotoUrl").value = "";
  document.getElementById("achFormTitle").textContent = "Добавить достижение";
};
