/* ================= Helpers ================= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ================= Popular drinks ================= */
const DRINKS = {
  coffee: [
    { name: "Latte", desc: "Soft, creamy, double shot", price: "220", size: "350 ml", img: "latte-top.jpg" },
    { name: "Cappuccino", desc: "Velvety foam, cocoa notes", price: "200", size: "250 ml", img: "insta-8.jpg" },
    { name: "Flat White", desc: "Ristretto with silky milk", price: "230", size: "200 ml", img: "latte-art.jpg" },
    { name: "Americano", desc: "Bright, clean, long black", price: "170", size: "300 ml", img: "insta-10.jpg" },
  ],
  tea: [
    { name: "Matcha Latte", desc: "Ceremonial matcha, oat milk", price: "280", size: "350 ml", img: "g-matcha.jpg" },
    { name: "Iced Matcha", desc: "Whisked to order, over ice", price: "290", size: "400 ml", img: "t-matcha.jpg" },
    { name: "Earl Grey", desc: "Bergamot black tea", price: "160", size: "400 ml", img: "t-earl.jpg" },
    { name: "Chamomile", desc: "Calm, floral, caffeine free", price: "160", size: "400 ml", img: "t-chamomile.jpg" },
  ],
  cold: [
    { name: "Iced Latte", desc: "Espresso, milk, lots of ice", price: "240", size: "400 ml", img: "p-iced.jpg" },
    { name: "Cold Brew", desc: "Steeped for 18 hours", price: "250", size: "350 ml", img: "cold-brew.jpg" },
    { name: "Iced Americano", desc: "Crisp, bold, refreshing", price: "190", size: "400 ml", img: "sip.jpg" },
    { name: "Affogato", desc: "Vanilla gelato, hot espresso", price: "300", size: "1 scoop", img: "i-affogato.jpg" },
  ],
};
const drinksGrid = $("#drinksGrid");
const tabs = $$(".tab"), tabPill = $(".tabs__pill");
function renderDrinks(cat) {
  drinksGrid.innerHTML = DRINKS[cat].map((d, i) => `
    <article class="dcard" style="--i:${i}">
      <div class="dcard__img">
        <img src="images/${d.img}" alt="${d.name}" loading="lazy" />
      </div>
      <h3>${d.name}</h3>
      <p>${d.desc}</p>
      <div class="dcard__foot">
        <div><b>₹${d.price}</b><small>${d.size}</small></div>
        <button class="dcard__add" data-add="${d.name}" aria-label="Add ${d.name} to order"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg></button>
      </div>
    </article>`).join("");
}
function movePill(tab) {
  tabPill.style.width = `${tab.offsetWidth}px`;
  tabPill.style.transform = `translateX(${tab.offsetLeft}px)`;
}
tabs.forEach((tab) => tab.addEventListener("click", () => {
  if (tab.getAttribute("aria-selected") === "true") return;
  tabs.forEach((t) => t.setAttribute("aria-selected", t === tab));
  movePill(tab);
  renderDrinks(tab.dataset.cat);
}));
renderDrinks("coffee");
movePill(tabs[0]);
addEventListener("resize", () => movePill($(".tab[aria-selected='true']")));
document.fonts && document.fonts.ready.then(() => movePill($(".tab[aria-selected='true']")));

/* ================= Cart & likes ================= */
const toastEl = $("#toast");
let toastT;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("show"), 2400);
}
function pop(el) {
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-add]");
  if (!b) return;
  pop(b);
  toast(`${b.dataset.add} added to your order`);
});
$("#subForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget, input = $("#subEmail", form);
  if (!input.checkValidity() || !input.value) {
    form.classList.remove("err"); void form.offsetWidth; form.classList.add("err");
    input.focus();
    return;
  }
  input.value = "";
  toast("Thanks! You're on the list.");
});
/* ================= Header ================= */
const navLinks = $$(".nav a:not(.btn)");
const sections = navLinks.map((a) => $(a.getAttribute("href")));
function onScroll() {
  // the link whose section top most recently crossed 45% of the viewport (nav order != page order)
  let cur = -1, best = -Infinity;
  sections.forEach((s, i) => {
    const t = s ? s.getBoundingClientRect().top : Infinity;
    if (t < innerHeight * 0.45 && t > best) { best = t; cur = i; }
  });
  const prev = navLinks.findIndex((a) => a.classList.contains("active"));
  navLinks.forEach((a, i) => a.classList.toggle("active", i === cur));
  if (prev !== cur && !hovering) moveInd(navLinks[cur]);
  header.classList.toggle("scrolled", scrollY > 24);
}

/* sliding pill behind the nav links */
const header = $("#header"), navInd = $(".nav__ind");
let hovering = false;
function moveInd(link) {
  navLinks.forEach((a) => a.classList.toggle("lit", a === link));
  if (!link || !link.offsetWidth) { navInd.style.opacity = 0; return; }
  navInd.style.opacity = 1;
  navInd.style.width = `${link.offsetWidth}px`;
  navInd.style.transform = `translateX(${link.offsetLeft}px)`;
}
navLinks.forEach((a) => a.addEventListener("mouseenter", () => { hovering = true; moveInd(a); }));
$("#nav").addEventListener("mouseleave", () => { hovering = false; moveInd($(".nav a.active")); });
addEventListener("resize", () => moveInd($(".nav a.active")));
addEventListener("scroll", onScroll, { passive: true });
onScroll();

const burger = $("#burger"), nav = $("#nav");
burger.addEventListener("click", () => burger.setAttribute("aria-expanded", nav.classList.toggle("open")));
$$(".nav a").forEach((a) => a.addEventListener("click", () => { nav.classList.remove("open"); burger.setAttribute("aria-expanded", false); }));
document.addEventListener("click", (e) => {
  if (nav.classList.contains("open") && !e.target.closest("#nav, #burger")) {
    nav.classList.remove("open");
    burger.setAttribute("aria-expanded", false);
  }
});

/* ================= Reviews slider (3 cards, auto) ================= */
const revTrack = $("#revTrack");
if (revTrack) {
  const cards = [...revTrack.children], total = cards.length;
  cards.forEach((card) => { const copy = card.cloneNode(true); copy.setAttribute("aria-hidden", "true"); revTrack.appendChild(copy); });
  let idx = 0, timer;
  const stepSize = () => cards[0].offsetWidth + parseFloat(getComputedStyle(revTrack).columnGap);
  const place = (animate) => {
    revTrack.style.transition = animate ? "" : "none";
    revTrack.style.transform = `translateX(${-idx * stepSize()}px)`;
    if (!animate) void revTrack.offsetWidth;
  };
  revTrack.addEventListener("transitionend", (e) => { if (e.target === revTrack && idx >= total) { idx = 0; place(false); } });
  const play = () => { clearInterval(timer); timer = setInterval(() => { idx++; place(true); }, 3200); };
  const box = revTrack.parentElement;
  box.addEventListener("mouseenter", () => clearInterval(timer));
  box.addEventListener("mouseleave", play);
  addEventListener("resize", () => place(false));
  play();
}

/* ================= Reveal ================= */
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add("in");
  io.unobserve(e.target);
}), { threshold: 0.08 });
$$("[data-reveal]").forEach((el) => io.observe(el));

/* ================= Opening: the bean splits ================= */
const intro = $("#intro");
const halves = $$(".intro__half");
const introBeans = $$(".intro__bean");
function tearEdge() {
  const pts = [];
  for (let y = 0; y <= 100; y += 2.5) pts.push(50 + Math.sin(y / 7) * 0.9 + rand(-1.4, 1.4));
  const edge = (dx) => pts.map((x, i) => `${(x + dx).toFixed(2)}% ${i * 2.5}%`).join(", ");
  halves[0].style.clipPath = `polygon(0% 0%, ${edge(0.25)}, 0% 100%)`;
  halves[1].style.clipPath = `polygon(100% 0%, ${edge(-0.25)}, 100% 100%)`;
}
function burst(container, count, spread) {
  for (let i = 0; i < count; i++) {
    const c = document.createElement("span");
    c.className = "crumb";
    const size = rand(4, 13);
    c.style.width = `${size}px`;
    c.style.height = `${size * rand(0.6, 1.1)}px`;
    container.appendChild(c);
    const ang = rand(0, Math.PI * 2), dist = rand(spread * 0.4, spread);
    c.animate([
      { transform: "translate(-50%, -50%) rotate(0deg)", opacity: 1 },
      { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist + 60}px) rotate(${rand(-540, 540)}deg)`, opacity: 0 },
    ], { duration: rand(900, 1500), easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" });
  }
}
const pageLoaded = new Promise((res) => {
  if (document.readyState === "complete") res();
  else addEventListener("load", res, { once: true });
  setTimeout(res, 4000);
});
function finishIntro() {
  document.body.classList.remove("intro-running");
  document.body.classList.add("intro-done");
}
async function runIntro() {
  if (reduceMotion) { intro.remove(); finishIntro(); return; }
  tearEdge();
  const bar = $("#introBar").animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
    { duration: 1400, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" }).finished;
  await Promise.all([bar, pageLoaded, document.fonts ? document.fonts.ready : null]);
  intro.classList.add("splitting");
  introBeans.forEach((b) => b.animate(
    [{ transform: "rotate(0)" }, { transform: "rotate(-5deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(0)" }],
    { duration: 360, easing: "ease-in-out" }));
  await wait(360);
  burst($("#introCrumbs"), 24, Math.min(innerWidth * 0.3, 300));
  const crack = { duration: 500, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" };
  halves[0].animate([{ transform: "translateX(0)" }, { transform: "translateX(-3.5vw)" }], crack);
  halves[1].animate([{ transform: "translateX(0)" }, { transform: "translateX(3.5vw)" }], crack);
  await wait(560);
  finishIntro();
  const open = { duration: 1150, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" };
  halves[0].animate([{ transform: "translateX(-3.5vw)" }, { transform: "translateX(-80vw) rotate(-5deg)" }], open);
  const last = halves[1].animate([{ transform: "translateX(3.5vw)" }, { transform: "translateX(80vw) rotate(5deg)" }], open);
  await last.finished;
  intro.remove();
}
runIntro();
