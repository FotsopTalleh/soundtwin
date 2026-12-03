// Creates demo accounts on a running dev server: two twins who match, so you can try matches and chat.
// Usage: node scripts/seed-demo.mjs [baseUrl]
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const B = process.argv[2] ?? "http://localhost:3000";
const db = new DatabaseSync(path.join(process.cwd(), "data", "soundtwin.db"));

async function call(cookie, method, url, body, ip) {
  const r = await fetch(B + url, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": ip, ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = r.headers.get("set-cookie");
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: set ? set.split(";")[0] : cookie };
}

const people = [
  {
    email: "jake@demo.dev", name: "Jake", ip: "10.1.0.2",
    profile: {"me":{"city":"Wichita","country":"United States","wrappedAge":29,"actualAge":31,"starSign":"Aries","joinedMonth":"2015-05","topArtists":["Bad Bunny","Jovi","Ayra Starr","Tems","Drake","Rema","Kendrick Lamar","SZA","Burna Boy","Asake"]},"twin":{"city":"Lagos","country":"Nigeria","age":24,"starSign":"Leo","usuallyListens":"Evening","joinedMonth":"2018-03"},"connection":{"artistFrom":"Jovi","artistTo":"Ayra Starr","sharedTopArtists":24,"song":"DtMF","songArtist":"Bad Bunny","playCount":19}},
  },
  {
    email: "amara@demo.dev", name: "Amara", ip: "10.1.0.1",
    profile: {"me":{"city":"Lagos","country":"Nigeria","wrappedAge":24,"actualAge":26,"starSign":"Leo","joinedMonth":"2018-03","topArtists":["Ayra Starr","Jovi","Bad Bunny","Burna Boy","Tems","Rema","Wizkid","SZA","Asake","Davido","Drake"]},"twin":{"city":"Wichita","country":"USA","age":29,"starSign":"Aries","usuallyListens":"Afternoon","joinedMonth":"2015-05"},"connection":{"artistFrom":"Ayra Starr","artistTo":"Jovi","sharedTopArtists":24,"song":"DtMF","songArtist":"Bad Bunny","playCount":19}},
  },
];

for (const p of people) {
  let r = await call(null, "POST", "/api/auth/signup", { email: p.email, password: "password123", displayName: p.name, confirm18: true }, p.ip);
  if (r.status === 409) r = await call(null, "POST", "/api/auth/login", { email: p.email, password: "password123" }, p.ip);
  if (r.status !== 200) throw new Error(`${p.email}: ${JSON.stringify(r.json)}`);
  db.prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE email = ?").run(p.email);
  const s = await call(r.cookie, "POST", "/api/profile", p.profile, p.ip);
  console.log(`${p.email}: profile saved, matches found: ${s.json.found}`);
}
console.log("\nDemo accounts (password: password123): amara@demo.dev, jake@demo.dev");
