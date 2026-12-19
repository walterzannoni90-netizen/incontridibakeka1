interface AdPhotoWatermarkProps {
  variant?: "card" | "detail" | "thumb" | "lightbox";
  className?: string;
}

const diagonalClasses = {
  card: "text-[clamp(0.72rem,4.8cqw,1.35rem)] tracking-[0.08em]",
  detail: "text-[clamp(1rem,5.2cqw,2.35rem)] tracking-[0.1em]",
  thumb: "text-[0.42rem] tracking-[0.04em]",
  lightbox: "text-[clamp(1.15rem,4.6cqw,3rem)] tracking-[0.12em]",
} as const;

const pillClasses = {
  card: "bottom-2 px-2.5 py-1 text-[clamp(0.52rem,3.2cqw,0.72rem)]",
  detail: "bottom-3 px-3.5 py-1.5 text-[clamp(0.65rem,2.5cqw,0.9rem)]",
  thumb: "hidden",
  lightbox: "bottom-4 px-4 py-2 text-[clamp(0.75rem,2.2cqw,1rem)]",
} as const;

/**
 * Firma decorativa sulle sole foto caricate dagli utenti negli annunci.
 * Il contenitore padre deve essere `relative` e, per scalare il testo con la
 * foto, avere la classe Tailwind `@container` quando possibile.
 */
export default function AdPhotoWatermark({
  variant = "card",
  className = "",
}: AdPhotoWatermarkProps) {
  return (
    <span
      aria-hidden="true"
      data-ad-photo-watermark="incontridibakeka.com"
      className={`pointer-events-none absolute inset-0 z-[5] select-none overflow-hidden ${className}`}
      style={{ containerType: "inline-size" }}
    >
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_42%,rgba(0,0,0,0.16)_100%)]" />
      <span
        className={`absolute left-1/2 top-1/2 w-[150%] -translate-x-1/2 -translate-y-1/2 -rotate-[18deg] whitespace-nowrap text-center font-black uppercase text-white/45 drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)] [text-shadow:0_0_1px_rgba(0,0,0,0.95),0_2px_8px_rgba(0,0,0,0.75)] ${diagonalClasses[variant]}`}
      >
        <span className="text-amber-200/70">incontri</span>
        <span className="text-rose-300/70">dibakeka</span>
        <span className="text-white/60">.com</span>
      </span>
      <span
        className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/45 bg-black/55 font-extrabold lowercase tracking-wide text-white/90 shadow-[0_4px_18px_rgba(0,0,0,0.45)] backdrop-blur-[2px] ${pillClasses[variant]}`}
      >
        <span className="text-amber-200">incontri</span>
        <span className="text-rose-300">dibakeka</span>
        <span>.com</span>
      </span>
    </span>
  );
}
