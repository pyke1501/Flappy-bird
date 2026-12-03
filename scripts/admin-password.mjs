import {randomBytes,pbkdf2Sync,createHash} from "node:crypto";
import {createInterface} from "node:readline/promises";
import {Writable} from "node:stream";
import {pathToFileURL} from "node:url";

export function generateVerifier(password) {
  if ([...password].length<16 || password.length>256) throw Error("Mật khẩu cần 16–256 ký tự.");
  const salt=randomBytes(16);
  const proof=pbkdf2Sync(password,salt,600000,32,"sha256").toString("hex");
  const verifier=createHash("sha256").update("flappy-admin-verifier-v1:"+proof).digest("hex");
  return ["pbkdf2-sha256",600000,salt.toString("hex"),verifier].join("$");
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error("Chạy trực tiếp trong terminal riêng.");
  const silent = new Writable({write(chunk,encoding,done){done();}});
  const input=createInterface({input:process.stdin,output:silent,terminal:true,historySize:0});
  input.on("SIGINT",()=>process.exit(130));
  try {
    process.stderr.write("Nhập mật khẩu mới (ẩn): ");
    const password=await input.question("");
    process.stderr.write("\nNhập lại mật khẩu (ẩn): ");
    if (password!==await input.question("")) throw Error("Hai mật khẩu khác nhau.");
    process.stderr.write("\nSao chép giá trị này vào Secret ADMIN_PASSWORD_HASH:\n");
    process.stdout.write(generateVerifier(password)+"\n");
  } finally {input.close();}
}
