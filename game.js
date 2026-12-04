(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const gameFont = getComputedStyle(canvas).fontFamily;
  const muteBtn = document.getElementById("muteBtn");
  const colorButtons = document.querySelectorAll(".color-dot");
  const playerNameInput = document.getElementById("playerNameInput");
  const leaderboardBtn = document.getElementById("leaderboardBtn");
  const leaderboardModal = document.getElementById("leaderboardModal");
  const closeLeaderboardBtn = document.getElementById("closeLeaderboardBtn");
  const clearLeaderboardBtn = document.getElementById("clearLeaderboardBtn");
  const leaderboardList = document.getElementById("leaderboardList");
  const cabinet = canvas.closest(".cabinet");
  const welcomeScreen = document.getElementById("welcomeScreen");
  const welcomePlay = document.getElementById("welcomePlay");
  const welcomeTitle = document.querySelector("#welcomeTitle img");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const playAgain = document.getElementById("playAgain");
  const skinsBtn = document.getElementById("skinsBtn");
  const missionsBtn = document.getElementById("missionsBtn");
  const missionsDialog = document.getElementById("missionsDialog");
  const closeMissionsBtn = document.getElementById("closeMissionsBtn");
  const missionsBest = document.getElementById("missionsBest");
  const skinCategories = document.getElementById("skinCategories");
  const missionsList = document.getElementById("missionsList");
  const rewardNotice = document.getElementById("rewardNotice");

  const sound = new SoundEngine();

  // Classic Flappy Bird logical dimensions
  const WIDTH = 288;
  const HEIGHT = 512;
  const GROUND_HEIGHT = 112;
  const PLAYABLE_HEIGHT = HEIGHT - GROUND_HEIGHT;

  // Physics constants (tuned for 60 FPS, scaled by dt)
  const GRAVITY = 0.25;
  const FLAP_VELOCITY = -4.6;
  const MAX_FALL_SPEED = 7.5;
  const PIPE_SPEED = 1.85;
  const PIPE_WIDTH = 52;
  const PIPE_CAP_HEIGHT = 24;
  const PIPE_GAP = 102;
  const PIPE_SPAWN_DISTANCE = 155;

  const STORAGE_KEY = "flappy_bird_best_score_v1";
  const MUTE_KEY = "flappy_bird_muted_v1";
  const NAME_KEY = "flappy_bird_player_name_v1";
  const LEADERBOARD_KEY = "flappy_bird_leaderboard_v1";
  const MAX_LEADERBOARD = 10;

  const APPEARANCE = {
    bird: { storageKey: "flappy_bird_color_v1", fallback: "yellow", themes: BIRD_THEMES },
    pipe: { storageKey: "flappy_bird_pipe_skin_v1", fallback: "classic", themes: PIPE_THEMES },
    background: { storageKey: "flappy_bird_background_v1", fallback: "auto", themes: BACKGROUND_THEMES },
  };

  const MISSIONS = Object.values(APPEARANCE).flatMap(({ themes }) =>
    Object.values(themes).filter((theme) => theme.threshold)
  );

  const STATE = {
    WELCOME: "WELCOME",
    READY: "READY",
    PLAYING: "PLAYING",
    DYING: "DYING",
    GAME_OVER: "GAME_OVER",
  };

  let state = STATE.WELCOME;
  let score = 0;
  let bestScore = loadBestScore();
  let isNewBest = false;
  let isNight = false;
  let groundOffset = 0;
  let bgOffset = 0;
  let flashAlpha = 0;
  let shakeFrames = 0;
  let gameOverTimer = 0;
  let lastTime = 0;
  let noticeTimer;
  let skinCategory = "pipe";
  let skinShop = false;
  const selections = {
    bird: loadSelection("bird"),
    pipe: loadSelection("pipe"),
    background: loadSelection("background"),
  };

  const bird = {
    x: 68,
    y: PLAYABLE_HEIGHT * 0.46,
    vy: 0,
    radiusX: 14,
    radiusY: 10,
    rotation: 0,
    wingPhase: 0,
  };

  let pipes = [];
  let roundCosmetics = {}, visuals = {};
  let onlineTicket, flight, flapTicks, remainder;

  // Initialize persisted settings
  try {
    const savedMute = localStorage.getItem(MUTE_KEY) === "true";
    sound.setMuted(savedMute);
    updateMuteButton();

    const savedName = localStorage.getItem(NAME_KEY);
    playerNameInput.value = savedName || "Player";
  } catch (_) {
    playerNameInput.value = "Player";
  }

  updateColorButtons();
  Foundation.init({
    best:()=>bestScore,originalEquipment:()=>({...selections}),equipment:()=>({...selections}),
    acceptOnlineBest:value=>{if(value>bestScore){bestScore=value;saveBestScore(value);}},
    avatar:()=>drawSkinPreview("bird",selections.bird,BIRD_THEMES[selections.bird]),
    apply:equipment=>{
      for (const [kind,id] of Object.entries(equipment)) {
        if (Object.hasOwn(APPEARANCE,kind) && Object.hasOwn(APPEARANCE[kind].themes,id)) selections[kind]=id;
      }
      updateColorButtons();
      if (missionsDialog.open) renderMissions();
    }
  });
  Account.init();
  welcomeTitle.addEventListener("error", () => {
    welcomeTitle.replaceWith(document.createTextNode(welcomeTitle.alt));
  });
  if (welcomeTitle.complete && !welcomeTitle.naturalWidth) {
    welcomeTitle.replaceWith(document.createTextNode(welcomeTitle.alt));
  }

  function loadBestScore() {
    try {
      const val = parseInt(localStorage.getItem(Account.key(STORAGE_KEY)) || "0", 10);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(val) {
    try {
      localStorage.setItem(Account.key(STORAGE_KEY), String(val));
    } catch (_) {}
  }

  function isSelectable(type, choice) {
    return Foundation.unlocked(type,choice);
  }

  function loadSelection(type) {
    const { storageKey, fallback } = APPEARANCE[type];
    try {
      const saved = localStorage.getItem(Account.key(storageKey));
      const {themes} = APPEARANCE[type];
      if (Object.hasOwn(themes,saved) && bestScore >= (themes[saved].threshold || 0)) return saved;
    } catch (_) {
      // Use the default appearance when storage is unavailable.
    }
    return fallback;
  }

  function updateColorButtons() {
    colorButtons.forEach((btn) => {
      const active = btn.dataset.color === selections.bird;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function equip(type, choice) {
    if (!isSelectable(type, choice)) return;
    selections[type] = choice;
    if (type === "bird") updateColorButtons();
    Foundation.equip(type,choice);
    Shop.clearSlot(type);
  }

  function renderMissions() {
    const progressScore = Foundation.progress();
    missionsBest.textContent = `Tiến độ một lượt · ${progressScore} cột`;
    document.getElementById("classicColors").hidden = !skinShop || skinCategory!=="bird";
    for (const button of skinCategories.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.category === skinCategory));
    }
    missionsList.replaceChildren();
    const type = skinCategory;
    for (const [choice, theme] of Object.entries(APPEARANCE[type].themes)) {
      const { threshold = 0, name } = theme;
      const unlocked = isSelectable(type, choice);
      const row = document.createElement("li");
      row.className = "mission-row";
      const details = document.createElement("div");
      const title = document.createElement("p");
      title.className = "mission-name";
      title.textContent = name;
      const progress = document.createElement("p");
      progress.className = "mission-progress";
      progress.textContent = threshold ? `${unlocked ? "Đã mở · " : "Chưa mở · "}${unlocked ? threshold : Math.min(progressScore, threshold)}/${threshold} cột` : "Có sẵn";
      details.append(title, progress);
      row.append(drawSkinPreview(type, choice, theme), details);

      if (unlocked && skinShop) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mission-action";
        button.dataset.skin = choice;
        button.setAttribute("aria-label", `Trang bị ${name}`);
        button.addEventListener("click", () => {
          equip(type, choice);
          updateEquippedSkin(type);
        });
        row.append(button);
      } else if (!unlocked) {
        row.classList.add("is-locked");
      }
      missionsList.append(row);
    }
    missionsList.scrollTop = 0;
    updateEquippedSkin(type);
  }

  function updateEquippedSkin(type) {
    for (const button of missionsList.querySelectorAll(".mission-action")) {
      const equipped = button.dataset.skin === selections[type];
      button.setAttribute("aria-pressed", String(equipped));
      button.textContent = equipped ? "Đang dùng" : "Trang bị";
    }
  }

  function drawSkinPreview(type, choice, theme) {
    const preview = document.createElement("canvas");
    preview.width = 120;
    preview.height = 92;
    preview.className = "skin-preview";
    preview.setAttribute("aria-hidden", "true");
    const context = preview.getContext("2d");
    if (type === "bird") {
      context.translate(59, 54);
      context.scale(2.3, 2.3);
      drawBirdSprite(context, theme, 1);
    } else if (type === "pipe") {
      context.scale(1.16, 1.16);
      drawPipeSegment(context, theme, 26, 12, PIPE_WIDTH, 78, false);
    } else {
      context.scale(preview.width / WIDTH, preview.height / PLAYABLE_HEIGHT);
      drawScenery(context, choice === "auto" ? CLASSIC_SCENERY.day : theme, 0);
    }
    return preview;
  }

  function scorePipe() {
    score += 1;
    sound.play("point");
    if (score > bestScore) {
      bestScore = score;
      isNewBest = true;
      saveBestScore(bestScore);
    }
    if (!Foundation.earn(score)) return;
    const mission = MISSIONS.find((entry) => entry.threshold === score);
    if (mission) {
      rewardNotice.textContent = `Đã mở khóa ${mission.name}! Xem trong Nhiệm vụ.`;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { rewardNotice.textContent = ""; }, 3500);
    }
  }

  function loadLeaderboard() {
    try {
      const raw = localStorage.getItem(Account.key(LEADERBOARD_KEY));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveLeaderboard(entries) {
    try {
      localStorage.setItem(Account.key(LEADERBOARD_KEY), JSON.stringify(entries));
    } catch (_) {}
  }

  function recordScore(val) {
    if (val <= 0) return;
    const rawName = (playerNameInput.value || "").trim() || "Player";
    const entries = loadLeaderboard();
    entries.push({
      name: [...rawName].slice(0, 20).join(""),
      score: val,
      color: selections.bird,
      date: Date.now(),
    });
    entries.sort((a, b) => b.score - a.score || a.date - b.date);
    saveLeaderboard(entries.slice(0, MAX_LEADERBOARD));
  }

  function renderLeaderboard() {
    const entries = loadLeaderboard();
    leaderboardList.innerHTML = "";

    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "lb-empty";
      empty.textContent = "Chưa có điểm nào. Hãy bay qua ống cống đầu tiên!";
      leaderboardList.appendChild(empty);
      return;
    }

    entries.forEach((entry, idx) => {
      const row = document.createElement("div");
      row.className = "lb-row";
      if (idx === 0) row.classList.add("top-1");
      else if (idx === 1) row.classList.add("top-2");
      else if (idx === 2) row.classList.add("top-3");

      const rank = document.createElement("span");
      rank.className = "lb-rank";
      rank.textContent = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;

      const birdDot = document.createElement("span");
      birdDot.className = "lb-bird";
      const theme = Object.hasOwn(BIRD_THEMES, entry.color) ? BIRD_THEMES[entry.color] : BIRD_THEMES.yellow;
      birdDot.style.background = theme.body;

      const name = document.createElement("span");
      name.className = "lb-name";
      name.textContent = entry.name || "Player";

      const pts = document.createElement("span");
      pts.className = "lb-score";
      pts.textContent = String(entry.score);

      row.append(rank, birdDot, name, pts);
      leaderboardList.appendChild(row);
    });
  }

  function isLeaderboardOpen() {
    return leaderboardModal.open;
  }

  function canOpenMenu(allowWelcome = false) {
    return (state===STATE.READY || state===STATE.GAME_OVER || (allowWelcome && state===STATE.WELCOME)) &&
      !missionsDialog.open && !Foundation.isOpen() && !Account.isOpen() && !isLeaderboardOpen();
  }

  function openLeaderboard(opener) {
    if (!canOpenMenu(true)) return;
    opener?.focus({preventScroll:true});
    renderLeaderboard();
    leaderboardModal.showModal();
    Online.show();
  }

  function closeLeaderboard() {
    leaderboardModal.close();
  }

  function updateMuteButton() {
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
  }

  // Toolbar & modal events
  function openProfile(event) {
    if (!canOpenMenu(true)) return;
    event.currentTarget.focus({preventScroll:true});
    Foundation.open();
  }
  function enterReady() {
    if (state !== STATE.WELCOME || !canOpenMenu(true)) return;
    state = STATE.READY;
    cabinet.dataset.phase = state;
    welcomeScreen.inert = true;
    canvas.inert = false;
    canvas.focus({preventScroll:true});
    sound.unlock();
    Online.enableGameplay();
  }
  document.getElementById("profileBtn").addEventListener("click",openProfile);
  document.getElementById("welcomeProfile").addEventListener("click",openProfile);
  document.getElementById("welcomeBoard").addEventListener("click",event=>openLeaderboard(event.currentTarget));
  welcomePlay.addEventListener("click",enterReady);
  colorButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      equip("bird", btn.dataset.color);
      updateEquippedSkin("bird");
    });
  });

  function openSkins(shop) {
    if (!canOpenMenu()) return;
    skinShop=shop;
    skinCategory=shop?"bird":"pipe";
    document.getElementById("missionsTitle").textContent=shop?"Kho Skin":"Nhiệm vụ";
    document.getElementById("missionsDescription").textContent=shop?"Xem trước và trang bị skin đã mở khóa.":"Vượt các mốc trong một lượt chơi để mở khóa skin.";
    document.getElementById("shopMode").hidden=!shop;
    Shop.setOpen(false);
    renderMissions();
    missionsDialog.showModal();
  }
  missionsBtn.onclick=()=>openSkins(false);
  skinsBtn.onclick=()=>openSkins(true);
  closeMissionsBtn.addEventListener("click", () => missionsDialog.close());
  skinCategories.addEventListener("click", (event) => {
    const category = event.target.dataset.category;
    if (Object.hasOwn(APPEARANCE, category)) {
      skinCategory = category;
      renderMissions();
    }
  });

  playerNameInput.addEventListener("input", () => {
    try {
      localStorage.setItem(NAME_KEY, playerNameInput.value.trim() || "Player");
    } catch (_) {}
  });

  leaderboardBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isLeaderboardOpen()) closeLeaderboard();
    else openLeaderboard(e.currentTarget);
  });

  closeLeaderboardBtn.addEventListener("click", () => {
    closeLeaderboard();
  });

  clearLeaderboardBtn.addEventListener("click", () => {
    saveLeaderboard([]);
    renderLeaderboard();
  });

  leaderboardModal.addEventListener("click", (e) => {
    if (e.target === leaderboardModal) closeLeaderboard();
  });

  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const muted = sound.toggleMute();
    updateMuteButton();
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch (_) {}
    muteBtn.blur();
  });

  function resetGame() {
    Online.prepare();
    state = STATE.READY;
    Economy.start();
    score = 0;
    isNewBest = false;
    pipes = [];
    flashAlpha = 0;
    shakeFrames = 0;
    gameOverTimer = 0;
    bird.x = 68;
    bird.y = PLAYABLE_HEIGHT * 0.46;
    bird.vy = 0;
    bird.rotation = 0;
    bird.wingPhase = 0;
    sound.stopAll();
  }

  function spawnPipe(xPos) {
    const minTop = 48;
    const maxTop = PLAYABLE_HEIGHT - PIPE_GAP - 52;
    const topHeight = Math.floor(minTop + Math.random() * (maxTop - minTop));
    pipes.push({
      x: xPos,
      topHeight,
      passed: false,
    });
  }

  function flap(forceOffline = false) {
    if (missionsDialog.open || Foundation.isOpen() || Account.isOpen() || isLeaderboardOpen()) return;

    if (state === STATE.READY) {
      sound.unlock();
      onlineTicket = Online.take(forceOffline);
      if (onlineTicket===undefined) return;
      state = STATE.PLAYING;
      roundCosmetics = Shop.active();
      bird.vy = FLAP_VELOCITY;
      sound.play("wing", true);
      flight = onlineTicket ? Flight.create(onlineTicket.seed) : null;
      if (flight) {
        bird.y = flight.y;
        pipes = flight.pipes;
        flapTicks = [];
        remainder = 0;
      } else spawnPipe(WIDTH + 40);
      return;
    }

    if (state === STATE.PLAYING) {
      sound.unlock();
      if (flight) {
        flight.vy = FLAP_VELOCITY;
        if (flight.ticks && flapTicks.length <= 6000 && flapTicks.at(-1) !== flight.ticks) flapTicks.push(flight.ticks);
      }
      bird.vy = FLAP_VELOCITY;
      sound.play("wing");
      return;
    }

    if (state === STATE.GAME_OVER && gameOverTimer > 0.35) {
      isNight = !isNight;
      resetGame();
    }
  }
  document.getElementById("startOffline").onclick=()=>flap(true);
  playAgain.onclick=()=>{flap();if(state===STATE.READY)canvas.focus({preventScroll:true});};

  function triggerCrash(hitGroundDirectly) {
    if (state === STATE.DYING || state === STATE.GAME_OVER) return;
    sound.play("hit");
    flashAlpha = 0.85;
    shakeFrames = 8;

    recordScore(score);
    Foundation.finishRun();
    if (flight) Online.finish(onlineTicket,flight.ticks,flapTicks);
    else Economy.finish(null);
    flight = null;
    Online.prepare();

    if (hitGroundDirectly) {
      state = STATE.GAME_OVER;
      gameOverTimer = 0;
    } else {
      state = STATE.DYING;
      bird.vy = Math.max(bird.vy, 1);
    }
  }

  // Input handlers
  window.addEventListener("keydown", (e) => {
    if (missionsDialog.open || Foundation.isOpen() || Account.isOpen() || isLeaderboardOpen() ||
      e.target.closest?.("button, input, select, textarea, summary")) return;

    if (e.code === "KeyL") {
      e.preventDefault();
      openLeaderboard();
      return;
    }

    if (state === STATE.WELCOME && e.code !== "KeyM") {
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) enterReady();
      }
      return;
    }

    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      if (!e.repeat) flap();
    } else if (e.code === "KeyM") {
      e.preventDefault();
      const muted = sound.toggleMute();
      updateMuteButton();
      try {
        localStorage.setItem(MUTE_KEY, String(muted));
      } catch (_) {}
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    flap();
  });

  // Update loop (dt normalized to 60fps = 1.0)
  function update(dt) {
    if (flashAlpha > 0) {
      flashAlpha = Math.max(0, flashAlpha - 0.06 * dt);
    }
    if (shakeFrames > 0) {
      shakeFrames = Math.max(0, shakeFrames - dt);
    }

    if (state === STATE.READY) {
      groundOffset = (groundOffset + PIPE_SPEED * dt) % 24;
      bgOffset = (bgOffset + 0.3 * dt) % WIDTH;
      bird.wingPhase += 0.18 * dt;
      bird.y = PLAYABLE_HEIGHT * 0.46 + Math.sin(bird.wingPhase * 0.85) * 5;
      bird.rotation = 0;
      return;
    }

    if (state === STATE.PLAYING) {
      groundOffset = (groundOffset + PIPE_SPEED * dt) % 24;
      bgOffset = (bgOffset + 0.3 * dt) % WIDTH;
      bird.wingPhase += 0.28 * dt;

      if (flight) {
        remainder += dt;
        while (remainder >= 1 && flight) {
          remainder--;
          Flight.step(flight);
          bird.y = flight.y;
          bird.vy = flight.vy;
          bird.rotation = bird.vy < 1.2 ? -0.44 : Math.min(Math.PI / 2,bird.rotation + 0.08);
          if (flight.score > score) scorePipe();
          if (flight.crash) triggerCrash(flight.crash === "ground");
        }
        return;
      }

      // Bird physics
      bird.vy = Math.min(MAX_FALL_SPEED, bird.vy + GRAVITY * dt);
      bird.y += bird.vy * dt;

      // Prevent flying above ceiling
      if (bird.y - bird.radiusY < 0) {
        bird.y = bird.radiusY;
        bird.vy = 0;
      }

      // Bird tilt: nose up when rising, pitch down when falling
      if (bird.vy < 1.2) {
        bird.rotation = -0.44;
      } else {
        bird.rotation = Math.min(Math.PI / 2, bird.rotation + 0.08 * dt);
      }

      // Spawn new pipes
      if (
        pipes.length === 0 ||
        WIDTH - pipes[pipes.length - 1].x >= PIPE_SPAWN_DISTANCE
      ) {
        spawnPipe(WIDTH + 10);
      }

      // Move pipes & check collisions
      for (let i = pipes.length - 1; i >= 0; i--) {
        const p = pipes[i];
        p.x -= PIPE_SPEED * dt;

        // Collision check with top and bottom pipe
        const birdLeft = bird.x - bird.radiusX + 2;
        const birdRight = bird.x + bird.radiusX - 2;
        const birdTop = bird.y - bird.radiusY + 2;
        const birdBottom = bird.y + bird.radiusY - 2;

        if (birdRight > p.x && birdLeft < p.x + PIPE_WIDTH) {
          if (birdTop < p.topHeight || birdBottom > p.topHeight + PIPE_GAP) {
            triggerCrash(false);
            return;
          }
        }

        // Award the point once the bird has cleared the pipe.
        if (!p.passed && p.x + PIPE_WIDTH <= birdLeft) {
          p.passed = true;
          scorePipe();
        }

        if (p.x + PIPE_WIDTH < -10) {
          pipes.splice(i, 1);
        }
      }

      // Ground collision
      if (bird.y + bird.radiusY >= PLAYABLE_HEIGHT) {
        bird.y = PLAYABLE_HEIGHT - bird.radiusY;
        triggerCrash(true);
      }
      return;
    }

    if (state === STATE.DYING) {
      bird.vy = Math.min(MAX_FALL_SPEED + 2, bird.vy + GRAVITY * 1.2 * dt);
      bird.y += bird.vy * dt;
      bird.rotation = Math.min(Math.PI / 2, bird.rotation + 0.14 * dt);

      if (bird.y + bird.radiusY >= PLAYABLE_HEIGHT) {
        bird.y = PLAYABLE_HEIGHT - bird.radiusY;
        state = STATE.GAME_OVER;
        gameOverTimer = 0;
      }
      return;
    }

    if (state === STATE.GAME_OVER) {
      gameOverTimer += dt / 60;
    }
  }

  // Drawing helpers
  function drawSkyAndScenery() {
    if (visuals.background) {
      CosmeticArt.sky(ctx,visuals.background,WIDTH,PLAYABLE_HEIGHT,reducedMotion.matches?0:lastTime);
      return;
    }
    const theme = selections.background === "auto"
      ? CLASSIC_SCENERY[isNight ? "night" : "day"]
      : BACKGROUND_THEMES[selections.background];
    drawScenery(ctx, theme, bgOffset);
  }

  function drawScenery(ctx, theme, offset) {
    if (theme.horizon) {
      const gradient = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
      gradient.addColorStop(0, theme.sky);
      gradient.addColorStop(1, theme.horizon);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = theme.sky;
    }
    ctx.fillRect(0, 0, WIDTH, PLAYABLE_HEIGHT);

    if (theme.stars) {
      ctx.fillStyle = theme.stars;
      const stars = [
        [28, 42], [75, 28], [130, 62], [185, 34], [242, 56],
        [52, 96], [160, 108], [218, 88], [268, 25],
      ];
      for (const [sx, sy] of stars) {
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    if (theme.moon || theme.sun) {
      ctx.fillStyle = theme.moon || theme.sun;
      ctx.beginPath();
      ctx.arc(WIDTH - 48, theme.sun ? 135 : 77, theme.sun ? 32 : 23, 0, Math.PI * 2);
      ctx.fill();
    }

    if (theme.lightning) {
      ctx.fillStyle = theme.lightning;
      drawPolygon(ctx, [[214, 69], [202, 98], [214, 97], [204, 125], [230, 88], [218, 91], [228, 69]]);
    }

    for (let repeat = 0; repeat < 2; repeat++) {
      const baseX = repeat * WIDTH - offset;
      drawCloud(ctx, baseX + 35, PLAYABLE_HEIGHT - 125, theme.cloud, theme.cloudShade);
      drawCloud(ctx, baseX + 150, PLAYABLE_HEIGHT - 140, theme.cloud, theme.cloudShade);
      drawCloud(ctx, baseX + 245, PLAYABLE_HEIGHT - 118, theme.cloud, theme.cloudShade);
    }

    if (theme.landscape) {
      drawLandscape(ctx, theme, offset);
      return;
    }

    const buildings = [
      [8, 62], [32, 46], [54, 78], [82, 54], [108, 70],
      [136, 42], [160, 84], [190, 58], [216, 72], [244, 50], [268, 66],
    ];
    for (let repeat = 0; repeat < 2; repeat++) {
      const offsetX = repeat * WIDTH - (offset * 0.6) % WIDTH;
      for (const [bx, bh] of buildings) {
        const x = Math.floor(bx + offsetX);
        const y = PLAYABLE_HEIGHT - 22 - bh;
        ctx.fillStyle = theme.city;
        ctx.fillRect(x, y, 22, bh + 22);

        ctx.fillStyle = theme.windows;
        for (let wy = y + 6; wy < PLAYABLE_HEIGHT - 30; wy += 10) {
          ctx.fillRect(x + 4, wy, 4, 5);
          ctx.fillRect(x + 13, wy, 4, 5);
        }
      }
    }

    ctx.fillStyle = theme.bushes;
    ctx.fillRect(0, PLAYABLE_HEIGHT - 22, WIDTH, 22);
    ctx.fillStyle = theme.bushTop;
    for (let x = -12; x < WIDTH + 24; x += 28) {
      ctx.beginPath();
      ctx.arc(x - (offset % 28), PLAYABLE_HEIGHT - 20, 16, Math.PI, 0);
      ctx.fill();
    }
  }

  function drawLandscape(ctx, theme, offset) {
    const y = PLAYABLE_HEIGHT;
    ctx.fillStyle = theme.bushes;
    ctx.fillRect(0, y - 35, WIDTH, 35);
    const shift = (offset * 0.6) % 80;
    for (let index = -1; index < 5; index++) {
      const x = index * 80 - shift;
      const peak = y - (index % 2 === 0 ? 140 : 100);
      ctx.fillStyle = theme.city;
      switch (theme.landscape) {
        case "mountains":
          drawPolygon(ctx, [[x - 40, y - 20], [x + 40, peak], [x + 115, y - 20]]);
          ctx.fillStyle = theme.windows;
          drawPolygon(ctx, [[x + 19, peak + 32], [x + 40, peak], [x + 61, peak + 33], [x + 42, peak + 25]]);
          break;
        case "forest":
          drawPolygon(ctx, [[x, y - 20], [x + 35, peak], [x + 70, y - 20]]);
          ctx.fillStyle = theme.bushTop;
          drawPolygon(ctx, [[x + 39, y - 10], [x + 65, peak + 43], [x + 92, y - 10]]);
          break;
        case "waves":
          ctx.fillStyle = theme.bushTop;
          ctx.fillRect(x, y - 66, 81, 31);
          ctx.fillStyle = theme.windows;
          ctx.fillRect(x + 8, y - 61, 35, 2);
          ctx.fillRect(x + 48, y - 47, 26, 2);
          break;
        case "hills":
          ctx.beginPath();
          ctx.ellipse(x + 40, y - 25, 83, (y - peak) / 2, 0, Math.PI, 0);
          ctx.fill();
          break;
      }
    }
  }

  function drawPolygon(ctx, points, outline = false) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let index = 1; index < points.length; index++) ctx.lineTo(...points[index]);
    ctx.closePath();
    ctx.fill();
    if (outline) ctx.stroke();
  }

  function drawCloud(ctx, x, y, mainColor, shadeColor) {
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.arc(x, y + 6, 16, 0, Math.PI * 2);
    ctx.arc(x + 18, y + 2, 20, 0, Math.PI * 2);
    ctx.arc(x + 36, y + 6, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.arc(x, y + 3, 15, 0, Math.PI * 2);
    ctx.arc(x + 18, y - 1, 19, 0, Math.PI * 2);
    ctx.arc(x + 36, y + 3, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPipeSegment(ctx, theme, x, y, w, h, capAtBottom) {
    if (h <= 0) return;

    ctx.fillStyle = theme.body;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = theme.highlight;
    ctx.fillRect(x + 4, y, 8, h);
    ctx.fillRect(x + 15, y, 3, h);

    ctx.fillStyle = theme.shade;
    ctx.fillRect(x + w - 12, y, 12, h);

    if (theme.pattern) drawPipePattern(ctx, theme, x, y, w, h);

    ctx.strokeStyle = theme.rim;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const capX = x - 3;
    const capW = w + 6;
    const capY = capAtBottom ? y + h - PIPE_CAP_HEIGHT : y;

    ctx.fillStyle = theme.body;
    ctx.fillRect(capX, capY, capW, PIPE_CAP_HEIGHT);

    ctx.fillStyle = theme.highlight;
    ctx.fillRect(capX + 4, capY + 2, 10, PIPE_CAP_HEIGHT - 4);

    ctx.fillStyle = theme.shade;
    ctx.fillRect(capX + capW - 13, capY + 2, 11, PIPE_CAP_HEIGHT - 4);

    if (theme.pattern === "rivets") {
      ctx.fillStyle = theme.highlight;
      ctx.fillRect(capX + 17, capY + 7, 5, 5);
      ctx.fillRect(capX + capW - 22, capY + 7, 5, 5);
    }
    ctx.strokeRect(capX, capY, capW, PIPE_CAP_HEIGHT);
  }

  function drawPipePattern(ctx, theme, x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = theme.highlight;
    for (let row = y; row < y + h; row += 30) {
      switch (theme.pattern) {
        case "bands":
          ctx.fillRect(x, row, w, 3);
          break;
        case "stripes":
          drawPolygon(ctx, [[x, row + 16], [x + w, row], [x + w, row + 8], [x, row + 24]]);
          break;
        case "facets":
          drawPolygon(ctx, [[x + 17, row + 16], [x + 30, row + 3], [x + 27, row + 14], [x + 38, row + 15]]);
          break;
        case "rivets":
          ctx.fillRect(x + 19, row + 12, 3, 3);
          ctx.fillRect(x + 33, row + 12, 3, 3);
          break;
        case "circuit":
          drawPolygon(ctx, [[x + 22, row], [x + 26, row], [x + 26, row + 12], [x + 34, row + 17], [x + 34, row + 30], [x + 30, row + 30], [x + 30, row + 20], [x + 22, row + 15]]);
          break;
      }
    }
    ctx.restore();
  }

  function drawPipes() {
    const theme = PIPE_THEMES[selections.pipe];
    const draw = visuals.pipe
      ? (x,y,w,h,bottom)=>CosmeticArt.pipe(ctx,visuals.pipe,x,y,w,h,bottom)
      : (x,y,w,h,bottom)=>drawPipeSegment(ctx,theme,x,y,w,h,bottom);
    for (const p of pipes) {
      draw(p.x, -2, PIPE_WIDTH, p.topHeight + 2, true);
      const bottomY = p.topHeight + PIPE_GAP;
      const bottomH = PLAYABLE_HEIGHT - bottomY;
      draw(p.x, bottomY, PIPE_WIDTH, bottomH + 2, false);
    }
  }

  function drawGround(offset = groundOffset) {
    const y = PLAYABLE_HEIGHT;

    ctx.fillStyle = "#ded895";
    ctx.fillRect(0, y, WIDTH, GROUND_HEIGHT);

    ctx.fillStyle = "#73bf2e";
    ctx.fillRect(0, y, WIDTH, 16);

    ctx.fillStyle = "#9ce659";
    for (let x = -24; x < WIDTH + 24; x += 24) {
      const sx = x - offset;
      ctx.beginPath();
      ctx.moveTo(sx, y + 14);
      ctx.lineTo(sx + 10, y + 2);
      ctx.lineTo(sx + 18, y + 2);
      ctx.lineTo(sx + 8, y + 14);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#543847";
    ctx.fillRect(0, y, WIDTH, 2);
    ctx.fillRect(0, y + 15, WIDTH, 2);
    ctx.fillStyle = "#d0c874";
    ctx.fillRect(0, y + 17, WIDTH, 4);
  }

  function drawBird() {
    const theme = BIRD_THEMES[selections.bird];
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rotation);
    if (visuals.bird) CosmeticArt.bird(ctx,visuals.bird,0,0,reducedMotion.matches?0:lastTime);
    else drawBirdSprite(ctx, theme, bird.wingPhase);
    ctx.restore();
  }

  function drawBirdSprite(ctx, theme, wingPhase) {
    ctx.strokeStyle = "#543847";
    ctx.lineWidth = 2;
    if (theme.head) {
      drawRaptor(ctx, theme, wingPhase);
      return;
    }

    // Body
    ctx.fillStyle = theme.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly highlight
    ctx.fillStyle = theme.highlight;
    ctx.beginPath();
    ctx.ellipse(-2, -4, 9, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(6, -3.5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(8, -3.5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = theme.beak || "#f97316";
    ctx.beginPath();
    ctx.roundRect(7, 1, 12, 4.5, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ea580c";
    ctx.beginPath();
    ctx.roundRect(7, 5, 10, 3.5, 2);
    ctx.fill();
    ctx.stroke();

    // Animated Wing
    const wingFrame = Math.floor(wingPhase) % 3;
    const wingY = wingFrame === 0 ? -3 : wingFrame === 1 ? 1 : 4;
    ctx.fillStyle = theme.wing;
    ctx.beginPath();
    ctx.ellipse(-5, wingY, 7.5, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (theme.hat) drawBirdHat(ctx, theme.hat);
  }

  function drawBirdHat(ctx, hat) {
    ctx.lineWidth = 1.5;
    if (hat === "pilot") {
      ctx.fillStyle = "#755239";
      ctx.beginPath();
      ctx.roundRect(-12, -17, 22, 10, [6, 6, 2, 2]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#493727";
      ctx.fillRect(-12, -13, 22, 3);
      ctx.fillStyle = "#d6f6fc";
      for (const x of [-6, 2]) {
        ctx.beginPath();
        ctx.roundRect(x, -16, 7, 5, 2);
        ctx.fill();
        ctx.stroke();
      }
      return;
    }

    ctx.fillStyle = "#252139";
    ctx.beginPath();
    ctx.roundRect(-8, -21, 15, 12, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8bc5b";
    ctx.fillRect(-7, -14, 13, 3);
    ctx.fillStyle = "#252139";
    ctx.beginPath();
    ctx.roundRect(-12, -11, 23, 4, 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawRaptor(ctx, theme, wingPhase) {
    ctx.fillStyle = theme.tail;
    drawPolygon(ctx, [[-12, 0], [-22, 1], [-19, 5], [-21, 8], [-9, 6]], true);

    ctx.fillStyle = theme.body;
    ctx.beginPath();
    ctx.ellipse(-2, 2, 14, 9, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.highlight;
    ctx.beginPath();
    ctx.ellipse(4, 4, 9, 6, -0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.head;
    ctx.beginPath();
    ctx.ellipse(7, -5, 8, 7, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.beak;
    drawPolygon(ctx, [[12, -4], [19, -3], [20, 1], [17, 4], [16, 0], [12, 0]], true);
    if (theme.cheek) {
      ctx.fillStyle = theme.cheek;
      drawPolygon(ctx, [[7, -6], [10, -4], [10, 0], [7, 4], [6, 0]]);
    }
    ctx.fillStyle = "#fff6d4";
    ctx.fillRect(8, -8, 4, 3);
    ctx.fillStyle = "#201b21";
    ctx.fillRect(10, -8, 2, 3);

    ctx.save();
    ctx.translate(-3, 3);
    ctx.rotate(theme.wingAngle + Math.sin(wingPhase * 2) * 0.34);
    ctx.fillStyle = theme.wing;
    const tip = -theme.wingLength;
    drawPolygon(ctx, [[5, -3], [0, -5], [tip, -6], [tip + 2, -1], [tip + 1, 2], [tip + 5, 5], [0, 5]], true);
    if (theme.barring) {
      ctx.fillStyle = theme.barring;
      ctx.fillRect(-5, -4, 2, 8);
      ctx.fillRect(-9, -4, 2, 6);
    }
    ctx.restore();
  }

  function drawOutlinedText(text, x, y, size, color = "#ffffff", align = "center") {
    ctx.save();
    ctx.font = `900 ${size}px ${gameFont}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, Math.floor(size / 5));
    ctx.strokeStyle = "#543847";
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawScoreHUD() {
    if (state === STATE.PLAYING || state === STATE.DYING) {
      drawOutlinedText(String(score), WIDTH / 2, 54, 34, "#ffffff");
    }
  }

  function drawReadyOverlay() {
    drawOutlinedText("FLAPPY BIRD", WIDTH / 2, 86, 30, "#fca5a5");
    drawOutlinedText("GET READY!", WIDTH / 2, 134, 22, "#fef08a");

    const cx = WIDTH / 2;
    const cy = 285;
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.strokeStyle = "#543847";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 56, cy - 18, 112, 36, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#543847";
    ctx.font = `bold 13px ${gameFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TAP OR SPACE", cx, cy);
    ctx.restore();
  }

  function getMedalInfo(val) {
    if (val >= 40) return { label: "PLATINUM", fill: "#e2e8f0", rim: "#94a3b8" };
    if (val >= 30) return { label: "GOLD", fill: "#facc15", rim: "#ca8a04" };
    if (val >= 20) return { label: "SILVER", fill: "#cbd5e1", rim: "#64748b" };
    if (val >= 10) return { label: "BRONZE", fill: "#d97706", rim: "#92400e" };
    return null;
  }

  function drawGameOverOverlay() {
    drawOutlinedText("GAME OVER", WIDTH / 2, 112, 30, "#fb923c");

    const panelX = 32;
    const panelY = 148;
    const panelW = WIDTH - 64;
    const panelH = 116;

    ctx.save();
    ctx.fillStyle = "#ded895";
    ctx.strokeStyle = "#543847";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#e9e4b0";
    ctx.lineWidth = 2;
    ctx.strokeRect(panelX + 4, panelY + 4, panelW - 8, panelH - 8);

    ctx.fillStyle = "#543847";
    ctx.font = `bold 11px ${gameFont}`;
    ctx.textAlign = "center";
    ctx.fillText("MEDAL", panelX + 48, panelY + 24);

    const medal = getMedalInfo(score);
    ctx.beginPath();
    ctx.arc(panelX + 48, panelY + 64, 22, 0, Math.PI * 2);
    if (medal) {
      ctx.fillStyle = medal.fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = medal.rim;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 16px ${gameFont}`;
      ctx.fillText("★", panelX + 48, panelY + 69);
    } else {
      ctx.fillStyle = "#c8c07a";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#b2a862";
      ctx.stroke();
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#543847";
    ctx.font = `bold 11px ${gameFont}`;
    ctx.fillText("SCORE", panelX + panelW - 18, panelY + 24);
    drawOutlinedText(String(score), panelX + panelW - 18, panelY + 44, 22, "#ffffff", "right");

    ctx.fillStyle = "#543847";
    ctx.font = `bold 11px ${gameFont}`;
    ctx.fillText("BEST", panelX + panelW - 18, panelY + 72);
    drawOutlinedText(String(bestScore), panelX + panelW - 18, panelY + 93, 22, "#ffffff", "right");

    if (isNewBest) {
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(panelX + panelW - 88, panelY + 63, 30, 14);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold 10px ${gameFont}`;
      ctx.textAlign = "center";
      ctx.fillText("NEW", panelX + panelW - 73, panelY + 73);
    }

    ctx.restore();
  }

  const welcomeSky = {
    ...BACKGROUND_THEMES.sunrise,
    sky: "#242043",
    horizon: "#e6a381",
    cloud: "#e6b2ae",
    cloudShade: "#b889a6",
    city: "#816182",
    windows: "#d19a9b",
    bushes: "#433e62",
    bushTop: "#66516e",
    stars: "#fce8c6",
    sun: null,
  };

  function renderWelcome(time) {
    const drift = time * 0.006 % WIDTH;
    drawScenery(ctx, welcomeSky, drift);

    ctx.fillStyle = "#f2a977";
    drawPolygon(ctx, [[105,211],[121,195],[167,195],[183,211],[183,257],
      [167,273],[121,273],[105,257]]);
    ctx.fillStyle = "#ffdd9b";
    drawPolygon(ctx, [[111,215],[124,202],[164,202],[177,215],[177,253],
      [164,266],[124,266],[111,253]]);

    for (let repeat = 0; repeat < 2; repeat++) {
      const x = repeat * WIDTH - drift;
      drawCloud(ctx, x + 8, 223, welcomeSky.cloud, welcomeSky.cloudShade);
      drawCloud(ctx, x + 220, 246, welcomeSky.cloud, welcomeSky.cloudShade);
    }
    drawPipeSegment(ctx, PIPE_THEMES.classic, -18, 283, PIPE_WIDTH, 117, false);
    drawPipeSegment(ctx, PIPE_THEMES.classic, 248, 269, PIPE_WIDTH, 131, false);
    drawGround((time * 0.009) % 24);

    ctx.fillStyle = "#fff0b7";
    for (const [x,y] of [[85,214],[203,217],[94,264],[194,249]]) {
      ctx.fillRect(x - 3,y - 1,7,3);
      ctx.fillRect(x - 1,y - 3,3,7);
    }
    ctx.save();
    ctx.translate(140, 239 + Math.sin(time / 480) * 5);
    ctx.scale(2.55, 2.55);
    ctx.rotate(-0.10);
    drawBirdSprite(ctx, BIRD_THEMES.yellow, time / 94);
    ctx.restore();
  }

  function render() {
    visuals = (state === STATE.READY || state === STATE.GAME_OVER) ? Shop.active() : roundCosmetics;
    ctx.save();

    if (shakeFrames > 0) {
      const dx = (Math.random() - 0.5) * 6;
      const dy = (Math.random() - 0.5) * 6;
      ctx.translate(dx, dy);
    }

    drawSkyAndScenery();
    drawPipes();
    drawGround();
    if (visuals.trail && state === STATE.PLAYING) CosmeticArt.trail(ctx,visuals.trail,bird.x,bird.y,lastTime);
    drawBird();
    drawScoreHUD();

    if (state === STATE.READY) {
      drawReadyOverlay();
    } else if (state === STATE.GAME_OVER) {
      drawGameOverOverlay();
    }

    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    ctx.restore();
  }

  let welcomeTime = 0;
  let lastWelcomeFrame = 0;
  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const elapsedMs = Math.min(timestamp - lastTime, 50);
    lastTime = timestamp;
    if (state === STATE.WELCOME) {
      if (!reducedMotion.matches && canOpenMenu(true)) {
        welcomeTime += elapsedMs;
        if (timestamp - lastWelcomeFrame >= 1000 / 30) {
          renderWelcome(welcomeTime);
          lastWelcomeFrame = timestamp;
        }
      }
      requestAnimationFrame(gameLoop);
      return;
    }
    const dt = elapsedMs / (1000 / 60);

    if (!missionsDialog.open) update(dt);
    if (cabinet.dataset.phase!==state) cabinet.dataset.phase=state;
    render();
    requestAnimationFrame(gameLoop);
  }

  renderWelcome(0);
  requestAnimationFrame(gameLoop);
})();
