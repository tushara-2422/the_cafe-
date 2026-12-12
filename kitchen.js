/* Staff screen: orders, oldest first. */
import { api } from "./api-client.js";
const root = document.querySelector("#kitchen");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const NEXT = { placed: "Start preparing", preparing: "Mark ready", ready: "Mark served", served: "Treat served" };
const LABEL = { placed: "New", preparing: "Preparing", ready: "Ready", served: "Treat to serve" };
let pin = sessionStorage.getItem("kaapi-pin") || "", timer;

const call = (body) => api("kitchen", body, { "x-kitchen-pin": pin.replace(/[^\x20-\x7e]/g, "") });
function login(msg = "") {
  clearInterval(timer);
  root.innerHTML = `<div class="narrow"><h1>Kitchen</h1><section class="card"><form id="pinForm"><label for="pin">Staff PIN</label><input id="pin" type="password" inputmode="numeric" autocomplete="off" /><p class="err" role="alert">${esc(msg)}</p><button class="btn btn--green" type="submit">Open orders</button></form></section></div>`;
  document.querySelector("#pinForm").onsubmit = (e) => { e.preventDefault(); pin = document.querySelector("#pin").value.trim(); open(); };
}
async function load() {
  try {
    const { orders, reviews = [] } = await call();
    root.innerHTML = `<div class="head"><div><h1>Orders</h1><p>${orders.length ? `${orders.length} to look after. Updates by itself.` : "Nothing waiting. New orders will appear here."}</p></div></div>
      <div class="tickets">${orders.map((o) => `<article class="ticket ticket--${esc(o.status)}"><header><b>Table ${o.table}</b><span>${LABEL[o.status]}</span></header>
        <small>#${o.number} for ${esc(o.name)}, ${new Date(o.placedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small>
        <ul>${o.items.map((i) => `<li><b>${i.qty}</b> ${esc(i.name)}</li>`).join("")}</ul>
        ${o.prize ? `<p class="treat">Free from the wheel: <b>${esc(o.prize)}</b></p>` : o.spin ? `<p class="treat">Wheel treat: the customer hasn't spun yet</p>` : ""}
        ${o.freeDrink ? `<p class="treat">Free with stars: <b>${esc(o.freeDrink.name)}</b></p>` : ""}
        <p class="owed">Bill <b>₹${Number(o.total).toLocaleString("en-IN")}</b></p>
        <button class="btn btn--green" data-id="${o.id}" data-from="${o.status}" data-prize="${esc(o.prize || "")}">${NEXT[o.status]}</button></article>`).join("")}</div>
      ${reviews.length ? `<section class="reviews"><h2>Latest reviews</h2>${reviews.map((r) => `<article class="card"><header><span class="rating" aria-label="${r.rating} out of 5">${"★".repeat(r.rating)}<i>${"★".repeat(5 - r.rating)}</i></span><small>#${r.number}, table ${r.table}, ${esc(r.name)}, ${new Date(r.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small></header>${r.text ? `<p>${esc(r.text)}</p>` : ""}</article>`).join("")}</section>` : ""}`;
    sessionStorage.setItem("kaapi-pin", pin);
    return true;
  } catch (e) {
    if (!e.status && root.querySelector(".tickets")) return true; // connection blip: keep the last list and try again
    sessionStorage.removeItem("kaapi-pin");
    login(e.message);
    return false;
  }
}
async function open() { clearInterval(timer); if (await load()) timer = setInterval(load, 5000); }
root.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-id]");
  if (!b || b.disabled) return;
  b.disabled = true;
  try { await call({ id: b.dataset.id, from: b.dataset.from, prize: b.dataset.prize }); } catch {}
  load();
});
if (pin) open(); else login();
