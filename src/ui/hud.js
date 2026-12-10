import {
  ARENAS,
  BOT_OPPONENTS,
  FORMATIONS,
  QUICK_CHATS,
  QUICK_EMOJIS,
  TEAM_KITS,
  getLevelFromXp,
  loadProfile,
  saveProfile,
} from '../game/constants.js';
import { drawAvatarPortrait, renderFlagBadge } from '../game/textures.js';
import { soundEngine } from '../audio/soundEngine.js';

const PRESET_NAMES = ['Guest_2168', 'Striker', 'Ace_99', 'Turbo', 'Captain'];
const MODE_OPTS = [
  { val: 'ai', label: 'vs Bot' },
  { val: 'pvp', label: '2P Local' },
];
const DIFF_OPTS = [
  { val: 'easy', label: 'Easy' },
  { val: 'normal', label: 'Normal' },
  { val: 'pro', label: 'Pro' },
];
const GOAL_OPTS = [
  { val: 2, label: 'First to 2' },
  { val: 3, label: 'First to 3' },
  { val: 5, label: 'First to 5' },
];
const ARENA_OPTS = Object.values(ARENAS).map((a) => ({ val: a.id, label: a.label }));
const KIT_OPTS = ['blue', 'green', 'orange'].map((k) => ({ val: k, label: TEAM_KITS[k].name }));

export function createHudController(scene) {
  const profile = loadProfile();
  soundEngine.setMuted(profile.muted);

  const els = {
    hudBar: document.getElementById('hud-bar'),
    aimStrip: document.getElementById('aim-strip'),
    aimLeft: document.getElementById('aim-strip-left'),
    aimMid: document.getElementById('aim-strip-mid'),
    aimRight: document.getElementById('aim-strip-right'),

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

    screenTitle: document.getElementById('screen-title'),
    menuCoins: document.getElementById('menu-coins'),
    setupList: document.getElementById('setup-list'),

    modalControls: document.getElementById('modal-controls'),
    modalMenu: document.getElementById('modal-menu'),
    statWins: document.getElementById('stat-wins'),
    statGoals: document.getElementById('stat-goals'),
    statCoins: document.getElementById('stat-coins'),
    menuList: document.getElementById('menu-list'),

    modalTactics: document.getElementById('modal-tactics'),
    tabFormation: document.getElementById('tab-formation'),
    tabChat: document.getElementById('tab-chat'),
    tabEmoji: document.getElementById('tab-emoji'),
    tacticsList: document.getElementById('tactics-list'),

    modalGameover: document.getElementById('modal-gameover'),
    gameoverTrophy: document.getElementById('gameover-trophy'),
    gameoverTitle: document.getElementById('gameover-title'),
    gameoverScore: document.getElementById('gameover-score'),
    gameoverReward: document.getElementById('gameover-reward'),
    gameoverList: document.getElementById('gameover-list'),

    skLeft: document.getElementById('sk-left'),
    skCenter: document.getElementById('sk-center'),
    skRight: document.getElementById('sk-right'),
  };

  let activeScreen = 'TITLE'; // TITLE | CONTROLS | MATCH | MENU | TACTICS | GAMEOVER
  let focusIndex = 0;
  let tacticsTab = 'formation'; // formation | chat | emoji

  const setupState = {
    mode: 'ai',
    difficulty: 'normal',
    goalsToWin: 2,
    arena: profile.arena || 'golden',
    kit: profile.kit || 'blue',
    nameIdx: Math.max(0, PRESET_NAMES.indexOf(profile.name)),
  };

  let toastTimer = null;
  let bubbleTimers = { left: null, right: null };

  function setSoftkeys(left, center, right) {
    els.skLeft.textContent = left;
    els.skCenter.textContent = center;
    els.skRight.textContent = right;
  }

  function showToast(msg, duration = 2000) {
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
    }, 2300);
  }

  function cycleOption(opts, currentVal, dir) {
    const idx = opts.findIndex((o) => o.val === currentVal);
    const next = (idx + dir + opts.length) % opts.length;
    return opts[next].val;
  }

  function getOptionLabel(opts, val) {
    return opts.find((o) => o.val === val)?.label || String(val);
  }

  function scrollFocusedIntoView(container) {
    const focused = container.querySelector('.kai-row.focused');
    if (!focused) return;
    const top = focused.offsetTop;
    const bottom = top + focused.offsetHeight;
    if (top < container.scrollTop) {
      container.scrollTop = top;
    } else if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight;
    }
  }

  /* =========================================================
     RENDER D-PAD NAVIGABLE LISTS
     ========================================================= */
  function renderSetupList() {
    els.menuCoins.textContent = profile.coins.toLocaleString();
    const pot = setupState.goalsToWin * 100;

    const rows = [
      {
        id: 'start',
        primary: true,
        label: `Kick Off Match (Pot ${pot})`,
        onActivate: () => startConfiguredMatch(),
      },
      {
        id: 'mode',
        label: 'Match Mode',
        value: getOptionLabel(MODE_OPTS, setupState.mode),
        onCycle: (d) => {
          setupState.mode = cycleOption(MODE_OPTS, setupState.mode, d);
        },
      },
      {
        id: 'diff',
        label: 'Bot Skill',
        value: getOptionLabel(DIFF_OPTS, setupState.difficulty),
        disabled: setupState.mode !== 'ai',
        onCycle: (d) => {
          setupState.difficulty = cycleOption(DIFF_OPTS, setupState.difficulty, d);
        },
      },
      {
        id: 'goals',
        label: 'Goals to Win',
        value: getOptionLabel(GOAL_OPTS, setupState.goalsToWin),
        onCycle: (d) => {
          setupState.goalsToWin = cycleOption(GOAL_OPTS, setupState.goalsToWin, d);
        },
      },
      {
        id: 'arena',
        label: 'Stadium',
        value: getOptionLabel(ARENA_OPTS, setupState.arena),
        onCycle: (d) => {
          setupState.arena = cycleOption(ARENA_OPTS, setupState.arena, d);
        },
      },
      {
        id: 'kit',
        label: 'Team Kit',
        value: getOptionLabel(KIT_OPTS, setupState.kit),
        onCycle: (d) => {
          setupState.kit = cycleOption(KIT_OPTS, setupState.kit, d);
        },
      },
      {
        id: 'name',
        label: 'Player Name',
        value: PRESET_NAMES[setupState.nameIdx],
        onCycle: (d) => {
          setupState.nameIdx = (setupState.nameIdx + d + PRESET_NAMES.length) % PRESET_NAMES.length;
        },
      },
      {
        id: 'controls',
        label: 'Controls Guide',
        value: 'View',
        onActivate: () => openControlsModal(),
      },
    ];

    focusIndex = Math.max(0, Math.min(focusIndex, rows.length - 1));
    els.setupList.innerHTML = '';

    rows.forEach((row, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kai-row';
      if (row.primary) btn.classList.add('primary-row');
      if (row.disabled) btn.classList.add('disabled');
      if (idx === focusIndex) btn.classList.add('focused');

      if (row.primary) {
        btn.textContent = row.label;
      } else {
        const arrowL = row.onCycle ? '<span class="arrow-chip">◄</span>' : '';
        const arrowR = row.onCycle ? '<span class="arrow-chip">►</span>' : '';
        btn.innerHTML = `<span class="row-label">${row.label}</span><span class="row-val">${arrowL}${row.value}${arrowR}</span>`;
      }

      btn.addEventListener('click', () => {
        soundEngine.init();
        focusIndex = idx;
        if (row.onActivate) {
          soundEngine.playSelect();
          row.onActivate();
        } else if (row.onCycle && !row.disabled) {
          soundEngine.playSelect();
          row.onCycle(1);
          renderSetupList();
        }
      });

      els.setupList.appendChild(btn);
    });

    scrollFocusedIntoView(els.setupList);
    setSoftkeys(
      'Play',
      focusIndex === 0 ? 'Kick Off' : 'Change',
      `Sound: ${profile.muted ? 'Off' : 'On'}`
    );
  }

  function renderMenuList() {
    els.statWins.textContent = String(profile.wins);
    els.statGoals.textContent = String(profile.goals);
    els.statCoins.textContent = profile.coins.toLocaleString();

    const items = [
      { label: 'Resume Match', primary: true, action: () => closeMenuModal() },
      {
        label: `Sound Effects: ${profile.muted ? 'Off' : 'On'}`,
        action: () => {
          profile.muted = !profile.muted;
          soundEngine.setMuted(profile.muted);
          saveProfile(profile);
          if (!profile.muted) soundEngine.playSelect();
          renderMenuList();
        },
      },
      { label: 'Controls Guide', action: () => openControlsModal() },
      { label: 'Restart Match', action: () => startConfiguredMatch() },
      { label: 'Back to Setup', danger: true, action: () => returnToTitle() },
    ];

    focusIndex = Math.max(0, Math.min(focusIndex, items.length - 1));
    els.menuList.innerHTML = '';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kai-row';
      if (item.primary) btn.classList.add('primary-row');
      if (item.danger) btn.classList.add('danger-row');
      if (idx === focusIndex) btn.classList.add('focused');
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        soundEngine.init();
        soundEngine.playSelect();
        focusIndex = idx;
        item.action();
      });
      els.menuList.appendChild(btn);
    });
    scrollFocusedIntoView(els.menuList);
    setSoftkeys('Resume', 'Select', 'Quit');
  }

  function renderTacticsList() {
    els.tabFormation.classList.toggle('active', tacticsTab === 'formation');
    els.tabChat.classList.toggle('active', tacticsTab === 'chat');
    els.tabEmoji.classList.toggle('active', tacticsTab === 'emoji');

    let items = [];
    if (tacticsTab === 'formation') {
      items = Object.values(FORMATIONS).map((form) => ({
        label: form.name,
        value: form.code + (profile.formation === form.id ? ' ✓' : ''),
        action: () => {
          profile.formation = form.id;
          saveProfile(profile);
          scene.setFormation('left', form.id);
          closeTacticsModal();
          showToast(`Formation ${form.code} queued`);
        },
      }));
    } else if (tacticsTab === 'chat') {
      items = QUICK_CHATS.map((phrase) => ({
        label: phrase,
        value: 'Send',
        action: () => {
          closeTacticsModal();
          showSpeechBubble('left', phrase);
          if (setupState.mode === 'ai' && Math.random() < 0.65) {
            setTimeout(() => showSpeechBubble('right', 'Good game!'), 700);
          }
        },
      }));
    } else {
      items = QUICK_EMOJIS.map((emoji) => ({
        label: `${emoji} Reaction`,
        value: 'Pop',
        action: () => {
          closeTacticsModal();
          showSpeechBubble('left', emoji);
        },
      }));
    }

    focusIndex = Math.max(0, Math.min(focusIndex, items.length - 1));
    els.tacticsList.innerHTML = '';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kai-row';
      if (idx === focusIndex) btn.classList.add('focused');
      btn.innerHTML = `<span class="row-label">${item.label}</span><span class="row-val">${item.value}</span>`;
      btn.addEventListener('click', () => {
        soundEngine.playSelect();
        focusIndex = idx;
        item.action();
      });
      els.tacticsList.appendChild(btn);
    });
    scrollFocusedIntoView(els.tacticsList);
    setSoftkeys('Back', tacticsTab === 'formation' ? 'Apply' : 'Send', 'Next Tab');
  }

  function renderGameoverList() {
    const items = [
      { label: 'Play Again', primary: true, action: () => startConfiguredMatch() },
      { label: 'Change Setup', action: () => returnToTitle() },
    ];
    focusIndex = Math.max(0, Math.min(focusIndex, items.length - 1));
    els.gameoverList.innerHTML = '';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kai-row';
      if (item.primary) btn.classList.add('primary-row');
      if (idx === focusIndex) btn.classList.add('focused');
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        soundEngine.playSelect();
        focusIndex = idx;
        item.action();
      });
      els.gameoverList.appendChild(btn);
    });
    setSoftkeys('Setup', 'Select', 'Rematch');
  }

  /* =========================================================
     SCREEN TRANSITIONS
     ========================================================= */
  let controlsReturnScreen = 'TITLE';

  function openControlsModal() {
    controlsReturnScreen = activeScreen;
    activeScreen = 'CONTROLS';
    els.modalControls.classList.remove('hidden');
    setSoftkeys('Back', 'OK', '');
  }

  function closeControlsModal() {
    els.modalControls.classList.add('hidden');
    activeScreen = controlsReturnScreen;
    if (activeScreen === 'TITLE') renderSetupList();
    else if (activeScreen === 'MENU') renderMenuList();
  }

  function startConfiguredMatch() {
    soundEngine.init();
    const playerName = PRESET_NAMES[setupState.nameIdx];
    profile.name = playerName;
    profile.arena = setupState.arena;
    profile.kit = setupState.kit;
    saveProfile(profile);

    const bot = BOT_OPPONENTS[setupState.difficulty] || BOT_OPPONENTS.normal;
    const pot = setupState.goalsToWin * 100;

    els.nameLeft.textContent = playerName;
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
    els.modalControls.classList.add('hidden');
    els.modalMenu.classList.add('hidden');
    els.modalTactics.classList.add('hidden');
    els.modalGameover.classList.add('hidden');
    els.hudBar.classList.remove('hidden');
    els.aimStrip.classList.remove('hidden');

    activeScreen = 'MATCH';
    setSoftkeys('Menu', 'Flick', 'Tactics');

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
    if (activeScreen !== 'MATCH') return;
    scene.pauseMatch();
    activeScreen = 'MENU';
    focusIndex = 0;
    renderMenuList();
    els.modalMenu.classList.remove('hidden');
  }

  function closeMenuModal() {
    els.modalMenu.classList.add('hidden');
    activeScreen = 'MATCH';
    setSoftkeys('Menu', 'Flick', 'Tactics');
    scene.resumeMatch();
  }

  function openTacticsModal(initialTab = 'formation') {
    if (activeScreen !== 'MATCH') return;
    scene.pauseMatch();
    activeScreen = 'TACTICS';
    tacticsTab = initialTab;
    focusIndex = 0;
    renderTacticsList();
    els.modalTactics.classList.remove('hidden');
  }

  function closeTacticsModal() {
    els.modalTactics.classList.add('hidden');
    activeScreen = 'MATCH';
    setSoftkeys('Menu', 'Flick', 'Tactics');
    scene.resumeMatch();
  }

  function returnToTitle() {
    els.modalMenu.classList.add('hidden');
    els.modalTactics.classList.add('hidden');
    els.modalGameover.classList.add('hidden');
    els.modalControls.classList.add('hidden');
    els.hudBar.classList.add('hidden');
    els.aimStrip.classList.add('hidden');
    scene.stopToTitle();
    activeScreen = 'TITLE';
    focusIndex = 0;
    renderSetupList();
    els.screenTitle.classList.remove('hidden');
  }

  /* =========================================================
     SOFTKEY CLICK HANDLERS (works on touch/mouse + simulator)
     ========================================================= */
  function handleSoftLeft() {
    soundEngine.init();
    if (activeScreen === 'TITLE') {
      soundEngine.playSelect();
      startConfiguredMatch();
    } else if (activeScreen === 'CONTROLS') {
      soundEngine.playSelect();
      closeControlsModal();
    } else if (activeScreen === 'MATCH') {
      soundEngine.playSelect();
      openMenuModal();
    } else if (activeScreen === 'MENU') {
      soundEngine.playSelect();
      closeMenuModal();
    } else if (activeScreen === 'TACTICS') {
      soundEngine.playSelect();
      closeTacticsModal();
    } else if (activeScreen === 'GAMEOVER') {
      soundEngine.playSelect();
      returnToTitle();
    }
  }

  function handleSoftCenter() {
    soundEngine.init();
    if (activeScreen === 'MATCH') {
      scene.fireCurrentShotFromUI();
      return;
    }
    const listMap = {
      TITLE: els.setupList,
      MENU: els.menuList,
      TACTICS: els.tacticsList,
      GAMEOVER: els.gameoverList,
    };
    if (activeScreen === 'CONTROLS') {
      soundEngine.playSelect();
      closeControlsModal();
      return;
    }
    const listEl = listMap[activeScreen];
    if (listEl) {
      const activeBtn = listEl.querySelectorAll('.kai-row')[focusIndex];
      if (activeBtn) activeBtn.click();
    }
  }

  function handleSoftRight() {
    soundEngine.init();
    if (activeScreen === 'TITLE') {
      profile.muted = !profile.muted;
      soundEngine.setMuted(profile.muted);
      saveProfile(profile);
      if (!profile.muted) soundEngine.playSelect();
      renderSetupList();
    } else if (activeScreen === 'MATCH') {
      soundEngine.playSelect();
      openTacticsModal('formation');
    } else if (activeScreen === 'MENU') {
      soundEngine.playSelect();
      returnToTitle();
    } else if (activeScreen === 'TACTICS') {
      soundEngine.playSelect();
      const order = ['formation', 'chat', 'emoji'];
      tacticsTab = order[(order.indexOf(tacticsTab) + 1) % order.length];
      focusIndex = 0;
      renderTacticsList();
    } else if (activeScreen === 'GAMEOVER') {
      soundEngine.playSelect();
      startConfiguredMatch();
    }
  }

  els.skLeft.addEventListener('click', handleSoftLeft);
  els.skCenter.addEventListener('click', handleSoftCenter);
  els.skRight.addEventListener('click', handleSoftRight);

  els.tabFormation.addEventListener('click', () => {
    tacticsTab = 'formation';
    focusIndex = 0;
    renderTacticsList();
  });
  els.tabChat.addEventListener('click', () => {
    tacticsTab = 'chat';
    focusIndex = 0;
    renderTacticsList();
  });
  els.tabEmoji.addEventListener('click', () => {
    tacticsTab = 'emoji';
    focusIndex = 0;
    renderTacticsList();
  });

  // Clicking the aim strip right label switches puck on touch too
  els.aimRight.addEventListener('click', () => {
    if (activeScreen === 'MATCH') scene.cyclePuckFromUI(1);
  });

  /* =========================================================
     GLOBAL KAIOS HARDWARE KEY HANDLER (SoftLeft / SoftRight / D-Pad / OK / Backspace)
     ========================================================= */
  window.addEventListener('keydown', (e) => {
    const k = e.key;

    // KaiOS SoftLeft & SoftRight (plus F1/F2 fallback for desktop browser testing)
    if (k === 'SoftLeft' || k === 'F1') {
      e.preventDefault();
      handleSoftLeft();
      return;
    }
    if (k === 'SoftRight' || k === 'F2') {
      e.preventDefault();
      handleSoftRight();
      return;
    }

    // Backspace / Escape closes modals cleanly without exiting KaiOS app
    if (k === 'Backspace' || k === 'Escape') {
      e.preventDefault();
      if (activeScreen === 'CONTROLS') closeControlsModal();
      else if (activeScreen === 'MENU') closeMenuModal();
      else if (activeScreen === 'TACTICS') closeTacticsModal();
      else if (activeScreen === 'MATCH') openMenuModal();
      return;
    }

    // Quick Chat shortcut (# or 9) during match
    if (activeScreen === 'MATCH' && (k === '#' || k === '9')) {
      e.preventDefault();
      openTacticsModal('chat');
      return;
    }

    // When in any menu/modal screen, handle D-pad navigation
    if (activeScreen !== 'MATCH') {
      if (k === 'ArrowUp' || k === '2') {
        e.preventDefault();
        soundEngine.playSelect();
        focusIndex -= 1;
        if (activeScreen === 'TITLE') {
          if (focusIndex < 0) focusIndex = 7;
          renderSetupList();
        } else if (activeScreen === 'MENU') {
          if (focusIndex < 0) focusIndex = 4;
          renderMenuList();
        } else if (activeScreen === 'TACTICS') {
          const count = els.tacticsList.children.length;
          if (focusIndex < 0) focusIndex = count - 1;
          renderTacticsList();
        } else if (activeScreen === 'GAMEOVER') {
          if (focusIndex < 0) focusIndex = 1;
          renderGameoverList();
        }
      } else if (k === 'ArrowDown' || k === '8') {
        e.preventDefault();
        soundEngine.playSelect();
        focusIndex += 1;
        if (activeScreen === 'TITLE') {
          if (focusIndex > 7) focusIndex = 0;
          renderSetupList();
        } else if (activeScreen === 'MENU') {
          if (focusIndex > 4) focusIndex = 0;
          renderMenuList();
        } else if (activeScreen === 'TACTICS') {
          const count = els.tacticsList.children.length;
          if (focusIndex >= count) focusIndex = 0;
          renderTacticsList();
        } else if (activeScreen === 'GAMEOVER') {
          if (focusIndex > 1) focusIndex = 0;
          renderGameoverList();
        }
      } else if (k === 'ArrowLeft' || k === 'ArrowRight' || k === '4' || k === '6') {
        e.preventDefault();
        const dir = k === 'ArrowLeft' || k === '4' ? -1 : 1;
        if (activeScreen === 'TITLE') {
          const idOrder = ['start', 'mode', 'diff', 'goals', 'arena', 'kit', 'name', 'controls'];
          const rowId = idOrder[focusIndex];
          if (rowId === 'mode') setupState.mode = cycleOption(MODE_OPTS, setupState.mode, dir);
          else if (rowId === 'diff' && setupState.mode === 'ai')
            setupState.difficulty = cycleOption(DIFF_OPTS, setupState.difficulty, dir);
          else if (rowId === 'goals')
            setupState.goalsToWin = cycleOption(GOAL_OPTS, setupState.goalsToWin, dir);
          else if (rowId === 'arena') setupState.arena = cycleOption(ARENA_OPTS, setupState.arena, dir);
          else if (rowId === 'kit') setupState.kit = cycleOption(KIT_OPTS, setupState.kit, dir);
          else if (rowId === 'name')
            setupState.nameIdx = (setupState.nameIdx + dir + PRESET_NAMES.length) % PRESET_NAMES.length;
          soundEngine.playSelect();
          renderSetupList();
        } else if (activeScreen === 'TACTICS') {
          const order = ['formation', 'chat', 'emoji'];
          tacticsTab = order[(order.indexOf(tacticsTab) + dir + order.length) % order.length];
          focusIndex = 0;
          soundEngine.playSelect();
          renderTacticsList();
        }
      } else if (k === 'Enter' || k === '5' || k === ' ') {
        e.preventDefault();
        handleSoftCenter();
      }
    }
  });

  // Initial render of Title Setup Screen
  renderSetupList();

  // Wire MatchScene callbacks
  scene.setCallbacks({
    isModalOpen() {
      return activeScreen !== 'MATCH';
    },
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
            ? 'Bot Turn'
            : 'P2 Turn';
      setSoftkeys('Menu', isBot ? '...' : 'Flick', 'Tactics');
    },
    onAimUpdate(puckNum, powerPct, isBot) {
      if (isBot) {
        els.aimLeft.textContent = 'Bot aiming...';
        els.aimMid.textContent = '';
        els.aimRight.textContent = '';
      } else {
        els.aimLeft.textContent = `Puck #${puckNum}`;
        els.aimMid.textContent = `Power ${powerPct}%`;
        els.aimRight.textContent = '[0] Switch · [#] Chat';
      }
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

      activeScreen = 'GAMEOVER';
      focusIndex = 0;
      renderGameoverList();
      els.modalGameover.classList.remove('hidden');
    },
  });
}
