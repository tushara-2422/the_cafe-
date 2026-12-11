import QRCode from "qrcode";
import { api } from "./api-client.js";
import { paintCart, paintProfile, buyButton } from "./header.js";
import { MENU, CATEGORIES, TABLES, STARS_NEEDED, STAR_MIN_ORDER, REWARD_PERCENT, OFFERS, SPIN_MIN_ORDER, PRIZES, discountFor, getCart, saveCart } from "./menu-data.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rs = (n) => "₹" + Number(n).toLocaleString("en-IN");
const app = $("#app");
const state = { config: {}, user: null, table: 0, view: "", login: null, draft: null, order: null, orders: [], cart: getCart(), next: "", fromCart: false, pick: 0, cat: "" };
let poll, tick;

/* ================= Talking to the server ================= */
async function call(path, body) {
  try { return await api(path, body); } catch (e) {
    if (e.status === 401 && state.user) { state.user = null; go("login"); }
    throw e;
  }
}
let toastT;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 3200);
}

/* ================= Pieces ================= */
const STEPS = [["login", "Log in"], ["tables", "Table"], ["menu", "Menu"], ["pay", "Payment"], ["status", "Order"]];
function steps() {
  const at = STEPS.findIndex(([v]) => v === (state.view === "scan" ? "tables" : state.view));
  return `<ol class="steps" aria-label="Order steps">${STEPS.map(([, l], i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}" ${i === at ? 'aria-current="step"' : ""}><span>${i < at ? '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : i + 1}</span>${l}</li>`).join("")}</ol>`;
}
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
function starCard() {
  const { stars, rewards } = state.user, left = STARS_NEEDED - stars;
  const title = rewards ? `${REWARD_PERCENT}% off is ready for you` : stars ? `${left} more ${left === 1 ? "order" : "orders"} to ${REWARD_PERCENT}% off` : `${STARS_NEEDED} orders a month, ${REWARD_PERCENT}% off the next`;
  return `<section class="stars ${rewards ? "stars--won" : ""}">
    <div><h2>${title}</h2><p>${rewards ? "It comes off automatically when you pay for your next order." : `Every order of ${rs(STAR_MIN_ORDER)} or more earns a star. Stars start fresh each month.`}</p></div>
    <div class="stars__row" style="--n:${stars}" role="img" aria-label="${stars} of ${STARS_NEEDED} stars this month">${Array.from({ length: STARS_NEEDED }, (_, i) => `<span class="${i < stars ? "on" : i === stars ? "next" : ""}" style="--i:${i}">${STAR}</span>`).join("")}</div>
  </section>`;
}
const lines = () => MENU.filter((m) => state.cart[m.id]).map((m) => ({ ...m, qty: state.cart[m.id] }));
function totals() {
  const items = lines(), subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const off = discountFor(subtotal, state.user?.rewards || 0);
  return { items, count: items.reduce((s, i) => s + i.qty, 0), subtotal, ...off, total: subtotal - off.discount };
}
/* what the customer gets by spending a little more */
function nextOffer(t) {
  const steps = [...(t.usedReward ? [] : OFFERS.map(([min, off]) => [min, `${off}% off`])), [SPIN_MIN_ORDER, "a spin of the treat wheel"]];
  const next = steps.find(([min]) => t.subtotal < min);
  return next ? `Add ${rs(next[0] - t.subtotal)} more for ${next[1]}` : "You get a spin of the treat wheel";
}
const offerStrip = () => `<section class="offers" aria-label="Offers">${[...OFFERS.map(([min, off]) => [min, `${off}% off`]), [SPIN_MIN_ORDER, "Spin for a free treat"]].map(([min, get]) => `<div data-min="${min}"><b>${get}</b><span>on orders of ${rs(min)} or more</span></div>`).join("")}</section>`;
const stepper = (m) => buyButton(m, state.cart[m.id]);
const itemRows = (items) => items.map((i) => `<div class="bill__row"><span>${i.qty} × ${esc(i.name)}</span><span>${rs(i.price * i.qty)}</span></div>`).join("");
const billRows = (t) => `
  <div class="bill__row"><span>Subtotal</span><span>${rs(t.subtotal)}</span></div>
  ${t.discount ? `<div class="bill__row bill__row--off"><span>${t.usedReward === false ? `${t.percent}% off` : `Star reward (${REWARD_PERCENT}% off)`}</span><span>−${rs(t.discount)}</span></div>` : ""}
  <div class="bill__row bill__row--sum"><span>Total</span><span>${rs(t.total)}</span></div>`;

const NOW = { placed: "Order placed", preparing: "Being prepared", ready: "Ready" };
const trackBar = (o = state.order) => o?.spin && !o.prize ? `<button class="track" data-act="track"><span>Order #${o.number}: <b>you have a spin waiting</b></span><b>Spin now</b></button>` : o && NOW[o.status] ? `<button class="track" data-act="track"><span>Order #${o.number}: <b>${NOW[o.status]}</b></span><b>Track it</b></button>` : "";

/* the café tables; the second picture, with the chairs pulled out and coffee served, shows on hover */
const tableArt = (n) => { const kind = (n - 1) % 2 ? "tan" : "green"; return `<span class="room"><img src="images/tables/table-${kind}.webp" alt="" /><img class="room__open" src="images/tables/table-${kind}-open.webp" alt="" /><b>${n}</b></span><span class="table__name">Table ${n}</span>`; };

/* the printed QR card that stands on each table; every table has its own colours and shapes */
const PAINT = [["#4a2a20", "#c9602a", "#f0b68c"], ["#3e5a44", "#26392b", "#b9cbb0"], ["#b9531f", "#6f2d13", "#f5cda6"], ["#2c463a", "#c9602a", "#e9d9b8"], ["#7a4b30", "#41261a", "#dfb98c"],
  ["#56704f", "#b9531f", "#e6dcb9"], ["#8c3d1c", "#3c5341", "#f0c19a"], ["#2f3f34", "#6f8a66", "#e39a68"], ["#5a3324", "#3e5a44", "#e8cba2"], ["#4c6650", "#5a3020", "#cfdcc3"]];
const SHAPES = [
  ["M0 0H108C118 30 96 52 74 60C40 66 46 92 66 112C92 150 60 190 72 236C78 262 66 280 60 300H0Z", "M200 62C158 70 150 104 168 130C188 160 146 190 142 226C140 262 120 276 116 300H200Z"],
  ["M200 0V96C176 108 152 92 148 66C146 40 118 34 112 0Z", "M0 92C40 96 52 128 36 160C18 198 66 214 92 236C120 258 112 284 120 300H0Z"],
  ["M0 0H70C76 28 52 44 40 66C28 92 10 88 0 100Z", "M200 124C164 132 166 168 178 190C192 222 150 232 118 244C76 256 60 280 22 284L0 278V300H200Z"],
  ["M200 0H128C124 34 150 46 168 62C190 84 160 128 182 152C190 160 196 160 200 158Z", "M0 150C26 148 40 176 34 204C28 238 66 240 84 262C96 278 92 290 94 300H0Z"],
  ["M0 46C34 40 44 70 30 98C14 128 44 148 40 180C36 214 14 216 0 220Z", "M200 88C170 96 176 136 170 164C162 204 186 222 156 246C128 268 128 284 124 300H200Z"],
];
function tent(n, inside) {
  const c = PAINT[(n - 1) % PAINT.length], [a, b] = SHAPES[(n - 1) % SHAPES.length], flip = n > SHAPES.length ? 'transform="translate(200 0) scale(-1 1)"' : "";
  return `<span class="tent"><span class="tent__face" style="--c:${c[0]}"><svg viewBox="0 0 200 300" preserveAspectRatio="none" aria-hidden="true"><rect width="200" height="300" fill="${c[0]}" /><g ${flip}><path d="${a}" fill="${c[1]}" /><path d="${b}" fill="${c[2]}" /></g></svg><span class="tent__no" aria-hidden="true">TABLE<b>${n}</b></span><span class="tent__qr">${inside}</span></span></span>`;
}

/* the treat wheel */
const SLICE = 360 / PRIZES.length;
const point = (deg) => { const a = (deg - 90) * Math.PI / 180; return `${(96 * Math.cos(a)).toFixed(2)} ${(96 * Math.sin(a)).toFixed(2)}`; };
const wheel = () => `<div class="wheel"><svg viewBox="-100 -100 200 200" aria-hidden="true"><g id="wheelTurn">${PRIZES.map((p, i) => `<path class="slice slice--${i % 4}" d="M0 0L${point((i - .5) * SLICE)}A96 96 0 0 1 ${point((i + .5) * SLICE)}Z" /><text class="slice-t slice-t--${i % 4}" transform="rotate(${i * SLICE - 90})" x="80" text-anchor="end" dominant-baseline="central">${p}</text>`).join("")}</g><circle class="wheel__hub" r="13" /></svg><i></i></div>`;
function spinCard(o) {
  if (!o.spin) return "";
  return `<section class="card spin" id="spin">${o.prize
    ? `<h2 tabindex="-1">You won: ${esc(o.prize)}</h2><p>It's on us. We'll bring it to table ${o.table}.</p>`
    : `<h2>Spin for a free treat</h2><p>Thank you for ordering ${rs(SPIN_MIN_ORDER)} or more. Every spin wins.</p>${wheel()}<button class="btn btn--orange" data-act="spin">Spin the wheel</button>`}</section>`;
}

/* ================= Screens ================= */
const views = {
  login() {
    const l = state.login;
    return `<div class="login">
      <section class="login__card">
        ${l ? `<h1>Enter your code</h1>
          ${l.demoCode ? `<p class="demo"><b>Demo mode:</b> WhatsApp isn't connected yet, so nothing was sent to +91 ${esc(l.phone)}. Your code is <b>${l.demoCode}</b></p>` : `<p>We sent a 6-digit code on WhatsApp to <b>+91 ${esc(l.phone)}</b>.</p>`}
          <form id="otpForm" novalidate>
            <label for="code">6-digit code</label>
            <input class="code" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-describedby="err" />
            <p class="err" id="err" role="alert"></p>
            <button class="btn btn--orange" type="submit">Log in</button>
          </form>
          <div class="login__links"><button data-act="resend" id="resend">Send a new code</button><button data-act="renumber">Change number</button></div>`
        : `<h1>${state.table ? `You're at table ${state.table}` : "Order from your table"}</h1>
          <p>${totals().count ? `Your cart is saved. Log in with your WhatsApp number to order.` : `Log in with your WhatsApp number to see the menu and collect stars.`}</p>
          <form id="phoneForm" novalidate>
            <label for="name">Your name</label>
            <input id="name" autocomplete="given-name" maxlength="40" value="${esc(state.draft?.name || "")}" />
            <label for="phone">WhatsApp number</label>
            <div class="phone"><span>+91</span><input id="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="15" placeholder="10-digit number" value="${esc(state.draft?.phone || "")}" aria-describedby="err" /></div>
            <p class="err" id="err" role="alert"></p>
            <button class="btn btn--orange" type="submit">Get code on WhatsApp</button>
          </form>`}
      </section>
      <aside class="login__side"><img src="images/latte-top.jpg" alt="" /><div><div class="stars__row">${Array.from({ length: STARS_NEEDED }, () => `<span class="on">${STAR}</span>`).join("")}</div><p>Order ${STARS_NEEDED} times in a month and your next visit is ${REWARD_PERCENT}% off.</p></div></aside>
    </div>`;
  },

  tables() {
    return `${trackBar()}${starCard()}
      <div class="head"><div><h1>Hi ${esc(state.user.name.split(" ")[0])}, where are you sitting?</h1><p>Select your table to get started.</p></div>
        <button class="btn btn--cream btn--sm" data-act="print">Print table codes</button></div>
      <div class="tables">${Array.from({ length: TABLES }, (_, i) => `<button class="table" style="--i:${i}" data-table="${i + 1}" aria-label="Select table ${i + 1}">${tableArt(i + 1)}${tent(i + 1, `<span data-qr="${i + 1}"></span>`)}</button>`).join("")}</div>`;
  },

  scan() {
    const camera = !USE_CAMERA || Boolean(navigator.mediaDevices?.getUserMedia);
    return `<div class="narrow scan"><div><h1>Scan the code for table ${state.pick}</h1><p class="lede">Point your phone's camera at this code, or at the one on your table. The menu opens by itself.</p></div>
      <div class="scan__box">${tent(state.pick, `<span class="scan__qr" data-qr="${state.pick}"></span><video id="cam" playsinline muted hidden aria-label="Camera view"></video>`)}</div>
      <p class="err" id="err" role="alert"></p>
      <div class="actions"><button class="btn btn--cream" data-act="tables">Change table</button>${camera ? '<button class="btn btn--orange" data-act="camera">Scan with camera</button>' : ""}</div>
      ${USE_CAMERA ? `<button class="scan__skip" data-act="skipScan">Can't scan? Open the menu here</button>` : ""}</div>`;
  },

  menu() {
    return `${trackBar()}<div class="head"><div><h1>Table ${state.table}</h1><p>Everything is eggless, and our breads are baked in house.</p></div><button class="btn btn--cream btn--sm" data-act="tables">Change table</button></div>
      ${starCard()}
      ${offerStrip()}
      <div class="menu">
        <div>
          <div class="chips">${CATEGORIES.map(([id, l]) => `<a href="#cat-${id}" data-jump="cat-${id}">${l}</a>`).join("")}</div>
          ${CATEGORIES.map(([id, l]) => `<section class="cat" id="cat-${id}"><h2>${l}</h2><div class="items">${MENU.filter((m) => m.cat === id).map((m) => `
            <article class="item"><img src="images/${m.img}" alt="" loading="lazy" /><div class="item__txt"><h3>${m.name}</h3>${m.desc ? `<p>${m.desc}</p>` : ""}<span>${rs(m.price)}</span></div><div data-step="${m.id}">${stepper(m)}</div></article>`).join("")}</div></section>`).join("")}
        </div>
        <aside class="bill" id="bill"></aside>
      </div>
      <div class="bar" id="bar"></div>`;
  },

  cart() {
    const t = totals();
    if (!t.count) return `<div class="narrow"><div><h1>Your cart is empty</h1><p class="lede">Add something you like and it will show up here.</p></div><div class="actions"><button class="btn btn--green" data-act="browse">See the menu</button></div></div>`;
    return `<div class="narrow"><h1>Your cart</h1>
      ${state.user && state.table ? `<div class="at"><span>Table ${state.table}</span><button class="btn btn--cream btn--sm" data-act="cartTable">Change table</button></div>` : ""}
      <section class="card">${t.items.map((i) => `<article class="cart-row"><img src="images/${i.img}" alt="" /><div><h3>${i.name}</h3><span>${rs(i.price * i.qty)}</span></div><div data-step="${i.id}">${stepper(i)}</div></article>`).join("")}
        ${billRows(t)}<p class="offer-note">${nextOffer(t)}.</p></section>
      <div class="actions"><button class="btn btn--cream" data-act="browse">Add more</button><button class="btn btn--orange" data-act="checkout">${!state.user ? "Log in to order" : state.table ? "Proceed to payment" : "Choose your table"}</button></div></div>`;
  },

  profile() {
    const u = state.user, label = { placed: "Placed", preparing: "Being prepared", ready: "Ready", served: "Served", review: "Ask our staff" };
    return `<div class="narrow"><section class="who"><span aria-hidden="true">${esc([...u.name][0].toUpperCase())}</span><div><h1>${esc(u.name)}</h1><p>+91 ${esc(u.phone)}</p></div></section>
      ${starCard()}
      <section class="card"><h2>Recent orders</h2>${state.orders.length ? state.orders.map((o) => `<div class="past"><b>${o.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(", ")}</b><b>${rs(o.total)}</b><small>#${o.number}, ${new Date(o.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, table ${o.table}</small><small>${label[o.status] || ""}</small></div>`).join("") : "<p>No orders yet. Your first one will show up here.</p>"}</section>
      <div class="actions"><button class="btn btn--cream" data-act="logout">Log out</button><button class="btn btn--green" data-act="browse">Order now</button></div></div>`;
  },

  pay() {
    const t = totals();
    return `<div class="narrow"><h1>Payment</h1>
      <section class="card"><h2>Your order, table ${state.table}</h2>
        ${itemRows(t.items)}<hr />${billRows(t)}
        <p class="earn">${STAR}${t.total >= STAR_MIN_ORDER ? "You'll earn a star for this order." : `Add ${rs(STAR_MIN_ORDER - t.total)} more to earn a star.`}</p>
        <p class="offer-note">${nextOffer(t)}.</p>
      </section>
      ${state.config.demoPay ? `<p class="demo"><b>Demo mode:</b> payments aren't connected yet, so no money will be taken.</p>` : `<p>Pay by UPI, card or net banking on the next screen.</p>`}
      <p class="err" id="err" role="alert"></p>
      <div class="actions"><button class="btn btn--cream" data-act="menu">Back to menu</button><button class="btn btn--orange" data-act="paynow">Pay ${rs(t.total)}</button></div></div>`;
  },

  status() {
    const o = state.order;
    const flow = [["placed", "Order placed", "Payment received."], ["preparing", "Being prepared", "Our baristas are on it."], ["ready", "Ready", `On its way to table ${o.table}.`], ["served", "Served", ""]];
    const at = flow.findIndex(([s]) => s === o.status);
    const title = ["Thank you, your order is placed", "We're making it now", "Your order is ready", "Enjoy your order"][at];
    return `<div class="narrow"><div><h1>${title}</h1><p class="lede">Order #${o.number} for table ${o.table}. ${at === 0 ? "We'll start preparing it soon." : ""}</p></div>
      ${spinCard(o)}
      <section class="card"><ol class="track-list">${flow.map(([, l, d], i) => `<li class="${i < at || o.status === "served" ? "done" : i === at ? "now" : ""}"><i></i><div><b>${l}</b><small>${i <= at ? d : ""}</small></div></li>`).join("")}</ol></section>
      <section class="card">${itemRows(o.items)}<hr />${billRows(o)}</section>
      ${o.rewardEarned ? `<p class="won">That's ${STARS_NEEDED} stars. Your next order is ${REWARD_PERCENT}% off.</p>` : o.starEarned ? `<p class="won won--one">${STAR} You earned a star with this order.</p>` : ""}
      ${starCard()}
      <div class="actions"><button class="btn btn--green" data-act="again">Order something else</button></div></div>`;
  },
};

function render() {
  app.innerHTML = (["login", "cart", "profile"].includes(state.view) ? "" : steps()) + views[state.view]();
  paintCart(state.cart); paintProfile(state.user);
  if (state.view === "login") $("#code")?.focus();
  if (state.view === "login" && state.login) countdown();
  if (["tables", "scan"].includes(state.view)) $$("[data-qr]").forEach(async (el) => {
    el.innerHTML = await QRCode.toString(`${state.config.base}/orders.html?table=${el.dataset.qr}`, { type: "svg", margin: 2, color: { dark: "#2f4734", light: "#ffffff" } });
  });
  if (state.view === "menu") renderBill();
}
function go(view, push = true) {
  if (!["login", "cart"].includes(view) && !state.user) { state.next = ["profile", "tables", "status"].includes(view) ? view : ""; view = "login"; }
  if (view === "login" && state.user) view = "tables";
  if (["menu", "pay"].includes(view) && !state.table) view = "tables";
  if (view === "scan" && !state.pick) view = "tables";
  if (view === "pay" && !totals().count) view = "menu";
  if (view === "status" && !state.order) view = "tables";
  if (!["tables", "scan", "login"].includes(view)) state.fromCart = false;
  state.view = view; state.spinning = false;
  if (state.table) remember(state.table);
  clearInterval(poll); clearInterval(tick); stopCamera();
  if (push) history.pushState({ view }, "", location.pathname + (state.table && !["tables", "scan"].includes(view) ? `?table=${state.table}` : "") + (HASH[view] ? "#" + HASH[view] : ""));
  render();
  scrollTo({ top: 0, behavior: "instant" });
  if (view !== "login") app.focus({ preventScroll: true });
  if (view === "menu" && state.cat) { document.getElementById("cat-" + state.cat)?.scrollIntoView({ behavior: "instant" }); state.cat = ""; }
  if (view === "status" || (view === "menu" && NOW[state.order?.status])) poll = setInterval(refresh, 6000);
}

/* ================= Basket ================= */
function renderBill() {
  const t = totals();
  $("#bill").innerHTML = `<h2>Your order</h2>${t.count
    ? `${itemRows(t.items)}<hr />${billRows(t)}
       <p class="earn">${STAR}${t.total >= STAR_MIN_ORDER ? "You'll earn a star" : `${rs(STAR_MIN_ORDER - t.total)} more to earn a star`}</p>
       <p class="offer-note">${nextOffer(t)}</p>
       <button class="btn btn--orange" data-act="pay">Proceed to payment</button>`
    : "<p>Nothing here yet. Add something you like.</p>"}`;
  $$(".offers [data-min]").forEach((d) => d.classList.toggle("got", t.subtotal >= Number(d.dataset.min)));
  const bar = $("#bar");
  bar.classList.toggle("show", t.count > 0);
  bar.innerHTML = t.count ? `<span><b>${rs(t.total)}</b><small>${nextOffer(t)}</small></span><button class="btn btn--orange" data-act="pay">Proceed to payment</button>` : "";
}
function changeQty(id, by) {
  const q = Math.min(Math.max((state.cart[id] || 0) + by, 0), 20);
  if (q) state.cart[id] = q; else delete state.cart[id];
  saveCart(state.cart);
  if (state.view === "cart") {
    render();
    ($(`[data-step="${id}"] [data-qty="${by}"]`) || app).focus({ preventScroll: true });
    return;
  }
  paintCart(state.cart);
  const box = $(`[data-step="${id}"]`);
  box.innerHTML = stepper(MENU.find((m) => m.id === id));
  (box.querySelector(`[data-qty="${by}"]`) || box.querySelector("button")).focus({ preventScroll: true });
  renderBill();
}

/* ================= Log in ================= */
function showError(msg) { const e = $("#err"); if (e) e.textContent = msg; else if (msg) toast(msg); }
async function busy(btn, job) {
  if (btn.disabled) return;
  btn.disabled = true;
  showError("");
  try { await job(); } catch (e) { showError(e.message); } finally { btn.disabled = false; }
}
async function askCode(draft) {
  const r = await call("otp", draft);
  state.login = { phone: draft.phone.replace(/\D/g, "").slice(-10), demoCode: r.demoCode, at: Date.now() };
  render();
}
function countdown() {
  clearInterval(tick);
  const step = () => {
    const b = $("#resend"), left = 30 - Math.floor((Date.now() - state.login?.at) / 1000);
    if (!b || !(left > 0)) { if (b) { b.disabled = false; b.textContent = "Send a new code"; } clearInterval(tick); return; }
    b.disabled = true; b.textContent = `Send a new code in ${left}s`;
  };
  step(); tick = setInterval(step, 1000);
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("[type=submit]");
  if (e.target.id === "phoneForm") {
    state.draft = { name: $("#name").value.trim(), phone: $("#phone").value.trim() };
    busy(btn, () => askCode(state.draft));
  }
  if (e.target.id === "otpForm") busy(btn, async () => {
    state.user = (await call("verify", { phone: state.login.phone, code: $("#code").value.trim() })).user;
    state.login = null;
    await loadOrders();
    const next = state.next; state.next = "";
    go(next || (state.table ? "menu" : "tables"));
  });
});

/* ================= Payment and order status ================= */
async function payNow() {
  const r = await call("orders", { table: state.table, items: lines().map(({ id, qty }) => ({ id, qty })) });
  let proof = {};
  if (r.gateway) {
    if (!window.Razorpay) await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = ok; s.onerror = () => { s.remove(); no(new Error("The payment window didn't load. Please try again.")); };
      document.head.append(s);
    });
    proof = await new Promise((ok, no) => {
      new window.Razorpay({
        key: r.gateway.key, order_id: r.gateway.orderId, name: "Kaapi", description: `Order #${r.order.number}, table ${r.order.table}`,
        prefill: { name: r.gateway.name, contact: r.gateway.contact }, theme: { color: "#3e5a44" },
        handler: ok, modal: { ondismiss: () => no(new Error("Payment wasn't completed. Nothing has been ordered yet.")) },
      }).open();
    });
  }
  const done = await call("pay", { orderId: r.order.id, ...proof });
  state.order = done.order; state.user = done.user;
  state.cart = {}; saveCart(state.cart);
  go("status");
}
async function loadOrders() {
  const r = await call("orders");
  state.user = r.user; state.orders = r.orders;
  const id = state.order?.id;
  state.order = r.orders.find((o) => o.id === id) || r.orders.find((o) => ["placed", "preparing", "ready"].includes(o.status) || (o.spin && !o.prize)) || null;
}
async function refresh() {
  if (state.spinning) return;
  const before = state.order?.status;
  try { await loadOrders(); } catch { return; }
  if (state.spinning || !state.order || state.order.status === before) return;
  if (state.view === "status") render();
  if (state.view === "menu") {
    const bar = $(".track");
    if (bar) bar.outerHTML = trackBar();
    toast(`Order #${state.order.number}: ${(NOW[state.order.status] || "Served").toLowerCase()}`);
  }
}

/* ================= The treat wheel ================= */
async function spin() {
  const { id } = state.order;
  state.spinning = true;
  let won;
  try { won = (await call("spin", { orderId: id })).order; } catch (e) { state.spinning = false; return toast(e.message); }
  const turn = $("#wheelTurn"), i = PRIZES.indexOf(won.prize), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (turn && i >= 0 && !calm) {
    const end = 360 * 6 - i * SLICE + (Math.random() - .5) * SLICE * .6;
    await turn.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${end}deg)` }], { duration: 5000, easing: "cubic-bezier(.12, .75, .1, 1)", fill: "forwards" }).finished;
    await new Promise((r) => setTimeout(r, 900));
  }
  if (state.order?.id === id) state.order = won;
  if (!turn?.isConnected) return;
  state.spinning = false;
  $("#spin").outerHTML = spinCard(won);
  $("#spin h2").focus({ preventScroll: true });
  if (!calm) confetti($("#spin"));
}
function confetti(box) {
  for (let i = 0; i < 36; i++) {
    const c = document.createElement("i");
    c.className = "confetti"; c.style.background = ["#e2763a", "#3e5a44", "#b4c6b0", "#f2b48a"][i % 4];
    box.append(c);
    const x = (Math.random() - .5) * 520, y = -60 - Math.random() * 160;
    c.animate([{ transform: "translate(0, 0)", opacity: 1 }, { transform: `translate(${x * .7}px, ${y}px) rotate(${x}deg)`, opacity: 1, offset: .4 }, { transform: `translate(${x}px, ${220 + y}px) rotate(${x * 3}deg)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 900, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => c.remove();
  }
}

/* ================= Scanning the table's code ================= */
// For now "Scan with camera" opens the chosen table's menu straight away. Set this to true to really scan.
const USE_CAMERA = false;
let stream, scanning = 0;
function stopCamera() { scanning++; stream?.getTracks().forEach((t) => t.stop()); stream = null; }
function openTable(n) { state.table = n; go(state.fromCart ? "cart" : "menu"); }
async function startCamera() {
  stopCamera();
  const run = scanning;
  let got;
  try { got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); } catch {
    throw new Error("We couldn't use the camera. Allow it in your browser, or open the menu with the link below.");
  }
  if (run !== scanning) return got.getTracks().forEach((t) => t.stop()); // they left while the camera was starting
  stream = got;
  const { default: jsQR } = await import("jsqr");
  if (run !== scanning) return;
  const video = $("#cam");
  video.srcObject = stream;
  await video.play();
  if (run !== scanning) return;
  video.hidden = false; $(".scan__qr").hidden = true;
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d", { willReadFrequently: true });
  const look = () => {
    if (run !== scanning) return;
    const w = video.videoWidth, h = video.videoHeight;
    if (w) {
      const k = Math.min(1, 640 / w);
      canvas.width = w * k; canvas.height = h * k;
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      const found = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (found) {
        const n = Number(/\/orders(?:\.html)?\?table=(\d+)$/.exec(found.data)?.[1]);
        if (n >= 1 && n <= TABLES) return openTable(n);
        showError("That isn't one of our table codes.");
      }
    }
    setTimeout(look, 150);
  };
  look();
}

/* ================= Clicks ================= */
const actions = {
  resend: (b) => busy(b, () => askCode(state.draft)).then(() => state.login && countdown()),
  renumber: () => { state.login = null; render(); },
  tables: () => { state.table = 0; go("tables"); },
  camera: (b) => (USE_CAMERA ? busy(b, startCamera) : openTable(state.pick)),
  skipScan: () => openTable(state.pick),
  menu: () => go("menu"),
  cart: () => go("cart"),
  profile: async () => { if (state.user) await loadOrders().catch(() => {}); go("profile"); },
  browse: () => go("menu"),
  cartTable: () => { state.table = 0; go("tables"); state.fromCart = true; },
  checkout: () => {
    if (!state.user) { go("login"); state.next = "cart"; }
    else if (!state.table) { go("tables"); state.fromCart = true; }
    else go("pay");
  },
  pay: () => go("pay"),
  track: () => go("status"),
  spin: (b) => busy(b, spin),
  again: () => { state.table ||= state.order.table; go("menu"); },
  paynow: (b) => busy(b, payNow),
  print: () => window.print(),
  logout: async () => {
    try { await call("logout", {}); } catch (e) { return toast(e.message); }
    Object.assign(state, { user: null, order: null, orders: [], login: null, draft: null, next: "", table: 0 });
    try { sessionStorage.removeItem("kaapi-table"); } catch {}
    go("login");
  },
};
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act],[data-qty],[data-table],[data-jump]");
  if (t?.dataset.qty) changeQty(t.dataset.id, Number(t.dataset.qty));
  else if (t?.dataset.table) {
    state.pick = Number(t.dataset.table);
    $$(".table").forEach((b) => b.classList.toggle("picked", b === t));
    setTimeout(() => { if (state.view === "tables" && t.isConnected) go("scan"); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420);
  } else if (t?.dataset.jump) { e.preventDefault(); document.getElementById(t.dataset.jump).scrollIntoView(); }
  else if (t) {
    if (t.tagName === "A") { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); }
    actions[t.dataset.act]?.(t);
  }
  const nav = $("#nav"), burger = $("#burger");
  const open = e.target.closest("#burger") ? !nav.classList.contains("open") : nav.classList.contains("open") && Boolean(e.target.closest("#nav"));
  nav.classList.toggle("open", open);
  burger.setAttribute("aria-expanded", open);
});
addEventListener("popstate", (e) => { readTable(); go(e.state?.view || fromHash() || (state.table ? "menu" : "tables"), false); });
addEventListener("pageshow", (e) => { if (e.persisted) { state.cart = getCart(); if (state.view) render(); } });

/* ================= Start ================= */
function readTable() {
  const n = Number(new URLSearchParams(location.search).get("table"));
  state.table = Number.isInteger(n) && n >= 1 && n <= TABLES ? n : remembered();
}
/* the table picked earlier in this tab, so the cart still knows it after a visit to the home page */
function remember(n) { try { sessionStorage.setItem("kaapi-table", n); } catch {} }
function remembered() { try { const n = Number(sessionStorage.getItem("kaapi-table")); return n >= 1 && n <= TABLES ? n : 0; } catch { return 0; } }
const HASH = { cart: "cart", profile: "profile", tables: "tables", scan: "tables", status: "order" };
const fromHash = () => ["cart", "profile", "tables", "status"].find((v) => location.hash === "#" + HASH[v]);
async function start() {
  readTable();
  state.cat = new URLSearchParams(location.search).get("cat") || "";
  try {
    const config = await call("config"), me = await call("me");
    state.config = config; state.user = me.user;
    if (me.user) await loadOrders();
  } catch (e) {
    app.innerHTML = `<div class="narrow"><h1>We can't open the menu</h1><p class="lede">${esc(e.message)}</p><div class="actions"><button class="btn btn--green" id="retry">Try again</button></div></div>`;
    $("#retry").onclick = start;
    return;
  }
  go(fromHash() || (!state.user ? "login" : state.table ? "menu" : "tables"), false);
  history.replaceState({ view: state.view }, "");
}
start();
