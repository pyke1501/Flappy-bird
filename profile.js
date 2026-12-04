const Foundation = (() => {
  const el = id => document.getElementById(id);
  const dialog = el("profileDialog");
  const catalog = {bird:BIRD_THEMES,pipe:PIPE_THEMES,background:BACKGROUND_THEMES};
  const defaults = {bird:"yellow",pipe:"classic",background:"auto"};
  const cap = Math.max(...Object.values(catalog).flatMap(group=>Object.values(group).map(item=>item.threshold || 0)));
  const prefix = "flappy_v11_";
  const cache = new Map();
  let adapter, owner, local, legacy, timer, syncing, tab = "overview", serial = 0, switching = false;
  let runProgressChanged = false;
  let syncMessage = "", syncTone = "neutral", lastSync, historyPage = 1;
  const date = value => value ? new Date(value).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "—";
  const number = value => (value ?? 0).toLocaleString("vi-VN",{maximumFractionDigits:2});
  function duration(ms) {
    const seconds = Math.floor(ms/1000);
    return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
  }
  function node(tag,text) {
    const element = document.createElement(tag);
    if (text!==undefined) element.textContent = text;
    return element;
  }
  function storageGet(key) {
    try { return JSON.parse(localStorage.getItem(prefix+key)) ?? cache.get(key) ?? null; }
    catch { return cache.get(key) ?? null; }
  }
  function storageSet(key,value) {
    cache.set(key,value);
    try { localStorage.setItem(prefix+key,JSON.stringify(value)); } catch {}
  }
  const blank = () => ({progress:0,unlocked:[],equipment:{...defaults},pending:{}});
  function validChoices(choices) {
    return Object.fromEntries(Object.entries(choices || {}).filter(([kind,id])=>
      Object.hasOwn(catalog,kind) && typeof id==="string" && Object.hasOwn(catalog[kind],id)));
  }
  function safeState(value) {
    if (!value || typeof value!=="object") return blank();
    const unlocked = Array.isArray(value.unlocked) ? value.unlocked.filter(key=>{
      if (typeof key!=="string") return false;
      const [kind,id,extra] = key.split(":");
      return !extra && Object.hasOwn(catalog,kind) && Object.hasOwn(catalog[kind],id);
    }) : [];
    const progress = Number.isSafeInteger(value.progress) ? Math.max(0,Math.min(cap,value.progress)) : 0;
    return {progress,unlocked:[...new Set(unlocked)],equipment:{...defaults,...validChoices(value.equipment)},
      pending:validChoices(value.pending),updatedAt:Number.isFinite(value.updatedAt) ? value.updatedAt : null};
  }
  const scope = () => owner || "local";
  const unboundState = () => safeState(storageGet("local") || legacy);
  function legacyLayer() {
    return owner && storageGet("legacyOwner")===owner && !storageGet("legacyClaim") ? unboundState() : null;
  }
  function applyEquipment() {
    const layer = legacyLayer();
    const choices = {...local.equipment};
    if (layer) for (const kind of Object.keys(defaults)) {
      if (layer.equipment[kind]!==defaults[kind] && !local.pending[kind]) choices[kind]=layer.equipment[kind];
    }
    adapter.apply(choices);
  }
  function save() {
    storageSet(scope(),local);
  }
  function activate(code) {
    if (owner===code) return;
    clearTimeout(timer);
    owner = code;
    Economy.scope(code);
    Shop.scope(code);
    storageSet("owner",code);
    local = safeState(storageGet(scope()) || (owner ? null : legacy));
    lastSync = local.updatedAt;
    applyEquipment();
  }
  function init(game) {
    adapter = game;
    legacy = storageGet("legacy");
    if (!legacy) {
      legacy = {progress:Math.min(cap,game.best()),unlocked:[],equipment:game.originalEquipment()};
      storageSet("legacy",legacy);
    }
    const storedOwner = storageGet("owner");
    activate(typeof storedOwner==="string" && /^FB-[A-F0-9]{24}$/.test(storedOwner) ? storedOwner : null);
    if (location.protocol!=="file:") void synchronize();
  }
  function unlocked(kind,id) {
    return Object.hasOwn(catalog[kind],id) &&
      (Math.max(local.progress,legacyLayer()?.progress || 0) >= (catalog[kind][id].threshold || 0) ||
       local.unlocked.includes(kind+":"+id));
  }
  function equip(kind,id) {
    const layer = legacyLayer();
    if (layer) {
      layer.equipment = {...layer.equipment,[kind]:id};
      storageSet("local",layer);
      if (!local.unlocked.includes(kind+":"+id) && local.progress < (catalog[kind][id].threshold || 0)) return;
    }
    local.equipment[kind] = id;
    local.pending[kind] = id;
    save();
    if (owner) schedule();
  }
  function earn(score) {
    const progress = Math.min(score,cap);
    if (progress<=local.progress) return false;
    local.progress = progress;
    save();
    runProgressChanged = true;
    return true;
  }
  function schedule() {
    clearTimeout(timer);
    setSyncStatus("Có thay đổi chưa đồng bộ","warning");
    timer = setTimeout(()=>synchronize(true),1200);
  }
  function setSyncStatus(message,tone = "neutral") {
    syncMessage = message;
    syncTone = tone;
    updateSyncStatus();
  }
  function updateSyncStatus() {
    if (!dialog.open) return;
    const offline = !navigator.onLine || location.protocol==="file:";
    const connection = el("profileConnection");
    connection.textContent = offline ? "Không có kết nối online" : syncMessage || "Chưa đồng bộ";
    connection.dataset.tone = offline ? "warning" : syncTone;
    el("profileLastSync").textContent = date(lastSync);
    el("profileImport").hidden = !owner || Boolean(storageGet("legacyClaim")) ||
      !legacyAvailable();
  }
  function legacyAvailable() {
    const unbound = unboundState();
    return unbound.progress>0 || Object.keys(defaults).some(kind=>unbound.equipment[kind]!==defaults[kind]);
  }
  function merge(remote) {
    local.progress = remote.source==="account" ? remote.progress : Math.max(local.progress,remote.progress);
    local.unlocked = remote.source==="account" ? remote.unlocked : [...new Set([...local.unlocked,...remote.unlocked])];
    if(remote.source==="account") {
      for(const [kind,id] of Object.entries(local.pending)) {
        if(!remote.unlocked.includes(kind+":"+id)) delete local.pending[kind];
      }
    }
    local.equipment = {...remote.equipment,...local.pending};
    applyEquipment();
    save();
  }
  function sendNeeded(remote) {
    return local.progress>remote.progress || local.unlocked.some(id=>!remote.unlocked.includes(id)) ||
      Object.entries(local.pending).some(([kind,id])=>remote.equipment[kind]!==id);
  }
  async function synchronize(force = false) {
    if (switching) return false;
    if (syncing) {
      const result = await syncing;
      return force ? synchronize() : result;
    }
    clearTimeout(timer);
    const work = (async () => {
      setSyncStatus("Đang đồng bộ…");
      try {
        await Online.connect();
        let remote;
        try { remote = await Online.api("sync/state"); }
        catch (error) {
          if (error.status!==401) throw error;
          Online.changeIdentity(null);
          await Online.connect();
          remote = await Online.api("sync/state");
        }
        if (remote.source!=="account" && !storageGet("legacyOwner") && legacyAvailable()) storageSet("legacyOwner",remote.ownerCode);
        activate(remote.ownerCode);
        for (let attempt=0; attempt<3; attempt++) {
          merge(remote);
          const pending = {...local.pending};
          if (sendNeeded(remote)) {
            try {
              remote = await Online.api("sync/state","POST",{
                schemaVersion:1,revision:remote.revision,ownerCode:owner,progress:local.progress,
                unlocked:local.unlocked,equipment:pending
              },owner);
            } catch (error) {
              if (error.status!==409 || !error.state || error.state.ownerCode!==owner || attempt===2) throw error;
              setSyncStatus("Xung đột phiên bản · Đang hợp nhất…","warning");
              remote = error.state;
              continue;
            }
          }
          for (const [kind,id] of Object.entries(pending)) if (id===local.pending[kind]) delete local.pending[kind];
          local.updatedAt = Date.now();
          lastSync = local.updatedAt;
          merge(remote);
          if (sendNeeded(remote)) setSyncStatus("Có thay đổi chưa đồng bộ","warning");
          else setSyncStatus("Đã đồng bộ","success");
          return true;
        }
      } catch (error) {
        if (navigator.onLine) setSyncStatus("Đồng bộ thất bại · "+error.message,"error");
        else setSyncStatus("Không có kết nối","warning");
        return false;
      } finally { updateSyncStatus(); }
    })();
    syncing = work;
    try { return await work; }
    finally { if (syncing===work) syncing = null; }
  }
  function status(message,tone = "neutral") {
    const feedback = el("profileStatus");
    feedback.textContent = message;
    feedback.dataset.tone = tone;
  }
  function metrics(container,rows) {
    container.replaceChildren(...rows.flatMap(([label,value])=>[node("dt",label),node("dd",value)]));
  }
  function statRows(stats) {
    return [
      ["Lượt hợp lệ",number(stats.runs)],["Cặp cột vượt qua",number(stats.total)],
      ["Điểm cao nhất",stats.best ?? "—"],["Điểm trung bình",number(stats.average)],
      ["Thời gian chơi",duration(stats.durationMs)],
      ...[10,25,50,100].map(n=>["Lượt từ "+n+" điểm",number(stats["atLeast"+n])])
    ];
  }
  function localOverview() {
    const equipped = adapter.equipment();
    el("profileAvatar").replaceChildren(adapter.avatar());
    let count = 0;
    for (const [kind,skins] of Object.entries(catalog)) count += Object.keys(skins).filter(id=>unlocked(kind,id)).length;
    metrics(el("profileLocal"),[
      ["Kỷ lục trên thiết bị",adapter.best()],["Skin đã mở khóa",count+" / 30"],
      ["Chim",catalog.bird[equipped.bird].name],["Cột",catalog.pipe[equipped.pipe].name],
      ["Bầu trời",catalog.background[equipped.background].name]
    ]);
  }
  function copy(text) {
    return navigator.clipboard.writeText(text);
  }
  async function overview(active) {
    localOverview();
    const profile = await Online.api("profile/me","GET",undefined,owner);
    if (!active()) return;
    el("profileName").value = profile.name;
    el("profileName").disabled = false;
    el("profileRename").disabled = false;
    el("profileCode").textContent = profile.publicCode;
    el("profileCopyCode").disabled = false;
    metrics(el("profileOnline"),[
      ["Tham gia",date(profile.joinedAt)],
      ...profile.economy ? [["Số dư",number(profile.economy.balance)+" xu"],["Cấp độ","LV "+profile.economy.level+" · "+profile.economy.titleName],
        ["Tổng XP",number(profile.economy.totalXp)]] : [],
      ...statRows(profile.stats).slice(0,5).map(([label,value])=>[label==="Điểm cao nhất" ? "Kỷ lục online" : label,value]),
      ...[["Hạng hôm nay","daily"],["Hạng tuần này","weekly"],["Hạng mọi thời đại","all"]]
        .map(([label,key])=>[label,profile.ranks[key] ? "#"+profile.ranks[key] : "—"]),
      ["Khôi phục",profile.recoveryConfigured ? "Đã thiết lập" : "Chưa thiết lập"]
    ]);
    if(profile.economy){
      Economy.accept(owner,profile.economy);
      const bar=node("progress");bar.setAttribute("aria-label","Tiến trình cấp độ");
      bar.max=profile.economy.nextLevelXp;bar.value=profile.economy.currentLevelXp;
      el("profileOnline").append(bar);
    }
  }
  function chart(data) {
    const parent = el("profileChart");
    parent.replaceChildren();
    for (const [label,key] of [["Điểm cao nhất","best"],["Lượt chơi","runs"],["Cặp cột","total"]]) {
      const max = Math.max(1,...data.map(day=>day[key]));
      const group = node("div");
      const bars = node("div");
      bars.className = "profile-bars";
      for (const day of data) {
        const bar = node("span");
        bar.style.height = Math.max(2,100*day[key]/max)+"%";
        bar.title = day.day+": "+day[key];
        bars.append(bar);
      }
      const detail = node("details");
      detail.append(node("summary",label+" · "+data[0].day.slice(5)+" → "+data.at(-1).day.slice(5)));
      bars.setAttribute("aria-hidden","true");
      group.append(bars,detail);
      for (const day of data) detail.append(node("div",day.day+" · "+number(day[key])));
      parent.append(group);
    }
  }
  async function statistics(active) {
    const period = el("profilePeriod").value, days = el("profileDays").value;
    const [result,history] = await Promise.all([
      Online.api("profile/stats?period="+period+"&days="+days,"GET",undefined,owner),
      Online.api("profile/history?page="+historyPage,"GET",undefined,owner)
    ]);
    if (!active()) return;
    metrics(el("profileMetrics"),statRows(result.stats));
    chart(result.series);
    el("profileHistory").replaceChildren(...(history.rows.length ? history.rows.map(row=>
      node("li",number(row.score)+" điểm · "+duration(row.durationMs)+" · "+date(row.completedAt)+" · Đã xác minh"))
      : [node("li","Chưa có lượt online hợp lệ.")]));
    el("historyPrev").disabled = historyPage<=1;
    el("historyNext").disabled = !history.hasMore;
  }
  async function security(active) {
    const [recovery,devices] = await Promise.all([
      Online.api("auth/recovery/status","GET",undefined,owner),Online.api("auth/devices","GET",undefined,owner)
    ]);
    if (!active()) return;
    Account.security(recovery.account);
    el("recoveryState").textContent = recovery.configured ? "Đã thiết lập · "+date(recovery.createdAt) : "Chưa thiết lập";
    el("recoveryCreate").textContent = recovery.configured ? "Tạo mã mới" : "Tạo mã khôi phục";
    el("recoveryCreate").disabled = false;
    el("recoveryRevoke").disabled = !recovery.configured;
    el("revokeOthers").disabled = devices.rows.length<=1;
    el("profileLogout").disabled = false;
    el("profileDevices").replaceChildren(...devices.rows.map(row=>{
      const item = node("li");
      item.append(node("span",(row.current ? "Thiết bị hiện tại" : "Thiết bị khác")+
        " · Tạo "+date(row.createdAt)+" · Hoạt động "+date(row.lastSeenAt)));
      if (!row.current) {
        const button = node("button","Đăng xuất");
        button.onclick = () => runAction(button,async ()=>{
          await Online.api("auth/devices/revoke","POST",{id:row.id},owner);
          await render("Đã đăng xuất thiết bị.");
        });
        item.append(button);
      }
      return item;
    }));
  }
  function resetPanels() {
    el("profileAccountStatus").textContent="Đang tải…";
    for(const id of ["profileAccountRegister","profileAccountLogin","profilePassword","profileLogoutAll"]) el(id).hidden=true;
    for (const id of ["walletSummary","walletHistory","levelHeading","levelSummary","levelRules"]) el(id).textContent="";
    el("levelProgress").value=0;
    el("profileCode").textContent = "—";
    el("profileOnline").replaceChildren();
    el("profileName").value = "";
    el("profileMetrics").replaceChildren();
    el("profileChart").replaceChildren();
    el("profileHistory").replaceChildren();
    el("recoveryState").textContent = "—";
    el("profileDevices").replaceChildren();
    for (const id of ["profileRename","profileName","profileCopyCode","recoveryCreate","recoveryRevoke",
      "historyPrev","historyNext","revokeOthers","profileLogout"]) el(id).disabled = true;
  }
  async function render(message = "") {
    const request = ++serial;
    const active = () => dialog.open && request===serial;
    for (const button of el("profileTabs").querySelectorAll("button"))
      button.setAttribute("aria-pressed",String(button.dataset.tab===tab));
    for (const section of dialog.querySelectorAll("[data-panel]")) section.hidden = section.dataset.panel!==tab;
    resetPanels();
    localOverview();
    updateSyncStatus();
    if (tab==="sync") { status(message,message ? "success" : "neutral"); return; }
    status("Đang tải…");
    try {
      if (!owner) {
        await synchronize();
        if (!owner) throw Error(syncMessage);
      }
      if (!active()) return;
      if(tab==="wallet" || tab==="level") await Economy.panel(tab,active);
      else await {overview,stats:statistics,security}[tab](active);
      if (active()) status(message,message ? "success" : "neutral");
    } catch (error) {
      if (active()) status(error.message || "Không tải được dữ liệu online.",navigator.onLine ? "error" : "warning");
    }
  }
  async function runAction(button, action) {
    button.disabled = true;
    try { await action(); }
    catch (error) { if (dialog.open) status(error.message,error.status===409 || !navigator.onLine ? "warning" : "error"); }
    finally { button.disabled = false; }
  }
  function hideSecret() {
    el("recoverySecret").textContent = "";
    el("recoveryOnce").hidden = true;
  }
  el("profileClose").onclick = () => { if (!switching) dialog.close(); };
  el("economyHud").onclick = () => {tab="wallet";void render();};
  for (const [id,delta] of [["walletPrev",-1],["walletNext",1],["ledgerFilter",0]]) {
    el(id)[delta===0?"onchange":"onclick"]=()=>{Economy.setPage(delta);void render();};
  }
  dialog.addEventListener("cancel",event=>{if (switching) event.preventDefault();});
  dialog.addEventListener("close",()=>{
    ++serial;
    hideSecret();
    el("restoreCode").value = "";
    el("restoreConfirm").checked = false;
    resetPanels();
  });
  el("profileTabs").onclick = event => {
    if (switching || !event.target.dataset.tab) return;
    hideSecret();
    el("restoreCode").value = "";
    tab = event.target.dataset.tab;
    void render();
  };
  el("profilePeriod").onchange = el("profileDays").onchange = () => void render();
  el("historyPrev").onclick = () => { historyPage--; void render(); };
  el("historyNext").onclick = () => { historyPage++; void render(); };
  el("profileCopyCode").onclick = () => runAction(el("profileCopyCode"),async ()=>{
    await copy(el("profileCode").textContent);
    status("Đã sao chép mã người chơi.","success");
  });
  el("profileRenameForm").onsubmit = event => {
    event.preventDefault();
    return runAction(el("profileRename"),async ()=>{
      const result = await Online.api("players/me","PATCH",{name:el("profileName").value},owner);
      el("playerNameInput").value = result.name;
      el("playerNameInput").dispatchEvent(new Event("input"));
      await render("Đã đổi biệt danh.");
    });
  };
  el("recoveryCreate").onclick = () => runAction(el("recoveryCreate"),async ()=>{
    const request = serial;
    hideSecret();
    const result = await Online.api("auth/recovery/create","POST",{},owner);
    if (!dialog.open || serial!==request || tab!=="security") return;
    el("recoveryState").textContent = "Đã thiết lập";
    el("recoveryCreate").textContent = "Tạo mã mới";
    el("recoveryRevoke").disabled = false;
    el("recoverySecret").textContent = result.code;
    el("recoveryOnce").hidden = false;
  });
  el("recoveryCopy").onclick = () => runAction(el("recoveryCopy"),async ()=>{
    await copy(el("recoverySecret").textContent);
    status("Đã sao chép mã khôi phục.","success");
  });
  el("recoverySaved").onclick = () => { hideSecret(); status("Đã xác nhận lưu mã.","success"); };
  el("recoveryRevoke").onclick = () => runAction(el("recoveryRevoke"),async ()=>{
    await Online.api("auth/recovery/revoke","POST",{},owner);
    hideSecret();
    await render("Đã thu hồi mã.");
    el("recoveryRevoke").disabled = true;
  });
  el("revokeOthers").onclick = () => runAction(el("revokeOthers"),async ()=>{
    await Online.api("auth/devices/revoke-others","POST",{},owner);
    await render("Đã đăng xuất các thiết bị khác.");
    el("revokeOthers").disabled = true;
  });
  el("profileLogout").onclick = () => runAction(el("profileLogout"),async ()=>{
    switching = true;
    try {
      await syncing;
      await Online.api("auth/logout","POST",{},owner);
      Online.changeIdentity(null);
      activate(null);
      Account.loggedOut();
      dialog.close();
      Online.notify("Đã đăng xuất · Chơi trên thiết bị");
    } finally { switching = false; }
  });
  el("restoreForm").onsubmit = event => {
    event.preventDefault();
    return runAction(el("restoreSubmit"),async ()=>{
      const code = el("restoreCode").value.trim();
      const confirm = el("restoreConfirm").checked;
      el("restoreCode").value = "";
      switching = true;
      try {
        await syncing;
        await Online.api("auth/recovery/restore","POST",{code,confirm});
        ++serial;
        resetPanels();
        activate(null);
        Online.changeIdentity(null);
        const remote = await Online.api("sync/state");
        if (!storageGet("legacyOwner") && legacyAvailable()) storageSet("legacyOwner",remote.ownerCode);
        activate(remote.ownerCode);
        merge(remote);
        const profile = await Online.api("players/me");
        Online.changeIdentity(profile.name);
        el("restoreConfirm").checked = false;
        historyPage = 1;
        tab = "overview";
      } finally { switching = false; }
      await synchronize();
      await render("Đã khôi phục hồ sơ.");
    });
  };
  el("profileSync").onclick = () => runAction(el("profileSync"),async ()=>{await synchronize(true);});
  el("profileImport").onclick = () => runAction(el("profileImport"),async ()=>{
    if (storageGet("legacyClaim") || !owner) return;
    const code = owner;
    if (!await synchronize(true) || owner!==code || storageGet("legacyClaim")) return;
    const unbound = unboundState();
    storageSet("legacyClaim",owner);
    local.progress = Math.max(local.progress,unbound.progress);
    local.unlocked = [...new Set([...local.unlocked,...unbound.unlocked])];
    Object.assign(local.pending,unbound.equipment);
    Object.assign(local.equipment,unbound.equipment);
    applyEquipment();
    save();
    await synchronize(true);
  });
  window.addEventListener("online",()=>void synchronize());
  window.addEventListener("offline",updateSyncStatus);
  function open(initialTab="overview") {
    tab = initialTab;
    dialog.showModal();
    render();
    if (owner) void synchronize().then(()=>{
      if (dialog.open && tab==="overview") localOverview();
    });
  }
  async function switchAccount(task) {
    switching=true;
    try {
      await syncing;
      return await task();
    } finally {switching=false;}
  }
  function finishRun() {
    if (owner && runProgressChanged) schedule();
    runProgressChanged = false;
  }
  return {init,open,unlocked,equip,earn,finishRun,switchAccount,refresh:synchronize,activate,
    avatar:()=>adapter.avatar(),acceptOnlineBest:value=>adapter.acceptOnlineBest(value),
    progress:()=>Math.max(local.progress,legacyLayer()?.progress || 0),isOpen:()=>dialog.open};
})();
