"use client";
import { useEffect, useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar, StoryProgress } from "./TopBar";

const SLIDES = [
  { variant: "violet", color: "var(--violet-soft)", title: "Your Wrapped said you have a twin", sub: "Sonically speaking." },
  { variant: "coral", color: "var(--coral)", title: "Same artists. Same songs on repeat.", sub: "Somewhere out there." },
  { variant: "lime", color: "var(--lime)", title: "Don't freak out. Let's find them.", sub: "Then say hi." },
] as const;

const SLIDE_MS = 3200;

export function IntroStory({ children }: { children: React.ReactNode }) {
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  // The timer only runs after hydration, so the bar must not start filling before then either.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (last) return;
    const t = setTimeout(() => setI((v) => v + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, last]);

  const s = SLIDES[i];
  return (
    <main className="relative flex min-h-dvh flex-col" onClick={(e) => {
        // Story controls: tap the left third to go back, anywhere else to go forward.
        if (e.clientX < window.innerWidth / 3) setI(Math.max(0, i - 1));
        else if (!last) setI(i + 1);
      }}>
      <Backdrop variant={s.variant} key={s.variant} />
      <div className="pt-3">
        <StoryProgress key={ready ? "live" : "ssr"} step={i} total={SLIDES.length} duration={last ? undefined : ready ? SLIDE_MS : 1e9} />
      </div>
      <TopBar />
      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 key={i} className="text-display fade-up text-[1.75rem] sm:text-4xl" style={{ color: s.color }}>
          {s.title}
        </h1>
        <p key={`s${i}`} className="fade-up mt-3 text-sm" style={{ color: s.color, opacity: 0.7, animationDelay: "0.15s" }}>
          {s.sub}
        </p>
      </section>
      <footer className="relative z-10 mx-auto flex w-full max-w-md flex-col gap-3 px-6 pb-10" onClick={(e) => e.stopPropagation()}>
        {children}
        <p className="pt-2 text-center text-[11px] text-white/40">Unofficial fan project. Not affiliated with Spotify. 18+ only.</p>
      </footer>
    </main>
  );
}
