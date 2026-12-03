// Sends one test email with the SMTP settings from .env.local. Usage: npm run mail:test you@example.com
import fs from "node:fs";
import nodemailer from "nodemailer";

for (const line of fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
const to = process.argv[2];
const { SMTP_HOST, SMTP_PORT = "587", SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
if (!to) { console.error("Usage: npm run mail:test you@example.com"); process.exit(1); }
for (const [k, v] of Object.entries({ SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM })) if (!v) { console.error(`Missing ${k} in .env.local`); process.exit(1); }

const t = nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT), secure: Number(SMTP_PORT) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
try {
  await t.verify();
  console.log("✓ Logged in to", SMTP_HOST);
  const info = await t.sendMail({ from: MAIL_FROM, to, subject: "Soundtwin test email", text: "If you can read this, email is set up correctly." });
  console.log("✓ Sent:", info.messageId, "\nCheck the inbox (and spam folder) of", to);
} catch (e) {
  console.error("✗", e.message);
  if (/auth|535|credentials/i.test(e.message)) console.error("  -> SMTP_USER must be the Brevo 'Login' and SMTP_PASS an SMTP key (not your account password or an API key).");
  if (/sender|from/i.test(e.message)) console.error("  -> MAIL_FROM must be a sender verified in Brevo -> Senders, domains, IPs.");
  if (/ip|unauthori[sz]ed/i.test(e.message)) console.error("  -> Brevo blocked this IP. Add it under Security -> Authorized IPs, or leave IP blocking off.");
  process.exit(1);
}
