/**
 * Турнирные таблицы: отдельная таблица на каждый турнир.
 * Матчи без tournamentId попадают в блок «Без турнира».
 */

/** Firebase иногда отдаёт массив как объект {0: id, 1: id} */
function normalizeIdList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(Boolean);
  if (typeof val === "object") return Object.values(val).filter(Boolean);
  return [];
}

function calculateStandings(matches, teams, tournamentId, enrolledTeamIds) {
  const table = {};
  const enrolled = normalizeIdList(enrolledTeamIds);
  const enroll = enrolled.length ? new Set(enrolled) : null;

  const baseTeams = enroll
    ? teams.filter(t => enroll.has(t.id))
    : teams;

  baseTeams.forEach(t => {
    table[t.id] = {
      id: t.id, name: t.name, logo: t.logo || "",
      played: 0, win: 0, draw: 0, lose: 0, gf: 0, ga: 0, points: 0, form: []
    };
  });

  // Плей-офф (1/8, 1/4, 1/2, финал, 3-е место) НЕ влияет на турнирную таблицу
  const PLAYOFF_STAGES = new Set(["r16", "qf", "sf", "final", "third"]);
  const sortedMatches = [...matches]
    .filter(m => m.status === "finished")
    .filter(m => !PLAYOFF_STAGES.has(m.stage))
    .filter(m => {
      if (tournamentId === "__none__") return !m.tournamentId;
      if (tournamentId) return m.tournamentId === tournamentId;
      return true;
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  sortedMatches.forEach(m => {
    // если команда сыграла, но не в списке участников — всё равно добавим в таблицу
    [m.homeId, m.awayId].forEach(tid => {
      if (!table[tid]) {
        const tm = teams.find(x => x.id === tid);
        if (tm) {
          table[tid] = {
            id: tm.id, name: tm.name, logo: tm.logo || "",
            played: 0, win: 0, draw: 0, lose: 0, gf: 0, ga: 0, points: 0, form: []
          };
        }
      }
    });
    const home = table[m.homeId];
    const away = table[m.awayId];
    if (!home || !away) return;
    const hs = Number(m.homeScore) || 0;
    const as = Number(m.awayScore) || 0;
    home.played++; away.played++;
    home.gf += hs; home.ga += as;
    away.gf += as; away.ga += hs;
    if (hs > as) {
      home.win++; home.points += 3; away.lose++;
      home.form.push("W"); away.form.push("L");
    } else if (hs < as) {
      away.win++; away.points += 3; home.lose++;
      home.form.push("L"); away.form.push("W");
    } else {
      home.draw++; away.draw++; home.points++; away.points++;
      home.form.push("D"); away.form.push("D");
    }
  });

  Object.values(table).forEach(t => { t.form = t.form.slice(-5); });

  let rows = Object.values(table);
  // Если задан список участников — показываем всех (даже 0 игр). Иначе только сыгравшие.
  if (!enroll) {
    rows = rows.filter(t => t.played > 0);
  }

  return rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga, gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.name.localeCompare(b.name);
  });
}

let standingsByTournament = {}; // id -> rows
let currentStandingsTab = null;

function standingsTableHTML(tableId) {
  return `
    <div class="table-wrapper">
      <table class="standings-table" id="${tableId}">
        <thead>
          <tr>
            <th>#</th>
            <th class="sortable" data-sort="name">Команда</th>
            <th class="sortable" data-sort="played">И</th>
            <th class="sortable" data-sort="win">В</th>
            <th class="sortable" data-sort="draw">Н</th>
            <th class="sortable" data-sort="lose">П</th>
            <th class="sortable" data-sort="gd">Мячи</th>
            <th class="sortable sort-desc" data-sort="points">О</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>`;
}

function fillStandingsTbody(tbody, standings) {
  if (!tbody) return;
  tbody.innerHTML = "";
  if (!standings.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;opacity:0.6;padding:20px">Нет завершённых матчей</td></tr>`;
    return;
  }
  standings.forEach((t, i) => {
    const pos = i + 1;
    const posClass = pos === 1 ? "pos-1" : pos === 2 ? "pos-2" : pos === 3 ? "pos-3" : "";
    const gd = t.gf - t.ga;
    const gdStr = gd > 0 ? `+${gd}` : String(gd);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="${posClass}">${pos}</td>
      <td>
        <div class="team-cell">
          <img src="${t.logo || "https://via.placeholder.com/28?text=FC"}" alt="${t.name}"
               onerror="this.src='https://via.placeholder.com/28?text=FC'">
          <span>${t.name}</span>
        </div>
      </td>
      <td>${t.played}</td>
      <td>${t.win}</td>
      <td>${t.draw}</td>
      <td>${t.lose}</td>
      <td>${t.gf}:${t.ga} <small style="opacity:0.6">(${gdStr})</small></td>
      <td class="points-cell">${t.points}</td>
    `;
    tbody.appendChild(tr);
  });
}

/**
 * Рисует вкладки и таблицы по турнирам.
 * @param {Array} matches
 * @param {Array} teams
 * @param {Array} tournaments — { id, name, season, active }
 */
function renderStandingsByTournaments(matches, teams, tournaments) {
  const root = document.getElementById("standings-root");
  if (!root) {
    // fallback на старую одну таблицу
    const legacy = calculateStandings(matches, teams);
    renderStandings(legacy);
    return;
  }

  const list = Array.isArray(tournaments) ? [...tournaments] : [];
  // Активные сверху, потом по имени
  list.sort((a, b) => {
    if (!!b.active !== !!a.active) return b.active ? 1 : -1;
    return (a.name || "").localeCompare(b.name || "");
  });

  const hasOrphan = matches.some(m => m.status === "finished" && !m.tournamentId);
  const tabs = list.map(t => ({
    id: t.id,
    title: t.name + (t.season ? ` (${t.season})` : "") + (t.active ? " · активный" : "")
  }));
  if (hasOrphan) tabs.push({ id: "__none__", title: "Без турнира" });
  if (!tabs.length) {
    tabs.push({ id: "__all__", title: "Общая таблица" });
  }

  const tournamentMap = {};
  list.forEach(t => { tournamentMap[t.id] = t; });

  standingsByTournament = {};
  tabs.forEach(tab => {
    if (tab.id === "__all__") {
      standingsByTournament[tab.id] = calculateStandings(matches, teams, null, null);
    } else if (tab.id === "__none__") {
      standingsByTournament[tab.id] = calculateStandings(matches, teams, "__none__", null);
    } else {
      const enrolled = normalizeIdList(tournamentMap[tab.id]?.teamIds);
      standingsByTournament[tab.id] = calculateStandings(matches, teams, tab.id, enrolled);
    }
  });

  // Выбрать вкладку: активный турнир, иначе первая
  const activeT = list.find(t => t.active);
  if (!currentStandingsTab || !standingsByTournament[currentStandingsTab]) {
    currentStandingsTab = activeT ? activeT.id : tabs[0].id;
  }

  root.innerHTML = `
    <div class="standings-tabs" id="standings-tabs" role="tablist"></div>
    <div id="standings-panels"></div>
    <p style="text-align:center;margin-top:10px;font-size:0.8rem;color:var(--text-muted)">
      У каждого турнира своя таблица. Матчу в админке нужно указать турнир.
    </p>
  `;

  const tabsEl = document.getElementById("standings-tabs");
  const panelsEl = document.getElementById("standings-panels");

  tabs.forEach(tab => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "standings-tab" + (tab.id === currentStandingsTab ? " active" : "");
    btn.textContent = tab.title;
    btn.dataset.tid = tab.id;
    btn.addEventListener("click", () => {
      currentStandingsTab = tab.id;
      document.querySelectorAll(".standings-tab").forEach(b => b.classList.toggle("active", b.dataset.tid === tab.id));
      document.querySelectorAll(".standings-panel").forEach(p => {
        p.style.display = p.dataset.tid === tab.id ? "block" : "none";
      });
    });
    tabsEl.appendChild(btn);

    const panel = document.createElement("div");
    panel.className = "standings-panel";
    panel.dataset.tid = tab.id;
    panel.style.display = tab.id === currentStandingsTab ? "block" : "none";
    const tableId = "standings-table-" + tab.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    panel.innerHTML = standingsTableHTML(tableId);
    panelsEl.appendChild(panel);
    fillStandingsTbody(panel.querySelector("tbody"), standingsByTournament[tab.id] || []);
    bindSortHeaders(panel.querySelector("table"), tab.id);
    const dl = document.createElement("div");
    dl.style.cssText = "text-align:center;margin-top:14px";
    dl.innerHTML = `<button type="button" class="btn btn-primary btn-dl-table" data-tid="${tab.id}">📥 Скачать таблицу для поста</button>`;
    panel.appendChild(dl);
    dl.querySelector("button").addEventListener("click", () => {
      const rows = standingsByTournament[tab.id] || [];
      const title = tabs.find(t => t.id === tab.id)?.title || "Таблица";
      if (typeof downloadStandingsPoster === "function") downloadStandingsPoster(rows, title);
      else alert("Модуль постера не загружен");
    });
  });
}

/** Совместимость со старым вызовом renderStandings(rows) */
function renderStandings(standings) {
  const tbody = document.querySelector("#standings-table tbody");
  if (tbody) fillStandingsTbody(tbody, standings);
}

function bindSortHeaders(table, tournamentKey) {
  if (!table) return;
  const headers = table.querySelectorAll("th.sortable");
  let sort = { key: "points", dir: "desc" };
  headers.forEach(th => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (!key) return;
      if (sort.key === key) sort.dir = sort.dir === "asc" ? "desc" : "asc";
      else {
        sort.key = key;
        sort.dir = key === "name" ? "asc" : "desc";
      }
      headers.forEach(h => h.classList.remove("sort-asc", "sort-desc"));
      th.classList.add(sort.dir === "asc" ? "sort-asc" : "sort-desc");
      const base = standingsByTournament[tournamentKey] || [];
      const sorted = [...base].sort((a, b) => {
        if (key === "gd") {
          const va = a.gf - a.ga, vb = b.gf - b.ga;
          return sort.dir === "asc" ? va - vb : vb - va;
        }
        if (key === "name") {
          return sort.dir === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        }
        const va = a[key], vb = b[key];
        return sort.dir === "asc" ? va - vb : vb - va;
      });
      fillStandingsTbody(table.querySelector("tbody"), sorted);
    });
  });
}

function initTableSorting() {
  // сортировка вешается при renderStandingsByTournaments
}


// --- override with groups + chrome ---

function tournamentChromeStyle(t) {
  if (!t) return "";
  const parts = [];
  if (t.bgImage) {
    parts.push(`background-image:linear-gradient(rgba(15,23,42,.55),rgba(15,23,42,.72)),url("${String(t.bgImage).replace(/"/g, "")}")`);
    parts.push("background-size:cover");
    parts.push("background-position:center");
  } else if (t.bgValue) {
    parts.push(`background:${String(t.bgValue).replace(/;/g, "")}`);
  } else {
    parts.push("background:linear-gradient(135deg,#1e3a5f,#0f172a)");
  }
  return parts.join(";");
}

/**
 * Таблицы по турнирам; если у турнира есть groups — отдельная таблица на каждую группу.
 */
function renderStandingsByTournaments(matches, teams, tournaments) {
  const root = document.getElementById("standings") || document.getElementById("standings-root") || document.querySelector(".standings-wrap");
  // Prefer container used on site
  let host = document.getElementById("standings-by-tournament");
  if (!host) {
    // fallback: old table body area
    const section = document.getElementById("standings-section") || document.querySelector("#standings")?.parentElement;
    host = document.getElementById("standings");
  }
  // Build into #standings-by-tournament if exists, else replace standings parent content structure
  host = document.getElementById("standings-by-tournament");
  if (!host) {
    // create wrapper near standings
    const oldTable = document.querySelector("#standings")?.closest(".table-wrap") || document.querySelector("#standings");
    if (oldTable && oldTable.parentElement) {
      host = document.createElement("div");
      host.id = "standings-by-tournament";
      oldTable.parentElement.insertBefore(host, oldTable);
      oldTable.style.display = "none";
    } else {
      return;
    }
  }

  const list = Array.isArray(tournaments) ? [...tournaments] : [];
  list.sort((a, b) => {
    if (a.active === false && b.active !== false) return 1;
    if (b.active === false && a.active !== false) return -1;
    return String(a.name || "").localeCompare(String(b.name || ""), "ru");
  });

  if (!list.length) {
    // legacy single table
    const rows = calculateStandings(matches, teams, null, null);
    host.innerHTML = `<div class="tournament-standings-block"><h3 class="tournament-standings-title">Турнирная таблица</h3>${standingsTableHtml(rows, "all")}</div>`;
    bindAllSort(host);
    return;
  }

  let html = "";
  list.forEach(t => {
    if (t.active === false) return;
    const live = t.bgLive ? " tournament-standings-live" : "";
    const style = tournamentChromeStyle(t);
    const logo = t.logo ? `<img class="tournament-badge" src="${t.logo}" alt="" onerror="this.style.display='none'">` : `<span class="tournament-badge-fallback">🏆</span>`;
    html += `<div class="tournament-standings-block${live}" style="${style}">
      <div class="tournament-standings-head">
        ${logo}
        <div>
          <h3 class="tournament-standings-title">${escapeSt(t.name || "Турнир")}</h3>
          ${t.season ? `<div class="tournament-season">${escapeSt(t.season)}</div>` : ""}
        </div>
      </div>`;

    const groups = normalizeTournamentGroups(t.groups);
    if (groups.length) {
      groups.forEach(g => {
        const enrolled = g.teamIds && g.teamIds.length ? g.teamIds : (t.teamIds || []);
        const rows = calculateStandings(matches, teams, t.id, enrolled);
        // filter rows to enrolled if needed
        const filtered = enrolled && enrolled.length ? rows.filter(r => enrolled.includes(r.id) || enrolled.includes(r.teamId)) : rows;
        html += `<div class="group-table-wrap"><h4 class="group-title">${escapeSt(g.name || "Группа")}</h4>${standingsTableHtml(filtered.length ? filtered : rows, t.id + "_" + g.id)}</div>`;
      });
    } else {
      const enrolled = t.teamIds || [];
      const rows = calculateStandings(matches, teams, t.id, enrolled);
      html += standingsTableHtml(rows, t.id);
    }
    html += `</div>`;
  });

  // orphan matches without tournament
  const hasOrphan = (matches || []).some(m => m.status === "finished" && !m.tournamentId);
  if (hasOrphan) {
    const rows = calculateStandings(matches, teams, "__none__", null);
    if (rows.length) {
      html += `<div class="tournament-standings-block" style="background:#334155"><div class="tournament-standings-head"><span class="tournament-badge-fallback">📋</span><h3 class="tournament-standings-title">Без турнира</h3></div>${standingsTableHtml(rows, "none")}</div>`;
    }
  }

  host.innerHTML = html || "<p class='empty-hint'>Нет активных турниров</p>";
  bindAllSort(host);
}

function escapeSt(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function normalizeTournamentGroups(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return Object.keys(raw).map(k => ({ id: raw[k].id || k, ...(raw[k] || {}) }));
}

function standingsTableHtml(rows, key) {
  if (!rows || !rows.length) {
    return `<p class="empty-hint" style="color:rgba(255,255,255,.75)">Пока нет результатов</p>`;
  }
  const body = rows.map((r, i) => {
    const name = escapeSt(r.name || r.teamName || "—");
    const logo = r.logo ? `<img src="${escapeSt(r.logo)}" alt="" class="standings-logo" onerror="this.style.display='none'">` : "";
    return `<tr>
      <td>${i + 1}</td>
      <td class="team-cell">${logo}<span>${name}</span></td>
      <td>${r.played || 0}</td>
      <td>${r.win || r.won || 0}</td>
      <td>${r.draw || r.drawn || 0}</td>
      <td>${r.lose || r.lost || 0}</td>
      <td>${r.gf || 0}:${r.ga || 0}</td>
      <td><strong>${r.points != null ? r.points : (r.pts || 0)}</strong></td>
    </tr>`;
  }).join("");
  return `<div class="table-wrap standings-table-wrap"><table class="standings-table" data-key="${escapeSt(key)}">
    <thead><tr>
      <th>#</th><th>Команда</th><th>И</th><th>В</th><th>Н</th><th>П</th><th>Мячи</th><th>О</th>
    </tr></thead>
    <tbody>${body}</tbody>
  </table></div>`;
}

function bindAllSort(host) {
  // optional: skip complex sort for styled tables
}
