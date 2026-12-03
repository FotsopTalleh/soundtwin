"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "./Logo";

export function TopBar({
  back,
  onBack,
  right,
}: {
  back?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="relative z-30 grid grid-cols-[1fr_auto_1fr] items-center px-4 pt-4 pb-2">
      <div className="flex">
        {(back || onBack) && (
          <button
            aria-label="Back"
            onClick={() => (onBack ? onBack() : back && router.push(back))}
            className="grid h-11 w-11 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/15"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
          </button>
        )}
      </div>
      <Link href="/" aria-label="Soundtwin home" className="grid h-10 w-10 place-items-center rounded-full bg-white/95">
        <Logo size={26} />
      </Link>
      <div className="flex justify-end gap-2">{right}</div>
    </header>
  );
}

export function StoryProgress({ step, total }: { step: number; total: number }) {
  return (
    <div className="relative z-10 flex gap-1.5 px-5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: i < step ? "100%" : i === step ? "50%" : "0%" }} />
        </div>
      ))}
    </div>
  );
}
