import {
  BOT_OPPONENTS,
  FORMATIONS,
  QUICK_CHATS,
  QUICK_EMOJIS,
  getLevelFromXp,
  loadProfile,
  saveProfile,
} from '../game/constants.js';
import { drawAvatarPortrait, renderFlagBadge } from '../game/textures.js';
import { soundEngine } from '../audio/soundEngine.js';

export function createHudController(scene) {
  const profile = loadProfile();
  soundEngine.setMuted(profile.muted);

  const els = {
    hudBar: document.getElementById('hud-bar'),
    btnMenu: document.getElementById('btn-menu'),
    btnTactics: document.getElementById('btn-tactics'),
    kaiosBar: document.getElementById('kaios-bar'),
    gameToast: document.getElementById('game-toast'),
    goalBanner: document.getElementById('goal-banner'),
    goalTitle: document.getElementById('goal-banner-title'),
    goalSub: document.getElementById('goal-banner-sub'),

    avatarLeft: document.getElementById('avatar-left'),
    avatarRight: document.getElementById('avatar-right'),
    flagLeft: document.getElementById('flag-left'),
    flagRight: document.getElementById('flag-right'),
    bubbleLeft: document.getElementById('bubble-left'),
    bubbleRight: document.getElementById('bubble-right'),
    nameLeft: document.getElementById('name-left'),
    nameRight: document.getElementById('name-right'),
    levelLeft: document.getElementById('level-left'),
    levelRight: document.getElementById('level-right'),
    scoreLeft: document.getElementById('score-left'),
    scoreRight: document.getElementById('score-right'),
    potAmount: document.getElementById('pot-amount'),
    turnArrowLeft: document.getElementById('turn-arrow-left'),
    turnArrowRight: document.getElementById('turn-arrow-right'),
    timerBarLeft: document.getElementById('timer-bar-left'),
    timerBarRight: document.getElementById('timer-bar-right'),
    turnStatusLabel: document.getElementById('turn-status-label'),

    btnChat: document.getElementById('btn-chat'),
    btnEmoji: document.getElementById('btn-emoji'),
    popoverChat: document.getElementById('popover-chat'),
    popoverEmoji: document.getElementById('popover-emoji'),

    screenTitle: document.getElementById('screen-title'),
    menuCoins: document.getElementById('menu-coins'),
    optMode: document.getElementById('opt-mode'),
    optDiff: document.getElementById('opt-diff'),
    groupDiff: document.getElementById('group-difficulty'),
    optGoals: document.getElementById('opt-goals'),
    optArena: document.getElementById('opt-arena'),
    optKit: document.getElementById('opt-kit'),
    inputPlayerName: document.getElementById('input-player-name'),
    btnStartMatch: document.getElementById('btn-start-match'),

    modalMenu: document.getElementById('modal-menu'),
    statWins: document.getElementById('stat-wins'),
    statGoals: document.getElementById('stat-goals'),
    statCoins: document.getElementById('stat-coins'),
    btnResume: document.getElementById('btn-resume'),
    btnToggleSound: document.getElementById('btn-toggle-sound'),
    btnToggleKaios: document.getElementById('btn-toggle-kaios'),
    btnRestartMatch: document.getElementById('btn-restart-match'),
    btnQuitMenu: document.getElementById('btn-quit-menu'),

    modalTactics: document.getElementById('modal-tactics'),
    formationList: document.getElementById('formation-list'),
    btnCloseTactics: document.getElementById('btn-close-tactics'),

    modalGameover: document.getElementById('modal-gameover'),
    gameoverTrophy: document.getElementById('gameover-trophy'),
    gameoverTitle: document.getElementById('gameover-title'),
    gameoverScore: document.getElementById('gameover-score'),
    gameoverReward: document.getElementById('gameover-reward'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnGameoverSetup: document.getElementById('btn-gameover-setup'),
  };

  let setupState = {
    mode: 'ai',
    difficulty: 'normal',
    goalsToWin: 2,
    arena: profile.arena || 'golden',
    kit: profile.kit || 'blue',
  };

  let toastTimer = null;
  let bubbleTimers = { left: null, right: null };
  let keypadDetected = false;

  function updateProfileUI() {
    els.menuCoins.textContent = profile.coins.toLocaleString();
    els.statWins.textContent = String(profile.wins);
    els.statGoals.textContent = String(profile.goals);
    els.statCoins.textContent = profile.coins.toLocaleString();
    els.btnToggleSound.textContent = `Sound: ${profile.muted ? 'Off' : 'On'}`;
    const kaiLabel =
      profile.kaiosMode === 'on' ? 'On' : profile.kaiosMode === 'off' ? 'Off' : 'Auto';
    els.btnToggleKaios.textContent = `Keypad Hints: ${kaiLabel}`;
    refreshKaiosBar();
  }

  function refreshKaiosBar() {
    const inMatch = !els.hudBar.classList.contains('hidden');
    const isSmallScreen = window.innerWidth <= 400 || window.innerHeight <= 360;
    const show =
      inMatch &&
      (profile.kaiosMode === 'on' ||
        (profile.kaiosMode === 'auto' && (keypadDetected || isSmallScreen)));
    els.kaiosBar.classList.toggle('hidden', !show);
  }

  function showToast(msg, duration = 2200) {
    els.gameToast.textContent = msg;
    els.gameToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.gameToast.classList.add('hidden');
    }, duration);
  }

  function showSpeechBubble(side, text) {
    const el = side === 'left' ? els.bubbleLeft : els.bubbleRight;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(bubbleTimers[side]);
    bubbleTimers[side] = setTimeout(() => {
      el.classList.add('hidden');
    }, 2400);
  }

  function bindSegmented(container, initialVal, onChange) {
    const btns = Array.from(container.querySelectorAll('.seg-btn'));
    const setActive = (val) => {
      btns.forEach((b) => b.classList.toggle('active', b.dataset.val === String(val)));
    };
    setActive(initialVal);
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.init();
        soundEngine.playSelect();
        setActive(btn.dataset.val);
        onChange(btn.dataset.val);
      });
    });
  }

  function populatePopovers() {
    els.popoverChat.innerHTML = '';
    QUICK_CHATS.forEach((phrase) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popover-item';
      btn.textContent = phrase;
      btn.addEventListener('click', () => {
        showSpeechBubble('left', phrase);
        els.popoverChat.classList.add('hidden');
        soundEngine.playSelect();
        if (setupState.mode === 'ai' && Math.random() < 0.6) {
          setTimeout(() => showSpeechBubble('right', 'Good game!'), 700);
        }
      });
      els.popoverChat.appendChild(btn);
    });

    els.popoverEmoji.innerHTML = '';
    els.popoverEmoji.classList.add('emoji-grid');
    QUICK_EMOJIS.forEach((emoji) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popover-item emoji-item';
      btn.textContent = emoji;
      btn.addEventListener('click', () => {
        showSpeechBubble('left', emoji);
        els.popoverEmoji.classList.add('hidden');
        soundEngine.playSelect();
      });
      els.popoverEmoji.appendChild(btn);
    });
  }

  function populateFormations() {
    els.formationList.innerHTML = '';
    Object.values(FORMATIONS).forEach((form) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `formation-card${profile.formation === form.id ? ' active' : ''}`;
      card.innerHTML = `<span class="formation-name">${form.name}</span><span class="formation-code">${form.code}</span>`;
      card.addEventListener('click', () => {
        profile.formation = form.id;
        saveProfile(profile);
        scene.setFormation('left', form.id);
        Array.from(els.formationList.children).forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        soundEngine.playSelect();
        showToast(`Formation ${form.code} queued for kickoff`);
      });
      els.formationList.appendChild(card);
    });
  }

  function startConfiguredMatch() {
    soundEngine.init();
    const cleanName = (els.inputPlayerName.value || '').trim() || 'Guest_2168';
    profile.name = cleanName;
    profile.arena = setupState.arena;
    profile.kit = setupState.kit;
    saveProfile(profile);

    const bot = BOT_OPPONENTS[setupState.difficulty] || BOT_OPPONENTS.normal;
    const pot = setupState.goalsToWin * 100;

    els.nameLeft.textContent = cleanName;
    els.levelLeft.textContent = `LV ${getLevelFromXp(profile.xp)}`;
    els.nameRight.textContent = setupState.mode === 'ai' ? bot.name : 'Player 2';
    els.levelRight.textContent = setupState.mode === 'ai' ? `LV ${bot.level}` : 'LV 1';
    els.scoreLeft.textContent = '0';
    els.scoreRight.textContent = '0';
    els.potAmount.textContent = String(pot);

    drawAvatarPortrait(els.avatarLeft, 'home', setupState.kit);
    drawAvatarPortrait(els.avatarRight, 'away', 'red');
    renderFlagBadge(els.flagLeft, 'ng');
    renderFlagBadge(els.flagRight, setupState.mode === 'ai' ? bot.flag : 'br');

    els.screenTitle.classList.add('hidden');
    els.modalMenu.classList.add('hidden');
    els.modalTactics.classList.add('hidden');
    els.modalGameover.classList.add('hidden');
    els.hudBar.classList.remove('hidden');
    els.btnMenu.classList.remove('hidden');
    els.btnTactics.classList.remove('hidden');
    refreshKaiosBar();

    scene.startMatch({
      mode: setupState.mode,
      difficulty: setupState.difficulty,
      goalsToWin: setupState.goalsToWin,
      arena: setupState.arena,
      leftKit: setupState.kit,
      rightKit: setupState.kit === 'orange' ? 'blue' : 'red',
      leftFormation: profile.formation || 'classic',
      rightFormation: 'classic',
    });
  }

  function openMenuModal() {
    if (els.hudBar.classList.contains('hidden')) return;
    els.popoverChat.classList.add('hidden');
    els.popoverEmoji.classList.add('hidden');
    els.modalTactics.classList.add('hidden');
    scene.pauseMatch();
    updateProfileUI();
    els.modalMenu.classList.remove('hidden');
  }

  function closeMenuModal() {
    els.modalMenu.classList.add('hidden');
    scene.resumeMatch();
  }

  function openTacticsModal() {
    if (els.hudBar.classList.contains('hidden')) return;
    els.popoverChat.classList.add('hidden');
    els.popoverEmoji.classList.add('hidden');
    els.modalMenu.classList.add('hidden');
    scene.pauseMatch();
    populateFormations();
    els.modalTactics.classList.remove('hidden');
  }

  function closeTacticsModal() {
    els.modalTactics.classList.add('hidden');
    scene.resumeMatch();
  }

  function returnToTitle() {
    els.modalMenu.classList.add('hidden');
    els.modalTactics.classList.add('hidden');
    els.modalGameover.classList.add('hidden');
    els.hudBar.classList.add('hidden');
    els.btnMenu.classList.add('hidden');
    els.btnTactics.classList.add('hidden');
    els.kaiosBar.classList.add('hidden');
    scene.stopToTitle();
    updateProfileUI();
    els.screenTitle.classList.remove('hidden');
  }

  // Bind segmented setup controls
  els.inputPlayerName.value = profile.name;
  bindSegmented(els.optMode, setupState.mode, (val) => {
    setupState.mode = val;
    els.groupDiff.style.opacity = val === 'ai' ? '1' : '0.45';
    els.groupDiff.style.pointerEvents = val === 'ai' ? 'auto' : 'none';
  });
  bindSegmented(els.optDiff, setupState.difficulty, (val) => {
    setupState.difficulty = val;
  });
  bindSegmented(els.optGoals, setupState.goalsToWin, (val) => {
    setupState.goalsToWin = Number(val);
    els.btnStartMatch.textContent = `Kick Off Match (Pot ${setupState.goalsToWin * 100})`;
  });
  bindSegmented(els.optArena, setupState.arena, (val) => {
    setupState.arena = val;
  });
  bindSegmented(els.optKit, setupState.kit, (val) => {
    setupState.kit = val;
  });

  // Main buttons
  els.btnStartMatch.addEventListener('click', startConfiguredMatch);
  els.btnMenu.addEventListener('click', openMenuModal);
  els.btnTactics.addEventListener('click', openTacticsModal);
  els.btnResume.addEventListener('click', closeMenuModal);
  els.btnCloseTactics.addEventListener('click', closeTacticsModal);
  els.btnRestartMatch.addEventListener('click', startConfiguredMatch);
  els.btnQuitMenu.addEventListener('click', returnToTitle);
  els.btnPlayAgain.addEventListener('click', startConfiguredMatch);
  els.btnGameoverSetup.addEventListener('click', returnToTitle);

  els.btnToggleSound.addEventListener('click', () => {
    profile.muted = !profile.muted;
    soundEngine.setMuted(profile.muted);
    saveProfile(profile);
    updateProfileUI();
    if (!profile.muted) soundEngine.playSelect();
  });

  els.btnToggleKaios.addEventListener('click', () => {
    const order = ['auto', 'on', 'off'];
    profile.kaiosMode = order[(order.indexOf(profile.kaiosMode) + 1) % order.length];
    saveProfile(profile);
    updateProfileUI();
    soundEngine.playSelect();
  });

  // Quick Chat & Emoji Popovers
  els.btnChat.addEventListener('click', (e) => {
    e.stopPropagation();
    els.popoverEmoji.classList.add('hidden');
    els.popoverChat.classList.toggle('hidden');
  });
  els.btnEmoji.addEventListener('click', (e) => {
    e.stopPropagation();
    els.popoverChat.classList.add('hidden');
    els.popoverEmoji.classList.toggle('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!els.popoverChat.contains(e.target) && e.target !== els.btnChat) {
      els.popoverChat.classList.add('hidden');
    }
    if (!els.popoverEmoji.contains(e.target) && e.target !== els.btnEmoji) {
      els.popoverEmoji.classList.add('hidden');
    }
  });

  // KaiOS Softkeys & Global Shortcuts (Q / F1 / Escape = Menu, E / F2 = Tactics)
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'q' || e.key === 'Q' || e.key === 'F1' || e.key === 'SoftLeft' || e.key === 'Escape') {
      if (!els.modalMenu.classList.contains('hidden')) {
        closeMenuModal();
      } else if (!els.modalTactics.classList.contains('hidden')) {
        closeTacticsModal();
      } else if (!els.hudBar.classList.contains('hidden')) {
        openMenuModal();
      }
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'F2' || e.key === 'SoftRight') {
      if (!els.modalTactics.classList.contains('hidden')) {
        closeTacticsModal();
      } else if (!els.hudBar.classList.contains('hidden')) {
        openTacticsModal();
      }
    }
  });

  window.addEventListener('resize', refreshKaiosBar);

  populatePopovers();
  populateFormations();
  updateProfileUI();

  // Wire MatchScene callbacks to HUD
  scene.setCallbacks({
    onTurnChange(team, isBot) {
      els.turnArrowLeft.classList.toggle('active', team === 'left');
      els.turnArrowRight.classList.toggle('active', team === 'right');
      els.timerBarLeft.style.width = team === 'left' ? '100%' : '0%';
      els.timerBarRight.style.width = team === 'right' ? '100%' : '0%';
      els.timerBarLeft.classList.remove('warning');
      els.timerBarRight.classList.remove('warning');
      els.turnStatusLabel.textContent =
        team === 'left'
          ? setupState.mode === 'pvp'
            ? 'P1 Turn'
            : 'Your Turn'
          : isBot
            ? 'Bot Thinking...'
            : 'P2 Turn';
    },
    onTimerTick(remaining, total, team) {
      const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
      const warn = remaining <= 4;
      if (team === 'left') {
        els.timerBarLeft.style.width = `${pct}%`;
        els.timerBarLeft.classList.toggle('warning', warn);
      } else {
        els.timerBarRight.style.width = `${pct}%`;
        els.timerBarRight.classList.toggle('warning', warn);
      }
    },
    onTimeout(team, wasBot) {
      if (team === 'left') {
        showToast('You ran out of time');
      } else {
        showToast(wasBot ? 'Bot ran out of time' : 'Player 2 ran out of time');
      }
    },
    onGoal(scoringTeam, scores) {
      els.scoreLeft.textContent = String(scores.left);
      els.scoreRight.textContent = String(scores.right);
      if (scoringTeam === 'left') {
        profile.goals += 1;
        saveProfile(profile);
      }

      const scorerName = scoringTeam === 'left' ? els.nameLeft.textContent : els.nameRight.textContent;
      els.goalTitle.textContent = 'GOAL!';
      els.goalSub.textContent = `${scorerName} scores!`;
      els.goalBanner.classList.remove('hidden');
      setTimeout(() => {
        els.goalBanner.classList.add('hidden');
      }, 1500);

      if (setupState.mode === 'ai' && Math.random() < 0.7) {
        showSpeechBubble('right', scoringTeam === 'right' ? '🔥' : 'Nice shot!');
      }
    },
    onMatchOver(winnerTeam, scores) {
      const pot = setupState.goalsToWin * 100;
      const isHumanWin = winnerTeam === 'left';
      if (isHumanWin) {
        profile.coins += pot;
        profile.wins += 1;
        profile.xp += 45;
      } else {
        profile.xp += 15;
      }
      saveProfile(profile);
      updateProfileUI();

      els.gameoverTrophy.textContent = isHumanWin || setupState.mode === 'pvp' ? '🏆' : '⚽';
      if (setupState.mode === 'pvp') {
        els.gameoverTitle.textContent = `${winnerTeam === 'left' ? els.nameLeft.textContent : 'Player 2'} Wins!`;
        els.gameoverReward.textContent = `+${pot} Toy Coins · Great Match!`;
      } else if (isHumanWin) {
        els.gameoverTitle.textContent = 'Victory!';
        els.gameoverReward.textContent = `+${pot} Toy Coins · +45 XP`;
      } else {
        els.gameoverTitle.textContent = `${els.nameRight.textContent} Wins!`;
        els.gameoverReward.textContent = '+15 XP · Try Again!';
      }
      els.gameoverScore.textContent = `${scores.left} - ${scores.right}`;
      els.modalGameover.classList.remove('hidden');
    },
    onKeypadUsed() {
      if (!keypadDetected) {
        keypadDetected = true;
        refreshKaiosBar();
      }
    },
  });
}
