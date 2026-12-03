const economyPages={overview:"Tổng quan kinh tế",players:"Tài sản",transactions:"Giao dịch",audit:"Nhật ký điều chỉnh",rules:"Quy tắc"};
const rewardNames={GAME_REWARD:"Vượt cột",PERSONAL_BEST_REWARD:"Kỷ lục",SCORE_MILESTONE:"Mốc điểm",LEVEL_UP_REWARD:"Tăng cấp",
  LEVEL_MILESTONE:"Mốc cấp",LEGACY_GRANT:"Tri ân",REWARD_REVERSAL:"Thu hồi",REWARD_RESTORE:"Khôi phục"};
function sourceDetails(session) {
  if(!session)return "—";
  const details=node("details"),summary=node("summary",session);
  details.append(summary);
  details.ontoggle=async()=>{
    if(!details.open || details.children.length>1)return;
    const info=node("div");details.append(info);
    try {
      const p=await api("economy/settlements/"+encodeURIComponent(session));
      const verb=p.action==="restore"?"Khôi phục":"Thu hồi";
      info.append(node("p",p.score+" điểm · "+p.entries.map(r=>rewardNames[r.kind]+(r.threshold?" "+r.threshold:"")+" "+r.coins+" xu / "+r.xp+" XP").join(" · ")),
        node("p",verb+" · Ví "+p.balance+" → "+p.afterBalance+" xu · XP "+p.totalXp+" → "+p.afterXp+" · LV "+p.afterTitle.level+" "+p.afterTitle.titleName));
      if(p.blocked){info.append(node("p",p.blocked));return;}
      const reason=node("textarea"),label=node("label","Lý do điều chỉnh ");label.append(reason);
      const button=node("button","Xác nhận "+verb.toLowerCase()),status=node("p");
      reason.maxLength=240;
      const operationId=crypto.randomUUID();
      button.onclick=async()=>{
        if(reason.value.trim().length<3){status.textContent="Cần lý do ít nhất 3 ký tự.";return;}
        if(!confirm(verb+" phần thưởng đã chọn?"))return;
        button.disabled=true;
        try {await api("economy/"+p.action,{sessionId:session,revision:p.revision,operationId,reason:reason.value});load("Đã ghi giao dịch và nhật ký.");}
        catch(error){status.textContent=error.message;button.disabled=false;}
      };
      info.append(label,button,status);
    } catch(error){info.textContent=error.message;}
  };
  return details;
}
function economyLedger(rows) {
  return table(["Thời điểm","Nguồn","Người chơi","Xu","XP","Lượt / điều chỉnh"],rows.map(r=>
    [date(r.created_at),rewardNames[r.kind],r.player_id,n(r.coins),n(r.xp),sourceDetails(r.session_id)]));
}
function ownerLedger(row) {
  const details=node("details");details.append(node("summary",row.name));
  let p=1,serial=0;
  const section=node("select");section.setAttribute("aria-label","Dữ liệu của "+row.name);
  for(const [key,title] of [["ledger","Lịch sử giao dịch"],["claims","Quyền thưởng"],["sessions","Theo lượt chơi"],["actions","Nhật ký điều chỉnh"]]){
    const option=node("option",title);option.value=key;section.append(option);
  }
  section.onchange=()=>{p=1;read();};
  async function read() {
    const request=++serial, key=section.value;
    try {
      const id=encodeURIComponent(row.player_id);
      const h=await api(key==="ledger"?"economy/transactions?player="+id+"&page="+p:"economy/players/"+id+"?section="+key+"&page="+p);
      if(request!==serial)return;
      let listing;
      if(key==="sessions")listing=table(["Lượt","Điểm","Cấp trước → sau"],h.rows.map(r=>[sourceDetails(r.session_id),r.score,r.previous_level+" → "+r.new_level]));
      else if(key==="claims")listing=table(["Nguồn","Mốc","Trạng thái","Lượt"],h.rows.map(r=>[rewardNames[r.kind],r.threshold,r.reversed?"Đã thu hồi":"Đã nhận",sourceDetails(r.session_id)]));
      else if(key==="actions")listing=table(["Thời điểm","Admin","Thao tác","Lý do"],h.rows.map(r=>[date(r.created_at),r.actor,r.action==="restore"?"Khôi phục":"Thu hồi",r.reason]));
      else listing=economyLedger(h.rows);
      const before=node("button","Trước"),after=node("button","Sau");
      before.disabled=p===1;after.disabled=!h.hasMore;
      before.onclick=()=>{p--;read();};after.onclick=()=>{p++;read();};
      details.replaceChildren(details.firstChild,section,listing,before,after);
    } catch(error){details.append(node("p",error.message));}
  }
  details.ontoggle=()=>{if(details.open && details.children.length===1)read();};
  return details;
}
function renderEconomy(key,data) {
  if(key==="players")return [table(["Mã","Người chơi / sổ giao dịch","Số dư","XP","Cấp độ","Đã nhận","Hoạt động gần nhất","Trạng thái"],data.rows.map(r=>
    [r.publicCode,ownerLedger(r),n(r.balance),n(r.total_xp),"LV "+r.level+" · "+r.titleName,n(r.earned),date(r.lastActivity),r.banned?"Đã khóa":"Bình thường"]))];
  if(key==="transactions")return [economyLedger(data.rows)];
  if(key==="audit")return [table(["Thời điểm","Quản trị","Lý do","Thao tác","Số dư trước → sau","XP trước → sau","Nguồn"],data.rows.map(r=>
    [date(r.created_at),r.actor,r.reason,r.action==="restore"?"Khôi phục":"Thu hồi",r.before_coins+" → "+(r.before_coins+r.coin_delta),r.before_xp+" → "+(r.before_xp+r.xp_delta),r.session_id]))];
  if(key==="rules")return [node("p","Mỗi điểm: "+data.coins_per_score+" xu · XP lượt có điểm: "+data.base_xp+" + "+data.xp_per_score+" × điểm · Kỷ lục: "+data.best_bonus+" xu · Giới hạn xu cơ bản/ngày: "+(data.daily_base_coin_cap??"Tắt")),
    table(["Loại","Mốc","Xu"],data.milestones.map(r=>[r.kind==="level"?"Cấp độ":"Điểm",r.threshold,r.coins]))];
  const t=data.totals;
  return [metrics([["Xu lưu hành",n(t.supply)],["Xu phát hành",n(t.issued)],["Thu hồi ròng",n(t.netRevoked)],["Tổng XP",n(t.xp)],
    ["Cấp cao nhất",n(t.maxLevel)],["Cấp trung bình",n(t.avgLevel)],["Người có tài sản",n(t.owners)],
    ["Xu phát hành hôm nay",n(data.today.issued)],["Xu thu hồi hôm nay",n(data.today.revoked)],["Giao dịch hôm nay",n(data.today.transactions)],
    ["Thao tác thu hồi",n(data.operations.revoke||0)],["Thao tác khôi phục",n(data.operations.restore||0)]]),
    ...[["Xu phát hành","issued"],["XP phát hành","xp"],["Xu thu hồi","revoked"]].map(([name,k])=>bars(name,data.daily.map(r=>[r.day,r[k]]))),
    bars("Phân bố cấp độ",data.levels.map(r=>["LV "+r.level,r.players])),bars("Phân bố số dư",data.balances.map(r=>[r.band,r.players])),
    table(["Nguồn","Giao dịch","Xu"],data.sources.map(r=>[rewardNames[r.kind],r.count,r.coins])),
    node("h2","Cần rà soát"),table(["Người chơi","Dấu hiệu","Giá trị"],data.review.map(r=>[r.player_id,r.signal,n(r.count)]))];
}
