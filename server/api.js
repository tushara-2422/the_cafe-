/* Kaapi ordering API. Plain Node, no framework. See .env.example for the keys. */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, resolve } from "node:path";
import { MENU, TABLES, STARS_NEEDED, STAR_MIN_ORDER, SPIN_MIN_ORDER, PRIZES, discountFor } from "../menu-data.js";

const MIN = 60_000, DAY = 24 * 60 * MIN;
const OTP_LIFE = 5 * MIN, RESEND_WAIT = 30_000, SESSION_LIFE = 30 * DAY;
const FLOW = ["placed", "preparing", "ready", "served"];

const sha = (s) => createHash("sha256").update(s).digest("hex");
const same = (a, b) => timingSafeEqual(Buffer.from(sha(String(a))), Buffer.from(sha(String(b))));
const monthNow = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7);
class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function lanAddress() {
  const all = Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|wsl|docker|vmware|loopback/i.test(name))
    .flatMap(([, list]) => list).filter((n) => n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254."));
  return (all.find((n) => /^192\.168\./.test(n.address)) || all[0])?.address;
}

export function createApi({ dev = false } = {}) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const env = process.env;
  const allowDemo = dev || env.DEMO_MODE === "true";
  const whatsapp = Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID && env.WHATSAPP_TEMPLATE);
  const razorpay = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const pin = env.KITCHEN_PIN || (allowDemo ? "1234" : "");

  /* ---------- storage: one JSON file ---------- */
  const file = resolve(env.DATA_FILE || "data/kaapi-db.json");
  const db = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { users: {}, sessions: {}, orders: [], nextOrder: 101 };
  function save() {
    mkdirSync(dirname(file), { recursive: true });
    const text = JSON.stringify(db, null, 1);
    writeFileSync(file + ".tmp", text);
    try { renameSync(file + ".tmp", file); } catch { writeFileSync(file, text); } // OneDrive can briefly lock the file
  }

  /* ---------- rate limits (memory) ---------- */
  const hits = new Map();
  function limit(key, max, windowMs, msg) {
    const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) throw new Fail(429, msg);
    list.push(now); hits.set(key, list);
    if (hits.size > 5000) hits.clear();
  }

  /* ---------- users, stars ---------- */
  const otps = new Map();
  const cookieToken = (req) => /(?:^|;\s*)kaapi=([a-f0-9]{64})/.exec(req.headers.cookie || "")?.[1];
  function currentUser(req) {
    const t = cookieToken(req), s = t && db.sessions[sha(t)];
    return s && s.until > Date.now() ? db.users[s.phone] : null;
  }
  function needUser(req) {
    const u = currentUser(req);
    if (!u) throw new Fail(401, "Please log in again.");
    return u;
  }
  function rollMonth(u) { if (u.month !== monthNow()) { u.month = monthNow(); u.stars = 0; } }
  const publicUser = (u) => { rollMonth(u); return { name: u.name, phone: u.phone, stars: u.stars, rewards: u.rewards }; };
  const publicOrder = ({ id, number, table, items, subtotal, discount, percent, usedReward, total, status, starEarned, rewardEarned, spin, prize, createdAt, paidAt }) =>
    ({ id, number, table, items, subtotal, discount, percent, usedReward, total, status, starEarned, rewardEarned, spin, prize, createdAt, paidAt });

  async function sendWhatsApp(phone, code) {
    const r = await fetch(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION || "v23.0"}/${env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST", signal: AbortSignal.timeout(12_000),
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: "91" + phone, type: "template",
        template: {
          name: env.WHATSAPP_TEMPLATE, language: { code: env.WHATSAPP_TEMPLATE_LANG || "en_US" },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
          ],
        },
      }),
    }).catch((e) => ({ ok: false, status: e.name }));
    if (!r.ok) {
      console.error("[kaapi] WhatsApp send failed:", r.status, r.text ? await r.text() : "");
      throw new Fail(502, "We couldn't send the WhatsApp code. Please try again in a minute.");
    }
  }

  const readPhone = (v) => {
    const p = String(v || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(p)) throw new Fail(400, "Enter a valid 10-digit WhatsApp number.");
    return p;
  };

  function markPaid(order, user, paymentId) {
    order.status = "placed"; order.paidAt = Date.now(); order.paymentId = paymentId;
    if (user.hold === order.id) { user.rewards--; user.hold = null; }
    rollMonth(user);
    order.spin = order.subtotal >= SPIN_MIN_ORDER;
    if (order.total >= STAR_MIN_ORDER) {
      order.starEarned = true;
      user.stars++;
      if (user.stars >= STARS_NEEDED) { user.stars = 0; user.rewards++; order.rewardEarned = true; }
    }
    save();
  }

  function needPin(req) {
    if (!pin) throw new Fail(503, "Set KITCHEN_PIN on the server first.");
    const key = "pin" + req.socket.remoteAddress;
    if ((hits.get(key) || []).filter((t) => Date.now() - t < 10 * MIN).length >= 10) throw new Fail(429, "Too many wrong PINs. Wait 10 minutes.");
    if (!same(req.headers["x-kitchen-pin"] || "", pin)) {
      limit(key, 10, 10 * MIN, "Too many wrong PINs. Wait 10 minutes.");
      throw new Fail(401, "Wrong PIN.");
    }
  }

  const routes = {
    "GET /api/config": (req) => {
      const host = req.headers.host || "localhost", [name, port] = host.split(":");
      let base = env.PUBLIC_URL?.replace(/\/$/, "");
      if (!base) {
        const proto = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
        const local = /^(localhost|127\.)/.test(name);
        base = `${proto}://${local ? `${lanAddress() || name}${port ? ":" + port : ""}` : host}`;
      }
      return { base, demoOtp: !whatsapp && allowDemo, demoPay: !razorpay && allowDemo };
    },

    "GET /api/me": (req) => { const u = currentUser(req); return { user: u ? publicUser(u) : null }; },

    "POST /api/otp": async (req, body) => {
      const name = String(body.name || "").trim().slice(0, 40), phone = readPhone(body.phone);
      if (name.length < 2) throw new Fail(400, "Please enter your name.");
      if (!whatsapp && !allowDemo) throw new Fail(503, "WhatsApp login isn't set up yet. Please ask our staff.");
      const old = otps.get(phone);
      if (old && Date.now() - old.sentAt < RESEND_WAIT) throw new Fail(429, "Please wait a few seconds before asking for another code.");
      limit("otp" + phone, 5, 60 * MIN, "Too many codes requested. Please try again in an hour.");
      limit("otpip" + req.socket.remoteAddress, 60, 60 * MIN, "Too many codes requested. Please try again later.");
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      otps.set(phone, { hash: sha(phone + code), name, tries: 0, sentAt: Date.now() });
      if (!whatsapp) return { sent: true, demoCode: code };
      try { await sendWhatsApp(phone, code); } catch (e) { otps.delete(phone); throw e; }
      return { sent: true };
    },

    "POST /api/verify": (req, body, res) => {
      const phone = readPhone(body.phone), o = otps.get(phone);
      if (!o || Date.now() - o.sentAt > OTP_LIFE) throw new Fail(400, "That code has expired. Please ask for a new one.");
      if (o.tries >= 5) throw new Fail(429, "Too many wrong tries. Please ask for a new code.");
      o.tries++;
      if (!same(o.hash, sha(phone + String(body.code || "")))) throw new Fail(400, "That code isn't right. Please check and try again.");
      otps.delete(phone);
      const u = db.users[phone] ||= { phone, stars: 0, rewards: 0, month: monthNow(), hold: null, since: Date.now() };
      u.name = o.name;
      const token = randomBytes(32).toString("hex");
      for (const k in db.sessions) if (db.sessions[k].until < Date.now()) delete db.sessions[k];
      db.sessions[sha(token)] = { phone, until: Date.now() + SESSION_LIFE };
      save();
      const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
      res.setHeader("Set-Cookie", `kaapi=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_LIFE / 1000}${secure}`);
      return { user: publicUser(u) };
    },

    "POST /api/logout": (req, body, res) => {
      const t = cookieToken(req);
      if (t) { delete db.sessions[sha(t)]; save(); }
      res.setHeader("Set-Cookie", "kaapi=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
      return { ok: true };
    },

    "GET /api/orders": (req) => {
      const u = needUser(req);
      return { user: publicUser(u), orders: db.orders.filter((o) => o.phone === u.phone && o.paidAt).slice(-10).reverse().map(publicOrder) };
    },

    "POST /api/orders": async (req, body) => {
      const u = needUser(req), table = Number(body.table);
      if (!Number.isInteger(table) || table < 1 || table > TABLES) throw new Fail(400, "Please choose your table first.");
      if (!razorpay && !allowDemo) throw new Fail(503, "Online payment isn't set up yet. Please pay at the counter.");
      if (!Array.isArray(body.items) || !body.items.length || body.items.length > MENU.length) throw new Fail(400, "Your order is empty.");
      const items = [...new Map(body.items.map((i) => [i?.id, i])).values()].map((i) => {
        const m = MENU.find((x) => x.id === i?.id), qty = Number(i?.qty);
        if (!m || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new Fail(400, "Something in your order has changed. Please check it again.");
        return { id: m.id, name: m.name, price: m.price, qty };
      });
      limit("order" + u.phone, 20, 60 * MIN, "Too many checkouts started. Please wait a while.");
      // an unfinished checkout gives its reward back to this one
      for (const o of db.orders) if (o.phone === u.phone && o.status === "pending") o.status = "cancelled";
      u.hold = null;
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const { percent, usedReward, discount } = discountFor(subtotal, u.rewards);
      const order = { id: randomBytes(8).toString("hex"), number: db.nextOrder++, phone: u.phone, name: u.name, table, items, subtotal, discount, percent, usedReward, total: subtotal - discount, status: "pending", createdAt: Date.now() };
      if (usedReward) u.hold = order.id;
      db.orders.push(order);
      save();
      if (!razorpay) return { order: publicOrder(order), demo: true };
      const r = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST", signal: AbortSignal.timeout(12_000),
        headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64") },
        body: JSON.stringify({ amount: order.total * 100, currency: "INR", receipt: order.id }),
      }).catch((e) => ({ ok: false, status: e.name }));
      if (!r.ok) { console.error("[kaapi] Razorpay order failed:", r.status); throw new Fail(502, "We couldn't start the payment. Please try again."); }
      order.gatewayId = (await r.json()).id;
      save();
      return { order: publicOrder(order), gateway: { key: env.RAZORPAY_KEY_ID, orderId: order.gatewayId, name: u.name, contact: "+91" + u.phone } };
    },

    "POST /api/pay": (req, body) => {
      const u = needUser(req), order = db.orders.find((o) => o.id === body.orderId && o.phone === u.phone);
      if (!order) throw new Fail(404, "We can't find that order.");
      if (order.paidAt) return { order: publicOrder(order), user: publicUser(u) };
      if (razorpay) {
        const expected = createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(`${order.gatewayId}|${body.razorpay_payment_id}`).digest("hex");
        if (!order.gatewayId || !same(expected, body.razorpay_signature || "")) throw new Fail(400, "We couldn't confirm that payment. If money was taken, please show this to our staff.");
      } else if (!allowDemo) throw new Fail(503, "Online payment isn't set up yet.");
      if (order.status !== "pending") {
        order.status = "review"; order.paymentId = body.razorpay_payment_id; save();
        throw new Fail(409, `You started a newer checkout, so please show order #${order.number} to our staff.`);
      }
      markPaid(order, u, razorpay ? body.razorpay_payment_id : "demo");
      return { order: publicOrder(order), user: publicUser(u) };
    },

    "POST /api/spin": (req, body) => {
      const u = needUser(req), order = db.orders.find((o) => o.id === body.orderId && o.phone === u.phone && o.paidAt);
      if (!order?.spin) throw new Fail(400, "This order doesn't have a spin.");
      if (!order.prize) { order.prize = PRIZES[randomInt(PRIZES.length)]; save(); } // one spin only: asking again gives the same treat
      return { order: publicOrder(order) };
    },

    "GET /api/kitchen": (req) => {
      needPin(req);
      return { orders: db.orders.filter((o) => (o.paidAt && o.status !== "served" && o.status !== "resolved") || (o.prize && !o.prizeGiven) || o.status === "review").map((o) => ({ ...publicOrder(o), name: o.name })) };
    },
    "POST /api/kitchen": (req, body) => {
      needPin(req);
      const o = db.orders.find((x) => x.id === body.id), i = o ? FLOW.indexOf(o.status) : -1;
      if (o?.status === "review") o.status = "resolved";
      else if (o?.status === "served" && o.prize && !o.prizeGiven) o.prizeGiven = true; // they spun after the food was served
      else if (i < 0 || i === FLOW.length - 1) throw new Fail(400, "That order can't be moved on.");
      else if (o.status === body.from) { // a double tap won't skip a step
        o.status = FLOW[i + 1];
        if (o.status === "served" && o.prize) o.prizeGiven = body.prize === o.prize;
      }
      save();
      return { ok: true };
    },
  };

  async function readBody(req) {
    if (!/^application\/json/.test(req.headers["content-type"] || "")) throw new Fail(415, "Send JSON.");
    let text = "";
    for await (const chunk of req) { text += chunk; if (text.length > 20_000) throw new Fail(413, "Too large."); }
    try { const v = JSON.parse(text || "{}"); return v && typeof v === "object" ? v : {}; } catch { throw new Fail(400, "Bad JSON."); }
  }

  return async function api(req, res, next) {
    const path = (req.url || "").split("?")[0];
    if (!path.startsWith("/api/")) return next();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      const route = Object.hasOwn(routes, `${req.method} ${path}`) && routes[`${req.method} ${path}`];
      if (!route) throw new Fail(404, "Not found.");
      const body = req.method === "POST" ? await readBody(req) : null;
      res.end(JSON.stringify(await route(req, body, res)));
    } catch (e) {
      if (!(e instanceof Fail)) console.error("[kaapi]", e);
      res.statusCode = e.status || 500;
      res.end(JSON.stringify({ error: e instanceof Fail ? e.message : "Something went wrong. Please try again." }));
    }
  };
}
