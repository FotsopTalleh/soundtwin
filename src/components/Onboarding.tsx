"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Backdrop } from "./Backdrop";
import { TopBar, StoryProgress } from "./TopBar";
import { VerifyEmailBanner } from "./VerifyEmailBanner";
import { STAR_SIGNS, LISTEN_TIMES, MIN_ARTISTS, MAX_ARTISTS } from "@/lib/constants";

type Num = number | null;
type State = {
  city: string;
  country: string;
  wrappedAge: Num;
  actualAge: Num;
  starSign: string;
  joinedMonth: string; // YYYY-MM or ""
  topArtists: string[];
  twin: { city: string; country: string; age: Num; starSign: string; usuallyListens: string; joinedMonth: string };
  connection: { artistFrom: string; artistTo: string; sharedTopArtists: Num; song: string; songArtist: string; playCount: Num };
};

const EMPTY: State = {
  city: "",
  country: "",
  wrappedAge: null,
  actualAge: null,
  starSign: "",
  joinedMonth: "",
  topArtists: [],
  twin: { city: "", country: "", age: null, starSign: "", usuallyListens: "", joinedMonth: "" },
  connection: { artistFrom: "", artistTo: "", sharedTopArtists: null, song: "", songArtist: "", playCount: null },
};

const STEPS = [
  { variant: "violet", color: "var(--violet-soft)" },
  { variant: "violet", color: "var(--violet-soft)" },
  { variant: "lime", color: "var(--lime)" },
  { variant: "coral", color: "var(--coral)" },
  { variant: "rainbow", color: "var(--lime)" },
  { variant: "lime", color: "var(--lime)" },
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YEARS = Array.from({ length: new Date().getFullYear() - 2007 }, (_, i) => String(new Date().getFullYear() - i));

const toNum = (v: string): Num => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Math.trunc(Number(v)));
const nil = (s: string) => (s.trim() ? s.trim() : null);

export function Onboarding({ verified, email }: { verified: boolean; email: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [s, setS] = useState<State>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Prefill when editing an existing profile.
  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then(({ profile: p, claim: c }) => {
        if (!p) return;
        setS({
          city: p.city, country: p.country, wrappedAge: p.wrapped_age, actualAge: p.actual_age, starSign: p.star_sign,
          joinedMonth: p.joined_month ?? "", topArtists: JSON.parse(p.top_artists),
          twin: c
            ? { city: c.twin_city, country: c.twin_country, age: c.twin_age, starSign: c.twin_sign, usuallyListens: c.twin_listens ?? "", joinedMonth: c.twin_joined ?? "" }
            : EMPTY.twin,
          connection: c
            ? { artistFrom: c.artist_from ?? "", artistTo: c.artist_to ?? "", sharedTopArtists: c.shared_count, song: c.song ?? "", songArtist: c.song_artist ?? "", playCount: c.play_count }
            : EMPTY.connection,
        });
      })
      .catch(() => {});
  }, []);

  const canNext = [
    s.city.trim() && s.country.trim(),
    s.wrappedAge != null || s.actualAge != null,
    !!s.starSign,
    true,
    s.topArtists.length >= MIN_ARTISTS,
    s.twin.city.trim() && s.twin.country.trim() && s.twin.starSign,
  ][step];

  async function submit() {
    setSubmitting(true);
    setError(null);
    const body = {
      me: {
        city: s.city, country: s.country, wrappedAge: s.wrappedAge, actualAge: s.actualAge, starSign: s.starSign,
        joinedMonth: s.joinedMonth || null, topArtists: s.topArtists,
      },
      twin: {
        city: s.twin.city, country: s.twin.country, age: s.twin.age, starSign: s.twin.starSign,
        usuallyListens: s.twin.usuallyListens || null, joinedMonth: s.twin.joinedMonth || null,
      },
      connection: {
        artistFrom: nil(s.connection.artistFrom), artistTo: nil(s.connection.artistTo), sharedTopArtists: s.connection.sharedTopArtists,
        song: nil(s.connection.song), songArtist: nil(s.connection.songArtist), playCount: s.connection.playCount,
      },
    };
    const started = Date.now();
    const res = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSubmitting(false);
      return setError(data.error ?? "Couldn't save. Try again.");
    }
    // Let the search animation breathe for a moment.
    await new Promise((r) => setTimeout(r, Math.max(0, 2600 - (Date.now() - started))));
    router.push("/matches");
    router.refresh();
  }

  if (submitting && !error) return <Searching />;

  const meta = STEPS[step];
  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant={meta.variant} key={step} />
      <div className="pt-3">
        <StoryProgress step={step} total={STEPS.length} />
      </div>
      <TopBar onBack={step > 0 ? () => setStep(step - 1) : undefined} back={step === 0 ? "/" : undefined} />

      {!verified && step < STEPS.length - 1 && (
        <div className="relative z-10 mx-auto w-full max-w-md px-6 pt-2"><VerifyEmailBanner email={email} compact /></div>
      )}
      <section key={`step-${step}`} className="fade-up relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-6 pb-4">
        {step === 0 && (
          <Step color={meta.color} title="Where do you listen from?" sub="Your twin's card shows a nearby city. Yours has to line up.">
            <Field label="City">
              <input className="field" value={s.city} onChange={(e) => setS({ ...s, city: e.target.value })} placeholder="e.g. Wichita" autoComplete="address-level2" />
            </Field>
            <Field label="Country">
              <input className="field" value={s.country} onChange={(e) => setS({ ...s, country: e.target.value })} placeholder="e.g. USA" autoComplete="country-name" />
            </Field>
          </Step>
        )}

        {step === 1 && (
          <Step color={meta.color} title="New year, new listening age?" sub="Your twin sees your Wrapped listening age, so that one matters most. Add your real age too.">
            <Field label="Wrapped listening age" hint="From your own Wrapped">
              <input className="field" inputMode="numeric" value={s.wrappedAge ?? ""} onChange={(e) => setS({ ...s, wrappedAge: toNum(e.target.value) })} placeholder="e.g. 29" />
            </Field>
            <Field label="Actual age">
              <input className="field" inputMode="numeric" value={s.actualAge ?? ""} onChange={(e) => setS({ ...s, actualAge: toNum(e.target.value) })} placeholder="e.g. 27" />
            </Field>
          </Step>
        )}

        {step === 2 && (
          <Step color={meta.color} title="What's your star sign?" sub="The one Spotify has on file (from your account birthday).">
            <SignGrid value={s.starSign} onChange={(v) => setS({ ...s, starSign: v })} />
          </Step>
        )}

        {step === 3 && (
          <Step color={meta.color} title="When did you join Spotify?" sub="Optional. It's a tiebreaker: if your twin's card shows the same month, the match gets stronger.">
            <MonthPicker value={s.joinedMonth} onChange={(v) => setS({ ...s, joinedMonth: v })} />
          </Step>
        )}

        {step === 4 && (
          <Step color={meta.color} title="Your top artists" sub={`Add ${MIN_ARTISTS} to ${MAX_ARTISTS}. The more you add, the more accurate the match.`}>
            <ArtistInput value={s.topArtists} onChange={(v) => setS({ ...s, topArtists: v })} />
          </Step>
        )}

        {step === 5 && <TwinStep s={s} setS={setS} color={meta.color} />}

        {error && <p role="alert" className="mt-4 rounded-xl bg-coral/15 px-4 py-3 text-sm text-coral">{error}</p>}
        {!verified && step === STEPS.length - 1 && (
          <div className="mt-6"><VerifyEmailBanner email={email} /></div>
        )}
      </section>

      <footer className="relative z-10 mx-auto flex w-full max-w-md items-center justify-between gap-3 px-6 pb-8">
        <span className="text-xs text-muted">{step + 1} / {STEPS.length}</span>
        {step < STEPS.length - 1 ? (
          <button className="btn btn-primary min-w-36" disabled={!canNext} onClick={() => setStep(step + 1)}>
            {step === 3 && !s.joinedMonth ? "Skip" : "Next"}
          </button>
        ) : (
          <button className="btn btn-primary min-w-36" disabled={!canNext || submitting} onClick={submit}>
            Find my twin
          </button>
        )}
      </footer>
    </main>
  );
}

function Step({ title, sub, color, children }: { title: string; sub: string; color: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="text-display text-[1.6rem] sm:text-3xl" style={{ color }}>{title}</h1>
      <p className="mt-2 text-sm" style={{ color, opacity: 0.65 }}>{sub}</p>
      <div className="mt-8 flex flex-col gap-4">{children}</div>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">
        {label} {hint && <span className="normal-case tracking-normal text-white/35">· {hint}</span>}
      </span>
      {children}
    </label>
  );
}

function SignGrid({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {STAR_SIGNS.map((sign) => (
        <button key={sign} type="button" onClick={() => onChange(sign)} aria-pressed={value === sign}
          className={`rounded-2xl border px-2 py-3 text-sm font-semibold transition ${value === sign ? "border-lime bg-lime text-black" : "border-line bg-surface hover:bg-surface-strong"}`}>
          {sign}
        </button>
      ))}
    </div>
  );
}

function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [y, m] = value ? value.split("-") : ["", ""];
  const set = (yy: string, mm: string) => onChange(yy && mm ? `${yy}-${mm}` : "");
  return (
    <div className="grid grid-cols-2 gap-3">
      <select className="field" aria-label="Month" value={m} onChange={(e) => set(y || YEARS[0], e.target.value)}>
        <option value="">Month</option>
        {MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>)}
      </select>
      <select className="field" aria-label="Year" value={y} onChange={(e) => set(e.target.value, m || "01")}>
        <option value="">Year</option>
        {YEARS.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
      </select>
    </div>
  );
}

function ArtistInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const names = draft.split(",").map((x) => x.trim()).filter(Boolean);
    const seen = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const n of names) if (!seen.has(n.toLowerCase()) && next.length < MAX_ARTISTS) { next.push(n); seen.add(n.toLowerCase()); }
    onChange(next);
    setDraft("");
  };
  const n = value.length;
  const accuracy = n < MIN_ARTISTS ? "Not enough yet" : n < 10 ? "Okay" : n < 15 ? "Good" : n < MAX_ARTISTS ? "Great" : "Maximum accuracy";
  return (
    <>
      <div className="flex gap-2">
        <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={n >= MAX_ARTISTS}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={n >= MAX_ARTISTS ? "That's 20!" : "Artist name, then Enter"} />
        <button type="button" className="btn btn-ghost px-5" onClick={add} disabled={!draft.trim()}>Add</button>
      </div>

      <div>
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-muted">Match accuracy</span>
          <span className="font-semibold" style={{ color: n >= MIN_ARTISTS ? "var(--lime)" : "var(--coral)" }}>{accuracy} · {n}/{MAX_ARTISTS}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(n / MAX_ARTISTS) * 100}%`, background: "linear-gradient(90deg,var(--coral),var(--amber),var(--lime))" }} />
        </div>
      </div>

      <ol className="flex flex-wrap gap-2">
        {value.map((a, i) => (
          <li key={a} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pr-1.5 pl-3 text-sm">
            <span className="text-white/40">{i + 1}</span> {a}
            <button type="button" aria-label={`Remove ${a}`} onClick={() => onChange(value.filter((x) => x !== a))}
              className="grid h-6 w-6 place-items-center rounded-full bg-white/10 hover:bg-white/20">×</button>
          </li>
        ))}
      </ol>
    </>
  );
}

function TwinStep({ s, setS, color }: { s: State; setS: (s: State) => void; color: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  async function read() {
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    files.forEach((f) => fd.append("images", f));
    const res = await fetch("/api/extract", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? "Couldn't read the screenshots" });
    const t = data.twin ?? {};
    const c = data.connection ?? {};
    setS({
      ...s,
      twin: {
        city: t.city ?? s.twin.city, country: t.country ?? s.twin.country, age: t.age ?? s.twin.age,
        starSign: t.starSign ?? s.twin.starSign, usuallyListens: t.usuallyListens ?? s.twin.usuallyListens,
        joinedMonth: t.joinedMonth ?? s.twin.joinedMonth,
      },
      connection: {
        artistFrom: c.artistFrom ?? s.connection.artistFrom, artistTo: c.artistTo ?? s.connection.artistTo,
        sharedTopArtists: c.sharedTopArtists ?? s.connection.sharedTopArtists, song: c.song ?? s.connection.song,
        songArtist: c.songArtist ?? s.connection.songArtist, playCount: c.playCount ?? s.connection.playCount,
      },
    });
    setMsg({ ok: true, text: data.notes ? `Filled in. Check below. Note: ${data.notes}` : "Filled in. Check everything below before continuing." });
  }

  const tw = s.twin;
  const cn = s.connection;
  const setTw = (p: Partial<State["twin"]>) => setS({ ...s, twin: { ...tw, ...p } });
  const setCn = (p: Partial<State["connection"]>) => setS({ ...s, connection: { ...cn, ...p } });

  return (
    <>
      <h1 className="text-display text-[1.6rem] sm:text-3xl" style={{ color }}>Now, about your twin</h1>
      <p className="mt-2 text-sm" style={{ color, opacity: 0.65 }}>
        Upload the &ldquo;Your audio twin is close to…&rdquo; and &ldquo;How you&apos;re connected&rdquo; screenshots. We&apos;ll fill everything in.
      </p>

      <div className="mt-6">
        <button type="button" onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-white/20 bg-white/[0.03] px-4 py-7 text-sm text-muted hover:border-white/40">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>
          {files.length ? `${files.length} screenshot${files.length > 1 ? "s" : ""} selected. Tap to change.` : "Tap to choose 2 screenshots"}
        </button>
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
          onChange={(e) => { setFiles(Array.from(e.target.files ?? []).slice(0, 3)); setMsg(null); }} />
        {files.length > 0 && (
          <div className="mt-3 flex items-center gap-3">
            {previews.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt={`Screenshot ${i + 1}`} className="h-24 w-14 rounded-lg object-cover ring-1 ring-white/20" />
            ))}
            <button type="button" className="btn btn-primary ml-auto" onClick={read} disabled={busy}>
              {busy ? "Reading…" : "Read screenshots"}
            </button>
          </div>
        )}
        {msg && <p className={`mt-3 rounded-xl px-4 py-3 text-sm ${msg.ok ? "bg-lime/15 text-lime" : "bg-coral/15 text-coral"}`}>{msg.text}</p>}
      </div>

      <h2 className="label mt-8 !text-lime">Your twin&apos;s card</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Close to (city)"><input className="field" value={tw.city} onChange={(e) => setTw({ city: e.target.value })} placeholder="Wichita" /></Field>
        <Field label="Country"><input className="field" value={tw.country} onChange={(e) => setTw({ country: e.target.value })} placeholder="USA" /></Field>
        <Field label="Age"><input className="field" inputMode="numeric" value={tw.age ?? ""} onChange={(e) => setTw({ age: toNum(e.target.value) })} placeholder="29" /></Field>
        <Field label="Star sign">
          <select className="field" value={tw.starSign} onChange={(e) => setTw({ starSign: e.target.value })}>
            <option value="">Choose</option>
            {STAR_SIGNS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Usually listens">
          <select className="field" value={tw.usuallyListens} onChange={(e) => setTw({ usuallyListens: e.target.value })}>
            <option value="">Unknown</option>
            {LISTEN_TIMES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Joined (YYYY-MM)"><input className="field" value={tw.joinedMonth} onChange={(e) => setTw({ joinedMonth: e.target.value })} placeholder="2015-05" /></Field>
      </div>

      <h2 className="label mt-8 !text-lime">How you&apos;re connected</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Hop from (artist)"><input className="field" value={cn.artistFrom} onChange={(e) => setCn({ artistFrom: e.target.value })} placeholder="Ayra Starr" /></Field>
        <Field label="To (artist)"><input className="field" value={cn.artistTo} onChange={(e) => setCn({ artistTo: e.target.value })} placeholder="Jovi" /></Field>
        <Field label="Shared top artists"><input className="field" inputMode="numeric" value={cn.sharedTopArtists ?? ""} onChange={(e) => setCn({ sharedTopArtists: toNum(e.target.value) })} placeholder="24" /></Field>
        <Field label="Played more than (times)"><input className="field" inputMode="numeric" value={cn.playCount ?? ""} onChange={(e) => setCn({ playCount: toNum(e.target.value) })} placeholder="19" /></Field>
        <Field label="Song"><input className="field" value={cn.song} onChange={(e) => setCn({ song: e.target.value })} placeholder="DtMF" /></Field>
        <Field label="By"><input className="field" value={cn.songArtist} onChange={(e) => setCn({ songArtist: e.target.value })} placeholder="Bad Bunny" /></Field>
      </div>
    </>
  );
}

function Searching() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden">
      <Backdrop variant="rings" />
      <div className="relative z-10 flex flex-col items-center gap-6 text-center">
        <div className="glow-ring grid h-36 w-36 animate-pulse place-items-center rounded-full"
          style={{ background: "linear-gradient(135deg,var(--amber),var(--lime) 50%,var(--violet))" }}>
          <svg width="64" height="64" viewBox="0 0 32 32" aria-hidden>
            <circle cx="12" cy="16" r="8" fill="none" stroke="#141414" strokeWidth="3" />
            <circle cx="20" cy="16" r="8" fill="none" stroke="#141414" strokeWidth="3" />
          </svg>
        </div>
        <p className="text-display text-lg text-violet-soft">Searching for your twin…</p>
      </div>
    </main>
  );
}
