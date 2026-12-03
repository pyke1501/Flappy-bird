const form = document.querySelector("#login");
const password = document.querySelector("#password");
const show = document.querySelector("#show");
const submit = document.querySelector("#submit");
const message = document.querySelector("#message");
submit.disabled = false;
show.onclick = () => {
  const visible = password.type==="password";
  password.type = visible ? "text" : "password";
  show.textContent = visible ? "Ẩn mật khẩu" : "Hiện mật khẩu";
  show.setAttribute("aria-pressed",String(visible));
};
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  message.textContent = "Đang đăng nhập…";
  try {
    const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(password.value),"PBKDF2",false,["deriveBits"]);
    const salt = Uint8Array.from(form.dataset.salt.match(/../g),pair=>parseInt(pair,16));
    const derived = await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",iterations:600000,salt},key,256);
    const proof = Array.from(new Uint8Array(derived),byte=>byte.toString(16).padStart(2,"0")).join("");
    const response = await fetch("/api/admin/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({username:document.querySelector("#username").value,proof}),cache:"no-store"});
    if (!response.ok) throw Error((await response.json()).error);
    location.replace("/admin/");
  } catch (error) { message.textContent = error.message || "Đăng nhập thất bại"; }
  finally { password.value=""; submit.disabled=false; }
};
