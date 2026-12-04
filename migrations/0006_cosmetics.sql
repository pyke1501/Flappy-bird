ALTER TABLE player_wallets ADD COLUMN spent INTEGER NOT NULL DEFAULT 0 CHECK(spent BETWEEN 0 AND 9007199254740991);

CREATE TABLE shop_catalog_versions (
 version TEXT PRIMARY KEY, active INTEGER NOT NULL CHECK(active IN (0,1))
) STRICT;
CREATE UNIQUE INDEX shop_one_active_version ON shop_catalog_versions(active) WHERE active=1;
CREATE TABLE cosmetic_collections (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0),
 sort_order INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE cosmetic_items (
 id TEXT PRIMARY KEY, collection_id TEXT NOT NULL REFERENCES cosmetic_collections(id),
 slot TEXT NOT NULL CHECK(slot IN ('bird','pipe','background','trail')), name TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0), rarity TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 UNIQUE(collection_id,slot)
) STRICT;
CREATE TABLE collection_items (
 collection_id TEXT NOT NULL REFERENCES cosmetic_collections(id),
 item_id TEXT NOT NULL REFERENCES cosmetic_items(id), allocated_price INTEGER NOT NULL CHECK(allocated_price>0),
 PRIMARY KEY(collection_id,item_id)
) STRICT;
CREATE TABLE shop_purchases (
 id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id), request_key TEXT NOT NULL,
 target TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('item','collection')),
 catalog_version TEXT NOT NULL REFERENCES shop_catalog_versions(version), price INTEGER NOT NULL CHECK(price>0),
 before_balance INTEGER NOT NULL CHECK(before_balance>=price),
 item_ids TEXT NOT NULL CHECK(json_valid(item_ids)), created_at INTEGER NOT NULL,
 UNIQUE(player_id,request_key)
) STRICT;
CREATE INDEX shop_purchases_owner ON shop_purchases(player_id,created_at DESC,id);
CREATE INDEX shop_purchases_recent ON shop_purchases(created_at DESC,id);
CREATE TABLE shop_purchase_items (
 purchase_id TEXT NOT NULL REFERENCES shop_purchases(id), item_id TEXT NOT NULL REFERENCES cosmetic_items(id),
 price INTEGER NOT NULL CHECK(price>0), PRIMARY KEY(purchase_id,item_id)
) STRICT;
CREATE INDEX shop_purchase_item_totals ON shop_purchase_items(item_id);
CREATE TABLE player_inventory (
 player_id TEXT NOT NULL REFERENCES players(id), item_id TEXT NOT NULL REFERENCES cosmetic_items(id),
 purchase_id TEXT NOT NULL REFERENCES shop_purchases(id), PRIMARY KEY(player_id,item_id)
) STRICT;
CREATE TABLE player_equipment (
 player_id TEXT PRIMARY KEY REFERENCES players(id), revision INTEGER NOT NULL CHECK(revision>0),
 slots TEXT NOT NULL CHECK(json_valid(slots))
) STRICT;

INSERT INTO shop_catalog_versions VALUES('1.3.0',1);
INSERT INTO cosmetic_collections(id,name,price,sort_order) VALUES
 ('vietnam','Vietnam Heritage',1700,0),
 ('sakura','Sakura Dreams',2350,1),
 ('nordic','Nordic Aurora',3200,2),
 ('egypt','Egyptian Gold',3200,3),
 ('tropical','Tropical Paradise',1200,4),
 ('cyber','Cyber Tokyo',4700,5),
 ('inferno','Inferno Kingdom',6300,6),
 ('atlantis','Lost Atlantis',4100,7),
 ('galaxy','Galaxy Expedition',8000,8),
 ('celestial','Celestial Dragon',12000,9);
INSERT INTO cosmetic_items(id,collection_id,slot,name,price,rarity) VALUES
 ('vietnam-bird','vietnam','bird','Chim Lạc',600,'Rare'),
 ('vietnam-pipe','vietnam','pipe','Tre Việt',90,'Common'),
 ('vietnam-background','vietnam','background','Vịnh Hạ Long',800,'Rare'),
 ('vietnam-trail','vietnam','trail','Vệt Sen',500,'Uncommon'),
 ('sakura-bird','sakura','bird','Sakura Bird',650,'Rare'),
 ('sakura-pipe','sakura','pipe','Torii Gate',450,'Uncommon'),
 ('sakura-background','sakura','background','Fuji Sunset',900,'Rare'),
 ('sakura-trail','sakura','trail','Sakura Trail',700,'Rare'),
 ('nordic-bird','nordic','bird','Frost Bird',900,'Rare'),
 ('nordic-pipe','nordic','pipe','Frozen Pillar',600,'Rare'),
 ('nordic-background','nordic','background','Aurora Night',1400,'Epic'),
 ('nordic-trail','nordic','trail','Snowflake Trail',800,'Rare'),
 ('egypt-bird','egypt','bird','Golden Falcon',1200,'Epic'),
 ('egypt-pipe','egypt','pipe','Pharaoh Pillar',700,'Rare'),
 ('egypt-background','egypt','background','Pyramid Dawn',1000,'Rare'),
 ('egypt-trail','egypt','trail','Golden Dust',800,'Rare'),
 ('tropical-bird','tropical','bird','Tropical Toucan',500,'Uncommon'),
 ('tropical-pipe','tropical','pipe','Jungle Pillar',110,'Common'),
 ('tropical-background','tropical','background','Island Paradise',650,'Uncommon'),
 ('tropical-trail','tropical','trail','Bubble Trail',150,'Common'),
 ('cyber-bird','cyber','bird','Cyber Bird',1500,'Epic'),
 ('cyber-pipe','cyber','pipe','Neon Gate',1000,'Epic'),
 ('cyber-background','cyber','background','Cyber City',1800,'Legendary'),
 ('cyber-trail','cyber','trail','Digital Trail',1200,'Epic'),
 ('inferno-bird','inferno','bird','Phoenix Bird',2500,'Legendary'),
 ('inferno-pipe','inferno','pipe','Magma Pillar',1400,'Epic'),
 ('inferno-background','inferno','background','Inferno Sky',1800,'Legendary'),
 ('inferno-trail','inferno','trail','Flame Trail',1600,'Epic'),
 ('atlantis-bird','atlantis','bird','Ocean Guardian',1400,'Epic'),
 ('atlantis-pipe','atlantis','pipe','Coral Pillar',900,'Rare'),
 ('atlantis-background','atlantis','background','Atlantis',1500,'Epic'),
 ('atlantis-trail','atlantis','trail','Aqua Trail',900,'Rare'),
 ('galaxy-bird','galaxy','bird','Galaxy Bird',3000,'Legendary'),
 ('galaxy-pipe','galaxy','pipe','Cosmic Gate',1800,'Legendary'),
 ('galaxy-background','galaxy','background','Nebula Universe',2500,'Legendary'),
 ('galaxy-trail','galaxy','trail','Stardust Trail',2000,'Legendary'),
 ('celestial-bird','celestial','bird','Celestial Dragon',5000,'Mythic'),
 ('celestial-pipe','celestial','pipe','Heavenly Pillar',2500,'Legendary'),
 ('celestial-background','celestial','background','Celestial Realm',3500,'Mythic'),
 ('celestial-trail','celestial','trail','Divine Trail',2800,'Mythic');

-- Distribute the bundle remainder by largest fractional share, then stable item ID.
INSERT INTO collection_items(collection_id,item_id,allocated_price)
WITH weights AS (
 SELECT c.id AS collection_id,i.id AS item_id,c.price AS bundle,c.price*i.price AS numerator,
   SUM(i.price) OVER(PARTITION BY c.id) AS denominator
 FROM cosmetic_collections c JOIN cosmetic_items i ON i.collection_id=c.id
), remainder AS (
 SELECT *,SUM(numerator/denominator) OVER(PARTITION BY collection_id) AS floor_total,
   ROW_NUMBER() OVER(PARTITION BY collection_id ORDER BY numerator%denominator DESC,item_id) AS extra_rank
 FROM weights
)
SELECT collection_id,item_id,numerator/denominator+(extra_rank<=bundle-floor_total) FROM remainder;

CREATE VIEW shop_offer_items AS
 SELECT i.id AS target,'item' AS kind,i.id AS item_id,i.price AS price FROM cosmetic_items i WHERE i.active=1
 UNION ALL
 SELECT c.id,'collection',b.item_id,b.allocated_price FROM cosmetic_collections c
 JOIN collection_items b ON b.collection_id=c.id WHERE c.active=1
 AND NOT EXISTS (SELECT 1 FROM collection_items invalid JOIN cosmetic_items i ON i.id=invalid.item_id
   WHERE invalid.collection_id=c.id AND i.active=0);

DROP TRIGGER economy_post;
CREATE TRIGGER economy_post AFTER INSERT ON economy_transactions BEGIN
 UPDATE player_wallets SET balance=balance+NEW.coins,total_xp=total_xp+NEW.xp,
 earned=earned+CASE WHEN NEW.operation_id IS NULL AND NEW.kind NOT IN ('SHOP_PURCHASE','COLLECTION_PURCHASE') THEN NEW.coins ELSE 0 END,
 revoked=revoked-CASE WHEN NEW.operation_id IS NOT NULL THEN NEW.coins ELSE 0 END,
 spent=spent-CASE WHEN NEW.kind IN ('SHOP_PURCHASE','COLLECTION_PURCHASE') THEN NEW.coins ELSE 0 END,
 revision=revision+1,updated_at=MAX(updated_at,NEW.created_at) WHERE player_id=NEW.player_id;
END;

CREATE TRIGGER shop_commit AFTER INSERT ON shop_purchases BEGIN
 INSERT INTO shop_purchase_items(purchase_id,item_id,price)
 SELECT NEW.id,o.item_id,o.price FROM shop_offer_items o JOIN json_each(NEW.item_ids) j ON j.value=o.item_id
 WHERE o.target=NEW.target AND o.kind=NEW.kind;
 SELECT CASE WHEN (SELECT COUNT(*) FROM shop_purchase_items WHERE purchase_id=NEW.id)<>json_array_length(NEW.item_ids)
   OR (SELECT COALESCE(SUM(price),0) FROM shop_purchase_items WHERE purchase_id=NEW.id)<>NEW.price
   THEN RAISE(ABORT,'shop quote changed') END;
 INSERT INTO player_inventory(player_id,item_id,purchase_id)
 SELECT NEW.player_id,item_id,NEW.id FROM shop_purchase_items WHERE purchase_id=NEW.id;
 INSERT INTO economy_transactions(id,player_id,kind,coins,xp,created_at,rules_version)
 VALUES('shop:'||NEW.id,NEW.player_id,CASE NEW.kind WHEN 'item' THEN 'SHOP_PURCHASE' ELSE 'COLLECTION_PURCHASE' END,
   -NEW.price,0,NEW.created_at,NEW.catalog_version);
END;

CREATE TRIGGER economy_shop_reversal_guard BEFORE INSERT ON economy_operations
WHEN NEW.action='revoke' AND NEW.before_coins<(SELECT COALESCE(SUM(coins),0) FROM economy_transactions
   WHERE session_id=NEW.session_id AND operation_id IS NULL)
BEGIN SELECT RAISE(ABORT,'insufficient balance after cosmetic purchases'); END;
