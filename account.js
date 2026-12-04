const Account = (() => {
  const el=id=>document.getElementById(id);
  const dialog=el("accountDialog"), form=el("accountForm");
  const cacheKey="flappy_account_current";
  const localOnly=location.protocol==="file:";
  const modes={login:"Đăng nhập",register:"Đăng ký",recover:"Đặt lại mật khẩu","change-password":"Đổi mật khẩu"};
  let cached=null, mode="login", busy=false, confirmSwitch=false, opener;
  try {
    const value=JSON.parse(localStorage.getItem(cacheKey));
    if(value?.username && /^FB-[A-F0-9]{24}$/.test(value.ownerCode)) cached=value;
  } catch {}

  function remember(data) {
    cached=data?.username ? {username:data.username,ownerCode:data.ownerCode,name:data.name} : null;
    try {
      if(cached) localStorage.setItem(cacheKey,JSON.stringify(cached));
      else localStorage.removeItem(cacheKey);
    } catch {}
  }
  function key(base) {return cached ? base+":"+cached.ownerCode : base;}
  function loggedOut() {
    if(!cached) return;
    remember(null);
    location.reload();
  }
  function paint(data=cached,wallet) {
    el("welcomeAccounts").hidden=localOnly || Boolean(data?.username);
    el("welcomeIdentity").hidden=!data?.username;
    const guest=!data?.username && !localOnly;
    el("welcomePlay").querySelector("span").textContent=guest ? "CHƠI KHÁCH" : "CHƠI NGAY";
    el("welcomePlay").setAttribute("aria-label",guest ? "Chơi với tư cách khách" : "Chơi ngay");
    el("welcomeAccountText").textContent=data?.username
      ? data.name+(wallet ? " · LV "+wallet.level+" · "+wallet.balance.toLocaleString("vi-VN")+" xu" : " · Dữ liệu đã lưu") : "";
    if(data?.username) el("welcomeAvatar").replaceChildren(Foundation.avatar());
  }
  async function refresh() {
    if(localOnly || busy) return;
    try {
      const data=await Online.api("auth/me");
      if(busy) return;
      if(!data.username && cached) {
        Foundation.activate(null);
        return loggedOut();
      }
      if(data.username && cached?.ownerCode!==data.ownerCode) {
        remember(data);
        Foundation.activate(data.ownerCode);
        location.reload();
        return;
      }
      remember(data);
      const profile=data.username ? await Online.api("profile/me","GET",undefined,data.ownerCode) : null;
      if(!busy && (!data.username || cached?.ownerCode===data.ownerCode)) {
        if(profile?.stats.best) Foundation.acceptOnlineBest(profile.stats.best);
        paint(data,profile?.economy);
      }
    } catch {if(!busy) paint();}
  }
  function configure(next) {
    mode=next;
    confirmSwitch=false;
    form.reset();
    el("accountTitle").textContent=modes[mode];
    el("accountSubmit").textContent=modes[mode];
    el("accountStatus").textContent="";
    el("accountSwitchNote").hidden=true;
    const credentials=mode==="login" || mode==="register";
    el("accountUsernameField").hidden=!credentials;
    el("accountUsername").required=credentials;
    el("accountCodeField").hidden=mode!=="recover";
    el("accountCode").required=mode==="recover";
    el("accountCurrentField").hidden=mode!=="change-password";
    el("accountCurrent").required=mode==="change-password";
    el("accountForgot").hidden=mode!=="login";
    el("accountPassword").autocomplete=mode==="login" ? "current-password" : "new-password";
    el("accountPasswordLabel").textContent=mode==="login" ? "Mật khẩu" : "Mật khẩu mới · ít nhất 8 ký tự";
    el("accountPassword").minLength=mode==="login" ? 0 : 8;
    reveal();
    (credentials ? el("accountUsername") : mode==="recover" ? el("accountCode") : el("accountCurrent")).focus();
  }
  function reveal() {
    for(const id of ["accountPassword","accountCurrent"]) el(id).type=el("accountShowPassword").checked ? "text" : "password";
  }
  function open(next) {
    if(localOnly || busy) return;
    if(!dialog.open) {
      opener=document.activeElement;
      fitDialog();
      dialog.showModal();
    }
    configure(next);
  }
  function fitDialog() {
    const frame=el("gameCanvas").getBoundingClientRect();
    dialog.style.maxWidth=Math.max(0,frame.width-10)+"px";
    dialog.style.maxHeight=Math.max(0,frame.height-10)+"px";
  }
  function security(data) {
    if(!data) return;
    el("profileAccountStatus").textContent=data.username
      ? data.username+" · "+data.name+" · Tạo ngày "+new Date(data.registeredAt).toLocaleDateString("vi-VN")+" · Đang hoạt động"
      : "Hồ sơ khách";
    for(const [id,show] of [
      ["profileAccountRegister",!data.username],["profileAccountLogin",!data.username],
      ["profilePassword",Boolean(data.username)],["profileLogoutAll",Boolean(data.username)]
    ]) el(id).hidden=!show;
    el("restoreForm").hidden=Boolean(data.username);
  }
  async function submit(event) {
    event.preventDefault();
    if(busy) return;
    const password=el("accountPassword").value;
    const body={password,confirm:confirmSwitch};
    if(mode==="login" || mode==="register") body.username=el("accountUsername").value;
    if(mode==="recover") body.code=el("accountCode").value.trim();
    if(mode==="change-password") body.currentPassword=el("accountCurrent").value;
    el("accountPassword").value="";
    el("accountCurrent").value="";
    el("accountCode").value="";
    busy=true;
    el("accountSubmit").disabled=true;
    el("accountStatus").textContent="Đang xác thực…";
    try {
      await Foundation.switchAccount(async ()=>{
        await Online.waitForIdentity();
        const data=await Online.api("auth/"+mode,"POST",body);
        remember(data);
        Foundation.activate(data.ownerCode);
        Online.changeIdentity(null);
      });
      location.reload();
    } catch(error) {
      if(error.status===409 && (mode==="login" || mode==="recover")) {
        confirmSwitch=true;
        el("accountSwitchNote").hidden=false;
        el("accountSubmit").textContent="Xác nhận chuyển hồ sơ";
      }
      el("accountStatus").textContent=error.message;
      el("accountPassword").focus();
    } finally {
      busy=false;
      el("accountSubmit").disabled=false;
    }
  }
  el("accountShowPassword").onchange=reveal;
  el("accountForgot").onclick=()=>configure("recover");
  el("accountClose").onclick=()=>{if(!busy) dialog.close();};
  dialog.addEventListener("cancel",event=>{if(busy)event.preventDefault();});
  dialog.addEventListener("close",()=>{form.reset();reveal();opener?.focus({preventScroll:true});});
  form.onsubmit=submit;
  for(const [id,next] of [["welcomeLogin","login"],["welcomeRegister","register"],
    ["profileAccountRegister","register"],["profileAccountLogin","login"],["profilePassword","change-password"]]) {
    el(id).onclick=()=>open(next);
  }
  el("profileLogoutAll").onclick=async event=>{
    const button=event.currentTarget;
    if(!window.confirm("Đăng xuất tài khoản trên tất cả thiết bị?")) return;
    button.disabled=true;
    try {
      await Foundation.switchAccount(()=>Online.api("auth/logout-all","POST",{},cached?.ownerCode));
      Foundation.activate(null);
      loggedOut();
    } catch(error) {el("profileStatus").textContent=error.message;}
    finally {button.disabled=false;}
  };
  function init() {
    paint();
    void refresh();
    const reconnect=()=>{
      if(document.hidden || localOnly || busy || !cached) return;
      void refresh();
      void Foundation.refresh();
      void Shop.refresh();
    };
    document.addEventListener("visibilitychange",reconnect);
    window.addEventListener("online",reconnect);
    window.addEventListener("storage",event=>{if(event.key===cacheKey)void refresh();});
    window.addEventListener("resize",()=>{if(dialog.open)fitDialog();});
  }
  return {init,key,isOpen:()=>dialog.open,security,loggedOut};
})();
