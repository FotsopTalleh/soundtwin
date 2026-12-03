import "server-only";
import { db } from "./db";
import { appUrl } from "./env";
import { enqueueEmail } from "./mail";
import { hit } from "./ratelimit";
import { issueToken, unsubscribeToken } from "./tokens";
import { runMatchingFor, type Breakdown } from "./matching";
import { STRONG_MATCH } from "./constants";
import { norm } from "./normalize";
import { notify } from "./notifications";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Recipient = { id: number; email: string; display_name: string; notify_matches: number; email_verified_at: string | null };

function recipient(userId: number): Recipient | undefined {
  return db
    .prepare("SELECT id, email, display_name, notify_matches, email_verified_at FROM users WHERE id = ?")
    .get(userId) as Recipient | undefined;
}

/** Dark, on-brand layout that works in Gmail, Outlook and Apple Mail (tables + inline styles). */
function layout(opts: { heading: string; accent: string; bodyHtml: string; cta?: { label: string; url: string }; footerHtml?: string }) {
  const { heading, accent, bodyHtml, cta, footerHtml } = opts;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"></head>
<body style="margin:0;padding:0;background:#141414;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#141414;padding:32px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#1b1b1b;border-radius:24px;border:1px solid #2a2a2a;">
<tr><td style="height:6px;border-radius:24px 24px 0 0;background:linear-gradient(90deg,#7b61ff,#8ce9f3,#c9f269,#ff6f61);background-color:#7b61ff;"></td></tr>
<tr><td style="padding:32px 28px 8px;font-family:Arial,Helvetica,sans-serif;">
  <p style="margin:0 0 18px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#8a8a8a;">Soundtwin</p>
  <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;font-weight:900;color:${accent};">${heading}</h1>
  <div style="font-size:15px;line-height:1.6;color:#d9d6ea;">${bodyHtml}</div>
</td></tr>
${cta ? `<tr><td style="padding:16px 28px 8px;"><a href="${esc(cta.url)}" style="display:inline-block;background:#ffffff;color:#111111;font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:15px;text-decoration:none;padding:14px 28px;border-radius:999px;">${esc(cta.label)}</a></td></tr>` : ""}
<tr><td style="padding:24px 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777;">
  ${footerHtml ?? ""}
  <p style="margin:8px 0 0;">Soundtwin is an unofficial fan project, not affiliated with Spotify.</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

// ---------- Account emails ----------

export function sendVerificationEmail(userId: number) {
  const u = recipient(userId);
  if (!u || u.email_verified_at) return;
  const url = `${appUrl()}/verify?token=${issueToken(userId, "verify_email")}`;
  enqueueEmail({
    to: u.email,
    subject: "Confirm your email to start finding your twin",
    html: layout({
      heading: "One quick step",
      accent: "#a79bff",
      bodyHtml: `<p style="margin:0 0 12px;">Hey ${esc(u.display_name)}, confirm this is your email so we can tell you the moment we find your audio twin.</p>
                 <p style="margin:0;color:#9a97ad;">We only match verified accounts, which keeps fake profiles out.</p>`,
      cta: { label: "Confirm my email", url },
      footerHtml: `<p style="margin:0;">This link expires in 48 hours. If you didn't sign up, ignore this email.</p>`,
    }),
    text: `Hey ${u.display_name},\n\nConfirm your email to start matching:\n${url}\n\nThis link expires in 48 hours. If you didn't sign up, ignore this email.`,
  });
}

export function sendPasswordResetEmail(userId: number) {
  const u = recipient(userId);
  if (!u) return;
  const url = `${appUrl()}/reset-password?token=${issueToken(userId, "reset_password")}`;
  enqueueEmail({
    to: u.email,
    subject: "Reset your Soundtwin password",
    html: layout({
      heading: "Reset your password",
      accent: "#c9f269",
      bodyHtml: `<p style="margin:0;">Someone (hopefully you) asked to reset the password for this account. The link works once and expires in 1 hour.</p>`,
      cta: { label: "Choose a new password", url },
      footerHtml: `<p style="margin:0;">Didn't ask for this? Ignore this email and your password stays the same.</p>`,
    }),
    text: `Reset your password (works once, expires in 1 hour):\n${url}\n\nDidn't ask for this? Ignore this email.`,
  });
}

// ---------- Match emails ----------

type Other = { city: string; country: string; star_sign: string };

/** Plain-language reasons for a match, strongest first. Used in emails. */
export function matchReasons(b: Breakdown, other: Other): string[] {
  const r: string[] = [];
  if (b.fingerprintMatch) r.push(`Your "How you're connected" cards are identical: same artist hop, same song, same play count.`);
  else if (b.connection >= 20) r.push(`Your "How you're connected" cards mostly match (same song or artists).`);
  else if (b.connection > 0) r.push(`Parts of your "How you're connected" cards line up.`);
  if (b.sharedArtists.length) {
    const list = b.sharedArtists.slice(0, 5).join(", ");
    const more = b.sharedArtists.length > 5 ? ` and ${b.sharedArtists.length - 5} more` : "";
    r.push(`You both listed ${b.sharedArtists.length} of the same top artist${b.sharedArtists.length > 1 ? "s" : ""}: ${list}${more}.`);
  }
  r.push(
    b.distanceKm != null
      ? `They're in ${other.city}, ${other.country}, ${b.distanceKm <= 15 ? "right where" : `about ${b.distanceKm} km from where`} Spotify placed your twin.`
      : `They're in ${other.city}, ${other.country}, matching the location on your twin card.`,
  );
  r.push(`Star signs line up both ways (they're ${/^[AEIOU]/.test(other.star_sign) ? "an" : "a"} ${other.star_sign}).`);
  if (b.age >= 6) r.push(`Their listening age matches the age on your twin card.`);
  else if (b.age > 0) r.push(`Their age is within a year of your twin card.`);
  if (b.joined >= 10) r.push(`They joined Spotify the same month your twin card shows.`);
  else if (b.joined > 0) r.push(`They joined Spotify around the time your twin card shows.`);
  return r;
}

async function footerFor(u: Recipient) {
  const unsub = `${appUrl()}/unsubscribe?token=${await unsubscribeToken(u.id)}`;
  return {
    unsub,
    html: `<p style="margin:0;">You're getting this because match emails are on. <a href="${esc(unsub)}" style="color:#a79bff;">Turn them off</a> or change it in <a href="${esc(appUrl())}/settings" style="color:#a79bff;">Settings</a>.</p>`,
    text: `Turn off match emails: ${unsub}`,
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

function canNotify(u: Recipient | undefined): u is Recipient {
  if (!u || !u.notify_matches || !u.email_verified_at) return false;
  return hit("matchEmailsPerUserDay", u.id).ok; // cap so a burst of candidates doesn't flood an inbox
}

/** "We may have found your twin": sent to both people when a new candidate appears. */
export async function sendMatchFoundEmail(userId: number, otherId: number, score: number, b: Breakdown, matchId?: number) {
  const other = db.prepare("SELECT city, country, star_sign FROM profiles WHERE user_id = ?").get(otherId) as Other | undefined;
  if (!other) return;
  const strong = score >= STRONG_MATCH;
  notify(userId, {
    type: "match_found",
    title: `${strong ? "Strong" : "Possible"} twin found: ${score}% match`,
    body: matchReasons(b, other).slice(0, 2).join(" "),
    link: "/matches",
    matchId,
  });
  const u = recipient(userId);
  if (!canNotify(u)) return;
  // Show shared artists the way this recipient typed them.
  const mine = db.prepare("SELECT top_artists FROM profiles WHERE user_id = ?").get(userId) as { top_artists: string } | undefined;
  const byNorm = new Map((mine ? (JSON.parse(mine.top_artists) as string[]) : []).map((a) => [norm(a), a]));
  const reasons = matchReasons({ ...b, sharedArtists: b.sharedArtists.map((a) => byNorm.get(norm(a)) ?? a) }, other);
  const f = await footerFor(u);
  const strength = score >= STRONG_MATCH ? "Strong match" : "Possible match";
  const url = `${appUrl()}/matches`;
  enqueueEmail({
    to: u.email,
    subject: `We may have found your audio twin (${score}% match)`,
    headers: f.headers,
    html: layout({
      heading: "Don't freak out, but we may have found your twin",
      accent: "#c9f269",
      bodyHtml: `<p style="margin:0 0 6px;">Hey ${esc(u.display_name)}, someone in <b style="color:#fff;">${esc(other.city)}</b> looks a lot like the twin on your Wrapped.</p>
        <p style="margin:0 0 18px;font-size:32px;font-weight:900;color:#c9f269;">${score}% <span style="font-size:13px;letter-spacing:1px;text-transform:uppercase;color:#8a8a8a;">${strength}</span></p>
        <p style="margin:0 0 8px;color:#fff;font-weight:700;">Why we think it's them</p>
        <ul style="margin:0 0 14px;padding-left:20px;">${reasons.map((x) => `<li style="margin:0 0 6px;">${esc(x)}</li>`).join("")}</ul>
        <p style="margin:0;color:#9a97ad;">Your names stay hidden until you both tap "That's my twin". Then chat opens.</p>`,
      cta: { label: "See the match", url },
      footerHtml: f.html,
    }),
    text: `Hey ${u.display_name},\n\nWe may have found your audio twin in ${other.city}: ${score}% (${strength}).\n\nWhy we think it's them:\n${reasons
      .map((x) => `- ${x}`)
      .join("\n")}\n\nYour names stay hidden until you both confirm. See the match: ${url}\n\n${f.text}`,
  });
}

/** Sent to the other person when someone confirms them, or to both when the match becomes mutual. */
export async function sendMatchConfirmedEmail(userId: number, matchId: number, mutual: boolean) {
  notify(userId, mutual
    ? { type: "chat_open", title: "It's mutual. Chat is open.", body: "You both confirmed you're each other's audio twin. Say hi.", link: `/chat/${matchId}`, matchId }
    : { type: "match_confirmed", title: "Your possible twin said yes", body: "Someone thinks you're their audio twin. Review the match and confirm if you agree.", link: "/matches", matchId });
  const u = recipient(userId);
  if (!canNotify(u)) return;
  const f = await footerFor(u);
  const url = mutual ? `${appUrl()}/chat/${matchId}` : `${appUrl()}/matches`;
  const heading = mutual ? "It's mutual. Chat is open." : "Your possible twin said yes";
  const body = mutual
    ? `You both confirmed you're each other's audio twin. Say hi. Maybe start with the song you both have on repeat.`
    : `Someone you matched with thinks you're their audio twin. Have a look and confirm if you agree. Chat opens once you both say yes.`;
  enqueueEmail({
    to: u.email,
    subject: mutual ? "You and your audio twin can chat now" : "Your possible audio twin confirmed the match",
    headers: f.headers,
    html: layout({
      heading,
      accent: mutual ? "#c9f269" : "#a79bff",
      bodyHtml: `<p style="margin:0;">Hey ${esc(u.display_name)}, ${esc(body)}</p>`,
      cta: { label: mutual ? "Open chat" : "Review the match", url },
      footerHtml: f.html,
    }),
    text: `Hey ${u.display_name},\n\n${body}\n\n${url}\n\n${f.text}`,
  });
}

/** Run matching for a user and email both sides of every new match. */
export async function matchAndNotify(userId: number): Promise<number> {
  const { found, created } = runMatchingFor(userId);
  for (const m of created) {
    try {
      await sendMatchFoundEmail(m.a, m.b, m.score, m.breakdown, m.matchId);
      await sendMatchFoundEmail(m.b, m.a, m.score, m.breakdown, m.matchId);
    } catch (err) {
      console.error("[notify] failed to send match notification", err);
    }
  }
  return found;
}
