import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
const source = readFileSync("web-build/_worker.js","utf8")+"\nexport {Flight,periodStart};";
export const {default:worker,Flight,periodStart} = await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
export function database(withFoundation = true) {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("migrations/0001_online.sql","utf8"));
  sql.exec(readFileSync("migrations/0002_personal_bests.sql","utf8"));
  if (withFoundation) sql.exec(readFileSync("migrations/0003_foundation.sql","utf8"));
  if (withFoundation) sql.exec(readFileSync("migrations/0004_admin_auth.sql","utf8"));
  if (withFoundation) sql.exec(readFileSync("migrations/0005_economy.sql","utf8"));
  if (withFoundation) sql.exec(readFileSync("migrations/0006_cosmetics.sql","utf8"));
  if (withFoundation) sql.exec(readFileSync("migrations/0007_accounts.sql","utf8"));
  function prepare(query,args=[]) {
    const stmt=sql.prepare(query);
    return {
      bind:(...values)=>prepare(query,values),
      first:()=>stmt.get(...args), all:()=>({results:stmt.all(...args)}),
      run:()=>({meta:{changes:stmt.run(...args).changes}}),
      batch:()=>stmt.columns().length ? {results:stmt.all(...args)} : {meta:{changes:stmt.run(...args).changes}}
    };
  }
  return {sql,prepare,batch(items) {
    sql.exec("BEGIN");
    try {const result=items.map(item=>item.batch()); sql.exec("COMMIT"); return result;}
    catch(error) {sql.exec("ROLLBACK"); throw error;}
  }};
}
export function serve(admin = {}) {
  const DB=database();
  const files = new Set(["index.html","style.css","audio.js","skins.js","flight.js","online.js","profile.js","economy.js","game.js","assets/images/welcome-title.svg","shop.css","shop.js","cosmetic-art.js",
    "assets/images/vietnam-heritage.png","assets/images/ha-long.png","assets/images/world-scenes.webp","assets/images/world-sprites.png","account.js",
    ...["wing","point","hit"].map(name=>`assets/sounds/flappy_${name}.mp3`)]);
  const server=createServer(async (req,res)=>{
    try {
      const url=new URL(req.url,"http://"+req.headers.host);
      if (!url.pathname.startsWith("/api/") && url.pathname!=="/admin" && !url.pathname.startsWith("/admin/")) {
        const file=url.pathname.slice(1)||"index.html";
        if(!files.has(file)){res.writeHead(404).end();return;}
        const type=file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html";
        const contentType=file.endsWith(".webp")?"image/webp":file.endsWith(".png")?"image/png":file.endsWith(".mp3")?"audio/mpeg":file.endsWith(".svg")?"image/svg+xml":type+"; charset=utf-8";
        res.writeHead(200,{"Content-Type":contentType}).end(readFileSync("web-build/"+file));return;
      }
      const chunks=[];
      for await(const chunk of req) chunks.push(chunk);
      const headers=new Headers(req.headers);
      const adminPath=url.pathname==="/admin" || url.pathname.startsWith("/admin/") || url.pathname.startsWith("/api/admin/");
      if (admin.ADMIN_HOST && adminPath) {
        const localOrigin=url.origin;
        url.protocol="https:";
        url.host=admin.ADMIN_HOST;
        url.port="";
        if (headers.get("origin")===localOrigin) headers.set("origin",url.origin);
      }
      const response=await worker.fetch(new Request(url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined}),{DB,...admin});
      res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());
    } catch {res.writeHead(500).end();}
  });
  return {server,DB};
}
