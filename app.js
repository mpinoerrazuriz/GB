/**
 * Glow Beer Pong Bracket - PWA (local, single-organizer)
 * Data is stored in localStorage under KEY.
 */

const KEY = 'glowpong.tournament.v1';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function uid(prefix='id'){
  return prefix + '_' + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function toast(msg){
  const el = $('#toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.style.display = 'none', 2200);
}

// ---- State ----
function defaultState(){
  return {
    tournament: {
      name: '',
      tables: 2,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    teams: [], // {id, teamName, playerA, playerB, seed}
    bracket: null // {size, rounds: [[match]], createdAt}
  };
}

function loadState(){
  try{
    const raw = localStorage.getItem(KEY);
    if(!raw) return defaultState();
    const st = JSON.parse(raw);
    // minimal migration safety
    if(!st.tournament || !Array.isArray(st.teams)) return defaultState();
    return st;
  }catch(e){
    return defaultState();
  }
}

function saveState(){
  state.tournament.updatedAt = new Date().toISOString();
  localStorage.setItem(KEY, JSON.stringify(state));
}

let state = loadState();

// ---- Tournament helpers ----
function setTournamentBadge(){
  const name = state.tournament.name?.trim();
  const badge = name ? name : 'Sin torneo';
  $('#tournamentBadge').textContent = badge;
}

function tablesArray(){
  const n = Math.max(1, parseInt(state.tournament.tables || 1, 10));
  return Array.from({length:n}, (_,i) => `Mesa ${i+1}`);
}

// ---- Teams UI ----
function updateTeamsUI(){
  $('#tournamentName').value = state.tournament.name || '';
  $('#tableCount').value = state.tournament.tables || 2;

  const count = state.teams.length;
  $('#teamCountPill').textContent = `${count} ${count === 1 ? 'pareja' : 'parejas'}`;
  $('#btnGenerate').disabled = count < 2;

  const list = $('#teamList');
  list.innerHTML = '';

  state.teams
    .sort((a,b) => (a.seed ?? 0) - (b.seed ?? 0))
    .forEach((t, idx) => {
      const div = document.createElement('div');
      div.className = 'item';
      const displayName = (t.teamName && t.teamName.trim()) ? t.teamName.trim() : `${t.playerA} & ${t.playerB}`;
      div.innerHTML = `
        <div class="title">
          <div>#${idx+1} — ${escapeHtml(displayName)}</div>
          <div class="row">
            <button class="btn secondary" data-action="edit" data-id="${t.id}">Editar</button>
            <button class="btn danger" data-action="del" data-id="${t.id}">Eliminar</button>
          </div>
        </div>
        <div class="sub">${escapeHtml(t.playerA)} + ${escapeHtml(t.playerB)}</div>
      `;
      list.appendChild(div);
    });

  // buttons
  list.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if(action === 'del'){
        if(confirm('¿Eliminar esta pareja?')){
          state.teams = state.teams.filter(x => x.id !== id);
          // re-seed
          state.teams.forEach((x,i) => x.seed = i+1);
          // clear bracket if exists (to avoid inconsistencies)
          state.bracket = null;
          saveState();
          renderAll();
          toast('Pareja eliminada');
        }
      }else if(action === 'edit'){
        const t = state.teams.find(x => x.id === id);
        if(!t) return;
        const teamName = prompt('Nombre del equipo (opcional):', t.teamName || '') ?? t.teamName;
        const playerA = prompt('Integrante A:', t.playerA || '') ?? t.playerA;
        const playerB = prompt('Integrante B:', t.playerB || '') ?? t.playerB;
        t.teamName = (teamName ?? '').trim();
        t.playerA = (playerA ?? '').trim();
        t.playerB = (playerB ?? '').trim();
        saveState();
        renderAll();
        toast('Pareja actualizada');
      }
    });
  });
}

// ---- Bracket generation ----
function nextPowerOfTwo(n){
  let p = 1;
  while(p < n) p *= 2;
  return p;
}

function teamLabel(t){
  if(!t) return '—';
  const name = (t.teamName && t.teamName.trim()) ? t.teamName.trim() : `${t.playerA} & ${t.playerB}`;
  return name;
}

/**
 * Bracket model:
 * bracket = {
 *   size: number, // power of two
 *   rounds: [
 *     [ match, match, ... ], // round 0
 *     [ ... ], // round 1
 *     ...
 *   ]
 * }
 *
 * match = {
 *   id, round, index,
 *   teamA: teamId|null,
 *   teamB: teamId|null,
 *   winner: teamId|null,
 *   table: string|null,
 *   dependsOn: {a: {round,index}, b: {round,index}} | null
 * }
 */
function generateBracket(){
  const teams = state.teams.slice().sort((a,b) => (a.seed ?? 0) - (b.seed ?? 0));
  const n = teams.length;
  const size = nextPowerOfTwo(n);
  const byes = size - n;

  // create initial slots: teams + nulls (byes)
  const slots = teams.map(t => t.id).concat(Array.from({length:byes}, () => null));

  // pair sequentially into matches
  const round0 = [];
  const matchCount0 = size / 2;

  for(let i=0;i<matchCount0;i++){
    const a = slots[i*2];
    const b = slots[i*2+1];
    round0.push({
      id: uid('m'),
      round: 0,
      index: i,
      teamA: a,
      teamB: b,
      winner: null,
      table: null,
      dependsOn: null
    });
  }

  // build later rounds with dependencies
  const rounds = [round0];
  let prevCount = matchCount0;
  let round = 1;

  while(prevCount > 1){
    const count = prevCount / 2;
    const r = [];
    for(let i=0;i<count;i++){
      r.push({
        id: uid('m'),
        round,
        index: i,
        teamA: null,
        teamB: null,
        winner: null,
        table: null,
        dependsOn: {
          a: {round: round-1, index: i*2},
          b: {round: round-1, index: i*2+1}
        }
      });
    }
    rounds.push(r);
    prevCount = count;
    round += 1;
  }

  const bracket = { size, rounds, createdAt: new Date().toISOString() };

  state.bracket = bracket;

  // auto-advance byes in round 0
  autoAdvanceByes();

  // assign tables for pending matches
  assignTables();

  saveState();
  toast(`Bracket generado: ${n} parejas (${byes} bye${byes===1?'':'s'})`);
}

function getMatch(round, index){
  return state.bracket?.rounds?.[round]?.[index] || null;
}

function resolveDependencies(){
  if(!state.bracket) return;
  for(let r=1;r<state.bracket.rounds.length;r++){
    for(const m of state.bracket.rounds[r]){
      if(!m.dependsOn) continue;
      const ma = getMatch(m.dependsOn.a.round, m.dependsOn.a.index);
      const mb = getMatch(m.dependsOn.b.round, m.dependsOn.b.index);
      m.teamA = ma?.winner || null;
      m.teamB = mb?.winner || null;
      // If already had winner but inputs changed, keep winner only if still valid
      if(m.winner && m.winner !== m.teamA && m.winner !== m.teamB){
        m.winner = null;
      }
    }
  }
}

function autoAdvanceByes(){
  if(!state.bracket) return;
  // for round 0, if one side is null and the other is present, auto-win
  for(const m of state.bracket.rounds[0]){
    if(m.winner) continue;
    if(m.teamA && !m.teamB){
      m.winner = m.teamA;
    }else if(m.teamB && !m.teamA){
      m.winner = m.teamB;
    }
  }
  resolveDependencies();
}

function setWinner(matchId, teamId){
  if(!state.bracket) return;
  for(const r of state.bracket.rounds){
    for(const m of r){
      if(m.id === matchId){
        if(teamId === null){
          m.winner = null;
        }else if(teamId === m.teamA || teamId === m.teamB){
          m.winner = teamId;
        }
      }
    }
  }
  // after setting, propagate
  resolveDependencies();
  // clear winners downstream if upstream changed
  cascadeClearInvalidWinners();
  // assign tables again for pending matches
  assignTables();
  saveState();
  renderAll();
}

function cascadeClearInvalidWinners(){
  if(!state.bracket) return;
  for(let r=1;r<state.bracket.rounds.length;r++){
    for(const m of state.bracket.rounds[r]){
      if(m.winner && m.winner !== m.teamA && m.winner !== m.teamB){
        m.winner = null;
      }
    }
  }
}

function clearResults(){
  if(!state.bracket) return;
  for(const r of state.bracket.rounds){
    for(const m of r){
      // keep byes auto winners? We'll clear all and re-auto-advance byes.
      m.winner = null;
    }
  }
  resolveDependencies();
  autoAdvanceByes();
  assignTables();
  saveState();
  renderAll();
  toast('Resultados borrados');
}

function assignTables(){
  if(!state.bracket) return;
  const tables = tablesArray();
  const pending = [];
  // gather pending matches that are playable: both teams present or one present (bye already handled)
  for(const r of state.bracket.rounds){
    for(const m of r){
      const playable = (m.teamA && m.teamB && !m.winner);
      if(playable) pending.push(m);
      if(m.winner) m.table = null; // finished -> free table
    }
  }
  // Assign in deterministic order: earlier rounds first, then index
  pending.sort((a,b) => a.round - b.round || a.index - b.index);

  // round-robin tables
  for(let i=0;i<pending.length;i++){
    pending[i].table = tables[i % tables.length];
  }
}

function exportJSON(){
  const blob = new Blob([JSON.stringify(state, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const name = (state.tournament.name?.trim() || 'glow-torneo').replace(/[^\w\-]+/g,'_');
  a.href = url;
  a.download = `${name}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importJSON(file){
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const obj = JSON.parse(reader.result);
      if(!obj || !obj.tournament || !Array.isArray(obj.teams)) throw new Error('Formato inválido');
      state = obj;
      saveState();
      renderAll();
      toast('Torneo importado');
    }catch(e){
      alert('No se pudo importar. Archivo inválido.');
    }
  };
  reader.readAsText(file);
}

// ---- Rendering ----
function renderBracket(){
  const pill = $('#bracketPill');
  const cols = $('#bracketColumns');
  cols.innerHTML = '';

  if(!state.bracket){
    pill.textContent = 'Sin bracket';
    cols.innerHTML = '<div class="pill">Genera el bracket en Setup.</div>';
    return;
  }

  const rounds = state.bracket.rounds.length;
  pill.textContent = `${state.bracket.size} slots · ${rounds} rondas`;

  // ensure dependencies are resolved
  resolveDependencies();
  autoAdvanceByes();

  state.bracket.rounds.forEach((roundMatches, rIdx) => {
    const col = document.createElement('div');
    col.className = 'round-col';
    const title = roundName(rIdx, rounds);
    col.innerHTML = `<h3>${title}</h3>`;
    roundMatches.forEach(m => {
      const div = document.createElement('div');
      div.className = 'match';

      const tA = state.teams.find(t => t.id === m.teamA) || null;
      const tB = state.teams.find(t => t.id === m.teamB) || null;

      const meta = document.createElement('div');
      meta.className = 'meta';
      const status = m.winner ? 'Finalizado' : (m.teamA && m.teamB ? 'Pendiente' : 'Esperando');
      meta.innerHTML = `<div>#${m.round+1}.${m.index+1}</div><div>${m.table ? m.table : ''} ${status}</div>`;
      div.appendChild(meta);

      // Team A row
      div.appendChild(teamRow(m, tA, 'A'));
      // Team B row
      div.appendChild(teamRow(m, tB, 'B'));

      col.appendChild(div);
    });
    cols.appendChild(col);
  });
}

function teamRow(match, team, side){
  const el = document.createElement('div');
  const teamId = side === 'A' ? match.teamA : match.teamB;
  const label = team ? teamLabel(team) : (teamId ? 'Equipo' : '—');
  const isWinner = match.winner && teamId && match.winner === teamId;
  const isLoser = match.winner && teamId && match.winner !== teamId;
  el.className = 'team' + (isWinner ? ' winner' : '') + (isLoser ? ' loser' : '');

  const btnDisabled = !(match.teamA && match.teamB); // only allow manual winner if both are present
  const button = document.createElement('button');
  button.className = 'btn' + (isWinner ? ' ok' : ' secondary');
  button.textContent = isWinner ? 'Ganador ✓' : 'Marcar ganador';
  button.disabled = btnDisabled || !!match.winner && !isWinner; // after decided, lock the other
  if(teamId && match.teamA && match.teamB){
    button.addEventListener('click', () => setWinner(match.id, teamId));
  }

  const left = document.createElement('div');
  left.className = 'name';
  left.textContent = teamId ? label : '—';

  const right = document.createElement('div');
  if(teamId && match.teamA && match.teamB){
    right.appendChild(button);
  }else{
    // bye or waiting
    const tag = document.createElement('span');
    tag.className = 'pill';
    if(teamId && !match.teamA || teamId && !match.teamB){
      tag.textContent = 'Bye';
    }else{
      tag.textContent = '—';
    }
    right.appendChild(tag);
  }

  el.appendChild(left);
  el.appendChild(right);
  return el;
}

function roundName(rIdx, total){
  if(total === 1) return 'Final';
  const remaining = total - rIdx;
  if(remaining === 1) return 'Final';
  if(remaining === 2) return 'Semifinales';
  if(remaining === 3) return 'Cuartos';
  if(remaining === 4) return 'Octavos';
  return `Ronda ${rIdx+1}`;
}

function renderMatches(){
  const pending = $('#pendingList');
  const done = $('#doneList');
  pending.innerHTML = '';
  done.innerHTML = '';

  if(!state.bracket){
    pending.innerHTML = `<div class="pill">Genera el bracket en Setup.</div>`;
    return;
  }

  resolveDependencies();
  autoAdvanceByes();
  assignTables();

  const all = [];
  for(const roundMatches of state.bracket.rounds){
    for(const m of roundMatches) all.push(m);
  }

  const playable = all.filter(m => m.teamA && m.teamB);
  playable.sort((a,b) => a.round - b.round || a.index - b.index);

  const pendingMatches = playable.filter(m => !m.winner);
  const doneMatches = playable.filter(m => !!m.winner);

  const renderCard = (m) => {
    const tA = state.teams.find(t => t.id === m.teamA);
    const tB = state.teams.find(t => t.id === m.teamB);
    const w = state.teams.find(t => t.id === m.winner);
    const div = document.createElement('div');
    div.className = 'item';
    const title = `${roundName(m.round, state.bracket.rounds.length)} · ${m.table || ''}`;
    div.innerHTML = `
      <div class="title">
        <div>${escapeHtml(title)}</div>
        <div class="row">
          <button class="btn secondary" data-action="undo" data-id="${m.id}">Deshacer</button>
        </div>
      </div>
      <div class="sub">${escapeHtml(teamLabel(tA))} vs ${escapeHtml(teamLabel(tB))}${w ? ` · Ganó: <b>${escapeHtml(teamLabel(w))}</b>` : ''}</div>
    `;
    div.querySelector('button').addEventListener('click', () => setWinner(m.id, null));
    return div;
  };

  if(pendingMatches.length === 0) pending.innerHTML = `<div class="pill">No hay partidos pendientes.</div>`;
  pendingMatches.forEach(m => pending.appendChild(renderPendingCard(m)));

  if(doneMatches.length === 0) done.innerHTML = `<div class="pill">Todavía no hay partidos finalizados.</div>`;
  doneMatches.forEach(m => done.appendChild(renderCard(m)));
}

function renderPendingCard(m){
  const tA = state.teams.find(t => t.id === m.teamA);
  const tB = state.teams.find(t => t.id === m.teamB);
  const div = document.createElement('div');
  div.className = 'item';
  div.innerHTML = `
    <div class="title">
      <div>${escapeHtml(roundName(m.round, state.bracket.rounds.length))} · ${escapeHtml(m.table || '')}</div>
      <div class="row">
        <button class="btn ok" data-id="${m.id}" data-team="${m.teamA}">Gana A</button>
        <button class="btn ok" data-id="${m.id}" data-team="${m.teamB}">Gana B</button>
      </div>
    </div>
    <div class="sub">${escapeHtml(teamLabel(tA))} vs ${escapeHtml(teamLabel(tB))}</div>
  `;
  const buttons = div.querySelectorAll('button');
  buttons.forEach(b => b.addEventListener('click', () => setWinner(b.dataset.id, b.dataset.team)));
  return div;
}

function renderAll(){
  setTournamentBadge();
  updateTeamsUI();
  renderBracket();
  renderMatches();
}

// ---- Tab navigation ----
function setTab(name){
  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  $('#tab-setup').hidden = name !== 'setup';
  $('#tab-bracket').hidden = name !== 'bracket';
  $('#tab-matches').hidden = name !== 'matches';
}

// ---- Helpers ----
function escapeHtml(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// ---- Events ----
$('#btnSaveTournament').addEventListener('click', () => {
  state.tournament.name = ($('#tournamentName').value || '').trim();
  state.tournament.tables = Math.max(1, parseInt($('#tableCount').value || '1', 10));
  saveState();
  renderAll();
  toast('Torneo guardado');
});

$('#btnResetAll').addEventListener('click', () => {
  if(confirm('Esto borrará todo el torneo de este teléfono. ¿Seguro?')){
    state = defaultState();
    saveState();
    renderAll();
    toast('Reset total listo');
  }
});

$('#btnAddTeam').addEventListener('click', () => {
  const teamName = ($('#teamName').value || '').trim();
  const playerA = ($('#playerA').value || '').trim();
  const playerB = ($('#playerB').value || '').trim();

  if(!playerA || !playerB){
    alert('Ingresa ambos integrantes (A y B).');
    return;
  }

  const t = { id: uid('t'), teamName, playerA, playerB, seed: state.teams.length + 1 };
  state.teams.push(t);

  // clear inputs
  $('#teamName').value = '';
  $('#playerA').value = '';
  $('#playerB').value = '';

  // If bracket exists, clear it (since roster changed)
  state.bracket = null;

  saveState();
  renderAll();
  toast('Pareja agregada');
});

$('#btnSeedRandom').addEventListener('click', () => {
  if(state.teams.length < 2) return;
  // shuffle seeds
  const arr = state.teams.slice();
  for(let i=arr.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  arr.forEach((t,i) => t.seed = i+1);
  state.teams = arr;
  state.bracket = null;
  saveState();
  renderAll();
  toast('Orden mezclado');
});

$('#btnGenerate').addEventListener('click', () => {
  if(state.teams.length < 2) return;
  if(state.bracket){
    if(!confirm('Ya existe un bracket. ¿Re-generar y perder resultados?')) return;
  }
  generateBracket();
  renderAll();
  setTab('bracket');
});

$('#btnReassignTables').addEventListener('click', () => {
  if(!state.bracket) return;
  assignTables();
  saveState();
  renderAll();
  toast('Mesas re-asignadas');
});

$('#btnClearResults').addEventListener('click', () => {
  if(!state.bracket) return;
  if(confirm('¿Borrar todos los ganadores? (mantiene el bracket)')){
    clearResults();
  }
});

$$('.tab').forEach(btn => btn.addEventListener('click', () => setTab(btn.dataset.tab)));

$('#btnExport').addEventListener('click', exportJSON);
$('#btnImport').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if(file) importJSON(file);
  e.target.value = '';
});

// initial render
renderAll();

// ---- PWA: service worker ----
if('serviceWorker' in navigator){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}