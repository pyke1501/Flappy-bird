import {moderationStatement} from "../server/admin.mjs";
import {readFileSync} from "node:fs";

const [action,id,...args] = process.argv.slice(2);
const reads = {
  "economy-audit":readFileSync(new URL("./economy-audit.sql",import.meta.url),"utf8"),
  rejected:"SELECT id,player_id,rejection_reason,completed_at FROM game_sessions WHERE status='rejected' ORDER BY completed_at DESC LIMIT 100",
  review:"SELECT session_id,player_id,score,duration_ms,verification_status FROM scores ORDER BY score DESC LIMIT 100"
};
const mutations = ["hide","restore","ban","unban","rename"];
let query;
if (Object.hasOwn(reads,action)) query = {sql:reads[action],params:[]};
else if (mutations.includes(action)) {
  const name = action==="rename" ? args.shift()?.normalize("NFC")?.trim() : undefined;
  const reason = args[0]?.trim();
  const actor = process.env.CF_ADMIN_IDENTITY?.trim();
  if (!id || !reason || reason.length<3 || reason.length>240 || /[\p{Cc}\p{Cf}]/u.test(reason) || !actor)
    throw Error("Provide a target ID, a reason (3–240 characters), and CF_ADMIN_IDENTITY");
  if (action==="rename" && (!name || [...name].length<2 || [...name].length>20 ||
    !/^[\p{L}\p{M}\p{N} ._-]+$/u.test(name) || /(?:^|\s)(?:địt|đụ|fuck)(?:$|\s)/iu.test(name))) throw Error("Invalid name");
  query = moderationStatement(action,id,name,"cli:"+actor,reason,crypto.randomUUID(),Date.now());
} else throw Error("Actions: "+[...Object.keys(reads),...mutations].join(", "));

const {CF_ACCOUNT_ID,CF_DATABASE_ID,CF_D1_TOKEN} = process.env;
if (!CF_ACCOUNT_ID || !CF_DATABASE_ID || !CF_D1_TOKEN) throw Error("Set CF_ACCOUNT_ID, CF_DATABASE_ID and CF_D1_TOKEN");
const res = await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(CF_ACCOUNT_ID)+"/d1/database/"+encodeURIComponent(CF_DATABASE_ID)+"/query",{
  method:"POST",headers:{Authorization:"Bearer "+CF_D1_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(query)
});
const data = await res.json();
if (!res.ok || !data.success) throw Error("D1 admin request failed: "+res.status);
console.log(data.result);
