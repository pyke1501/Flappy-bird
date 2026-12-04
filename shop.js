const Shop = (() => {
  const el=id=>document.getElementById(id);
  const dialog=el("missionsDialog"),root=el("worldShop"),grid=el("shopGrid"),detail=el("shopDetail");
  const preview=el("shopPreview").getContext("2d");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const format=value=>Number(value).toLocaleString("vi-VN");
  const categories={bird:"Chim",pipe:"Cột",background:"Bầu trời",trail:"Hiệu ứng"};
  let owner,catalog,account,equipped={},fresh=false,view="featured",target,quote,pending,busy=false,serial=0,frame=0;
  let previousFocus,historyPage=0;
  const visible=()=>dialog.open && !root.hidden;
  const online=()=>Boolean(owner && navigator.onLine && location.protocol!=="file:");
  const status=text=>{el("shopStatus").textContent=text;};
  const owned=id=>account?.owned?.includes(id) ?? false;
  const storage=(key,value)=>{
    try {
      if(value!==undefined) localStorage.setItem(key,JSON.stringify(value));
      else return JSON.parse(localStorage.getItem(key));
    } catch {}
    return null;
  };
  catalog=storage("flappy_shop_catalog");
  for(const rarity of ["Common","Uncommon","Rare","Epic","Legendary","Mythic"])
    el("shopRarity").add(new Option(rarity,rarity));

  function applyEquipment() {
    equipped=account?.owner===owner ? Object.fromEntries(Object.entries(account?.equipment || {})
      .filter(([slot,id])=>Object.hasOwn(categories,slot) && typeof id==="string" && owned(id) && CosmeticArt.has(id))) : {};
  }
  function accept(data) {
    if(data?.owner!==owner || !data.owned || !data.equipment) return;
    if(fresh && account && (data.revision<account.revision || data.economy?.revision<account.economy?.revision)) return;
    account=data;
    applyEquipment();
    fresh=true;
    storage("flappy_shop_"+owner,data);
    Economy.accept(owner,data.economy);
    if(visible()) render();
  }
  function scope(code) {
    if(code===owner) return;
    owner=code;
    account=code ? storage("flappy_shop_"+code) : null;
    applyEquipment();
    fresh=false;pending=null;serial++;busy=false;
    closeDetail(false);
    if(code) void sync();
    if(visible()) render();
  }
  async function sync(loadCatalog=false) {
    if(!online()) return;
    const code=owner;
    try {
      const [data,listing]=await Promise.all([
        Online.api("shop/me","GET",undefined,code),
        loadCatalog ? Online.api("shop/catalog","GET",undefined,code) : null,
      ]);
      if(code!==owner) return;
      if(listing?.version) {catalog=listing;storage("flappy_shop_catalog",listing);}
      accept(data);
      if(visible()) status("Mua bằng xu kiếm được khi chơi.");
    } catch {
      if(code===owner && visible()) status("Cửa hàng chưa kết nối. Dữ liệu đã lưu vẫn có thể xem.");
    }
  }
  function active() {
    return equipped;
  }
  function setOpen(value) {
    root.hidden=!value;
    el("legacySkins").hidden=value;
    el("showLegacySkins").setAttribute("aria-pressed",String(!value));
    el("showWorldShop").setAttribute("aria-pressed",String(value));
    if(!value) {closeDetail(false);return;}
    status(online()?"Đang đồng bộ cửa hàng…":"Ngoại tuyến · Có thể dùng trang bị đã lưu.");
    render();
    void sync(true);
  }
  function make(tag,text,className) {
    const node=document.createElement(tag);
    if(text!==undefined) node.textContent=text;
    if(className) node.className=className;
    return node;
  }
  function saleItem(row) {
    return {kind:"item",target:row.id,name:row.name,price:row.price,row,active:Boolean(row.active)};
  }
  function saleCollection(row) {
    const items=catalog.items.filter(item=>item.collection_id===row.id);
    return {kind:"collection",target:row.id,name:row.name,price:row.price,row,items,
      active:Boolean(row.active) && items.length===4 && items.every(item=>item.active)};
  }
  function has(item) {
    return item.kind==="item" ? owned(item.target) : item.items.length>0 && item.items.every(row=>owned(row.id));
  }
  function selection(item) {
    if(item.kind==="collection") return Object.fromEntries(item.items.map(row=>[row.slot,row.id]));
    return {...active(),[item.row.slot]:item.target};
  }
  function card(item) {
    const button=make("button",undefined,"shop-card");
    button.type="button";
    button.dataset.item=item.target;
    const image=make("canvas");
    image.width=192;image.height=112;image.setAttribute("aria-hidden","true");
    const ctx=image.getContext("2d");
    const bundle=item.kind==="collection";
    if(bundle) CosmeticArt.cover(ctx,selection(item));
    else CosmeticArt.thumb(ctx,item.row);
    const ranks=["Common","Uncommon","Rare","Epic","Legendary","Mythic"];
    const rarity=bundle?ranks[Math.max(0,...item.items.map(row=>ranks.indexOf(row.rarity)))]:item.row.rarity;
    const progress=bundle?" · "+item.items.filter(row=>owned(row.id)).length+"/"+item.items.length:"";
    button.append(image,make("strong",item.name),make("span",rarity+progress,"shop-rarity"));
    const equipped=bundle?item.items.length===4 && item.items.every(row=>active()[row.slot]===row.id)
      :active()[item.row.slot]===item.target;
    button.append(make("span",equipped?"Đang trang bị":has(item)?"Đã sở hữu":!item.active?"Ngừng bán":
      format(item.price)+" xu"+(bundle?" · cả bộ":""),"shop-price"));
    if(equipped) button.classList.add("shop-equipped");
    button.onclick=()=>{previousFocus=button;void inspect(item);};
    return button;
  }
  function render() {
    el("shopBalance").textContent=account?.economy ? format(account.economy.balance)+" xu" : "— xu";
    el("shopInventoryTools").hidden=view!=="owned";
    el("shopFilters").hidden=view==="collections" || view==="featured";
    if(!catalog?.items) {grid.replaceChildren(make("p","Danh mục chưa được tải."));return;}
    let items;
    if(view==="collections") items=catalog.collections.map(saleCollection);
    else if(view==="featured") items=catalog.collections.map(saleCollection)
      .concat(catalog.items.filter(row=>row.rarity==="Common").map(saleItem));
    else items=catalog.items.filter(row=>view==="owned"?owned(row.id):row.slot===view).map(saleItem);
    if(view!=="collections" && view!=="featured") {
      const rarity=el("shopRarity").value,filter=el("shopOwned").value,budget=el("shopBudget").value;
      items=items.filter(item=>(!rarity || item.row.rarity===rarity) &&
        (!filter || (filter==="yes")===has(item)) &&
        (!budget || item.price<=(budget==="wallet"?(account?.economy?.balance ?? 0):Number(budget))));
    }
    const sort=el("shopSort").value;
    if(sort!=="new") items.sort((a,b)=>sort==="low"?a.price-b.price:b.price-a.price);
    else if(view!=="featured" && view!=="collections") {
      const order=new Map(catalog.collections.map(row=>[row.id,row.sort_order]));
      items.sort((a,b)=>order.get(b.row.collection_id)-order.get(a.row.collection_id));
    }
    grid.replaceChildren(...(items.length?items.map(card):[make("p","Không có vật phẩm phù hợp.")]));
  }
  function animate(time) {
    frame=0;
    if(!target || detail.hidden || !visible() || document.hidden) return;
    CosmeticArt.preview(preview,selection(target),reduced.matches?0:time);
    if(!reduced.matches) frame=requestAnimationFrame(animate);
  }
  async function inspect(item) {
    target=item;quote=null;detail.hidden=false;
    el("shopDetailTitle").textContent=item.name;
    el("shopDetailText").textContent=item.kind==="item" ?
      categories[item.row.slot]+" · "+item.row.rarity : item.items.map(row=>row.name+(owned(row.id)?" ✓":"")).join(" · ");
    el("shopBuy").hidden=true;
    el("shopEquip").hidden=!has(item);
    el("shopEquip").disabled=!online();
    el("shopEquip").textContent=item.kind==="collection"?"Trang bị cả bộ":"Trang bị";
    detail.focus({preventScroll:true});detail.scrollIntoView({block:"nearest"});
    cancelAnimationFrame(frame);animate(performance.now());
    if(has(item) || !item.active || !online()) return;
    const code=owner,request=++serial;
    try {
      const data=await Online.api("shop/quote","POST",{target:item.target,kind:item.kind},code);
      if(request!==serial || code!==owner || target!==item) return;
      quote=data;
      const missing=data.items.map(id=>catalog.items.find(row=>row.id===id)?.name || id);
      el("shopDetailText").textContent=(item.kind==="collection"?missing.join(" · ")+" · ":"")+format(data.price)+" xu"+
        (data.afterBalance<0?" · Thiếu "+format(-data.afterBalance)+" xu":" · Sau mua còn "+format(data.afterBalance)+" xu");
      el("shopBuy").hidden=false;
      el("shopBuy").disabled=busy || data.afterBalance<0;
      el("shopBuy").textContent="Xác nhận mua · "+format(data.price)+" xu";
    } catch(error) {if(request===serial) status(error.message);}
  }
  function closeDetail(restore=true) {
    serial++;target=quote=null;detail.hidden=true;
    cancelAnimationFrame(frame);frame=0;
    if(restore && previousFocus?.isConnected) previousFocus.focus();
    else if(restore && visible()) el("shopTabs").querySelector('[aria-pressed="true"]')?.focus();
  }
  async function buy() {
    if(!quote || !online() || busy) return;
    const item=target,code=owner;
    const {kind,target:id,version,price,items}=quote;
    const payload={kind,target:id,version,price,items};
    const signature=JSON.stringify(payload);
    const stored=pending?.signature===signature ? pending : storage("flappy_shop_pending_"+code);
    pending=stored?.signature===signature ? stored : {signature,key:crypto.randomUUID()};
    storage("flappy_shop_pending_"+code,pending);
    const request={...payload,key:pending.key};
    busy=true;el("shopBuy").disabled=true;
    try {
      let receipt;
      try { receipt=await Online.api("shop/purchases","POST",request,code); }
      catch(error) {
        if(error.status && error.status<500) throw error;
        receipt=await Online.api("shop/purchases/"+request.key,"GET",undefined,code).catch(()=>null);
        if(!receipt) throw Error("Chưa xác nhận giao dịch. Bấm lại để thử cùng mã mua.");
      }
      if(owner!==code) return;
      pending=null;storage("flappy_shop_pending_"+code,null);
      accept(receipt.account);
      status("Đã mua "+item.name+" · "+format(receipt.price)+" xu.");
      if(visible() && target===item) await inspect(item);
    } catch(error) {
      if(owner!==code) return;
      if(error.status===409 && visible() && target===item) {
        pending=null;storage("flappy_shop_pending_"+code,null);
        await sync(true);
        const current=item.kind==="item"?catalog?.items.find(row=>row.id===id):catalog?.collections.find(row=>row.id===id);
        if(current) await inspect(item.kind==="item"?saleItem(current):saleCollection(current));
      }
      status(error.message);
    } finally {
      if(owner===code) {busy=false;el("shopBuy").disabled=!quote || quote.afterBalance<0;}
    }
  }
  async function equip(slots) {
    if(!online() || !account || busy) return;
    const code=owner;
    busy=true;
    try {
      const data=await Online.api("shop/equipment","PUT",{slots,revision:account.revision},code);
      if(code!==owner) return;
      accept(data);
      status(Object.keys(slots).length?"Đã đồng bộ trang bị.":"Đã chuyển về skin thành tích.");
    } catch(error) {if(code===owner) {await sync();status(error.message);}}
    finally {if(code===owner)busy=false;}
  }
  async function history(page) {
    if(!online()) {status("Cần kết nối để xem lịch sử mới nhất.");return;}
    const code=owner;
    try {
      const data=await Online.api("shop/purchases?page="+page,"GET",undefined,code);
      if(owner!==code || !visible() || view!=="owned") return;
      historyPage=page;
      el("shopHistory").hidden=false;el("shopHistoryButton").setAttribute("aria-expanded","true");
      const result=data.rows.map(row=>make("li",(catalog.items.find(i=>i.id===row.target)?.name ||
        catalog.collections.find(i=>i.id===row.target)?.name || row.target)+" · "+format(row.price)+" xu"));
      if(!result.length) result.push(make("li","Chưa có giao dịch ở trang này."));
      if(page===1) el("shopHistory").replaceChildren(...result);
      else el("shopHistory").append(...result);
      el("shopHistoryNext").hidden=data.rows.length<20;
    } catch(error) {status(error.message);}
  }
  el("shopTabs").onclick=event=>{
    const button=event.target.closest("[data-view]");
    if(!button) return;
    view=button.dataset.view;closeDetail(false);
    for(const tab of el("shopTabs").children) tab.setAttribute("aria-pressed",String(tab===button));
    render();
  };
  el("shopFilters").onchange=render;
  el("showWorldShop").onclick=()=>setOpen(true);
  el("showLegacySkins").onclick=()=>setOpen(false);
  el("shopCloseDetail").onclick=()=>closeDetail();
  el("shopBuy").onclick=()=>void buy();
  el("shopEquip").onclick=()=>{if(target && has(target))void equip({...active(),...selection(target)});};
  el("shopReset").onclick=()=>void equip({});
  el("shopHistoryButton").onclick=()=>void history(1);
  el("shopHistoryNext").onclick=()=>void history(historyPage+1);
  dialog.addEventListener("close",()=>setOpen(false));
  window.addEventListener("online",()=>void sync(visible()));
  CosmeticArt.ready.then(()=>{
    if(!visible()) return;
    render();
    if(target && !frame) animate(0);
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden && !frame && target)animate(performance.now());});
  return {scope,active,setOpen,refresh:()=>sync(visible()),clearSlot(slot) {
    const slots={...active()};
    if(slots[slot] && online()) {delete slots[slot];void equip(slots);}
  }};
})();
