const STORAGE_KEY = 'la_podrida_anotador_v1';

    const DEFAULT_STATE = {
      screen: 'setup', // 'setup' | 'game'
      players: [],     // [{ id, name, score }]
      config: {
        exactBonus: 5,
        trickPoints: 1
      },
      currentRound: 1,
      phase: 'predict', // 'predict' | 'results'
      draftPredictions: {}, // { playerId: number }
      draftWon: {},         // { playerId: number }
      history: [],          // [{ round, entries: { playerId: { pred, won, points, hit } } }]
      historyOpen: false
    };

    let state = loadState();

    // DOM Elements
    const setupScreen = document.getElementById('setupScreen');
    const gameScreen = document.getElementById('gameScreen');
    const playerNameInput = document.getElementById('playerNameInput');
    const addPlayerBtn = document.getElementById('addPlayerBtn');
    const playerList = document.getElementById('playerList');
    const emptyPlayers = document.getElementById('emptyPlayers');
    const playerCountBadge = document.getElementById('playerCountBadge');
    const exactBonusInput = document.getElementById('exactBonusInput');
    const trickPointsInput = document.getElementById('trickPointsInput');
    const startGameBtn = document.getElementById('startGameBtn');

    const roundTitle = document.getElementById('roundTitle');
    const roundSubtitle = document.getElementById('roundSubtitle');
    const cfgExactLabel = document.getElementById('cfgExactLabel');
    const cfgTrickLabel = document.getElementById('cfgTrickLabel');
    const tabPredict = document.getElementById('tabPredict');
    const tabResults = document.getElementById('tabResults');
    const statusBar = document.getElementById('statusBar');
    const statusText = document.getElementById('statusText');
    const statusHint = document.getElementById('statusHint');
    const roundRows = document.getElementById('roundRows');
    const predictActions = document.getElementById('predictActions');
    const resultActions = document.getElementById('resultActions');
    const toResultsBtn = document.getElementById('toResultsBtn');
    const backToPredictBtn = document.getElementById('backToPredictBtn');
    const saveRoundBtn = document.getElementById('saveRoundBtn');

    const standingsList = document.getElementById('standingsList');
    const roundsPlayedBadge = document.getElementById('roundsPlayedBadge');
    const historyToggleBtn = document.getElementById('historyToggleBtn');
    const historyChevron = document.getElementById('historyChevron');
    const historyContent = document.getElementById('historyContent');
    const historyEmpty = document.getElementById('historyEmpty');
    const historyTableWrap = document.getElementById('historyTableWrap');
    const historyTable = document.getElementById('historyTable');

    const undoRoundBtn = document.getElementById('undoRoundBtn');
    const newGameBtn = document.getElementById('newGameBtn');

    const confirmModal = document.getElementById('confirmModal');
    const modalCancelBtn = document.getElementById('modalCancelBtn');
    const modalConfirmBtn = document.getElementById('modalConfirmBtn');

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return { ...structuredClone(DEFAULT_STATE), ...parsed };
      } catch {
        return structuredClone(DEFAULT_STATE);
      }
    }

    function saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignorar errores de almacenamiento (modo incógnito/cuota)
      }
    }

    function resetDrafts() {
      state.draftPredictions = {};
      state.draftWon = {};
      state.players.forEach(p => {
        state.draftPredictions[p.id] = 0;
        state.draftWon[p.id] = 0;
      });
    }

    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    function render() {
      if (state.screen === 'setup') {
        setupScreen.classList.remove('hidden');
        gameScreen.classList.add('hidden');
        renderSetup();
      } else {
        setupScreen.classList.add('hidden');
        gameScreen.classList.remove('hidden');
        renderGame();
      }
      saveState();
    }

    function renderSetup() {
      playerCountBadge.textContent = `${state.players.length} ${state.players.length === 1 ? 'jugador' : 'jugadores'}`;
      exactBonusInput.value = state.config.exactBonus;
      trickPointsInput.value = state.config.trickPoints;

      if (state.players.length === 0) {
        emptyPlayers.classList.remove('hidden');
        playerList.innerHTML = '';
      } else {
        emptyPlayers.classList.add('hidden');
        playerList.innerHTML = state.players.map((p, idx) => `
          <li class="player-item">
            <div class="player-item-name">
              <span class="player-num">${idx + 1}</span>
              <span>${escapeHtml(p.name)}</span>
            </div>
            <button class="btn-remove" type="button" data-remove-id="${p.id}" title="Eliminar">✕</button>
          </li>
        `).join('');
      }

      startGameBtn.disabled = state.players.length < 2;
    }

    function renderGame() {
      const r = state.currentRound;
      roundTitle.textContent = `Ronda ${r}`;
      roundSubtitle.textContent = `${r} ${r === 1 ? 'carta' : 'cartas'} por jugador`;
      cfgExactLabel.textContent = `+${state.config.exactBonus}`;
      cfgTrickLabel.textContent = `+${state.config.trickPoints}`;

      const isPredict = state.phase === 'predict';
      tabPredict.classList.toggle('active', isPredict);
      tabResults.classList.toggle('active', !isPredict);
      tabResults.classList.toggle('is-results', !isPredict);

      predictActions.classList.toggle('hidden', !isPredict);
      resultActions.classList.toggle('hidden', isPredict);

      // Sumas y barra de estado
      const source = isPredict ? state.draftPredictions : state.draftWon;
      const total = state.players.reduce((sum, p) => sum + (Number(source[p.id]) || 0), 0);

      statusBar.classList.remove('ok', 'warn');
      if (isPredict) {
        statusText.textContent = `Predicciones: ${total} / ${r}`;
        if (total === r) {
          statusBar.classList.add('warn');
          statusHint.textContent = '¡Igualó la ronda!';
        } else {
          statusBar.classList.add('ok');
          statusHint.textContent = total < r ? 'Faltan manos' : 'Sobran manos';
        }
      } else {
        statusText.textContent = `Manos ganadas: ${total} / ${r}`;
        if (total === r) {
          statusBar.classList.add('ok');
          statusHint.textContent = 'Suma exacta ✓';
        } else {
          statusBar.classList.add('warn');
          statusHint.textContent = 'No coincide con la ronda';
        }
      }

      // Filas de jugadores
      roundRows.innerHTML = state.players.map(p => {
        const pred = Number(state.draftPredictions[p.id]) || 0;
        const won = Number(state.draftWon[p.id]) || 0;
        const val = isPredict ? pred : won;

        let metaHtml = `Puntaje actual: <strong>${p.score}</strong>`;
        if (!isPredict) {
          const hit = pred === won;
          const previewPts = (hit ? state.config.exactBonus : 0) + (won * state.config.trickPoints);
          metaHtml = `Predijo: <strong>${pred}</strong> <span class="match-badge ${hit ? 'hit' : 'miss'}">${hit ? 'Acierto' : 'No'} (+${previewPts})</span>`;
        }

        return `
          <div class="round-row">
            <div class="round-row-info">
              <div class="round-row-name">${escapeHtml(p.name)}</div>
              <div class="round-row-meta">${metaHtml}</div>
            </div>
            <div class="stepper">
              <button class="stepper-btn" type="button" data-step="-1" data-player-id="${p.id}" ${val <= 0 ? 'disabled' : ''}>−</button>
              <span class="stepper-value">${val}</span>
              <button class="stepper-btn" type="button" data-step="1" data-player-id="${p.id}" ${val >= r ? 'disabled' : ''}>+</button>
            </div>
          </div>
        `;
      }).join('');

      // Tabla de posiciones
      const sorted = [...state.players].sort((a, b) => b.score - a.score);
      const maxScore = sorted.length ? sorted[0].score : 0;
      const hasPoints = state.history.length > 0;

      roundsPlayedBadge.textContent = `${state.history.length} ${state.history.length === 1 ? 'ronda jugada' : 'rondas jugadas'}`;

      standingsList.innerHTML = sorted.map((p, idx) => {
        const isLeader = hasPoints && p.score === maxScore;
        return `
          <div class="standing-item ${isLeader ? 'leader' : ''}">
            <div class="standing-left">
              <span class="rank-badge">${isLeader ? '♛' : idx + 1}</span>
              <span class="standing-name">${escapeHtml(p.name)}</span>
            </div>
            <span class="standing-score">${p.score} pts</span>
          </div>
        `;
      }).join('');

      // Historial
      historyContent.classList.toggle('hidden', !state.historyOpen);
      historyChevron.textContent = state.historyOpen ? 'Ocultar ▲' : 'Mostrar ▼';

      if (state.history.length === 0) {
        historyEmpty.classList.remove('hidden');
        historyTableWrap.classList.add('hidden');
      } else {
        historyEmpty.classList.add('hidden');
        historyTableWrap.classList.remove('hidden');

        const headerCols = state.players.map(p => `<th>${escapeHtml(p.name)}</th>`).join('');
        const bodyRows = [...state.history].reverse().map(item => {
          const cells = state.players.map(p => {
            const e = item.entries[p.id];
            if (!e) return '<td>-</td>';
            return `
              <td>
                <span class="cell-pg">${e.pred} / ${e.won}</span>
                <span class="cell-pts ${e.hit ? 'hit' : ''}">+${e.points}</span>
              </td>
            `;
          }).join('');
          return `<tr><td class="round-col">R${item.round}</td>${cells}</tr>`;
        }).join('');

        historyTable.innerHTML = `
          <thead>
            <tr>
              <th>Ronda</th>
              ${headerCols}
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
          </tbody>
        `;
      }

      undoRoundBtn.disabled = state.history.length === 0;
    }

    // --- Event Handlers ---

    function addPlayer() {
      const name = playerNameInput.value.trim();
      if (!name) return;
      state.players.push({
        id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name,
        score: 0
      });
      playerNameInput.value = '';
      playerNameInput.focus();
      render();
    }

    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') addPlayer();
    });

    playerList.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove-id]');
      if (!btn) return;
      const id = btn.dataset.removeId;
      state.players = state.players.filter(p => p.id !== id);
      render();
    });

    exactBonusInput.addEventListener('change', () => {
      state.config.exactBonus = Math.max(0, parseInt(exactBonusInput.value, 10) || 0);
      saveState();
    });

    trickPointsInput.addEventListener('change', () => {
      state.config.trickPoints = Math.max(0, parseInt(trickPointsInput.value, 10) || 0);
      saveState();
    });

    startGameBtn.addEventListener('click', () => {
      if (state.players.length < 2) return;
      state.config.exactBonus = Math.max(0, parseInt(exactBonusInput.value, 10) || 0);
      state.config.trickPoints = Math.max(0, parseInt(trickPointsInput.value, 10) || 0);
      state.players.forEach(p => p.score = 0);
      state.currentRound = 1;
      state.phase = 'predict';
      state.history = [];
      resetDrafts();
      state.screen = 'game';
      render();
    });

    tabPredict.addEventListener('click', () => {
      state.phase = 'predict';
      render();
    });

    tabResults.addEventListener('click', () => {
      state.phase = 'results';
      render();
    });

    toResultsBtn.addEventListener('click', () => {
      state.phase = 'results';
      render();
    });

    backToPredictBtn.addEventListener('click', () => {
      state.phase = 'predict';
      render();
    });

    roundRows.addEventListener('click', e => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      const delta = Number(btn.dataset.step);
      const id = btn.dataset.playerId;
      const target = state.phase === 'predict' ? state.draftPredictions : state.draftWon;
      const next = Math.min(state.currentRound, Math.max(0, (Number(target[id]) || 0) + delta));
      target[id] = next;
      render();
    });

    saveRoundBtn.addEventListener('click', () => {
      const entries = {};
      state.players.forEach(p => {
        const pred = Number(state.draftPredictions[p.id]) || 0;
        const won = Number(state.draftWon[p.id]) || 0;
        const hit = pred === won;
        const points = (hit ? state.config.exactBonus : 0) + (won * state.config.trickPoints);
        entries[p.id] = { pred, won, points, hit };
        p.score += points;
      });

      state.history.push({
        round: state.currentRound,
        entries
      });

      state.currentRound += 1;
      state.phase = 'predict';
      resetDrafts();
      render();
    });

    historyToggleBtn.addEventListener('click', () => {
      state.historyOpen = !state.historyOpen;
      render();
    });

    undoRoundBtn.addEventListener('click', () => {
      if (state.history.length === 0) return;
      const last = state.history.pop();
      state.players.forEach(p => {
        const entry = last.entries[p.id];
        if (entry) {
          p.score -= entry.points;
        }
      });
      state.currentRound = last.round;
      state.phase = 'results';
      state.draftPredictions = {};
      state.draftWon = {};
      state.players.forEach(p => {
        const entry = last.entries[p.id];
        state.draftPredictions[p.id] = entry ? entry.pred : 0;
        state.draftWon[p.id] = entry ? entry.won : 0;
      });
      render();
    });

    newGameBtn.addEventListener('click', () => {
      confirmModal.classList.remove('hidden');
    });

    modalCancelBtn.addEventListener('click', () => {
      confirmModal.classList.add('hidden');
    });

    modalConfirmBtn.addEventListener('click', () => {
      confirmModal.classList.add('hidden');
      const keepPlayers = state.players.map(p => ({ ...p, score: 0 }));
      const keepConfig = { ...state.config };
      state = structuredClone(DEFAULT_STATE);
      state.players = keepPlayers;
      state.config = keepConfig;
      render();
    });

    // Cerrar modal al tocar fuera
    confirmModal.addEventListener('click', e => {
      if (e.target === confirmModal) confirmModal.classList.add('hidden');
    });

    // Inicializar
    render();