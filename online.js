const Online = (() => {
  const el = id => document.getElementById(id);
  const panel = el("onlinePanel"), rows = el("onlineRows"), status = el("onlineStatus");
  const popup = el("leaderboardModal");
  let identity, ticket, preparing, requestNumber = 0, onlineTab = true, generation = 0;
  let gameplayEnabled = false;
  const pending = new Set();
  const startStatus = el("onlineStartStatus"), localStart = el("startOffline");
  const onlineAvailable = () => navigator.onLine && location.protocol!=="file:";
  const usable = value => value?.deadline > performance.now()+Flight.maxTicks*1000/60+30000 &&
    value.version===Flight.version;
  async function api(path, method = "GET", data, owner) {
    if (!navigator.onLine || location.protocol === "file:") throw Error("Offline · Chỉ lưu điểm cá nhân");
    const response = await fetch("/api/"+path, {method, credentials:"same-origin", cache:"no-store",
      signal:AbortSignal.timeout(path.startsWith("auth/") ? 15000 : 5000), headers:{...(data ? {"Content-Type":"application/json"} : {}),...(owner ? {"X-Flappy-Profile":owner} : {})},
      body:data ? JSON.stringify(data) : undefined});
    if (!response.headers.get("content-type")?.includes("application/json")) throw Error("Bảng online chưa kết nối");
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error || "Không tải được bảng xếp hạng");
      error.status = response.status;
      error.state = result.state;
      throw error;
    }
    return result;
  }
  function connect() {
    if (!identity) {
      const preferred = el("playerNameInput").value.trim();
      const connected = api("players","POST",{name:preferred.length>=2 ? preferred : "Player"})
        .then(result=>{
          const input = el("playerNameInput");
          if (identity===connected && document.activeElement!==input) input.value = result.name;
          return result;
        })
        .catch(error => { if (identity===connected) identity = null; throw error; });
      identity = connected;
    }
    return identity;
  }
  function prepare() {
    if (!gameplayEnabled || !onlineAvailable() || preparing || usable(ticket)) return preparing;
    const started = generation;
    const requestedAt = performance.now();
    preparing = connect().then(() => started===generation ? api("game/start","POST",{}) : null)
      .then(value => {
        if (started!==generation || !value) return;
        ticket={...value,deadline:requestedAt+value.lifetimeMs};
        if (!usable(ticket)) throw Error("Phiên online chưa sẵn sàng");
        if (startStatus.textContent) startStatus.textContent="Đã kết nối · Chạm hoặc nhấn Space để chơi.";
        localStart.hidden=true;
      })
      .catch(error => {
        if (started!==generation) return;
        if (error.status===401) identity=null;
        startStatus.textContent="Không thể mở lượt online. Thử lại hoặc chọn chơi ngoại tuyến.";
        localStart.hidden=false;
      })
      .finally(() => {if (started===generation) preparing=null;});
    return preparing;
  }
  function enableGameplay() {
    gameplayEnabled = true;
    prepare();
  }
  function take(forceOffline) {
    if (!forceOffline && onlineAvailable() && !usable(ticket)) {
      startStatus.textContent="Đang kết nối để mở lượt online…";
      prepare();
      return undefined;
    }
    Economy.start();
    startStatus.textContent="";
    localStart.hidden=true;
    if (forceOffline || !onlineAvailable()) return null;
    const current=ticket;
    ticket=null;
    return current;
  }
  function visible() { return onlineTab && popup.open; }
  async function refresh() {
    const seq = ++requestNumber;
    const period = el("onlinePeriod").value;
    rows.replaceChildren();
    el("onlinePodium").replaceChildren();
    status.textContent = "Đang tải…";
    try {
      await connect();
      const [board, personal] = await Promise.all([api("leaderboard?period="+period),api("leaderboard/me?period="+period)]);
      if (seq !== requestNumber) return;
      for (const entry of board.rows) {
        const row = document.createElement("li");
        row.classList.toggle("mine",Boolean(entry.mine));
        const badge=entry.level ? " · LV "+entry.level+" · "+entry.titleName : "";
        row.textContent = "#" + entry.rank + " · " + entry.name + " · " + entry.score+badge;
        rows.append(row);
        if (entry.rank<=3) {
          const medal = document.createElement("span");
          medal.textContent = ["🥇","🥈","🥉"][entry.rank-1]+" "+entry.name+" · "+entry.score+badge;
          el("onlinePodium").append(medal);
        }
      }
      const me = personal.me;
      status.textContent = (me ? "Bạn: #"+me.rank+" · "+me.score+" điểm · LV "+me.level+" · "+me.titleName : "Bạn chưa có điểm trong kỳ") +
        " · " + new Date(board.updatedAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) +
        (board.rows.length ? "" : " · Bảng đang trống");
    } catch (error) { if (seq===requestNumber) status.textContent = error.message; }
  }
  function show() {
    panel.hidden = !onlineTab;
    el("leaderboardList").hidden = onlineTab;
    el("clearLeaderboardBtn").parentElement.hidden = onlineTab;
    for (const button of el("boardTabs").querySelectorAll("button"))
      button.setAttribute("aria-pressed",String((button.dataset.tab==="online")===onlineTab));
    if (onlineTab) refresh();
  }
  el("boardTabs").onclick = event => {
    if (!event.target.dataset.tab) return;
    onlineTab = event.target.dataset.tab==="online";
    show();
  };
  el("onlinePeriod").onchange = refresh;
  el("refreshBoard").onclick = refresh;
  async function finish(ticket,ticks,flaps) {
    const view=Economy.finish(ticket);
    if (!ticket) return;
    if (ticks>Flight.maxTicks || flaps.length>6000) {view.failed({status:422});return;}
    const started=generation;
    const body={session:ticket.session,ticks,flaps};
    let attempts=0, busy=false, timer;
    const job={retry:()=>submit(true),cancel:()=>clearTimeout(timer)};
    if (pending.size>=8) {
      const oldest=pending.values().next().value;
      oldest.cancel();
      pending.delete(oldest);
    }
    pending.add(job);
    function retire() {clearTimeout(timer);pending.delete(job);}
    async function submit(retry=false) {
      if (busy || started!==generation || !pending.has(job)) return;
      clearTimeout(timer);
      busy=true;
      if (retry) view.retrying();
      try {
        let result;
        if (retry) {
          const rewards=await api("economy/settlements/"+ticket.session,"GET",undefined,view.code)
            .catch(error=>{if(error.status!==404) throw error;});
          if (rewards) {
            const economy=await api("economy/me","GET",undefined,view.code).catch(()=>undefined);
            result={rewards,economy};
          }
        }
        result ??= await api("game/finish","POST",body,view.code);
        retire();
        if (started!==generation) return;
        view.confirmed(result.rewards,result.economy);
        if (result.record && view.active()) notify("New Online Record · #"+result.rank+" · "+result.score+" điểm");
        if (visible()) refresh();
      } catch(error) {
        if(started!==generation || !pending.has(job)) return;
        const recoverable=!error.status || error.status===409 || error.status===429 || error.status>=500;
        view.failed(error,recoverable ? job.retry : undefined);
        if(view.active()) notify("Điểm đã lưu trên máy · Chưa xác nhận online");
        if(!recoverable) retire();
        else if(onlineAvailable() && attempts<3) timer=setTimeout(job.retry,1000*2**attempts++);
      } finally {busy=false;}
    }
    await submit();
  }
  function notify(message) {
    const notice = el("onlineRecord");
    notice.textContent = message;
    notice.getAnimations().forEach(animation => animation.cancel());
    notice.animate([{opacity:1},{opacity:1,offset:0.8},{opacity:0}],{duration:3200});
  }
  window.addEventListener("online",() => {prepare();for(const job of pending) job.retry();if (visible()) refresh();});
  window.addEventListener("offline",() => {if (visible()) refresh();});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){prepare();if(visible())refresh();}});
  function changeIdentity(name) {
    ++generation;
    ++requestNumber;
    ticket = preparing = null;
    for(const job of pending) job.cancel();
    pending.clear();
    identity = name ? Promise.resolve({name}) : null;
    if (name) {
      el("playerNameInput").value = name;
      if (visible()) refresh();
      prepare();
    }
  }
  return {enableGameplay,prepare,take,finish,show,api,connect,changeIdentity,notify,
    waitForIdentity:()=>identity?.catch(()=>null)};
})();
