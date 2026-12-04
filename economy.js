const Economy = (() => {
  const el=id=>document.getElementById(id);
  const format=value=>Number(value).toLocaleString("vi-VN");
  const labels={GAME_REWARD:"Vượt cột",PERSONAL_BEST_REWARD:"Kỷ lục online",SCORE_MILESTONE:"Mốc điểm",
    LEVEL_UP_REWARD:"Tăng cấp",LEVEL_MILESTONE:"Mốc cấp",LEGACY_GRANT:"Quà tri ân",REWARD_REVERSAL:"Thu hồi",REWARD_RESTORE:"Khôi phục",
    SHOP_PURCHASE:"Mua vật phẩm",COLLECTION_PURCHASE:"Mua bộ sưu tập"};
  let owner=null,current=null,cached=true,generation=0,run=0,page=1;
  function paint() {
    el("economyHud").textContent=current ? "LV "+current.level+" · 🪙 "+format(current.balance)+" xu"+(cached?" · Đã lưu":"") : "Ví online · Chưa kết nối";
    el("economyHud").title=current ? current.titleName+" · "+format(current.currentLevelXp)+" / "+format(current.nextLevelXp)+" XP" : "Mở tài sản";
    el("hudProgress").textContent=current ? el("economyHud").title : "";
  }
  function accept(code,value) {
    if(!code || owner!==code || !value || (!cached && current && value.revision<current.revision)) return;
    current=value;cached=false;paint();
    try {localStorage.setItem("flappy_wallet_"+code,JSON.stringify(value));} catch {}
    if(value.legacy) {
      try {
        const key="flappy_legacy_notice_"+code;
        if(localStorage.getItem(key)) return;
        el("legacyNotice").textContent="Quà tri ân người chơi cũ · Cảm ơn bạn đã đồng hành cùng Flappy Bird! Thành tích online đã xác minh mang lại "+
          format(value.legacy.coins)+" xu và "+format(value.legacy.xp)+" XP. LV "+value.level+" · "+value.titleName;
        el("economyGift").hidden=false;
        localStorage.setItem(key,"1");
      } catch {}
    }
  }
  async function refresh() {
    const code=owner,serial=generation;
    if(!code) return;
    try {const data=await Online.api("economy/me","GET",undefined,code);if(serial===generation) accept(code,data);}
    catch {if(serial===generation){cached=true;paint();}}
  }
  function scope(code) {
    if(code===owner) return;
    owner=code;generation++;page=1;current=null;cached=true;
    try {if(owner)current=JSON.parse(localStorage.getItem("flappy_wallet_"+owner));} catch {}
    el("economyGift").hidden=true;start();paint();
    if(code) void refresh();
  }
  function start() {
    ++run;el("runReward").hidden=true;el("runReward").open=false;el("rewardRetry").hidden=true;
    el("rewardLines").textContent="";el("rewardHeading").textContent="Phần thưởng lượt chơi";
  }
  function message(text) {
    el("runReward").hidden=false;el("rewardHeading").textContent=text;
  }
  function finish(ticket) {
    const serial=run,code=owner,gen=generation;
    const active=()=>serial===run && code===owner && gen===generation;
    message(ticket?"Đang xác minh lượt chơi…":"Ngoại tuyến · Lượt này không nhận xu hoặc XP online.");
    function confirmed(reward,value) {
      if(gen!==generation || code!==owner) return;
      if(value) accept(code,value);
      if(!active() || !reward) return;
      const up=reward.newLevel>reward.previousLevel;
      message((up?"LEVEL UP! LV "+reward.newLevel+" · ":"")+"Điểm online đã được lưu · "+format(reward.score)+" điểm · +"+format(reward.totalCoins)+" xu · +"+format(reward.xp)+" XP");
      el("rewardLines").textContent=reward.entries.filter(e=>e.coins || e.xp).map(e=>labels[e.kind]+(e.threshold?" "+e.threshold:"")+" +"+format(e.coins)+" xu").join(" · ")+
        (value?" · "+value.titleName+" · "+value.currentLevelXp+"/"+value.nextLevelXp+" XP":"");
      el("rewardRetry").hidden=true;
    }
    function failed(error,retry) {
      if(!active()) return;
      if(error.status===422) message("Điểm online chưa được xác minh.");
      else if(!error.status) message("Mất kết nối hoặc quá thời gian phản hồi · Đang chờ xác nhận.");
      else if(retry) message("Chưa xác định kết quả online · Có thể kiểm tra lại.");
      else message("Không thể lưu kết quả online. Điểm đã lưu trên thiết bị.");
      el("rewardRetry").hidden=!retry;
      el("rewardRetry").onclick=retry || null;
      if(retry) el("runReward").open=true;
    }
    function retrying() {if(active()){message("Đang kiểm tra và thử gửi lại kết quả…");el("rewardRetry").hidden=true;}}
    return {confirmed,failed,retrying,active,code};
  }
  async function panel(tab,active) {
    let data,offline=false;
    try {data=await Online.api("economy/me","GET",undefined,owner);}
    catch(error){
      if(!active())return;
      if(!current || error.status)throw error;
      data=current;offline=true;cached=true;paint();
    }
    if(!active())return;
    if(!offline)accept(owner,data);
    if(tab==="level"){
      el("levelHeading").textContent="LV "+data.level+" · "+data.titleName;
      el("levelProgress").max=data.nextLevelXp;el("levelProgress").value=data.currentLevelXp;
      el("levelSummary").textContent=format(data.totalXp)+" XP tích lũy · "+format(data.currentLevelXp)+" / "+format(data.nextLevelXp)+" XP · Còn "+format(data.remainingXp)+" XP";
      if(offline){el("levelRules").textContent="Bản lưu trên thiết bị · Kết nối lại để đồng bộ.";return;}
      const rules=await Online.api("economy/rules","GET",undefined,owner);
      if(active()){
        const next=rules.milestones.find(r=>r.kind==="level" && r.threshold>data.level);
        el("levelRules").textContent=(next?"Thưởng mốc tiếp theo · LV "+next.threshold+" · +"+format(next.coins)+" xu\n":"")+
          rules.titles.map(([level,,name])=>(level>data.level?"Chưa mở · ":"Đã mở · ")+"LV "+level+" · "+name).join("\n");
      }
      return;
    }
    el("walletSummary").textContent=format(data.balance)+" xu · Đã nhận "+format(data.lifetimeEarned)+" · Đã thu hồi ròng "+format(data.lifetimeRevoked)+" · Đã tiêu "+format(data.lifetimeSpent ?? 0);
    if(offline){
      el("walletHistory").textContent="Bản lưu trên thiết bị · Lịch sử giao dịch cần kết nối.";
      el("walletPrev").disabled=el("walletNext").disabled=true;return;
    }
    const query=new URLSearchParams({page,asset:el("ledgerFilter").value});
    const history=await Online.api("economy/transactions?"+query,"GET",undefined,owner);
    if(!active())return;
    el("walletHistory").replaceChildren(...history.rows.map(r=>{
      const li=document.createElement("li");
      li.textContent=new Date(r.created_at).toLocaleString("vi-VN")+" · "+labels[r.kind]+" · "+format(r.coins)+" xu · "+format(r.xp)+" XP";
      return li;
    }));
    if(!history.rows.length) el("walletHistory").textContent="Chưa có giao dịch.";
    el("walletPrev").disabled=page<=1;el("walletNext").disabled=!history.hasMore;
  }
  el("dismissGift").onclick=()=>{el("economyGift").hidden=true;};
  window.addEventListener("offline",()=>{cached=true;paint();});
  window.addEventListener("online",refresh);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible" && navigator.onLine)void refresh();});
  return {scope,accept,start,finish,panel,refresh,setPage:delta=>{page=delta===0?1:Math.max(1,page+delta);}};
})();
