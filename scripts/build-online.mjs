import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";

const dir = "web-build";
const frontend = ["index.html","style.css","sound-samples.js","audio.js","skins.js","flight.js","online.js","profile.js","economy.js","game.js"];
const backend = ["flight.js","skins.js","server/foundation.mjs","server/economy.mjs","server/admin-password.mjs","server/admin.mjs","server/worker.mjs"];
const adminFiles = {"index.html":"text/html","admin.css":"text/css","admin.js":"text/javascript"};
const adminAssets = Object.fromEntries(await Promise.all(Object.entries(adminFiles).map(async ([file,type])=>
  ["/admin/"+file,[type+"; charset=utf-8",await readFile("server/admin"+(file==="index.html" ? ".html" : file.slice(5)),"utf8")]])));
const source = await Promise.all(backend.map(file=>readFile(file,"utf8")));
adminAssets["/admin/economy.js"]=["text/javascript; charset=utf-8",await readFile("server/admin-economy.js","utf8")];
for (const [path,file,type] of [["login","login.html","text/html"],["login.js","login.js","text/javascript"],["login.css","login.css","text/css"]])
  adminAssets["/admin/"+path] = [type+"; charset=utf-8",await readFile("server/"+file,"utf8")];

await mkdir(dir,{recursive:true});
await Promise.all(frontend.map(file=>copyFile(file,dir+"/"+file)));
await writeFile(dir+"/_worker.js","const ADMIN_ASSETS = "+JSON.stringify(adminAssets)+";\n"+source.join("\n"));
await writeFile(dir+"/_routes.json",JSON.stringify({version:1,include:["/api/*","/admin","/admin/*"],exclude:[]}));

