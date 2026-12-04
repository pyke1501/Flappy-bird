const el = id => document.getElementById(id);
const pages = {overview:"Tổng quan",players:"Người chơi",scores:"Bảng xếp hạng","rejected-sessions":"Anti-cheat","audit-logs":"Nhật ký quản trị",accounts:"Tài khoản"};
const actionNames = {ban:"Khóa",unban:"Mở khóa",rename:"Đổi biệt danh",hide:"Ẩn điểm",restore:"Khôi phục điểm"};
const statuses = {verified:"Đã xác minh",hidden:"Đã ẩn"};
const format = new Intl.NumberFormat("vi-VN",{maximumFractionDigits:2});
let section = "overview", page = 1, seq = 0, mutation;
function node(tag,text) {
  const e = document.createElement(tag);
  if (text!==undefined) e.textContent = text;
  return e;
}
const date = value => value ? new Date(value).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}) : "—";
const n = value => value===null || value===undefined ? "—" : format.format(value);
async function api(path, body) {
  const response = await fetch("/api/admin/"+path,{method:body ? "POST" : "GET",credentials:"same-origin",
    cache:"no-store",signal:AbortSignal.timeout(12000),headers:body ? {"Content-Type":"application/json"} : {},
    body:body ? JSON.stringify(body) : undefined});
  if (!response.headers.get("Content-Type")?.includes("application/json")) throw Error("Phiên quản trị đã hết hạn. Tải lại trang để xác thực.");
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function metrics(rows) {
  const list = node("dl");
  list.className = "grid";
  for (const [label,value] of rows) {
    const card = node("div");
    card.className = "metric";
    card.append(node("dt",label),node("dd",value));
    list.append(card);
  }
  return list;
}
api("auth/session").then(session=>{
  if (session.mode!=="password") return;
  el("sessions").hidden=false;
  async function logout(all) {
    if (all && !confirm("Đăng xuất Admin trên mọi thiết bị?")) return;
    try {
      await api(all ? "auth/logout-all" : "auth/logout",{});
      location.replace("/admin/");
    } catch(error) { el("status").textContent=error.message; }
  }
  el("logout").onclick=()=>logout(false);
  el("logoutAll").onclick=()=>logout(true);
}).catch(error=>{el("status").textContent=error.message;});
function table(headers,rows) {
  if (!rows.length) return node("p","Chưa có dữ liệu.");
  const frame = node("div");
  frame.className = "table-frame";
  frame.tabIndex = 0;
  const t = node("table");
  const head = t.createTHead().insertRow();
  for (const h of headers) head.append(node("th",h));
  const body = t.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const item of row) {
      const cell = tr.insertCell();
      if (item instanceof Node) cell.append(item);
      else cell.textContent = item ?? "—";
    }
  }
  frame.append(t);
  return frame;
}
function bars(title, data) {
  const section = node("section");
  section.append(node("h2",title));
  const max = Math.max(1,...data.map(entry=>entry[1]));
  for (const [label,value] of data) {
    const meter = node("meter");
    meter.max = max;
    meter.value = value;
    meter.setAttribute("aria-label",label+" · "+n(value));
    const row = node("div");
    row.append(node("span",label+" "),meter,node("span"," "+n(value)));
    section.append(row);
  }
  return section;
}
function overview(result) {
  const m = result.metrics;
  const labels = {identities:"Danh tính",activeToday:"Có lượt hợp lệ hôm nay",activeWeek:"Có lượt hợp lệ trong 7 ngày",
    runs:"Lượt đã xác minh đang hiển thị",total:"Tổng cặp cột",best:"Điểm cao nhất",average:"Điểm trung bình",
    rejected:"Phiên có lý do từ chối",banned:"Danh tính bị khóa",hidden:"Kết quả đang ẩn",runs24h:"Lượt hợp lệ trong 24 giờ"};
  const distribution = new Map(result.distribution.map(item=>[item.bucket,item.runs]));
  const history = node("details");
  history.open = true;
  history.append(node("summary","Hoạt động theo ngày"),bars("Người chơi",result.series.map(d=>[d.day,d.players])),
    bars("Lượt đã xác minh",result.series.map(d=>[d.day,d.runs])),
    bars("Phiên bị từ chối",result.series.map(d=>[d.day,d.rejected])));
  return [metrics(Object.entries(labels).map(([k,label])=>[label,n(m[k])])),
    node("p","Cập nhật "+date(result.updatedAt)+" · Giờ Việt Nam"),history,
    bars("Phân bố điểm trong kỳ",["0–9","10–24","25–49","50–99","100+"].map((label,index)=>[label,distribution.get(index) ?? 0]))];
}
function actionButtons(resource,row,actions) {
  const group = node("div");
  for (const action of actions) {
    const button = node("button",actionNames[action]);
    button.onclick = () => {
      mutation = {path:resource+"/"+encodeURIComponent(row.id)+"/"+action,requestId:crypto.randomUUID(),action};
      el("actionTitle").textContent = actionNames[action];
      el("target").textContent = row.name+" · "+(row.publicCode ?? row.id);
      el("actionStatus").textContent = "";
      el("actionForm").reset();
      el("nameField").hidden = action!=="rename";
      el("newName").required = action==="rename";
      if (action==="rename") el("newName").value = row.name;
      el("actionDialog").showModal();
    };
    group.append(button);
  }
  return group;
}
function playerDetail(row) {
  const details = node("details");
  const summary = node("summary",row.name);
  details.append(summary);
  details.ontoggle = async () => {
    if (!details.open || details.childElementCount>1) return;
    const info = node("p","Đang tải…");
    details.append(info);
    try {
      const {player,stats,economy} = await api("players/"+encodeURIComponent(row.id));
      info.textContent = player.publicCode+" · "+n(stats.runs)+" lượt · "+n(stats.average)+" điểm/lượt · "+n(Math.round(stats.durationMs/1000))+" giây chơi";
      info.textContent+=" · LV "+economy.level+" · "+economy.titleName+" · "+n(economy.balance)+" xu";
    } catch (error) {
      info.textContent = error.message;
      details.onclose = () => info.remove();
    }
  };
  return details;
}
function listing(rows) {
  if (section==="players") return table(["Mã","Biệt danh","Tham gia","Hoạt động","Cao nhất","Lượt","Cặp cột","Trạng thái","Thao tác"],
    rows.map(r=>[r.publicCode,playerDetail(r),date(r.createdAt),date(r.lastActivity),n(r.best),n(r.runs),n(r.total),
      r.banned ? "Đã khóa" : "Bình thường",actionButtons("players",r,["rename",r.banned ? "unban" : "ban"])]));
  if (section==="scores") return table(["Người chơi","Điểm","Thời lượng","Hoàn thành","Phiên","Trạng thái","Thao tác"],
    rows.map(r=>[r.name,n(r.score),n(r.durationMs/1000)+" giây",date(r.completedAt),r.id,statuses[r.status],
      actionButtons("scores",r,[r.status==="hidden" ? "restore" : "hide"])]));
  if (section==="rejected-sessions") return table(["Phiên","Người chơi","Lý do đã ghi","Hoàn thành"],
    rows.map(r=>[r.id,r.playerId,r.reason,date(r.completedAt)]));
  return table(["Thời điểm","Quản trị viên","Hành động","Đối tượng","Lý do","Thay đổi"],
    rows.map(r=>[date(r.createdAt),r.actor,actionNames[r.action],r.targetId,r.reason,r.beforeValue+" → "+r.afterValue]));
}
function select(label,name,choices) {
  const container = node("label",label+" ");
  const field = node("select");
  field.name = name;
  for (const [value,text] of choices) {
    const option = node("option",text);
    option.value = value;
    field.append(option);
  }
  field.onchange = () => {page=1;load();};
  container.append(field);
  return container;
}
function filters() {
  const form = node("form");
  form.id = "filters";
  form.onsubmit = event => {event.preventDefault();page=1;load();};
  if(section.startsWith("economy/")) {
    const menu=node("nav");
    for(const [key,name] of Object.entries(economyPages)){
      const b=node("button",name);b.type="button";b.onclick=()=>show("economy/"+key);menu.append(b);
    }
    form.append(menu);
  }
  if(section.startsWith("shop/")) {
    const menu=node("nav");
    for(const [key,name] of [["overview","Danh mục & đối soát"],["purchases","Giao dịch mua"],["inventory","Kho đồ"]]) {
      const button=node("button",name);button.type="button";button.onclick=()=>show("shop/"+key);menu.append(button);
    }
    form.append(menu);
    if(section!=="shop/overview") {
      const label=node("label","Mã hồ sơ ");
      const input=node("input");input.name="code";input.maxLength=27;
      label.append(input);form.append(label,node("button","Tìm kiếm"));
    }
  }
  if (section.endsWith("overview") && section!=="shop/overview") form.append(select("Kỳ biểu đồ","days",[["7","7 ngày"],["30","30 ngày"]]));
  if (section==="scores") form.append(select("Trạng thái","status",[["verified","Đã xác minh"],["hidden","Đã ẩn"]]));
  if (section==="accounts") {
    const label=node("label","Tên đăng nhập hoặc biệt danh ");
    const input=node("input");input.name="q";input.maxLength=48;
    label.append(input);form.append(label,node("button","Tìm kiếm"));
  }
  if (section==="players" || section==="economy/players") {
    const label = node("label","Mã hoặc biệt danh ");
    const input = node("input");
    input.name = "q";
    input.maxLength = 32;
    label.append(input);
    form.append(label,node("button","Tìm kiếm"),
      select("Trạng thái","filter",[["all","Tất cả"],...(section==="players"?[["active","Hoạt động trong 7 ngày"]]:[]),["banned","Đã khóa"]]),
      select("Sắp xếp","sort",section==="players" ? [["activity","Hoạt động gần nhất"],["best","Điểm cao nhất"]] : [["balance","Số dư"],["xp","XP / Cấp độ"]]));
  }
  el("filters").replaceWith(form);
}
function renderShop(result) {
  if(section==="shop/overview") return [
    node("h2","Cửa hàng · "+result.catalog.version),
    node("p",n(result.summary.purchases)+" giao dịch · "+n(result.summary.spent)+" xu đã tiêu · "+n(result.issue.mismatches)+" sai lệch"),
    node("h3","Vật phẩm phổ biến"),table(["Vật phẩm","Lượt mua"],result.popular.map(row=>[row.name,n(row.sales)])),
    node("h3","Bộ sưu tập"),table(["Bộ","Giá","Trạng thái"],result.catalog.collections.map(row=>[row.name,n(row.price),row.active?"Đang bán":"Ngừng bán"])),
    node("h3","Danh mục"),table(["Vật phẩm","Nhóm","Giá","Độ hiếm","Trạng thái"],
      result.catalog.items.map(row=>[row.name,row.slot,n(row.price),row.rarity,row.active?"Đang bán":"Ngừng bán"])),
  ];
  if(section==="shop/inventory") return [table(["Hồ sơ","Vật phẩm","Nhóm","Mã mua","Thời điểm"],
    result.rows.map(row=>[row.public_code,row.name,row.slot,row.purchase_id,date(row.created_at)]))];
  return [table(["Hồ sơ","Mã mua","Người chơi đã mua","Giá","Ledger","Catalog","Thời điểm"],
    result.rows.map(row=>[row.public_code,row.id,row.target,n(row.price),n(row.ledger),row.catalog_version,date(row.created_at)]))];
}
async function load(message = "") {
  const request = ++seq;
  el("status").textContent = "Đang tải "+(pages[section] || "kinh tế").toLowerCase()+"…";
  el("pagination").hidden = true;
  el("content").replaceChildren();
  const params = new URLSearchParams(new FormData(el("filters")));
  params.set("page",page);
  try {
    const result = await api(section+"?"+params);
    if (request!==seq) return;
    el("content").replaceChildren(...(section==="accounts" ? renderAccounts(result) : section.startsWith("shop/") ? renderShop(result) :
      section.startsWith("economy/") ? renderEconomy(section.slice(8),result) : section==="overview" ? overview(result) : [listing(result.rows)]));
    el("pagination").hidden = !Array.isArray(result.rows);
    el("pageLabel").textContent = "Trang "+page;
    el("prev").disabled = page<=1;
    el("next").disabled = !result.hasMore;
    el("status").textContent = message;
  } catch (error) { if (request===seq) el("status").textContent = error.message; }
}
function renderAccounts(result) {
  const labels={revoke:"Thu hồi phiên",lock:"Khóa",unlock:"Mở khóa",reset:"Tạo mã đặt lại",register:"Đăng ký",
    change_password:"Đổi mật khẩu",recover:"Khôi phục"};
  const actions=row=>{
    const group=node("div");
    if(!row.username) return group;
    for(const action of ["revoke",row.locked ? "unlock" : "lock","reset"]) {
      const button=node("button",labels[action]);
      button.onclick=()=>{
        mutation={path:"accounts",action,accountId:row.id};
        el("actionTitle").textContent=labels[action]+" · "+row.username;
        el("actionForm").reset();
        el("nameField").hidden=true;
        el("newName").required=false;
        el("actionStatus").textContent="";
        el("actionDialog").showModal();
      };
      group.append(button);
    }
    const audit=node("button","Nhật ký");
    audit.onclick=async()=>{
      const request=seq;
      try {
        const {rows}=await api("accounts?id="+encodeURIComponent(row.id));
        if(request!==seq) return;
        document.getElementById("accountAudit")?.remove();
        const region=node("section");
        region.id="accountAudit";
        region.append(node("h3","Nhật ký · "+row.username),
          table(["Thời điểm","Hành động","Người thực hiện","Lý do"],
            rows.map(entry=>[date(entry.created_at),labels[entry.action],entry.actor,entry.reason])));
        el("content").append(region);
      } catch(error) {if(request===seq)el("status").textContent=error.message;}
    };
    group.append(audit);
    return group;
  };
  const registered=result.summary.registered ?? 0;
  return [metrics([["Đã đăng ký",n(registered)],["Hồ sơ khách",n(result.summary.players-registered)]]),
    table(["Tên đăng nhập","Biệt danh","Trạng thái","Đăng ký","Đăng nhập gần nhất","Phiên","Lần xác thực sai","Thao tác"],
      result.rows.map(row=>[row.username ?? "Khách",row.name,row.locked?"Đã khóa":"Hoạt động",
        date(row.registeredAt),date(row.lastLoginAt),n(row.sessions),n(row.failures),actions(row)]))];
}
function show(pageName) {
  section = pageName;
  page = 1;
  for (const button of el("sections").querySelectorAll("button"))
    button.setAttribute("aria-pressed",String(button.dataset.page===section));
  filters();
  load();
}
el("sections").onclick = event => { if (event.target.dataset.page) show(event.target.dataset.page); };
el("prev").onclick = () => {--page;load();};
el("next").onclick = () => {++page;load();};
el("cancel").onclick = () => el("actionDialog").close();
el("actionDialog").oncancel = event => { if (el("submit").disabled) event.preventDefault(); };
el("actionForm").onsubmit = async event => {
  event.preventDefault();
  if (el("submit").disabled) return;
  const {path,requestId,action,accountId} = mutation;
  const payload = accountId ? {id:accountId,action,reason:el("reason").value} : {requestId,reason:el("reason").value};
  if (action==="rename") payload.name = el("newName").value;
  for (const id of ["submit","cancel","reason","newName"]) el(id).disabled = true;
  el("actionStatus").textContent = "Đang lưu…";
  try {
    const result = await api(path,payload);
    if(result.code && accountId) {
      el("reason").value="";
      el("actionStatus").replaceChildren(node("p","Mã dùng một lần trong 15 phút. Chỉ chuyển sau khi xác minh chủ tài khoản."),
        node("code",result.code));
      el("submit").hidden=true;
      return;
    }
    el("actionDialog").close();
    load(accountId || result.changed ? "Đã lưu thao tác." : "Đối tượng đã có trạng thái yêu cầu.");
  } catch (error) { el("actionStatus").textContent = error.message; }
  finally { for (const id of ["submit","cancel","reason","newName"]) el(id).disabled = false; }
};
el("actionDialog").addEventListener("close",()=>{
  el("submit").hidden=false;
  el("actionStatus").replaceChildren();
  el("actionForm").reset();
});
show("overview");
