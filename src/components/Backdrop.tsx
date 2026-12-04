type Variant = "violet" | "lime" | "coral" | "rainbow" | "rings";

/** Blurred, slowly drifting light blobs. Each variant echoes one of the reference story screens. */
export function Backdrop({ variant = "violet" }: { variant?: Variant }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="aurora" />
      {variant === "violet" && (
        <>
          <div className="blob blob-drift-a" style={{ width: "60vw", height: "40vh", left: "-10vw", top: "-12vh", background: "var(--violet)", opacity: 0.55 }} />
          <div className="blob blob-drift-b" style={{ width: "70vw", height: "30vh", left: "10vw", bottom: "-10vh", background: "linear-gradient(90deg,var(--violet),var(--cyan),var(--lime))" }} />
        </>
      )}
      {variant === "lime" && (
        <>
          <div className="blob blob-drift-a" style={{ width: "55vw", height: "18vh", right: "-12vw", top: "4vh", background: "linear-gradient(90deg,var(--lime),var(--coral),var(--violet),var(--cyan))", transform: "rotate(-20deg)" }} />
          <div className="blob blob-drift-c" style={{ width: "14vw", height: "14vw", left: "8vw", top: "10vh", background: "radial-gradient(circle,var(--violet),var(--coral) 55%,var(--lime))" }} />
          <div className="blob blob-drift-b" style={{ width: "70vw", height: "20vh", left: "-15vw", bottom: "-4vh", background: "linear-gradient(90deg,var(--cyan),var(--violet),var(--coral),var(--lime))", transform: "rotate(-18deg)" }} />
        </>
      )}
      {variant === "coral" && (
        <>
          <div className="blob blob-drift-a" style={{ width: "80vw", height: "28vh", left: "-20vw", top: "-6vh", background: "linear-gradient(90deg,var(--coral),var(--lime),var(--cyan),#2d5bff)", transform: "rotate(-12deg)" }} />
          <div className="blob blob-drift-b" style={{ width: "50vw", height: "22vh", right: "-14vw", bottom: "-6vh", background: "linear-gradient(90deg,var(--coral),var(--lime),var(--cyan))", transform: "rotate(-30deg)" }} />
        </>
      )}
      {variant === "rainbow" && (
        <>
          <div className="blob blob-drift-a" style={{ width: "45vw", height: "45vh", left: "-18vw", top: "30vh", background: "radial-gradient(circle,var(--coral),transparent 70%)", opacity: 0.5 }} />
          <div className="blob blob-drift-b" style={{ width: "45vw", height: "45vh", right: "-18vw", top: "25vh", background: "radial-gradient(circle,var(--lime),transparent 70%)", opacity: 0.4 }} />
          <div className="blob blob-drift-c" style={{ width: "80vw", height: "26vh", left: "-10vw", bottom: "-8vh", background: "linear-gradient(90deg,var(--cyan),var(--violet),var(--coral),var(--lime))", opacity: 0.7 }} />
        </>
      )}
      {variant === "rings" && <Rings />}
      <Ambient />
    </div>
  );
}

function Rings() {
  const sizes = [120, 220, 330, 450, 580];
  return (
    <>
      {sizes.map((s, i) => (
        <div key={`t${s}`} className="ring" style={{ width: s * 1.6, height: s * 0.55, top: `${-4 + i * -2}%`, animationDelay: `${i * 0.25}s`, transform: `translateX(-50%) translateY(${i * -18}px)` }} />
      ))}
      {sizes.map((s, i) => (
        <div key={`b${s}`} className="ring" style={{ width: s * 1.6, height: s * 0.55, bottom: `${-4 + i * -2}%`, animationDelay: `${i * 0.25}s`, transform: `translateX(-50%) translateY(${i * 18}px)` }} />
      ))}
    </>
  );
}

// Deterministic pseudo-random so server and client render the same markup.
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return Math.round((x - Math.floor(x)) * 1000) / 1000;
};

function Ambient() {
  return (
    <>
      <div className="eq">
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} style={{ animationDuration: `${(0.9 + rnd(i, 1) * 1.6).toFixed(2)}s`, animationDelay: `${(-rnd(i, 2) * 2).toFixed(2)}s` }} />
        ))}
      </div>
      {Array.from({ length: 18 }, (_, i) => {
        const size = Math.round(2 + rnd(i, 3) * 3);
        return (
          <span
            key={i}
            className="mote"
            style={{
              left: `${(rnd(i, 4) * 100).toFixed(1)}%`,
              width: size,
              height: size,
              animationDuration: `${(14 + rnd(i, 5) * 16).toFixed(1)}s`,
              animationDelay: `${(-rnd(i, 6) * 30).toFixed(1)}s`,
              ["--dx" as string]: `${Math.round((rnd(i, 7) - 0.5) * 120)}px`,
              ["--o" as string]: (0.25 + rnd(i, 8) * 0.45).toFixed(2),
            }}
          />
        );
      })}
    </>
  );
}
