const shopId = /^[a-z][a-z0-9-]{1,39}$/;
const shopKey = /^[a-f0-9-]{36}$/;
const shopSlots = ["bird","pipe","background","trail"];

const shopOfferSQL = `SELECT v.version,SUM(o.price) AS price,json_group_array(o.item_id ORDER BY o.item_id) AS item_ids
 FROM shop_offer_items o CROSS JOIN shop_catalog_versions v
 WHERE v.active=1 AND NOT EXISTS(SELECT 1 FROM player_inventory i WHERE i.player_id=? AND i.item_id=o.item_id)
 AND o.target=? AND o.kind=? GROUP BY v.version`;

async function shopCatalog(db) {
  const [version,items,collections] = await db.batch([
    db.prepare("SELECT version FROM shop_catalog_versions WHERE active=1"),
    db.prepare("SELECT * FROM cosmetic_items ORDER BY collection_id,slot"),
    db.prepare("SELECT * FROM cosmetic_collections ORDER BY sort_order"),
  ]);
  return {version:version.results[0]?.version,items:items.results,collections:collections.results};
}

async function shopAccount(db,player) {
  const [inventory,equipment,economy] = await Promise.all([
    db.prepare("SELECT item_id FROM player_inventory WHERE player_id=? ORDER BY item_id").bind(player.id).all(),
    db.prepare("SELECT revision,slots FROM player_equipment WHERE player_id=?").bind(player.id).first(),
    wallet(db,player.id),
  ]);
  return {owner:player.public_code,owned:inventory.results.map(row=>row.item_id),
    equipment:equipment ? JSON.parse(equipment.slots) : {}, revision:equipment?.revision ?? 0,economy};
}

function shopTarget(body) {
  check(typeof body.target==="string" && shopId.test(body.target) && ["item","collection"].includes(body.kind),400,"Vật phẩm không hợp lệ");
}

async function shopQuote(db,player,body) {
  shopTarget(body);
  check(Object.keys(body).every(key=>["target","kind"].includes(key)),400,"Yêu cầu báo giá không hợp lệ");
  const row=await db.prepare(`WITH offer AS (${shopOfferSQL}) SELECT offer.*,w.balance FROM offer
    JOIN player_wallets w ON w.player_id=?`).bind(player.id,body.target,body.kind,player.id).first();
  check(row,409,"Đã sở hữu hoặc vật phẩm hiện ngừng bán");
  return {target:body.target,kind:body.kind,version:row.version,items:JSON.parse(row.item_ids),
    price:row.price,balance:row.balance,afterBalance:row.balance-row.price};
}

function shopPurchaseByKey(db,id,key) {
  return db.prepare("SELECT * FROM shop_purchases WHERE player_id=? AND request_key=?").bind(id,key).first();
}

async function shopReceipt(db,player,row) {
  return {id:row.id,target:row.target,kind:row.kind,price:row.price,version:row.catalog_version,
    beforeBalance:row.before_balance,afterBalance:row.before_balance-row.price,items:JSON.parse(row.item_ids),
    createdAt:row.created_at,account:await shopAccount(db,player)};
}

async function shopPurchase(db,player,body,now) {
  shopTarget(body);
  check(Object.keys(body).every(key=>["target","kind","key","version","price","items"].includes(key)) &&
    typeof body.key==="string" && shopKey.test(body.key) && typeof body.version==="string" && body.version.length<=24 &&
    Number.isSafeInteger(body.price) && body.price>0 && Array.isArray(body.items) && body.items.length>=1 &&
    body.items.length<=4 && body.items.every(id=>typeof id==="string" && shopId.test(id)),400,"Xác nhận mua không hợp lệ");
  const items=JSON.stringify(body.items);
  const replay=async ()=>{
    const row=await shopPurchaseByKey(db,player.id,body.key);
    if(!row) return null;
    check(row.kind===body.kind && row.target===body.target && row.catalog_version===body.version &&
      row.price===body.price && row.item_ids===items,409,"Mã xác nhận đã được dùng với giao dịch khác");
    return shopReceipt(db,player,row);
  };
  const prior=await replay();
  if(prior) return prior;
  try {
    await db.prepare(`WITH offer AS (${shopOfferSQL})
      INSERT INTO shop_purchases(id,player_id,request_key,target,kind,catalog_version,price,before_balance,item_ids,created_at)
      SELECT ?,w.player_id,?,?,?,o.version,o.price,w.balance,o.item_ids,?
      FROM offer o JOIN player_wallets w ON w.player_id=? JOIN players p ON p.id=w.player_id
      WHERE p.is_banned=0 AND w.balance>=o.price AND o.version=? AND o.price=? AND o.item_ids=?
      ON CONFLICT(player_id,request_key) DO NOTHING`).bind(
      player.id,body.target,body.kind,crypto.randomUUID(),body.key,body.target,body.kind,now,
      player.id,body.version,body.price,items).run();
  } catch(error) {
    const settled=await replay();
    if(settled) return settled;
    throw error;
  }
  const confirmed=await replay();
  check(confirmed,409,"Giá, vật phẩm hoặc số dư đã thay đổi. Hãy xem lại báo giá.");
  return confirmed;
}

async function shopEquip(db,player,body) {
  const slots=body.slots;
  check(Object.keys(body).every(key=>["revision","slots"].includes(key)) &&
    Number.isSafeInteger(body.revision) && body.revision>=0 && slots && typeof slots==="object" && !Array.isArray(slots) &&
    Object.entries(slots).every(([slot,id])=>shopSlots.includes(slot) && typeof id==="string" && shopId.test(id)),
    400,"Trang bị không hợp lệ");
  const selection=JSON.stringify(slots);
  const result=await db.prepare(`INSERT INTO player_equipment(player_id,revision,slots)
    SELECT p.id,?+1,? FROM players p LEFT JOIN player_equipment e ON e.player_id=p.id
    WHERE p.id=? AND p.is_banned=0 AND COALESCE(e.revision,0)=?
    AND NOT EXISTS (SELECT 1 FROM json_each(?) selected WHERE NOT EXISTS(
      SELECT 1 FROM player_inventory owned JOIN cosmetic_items i ON i.id=owned.item_id
      WHERE owned.player_id=p.id AND i.slot=selected.key AND i.id=selected.value))
    ON CONFLICT(player_id) DO UPDATE SET slots=excluded.slots,revision=excluded.revision`)
    .bind(body.revision,selection,player.id,body.revision,selection).run();
  check(result.meta.changes>0,409,"Trang bị đã thay đổi hoặc chưa sở hữu vật phẩm");
  return shopAccount(db,player);
}

async function shopApi(db,player,url,method,body,now) {
  const path=url.pathname.slice("/api/shop/".length);
  if(method==="GET") {
    if(path==="catalog") return json(await shopCatalog(db));
    if(path==="me") return json(await shopAccount(db,player));
    if(path==="purchases") {
      const page=pageNumber(url);
      const {results}=await db.prepare(`SELECT id,target,kind,price,catalog_version,item_ids,created_at FROM shop_purchases
        WHERE player_id=? ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?`).bind(player.id,(page-1)*20).all();
      return json({rows:results,page});
    }
    const key=path.match(/^purchases\/([a-f0-9-]{36})$/)?.[1];
    if(key) {
      const row=await shopPurchaseByKey(db,player.id,key);
      check(row,404,"Không tìm thấy giao dịch");
      return json(await shopReceipt(db,player,row));
    }
  }
  if(method==="POST" && path==="quote") return json(await shopQuote(db,player,body));
  if(method==="POST" && path==="purchases") return json(await shopPurchase(db,player,body,now));
  if(method==="PUT" && path==="equipment") return json(await shopEquip(db,player,body));
  throw new ApiError(404,"Không tìm thấy API cửa hàng");
}

async function adminShop(db,url,method) {
  check(method==="GET",405,"Cửa hàng quản trị chỉ đọc");
  const path=url.pathname.slice("/api/admin/shop/".length);
  if(path==="overview") {
    const [catalog,summary,popular,issue,walletIssues]=await Promise.all([
      shopCatalog(db),
      db.prepare("SELECT COUNT(*) AS purchases,COALESCE(SUM(price),0) AS spent FROM shop_purchases").first(),
      db.prepare(`SELECT i.name,COUNT(*) AS sales FROM shop_purchase_items s JOIN cosmetic_items i ON i.id=s.item_id
        GROUP BY i.id ORDER BY sales DESC,i.id LIMIT 10`).all(),
      db.prepare(`SELECT COUNT(*) AS mismatches FROM shop_purchases p
        LEFT JOIN economy_transactions t ON t.id='shop:'||p.id
        WHERE t.id IS NULL OR t.coins<>-p.price OR t.xp<>0 OR t.player_id<>p.player_id OR t.rules_version<>p.catalog_version
        OR p.price<>(SELECT COALESCE(SUM(i.price),0) FROM shop_purchase_items i WHERE i.purchase_id=p.id)
        OR EXISTS (SELECT 1 FROM shop_purchase_items i LEFT JOIN player_inventory owned
          ON owned.player_id=p.player_id AND owned.item_id=i.item_id AND owned.purchase_id=i.purchase_id
          WHERE i.purchase_id=p.id AND owned.item_id IS NULL)`).first(),
      db.prepare(`WITH totals AS (
        SELECT player_id,SUM(coins) AS coins,SUM(xp) AS xp,
          -SUM(CASE WHEN kind IN ('SHOP_PURCHASE','COLLECTION_PURCHASE') THEN coins ELSE 0 END) AS spent
        FROM economy_transactions GROUP BY player_id)
        SELECT COUNT(*) AS mismatches FROM player_wallets w LEFT JOIN totals t USING(player_id)
        WHERE w.balance<>COALESCE(t.coins,0) OR w.total_xp<>COALESCE(t.xp,0) OR w.spent<>COALESCE(t.spent,0)`).first(),
    ]);
    return json({catalog,summary,popular:popular.results,
      issue:{mismatches:issue.mismatches+walletIssues.mismatches,purchases:issue.mismatches,wallets:walletIssues.mismatches}});
  }
  const code=url.searchParams.get("code")?.trim().toUpperCase() || "";
  check(!code || /^FB-[A-F0-9]{24}$/.test(code),400,"Mã hồ sơ không hợp lệ");
  const page=pageNumber(url);
  const queries={
    purchases:`SELECT f.public_code,p.id,p.target,p.kind,p.price,p.catalog_version,p.created_at,t.coins AS ledger
      FROM shop_purchases p JOIN player_profiles f USING(player_id) LEFT JOIN economy_transactions t ON t.id='shop:'||p.id
      WHERE (?='' OR f.public_code=?) ORDER BY p.created_at DESC,p.id`,
    inventory:`SELECT f.public_code,i.name,i.slot,p.purchase_id,s.created_at FROM player_inventory p
      JOIN cosmetic_items i ON i.id=p.item_id JOIN shop_purchases s ON s.id=p.purchase_id JOIN player_profiles f ON f.player_id=p.player_id
      WHERE (?='' OR f.public_code=?) ORDER BY s.created_at DESC,p.item_id`,
  };
  check(Object.hasOwn(queries,path),404,"Không tìm thấy mục cửa hàng");
  const {results}=await db.prepare(queries[path]+" LIMIT 21 OFFSET ?").bind(code,code,(page-1)*20).all();
  return json({rows:results.slice(0,20),page,hasMore:results.length>20 && page<500});
}
