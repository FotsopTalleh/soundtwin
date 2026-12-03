import { Backdrop } from "./Backdrop";
import { TopBar } from "./TopBar";

/** Full-screen story-style message used for confirmations and errors. */
export function MessageScreen({
  title,
  sub,
  color,
  variant,
  children,
}: {
  title: string;
  sub: string;
  color: string;
  variant: "violet" | "lime" | "coral" | "rainbow";
  children?: React.ReactNode;
}) {
  return (
    <main className="relative flex min-h-dvh flex-col">
      <Backdrop variant={variant} />
      <TopBar />
      <section className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="text-display fade-up text-3xl" style={{ color }}>{title}</h1>
        <p className="fade-up mt-3 text-sm" style={{ color, opacity: 0.7, animationDelay: "0.1s" }}>{sub}</p>
      </section>
      {children && <footer className="relative z-10 mx-auto flex w-full max-w-md flex-col gap-3 px-6 pb-10">{children}</footer>}
    </main>
  );
}
