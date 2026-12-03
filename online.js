const Online = (() => {
  const el = id => document.getElementById(id);
  const panel = el("onlinePanel"), rows = el("onlineRows"), status = el("onlineStatus");
  const popup = el("leaderboardModal");
  let identity, ticket, preparing, requestNumber = 0, onlineTab = true, generation = 0;
  async function api(path, method = "GET", data, owner) {
    if (!navigator.onLine || location.protocol === "file:") throw Error("Offline · Chỉ lưu điểm cá nhân");
    const response = await fetch("/api/"+path, {method, credentials:"same-origin", cache:"no-store",
      signal:AbortSignal.timeout(5000), headers:{...(data ? {"Content-Type":"application/json"} : {}),...(owner ? {"X-Flappy-Profile":owner} : {})},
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
    if (preparing || ticket?.expires > Date.now()+60000) return;
    const started = generation;
    preparing = connect().then(() => api("game/start","POST",{}))
      .then(value => { if (started===generation) ticket=value; })
      .catch(error => { if (started===generation && error.status===401) identity=null; })
      .finally(() => {if (started===generation) preparing=null;});
  }
  function take() {
    Economy.start();
    const current = ticket;
    ticket = null;
    return navigator.onLine && current?.expires > Date.now()+10000 && current.version===Flight.version ? current : null;
  }
  function visible() { return onlineTab && !popup.classList.contains("hidden"); }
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
  el("playerNameInput").addEventListener("change",async () => {
    try {
      await connect();
      await api("players/me","PATCH",{name:el("playerNameInput").value.trim()});
      el("playerNameInput").setCustomValidity("");
    } catch (error) {
      if (error.status === 400) {
        el("playerNameInput").setCustomValidity(error.message);
        el("playerNameInput").reportValidity();
      }
    }
  });
  el("playerNameInput").addEventListener("input",() => el("playerNameInput").setCustomValidity(""));
  async function finish(ticket,ticks,flaps) {
    const view=Economy.finish(ticket);
    if (ticket && ticks<=Flight.maxTicks && flaps.length<=6000) {
      async function send() {
      try {
        const result = await api("game/finish","POST",{session:ticket.session,ticks,flaps},view.code);
        view.confirmed(result.rewards,result.economy);
        if (!view.active()) return;
        if (result.record) notify("New Online Record · #"+result.rank+" · "+result.score+" điểm");
        if (visible()) refresh();
      } catch(error) { view.failed(error,send);if(view.active()) notify("Điểm đã lưu trên máy · Chưa xác nhận online"); }
      }
      await send();
    }
  }
  function notify(message) {
    const notice = el("onlineRecord");
    notice.textContent = message;
    notice.getAnimations().forEach(animation => animation.cancel());
    notice.animate([{opacity:1},{opacity:1,offset:0.8},{opacity:0}],{duration:3200});
  }
  window.addEventListener("online",() => {prepare(); if (visible()) refresh();});
  window.addEventListener("offline",() => {if (visible()) refresh();});
  function changeIdentity(name) {
    ++generation;
    ++requestNumber;
    ticket = preparing = null;
    identity = name ? Promise.resolve({name}) : null;
    if (name) {
      el("playerNameInput").value = name;
      if (visible()) refresh();
      prepare();
    }
  }
  return {prepare,take,finish,show,api,connect,changeIdentity,notify};
})();
