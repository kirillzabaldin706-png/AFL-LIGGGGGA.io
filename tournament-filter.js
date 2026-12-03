/**
 * Фильтр по турниру: матчи, плей-офф, статистика, прогнозы
 */
(function () {
  "use strict";

  window.activeTournamentId = window.activeTournamentId || "";

  function normalizeGroups(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    return Object.keys(raw).map(k => ({ id: k, ...(raw[k] || {}) }));
  }

  function tournamentTeamIds(t) {
    if (!t) return null;
    const set = new Set();
    (Array.isArray(t.teamIds) ? t.teamIds : Object.values(t.teamIds || {})).forEach(id => { if (id) set.add(id); });
    normalizeGroups(t.groups).forEach(g => {
      (Array.isArray(g.teamIds) ? g.teamIds : Object.values(g.teamIds || {})).forEach(id => { if (id) set.add(id); });
    });
    return set;
  }

  window.filterMatchesByTournament = function (matches, tid) {
    if (!tid) return matches || [];
    return (matches || []).filter(m => m.tournamentId === tid);
  };

  window.filterPlayersByTournament = function (players, teams, tournaments, tid) {
    if (!tid) return players || [];
    const t = (tournaments || []).find(x => x.id === tid);
    const ids = tournamentTeamIds(t);
    if (!ids || !ids.size) return players || [];
    return (players || []).filter(p => p.teamId && ids.has(p.teamId));
  };

  /** Сыгранные матчи: поле gamesPlayed или оценка по матчам команды */
  window.countPlayerGames = function (player, matches, tid) {
    if (player.gamesPlayed != null && player.gamesPlayed !== "" && !isNaN(Number(player.gamesPlayed))) {
      return Number(player.gamesPlayed);
    }
    let list = matches || (window.siteData && window.siteData.matches) || [];
    if (tid) list = list.filter(m => m.tournamentId === tid);
    list = list.filter(m => m.status === "finished");
    if (!player.teamId) return 0;
    return list.filter(m => m.homeId === player.teamId || m.awayId === player.teamId).length;
  };

  window.parseTeamHistory = function (player, teams) {
    const out = [];
    const cur = (teams || []).find(t => t.id === player.teamId);
    if (cur) out.push({ id: cur.id, name: cur.name, current: true });
    let hist = player.teamHistory;
    if (typeof hist === "string") {
      hist = hist.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    }
    if (Array.isArray(hist)) {
      hist.forEach(item => {
        if (!item) return;
        if (typeof item === "string") {
          const byId = (teams || []).find(t => t.id === item);
          const byName = (teams || []).find(t => (t.name || "").toLowerCase() === item.toLowerCase());
          const name = byId ? byId.name : (byName ? byName.name : item);
          const id = byId ? byId.id : (byName ? byName.id : "");
          if (out.some(x => x.name === name)) return;
          out.push({ id: id, name: name, current: false });
        } else if (item.name || item.teamId) {
          const name = item.name || ((teams || []).find(t => t.id === item.teamId) || {}).name || item.teamId;
          if (out.some(x => x.name === name)) return;
          out.push({ id: item.teamId || "", name: name, current: false });
        }
      });
    }
    return out;
  };

  window.setupTournamentFilter = function (tournaments) {
    const sel = document.getElementById("tournamentFilterSelect");
    if (!sel) return;
    const list = Array.isArray(tournaments) ? tournaments : [];
    const cur = window.activeTournamentId || "";
    sel.innerHTML = '<option value="">Все турниры</option>' +
      list.filter(t => t.active !== false).map(t => {
        const label = (t.name || "Турнир") + (t.season ? " · " + t.season : "");
        return '<option value="' + t.id + '"' + (t.id === cur ? " selected" : "") + ">" + label + "</option>";
      }).join("");
    if (sel.dataset.bound === "1") return;
    sel.dataset.bound = "1";
    sel.addEventListener("change", () => {
      window.activeTournamentId = sel.value || "";
      applyTournamentFilter();
    });
  };

  window.applyTournamentFilter = function () {
    const data = window.siteData || {};
    const tid = window.activeTournamentId || "";
    const matches = data.matches || [];
    const teams = data.teams || window.globalTeams || [];
    const players = data.players || window.globalPlayers || [];
    const tournaments = data.tournaments || window.globalTournaments || [];

    const fm = filterMatchesByTournament(matches, tid);
    const fp = filterPlayersByTournament(players, teams, tournaments, tid).map(p => {
      const team = teams.find(t => t.id === p.teamId);
      return Object.assign({}, p, {
        teamName: team ? team.name : (p.teamName || ""),
        gamesPlayedCalc: countPlayerGames(p, matches, tid)
      });
    });

    if (typeof renderMatches === "function") renderMatches(fm, teams);
    if (typeof renderUpcomingHero === "function") renderUpcomingHero(fm, teams, window.siteSettings || {});
    if (typeof renderPlayoffs === "function") renderPlayoffs(fm, teams, tid ? tournaments.filter(t => t.id === tid) : tournaments);
    if (typeof renderStats === "function") renderStats(fp);
    if (typeof loadPredictions === "function") loadPredictions(fm, teams);
    if (typeof setBetContext === "function") setBetContext(fm, teams);

    // standings: show one tournament or all
    if (typeof renderStandingsByTournaments === "function") {
      const tlist = tid ? tournaments.filter(t => t.id === tid) : tournaments;
      renderStandingsByTournaments(matches, teams, tlist.length ? tlist : tournaments);
    }

    const hint = document.getElementById("tournamentFilterHint");
    if (hint) {
      if (!tid) hint.textContent = "Показаны все турниры";
      else {
        const t = tournaments.find(x => x.id === tid);
        hint.textContent = t ? ("Только: " + t.name) : "Фильтр турнира";
      }
    }
  };
})();
