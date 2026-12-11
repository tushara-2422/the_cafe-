/* Talks to the ordering server. If the site is opened somewhere that has no ordering
   server at all, the same steps run as a demo inside this browser (see demo-api.js). */
let mode; // "server" | "demo"
async function findMode() {
  let r;
  try { r = await fetch("/api/config"); } catch { throw offline(); }
  if (/json/.test(r.headers.get("content-type") || "")) return (mode = "server");
  // a page instead of data, or "not found", means there is no ordering server here.
  // Any other answer is a real server having trouble, and must never turn into a demo.
  if (r.ok || r.status === 404) return (mode = "demo");
  throw offline();
}
const offline = () => new Error("We can't reach the café right now. Check your connection and try again.");

export async function api(path, body, headers = {}) {
  if (!mode) await findMode();
  if (mode === "demo") return (await import("./demo-api.js")).demoApi(path, body, headers);
  let r, data;
  try {
    r = await fetch("/api/" + path, body ? { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) } : { headers });
    data = await r.json();
  } catch { throw offline(); }
  if (!r.ok) throw Object.assign(new Error(data.error), { status: r.status });
  return data;
}
