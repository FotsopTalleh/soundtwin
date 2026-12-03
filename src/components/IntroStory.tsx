"use client";
import { useEffect, useState } from "react";
import { Backdrop } from "./Backdrop";
import { TopBar, StoryProgress } from "./TopBar";

const SLIDES = [
  { variant: "violet", color: "var(--violet-soft)", title: "Your Wrapped said you have a twin", sub: "Sonically speaking." },
  { variant: "coral", color: "var(--coral)", title: "Same artists. Same songs on repeat.", sub: "Somewhere out there." },
  { variant: "lime", color: "var(--lime)", title: "Don't freak out. Let's find them.", sub: "Then say hi." },
] as const;

export function IntroStory({ children }: { children: React.ReactNode }) {
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;

  useEffect(() => {
    if (last) return;
    const t = setTimeout(() => setI((v) => v + 1), 3200);
    return () => clearTimeout(t);
  }, [i, last]);

  const s = SLIDES[i];
  return (
    <main className="relative flex min-h-dvh flex-col" onClick={() => !last && setI(i + 1)}>
      <Backdrop variant={s.variant} key={s.variant} />
      <div className="pt-3">
        <StoryProgress step={i} total={SLIDES.length} />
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
