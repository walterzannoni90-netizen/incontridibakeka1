import { useMemo, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { isChristmasSeason } from "@/lib/christmas";

/**
 * Tema natalizio Bakeka (nero / rosso / oro):
 * - ghirlanda di luci fissa in alto, sopra l'header, senza intercettare tocchi;
 * - neve leggera in puro CSS (transform/opacity, nessun canvas, nessuna
 *   immagine): 36 fiocchi, dimezzati su mobile, assenti con
 *   prefers-reduced-motion;
 * - badge "Buon Natale" chiudibile, con richiamo 18+.
 * Si attiva solo dal 1° dicembre al 6 gennaio (vedi lib/christmas).
 */

const BULB_COLORS = ["#e11d48", "#d4af37", "#fbbf24", "#e11d48", "#2f9e6e"];
const BULB_COUNT = 56;
const FLAKE_COUNT = 36;

// Pseudo-casuale deterministico: stessi fiocchi a ogni render, niente
// Math.random in render (evita salti visivi e mismatch).
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export default function ChristmasTheme() {
  const [badgeVisible, setBadgeVisible] = useState(true);
  const season = useMemo(() => isChristmasSeason(), []);
  const reducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKE_COUNT }, (_, i) => ({
        left: `${(seeded(i, 1) * 100).toFixed(2)}%`,
        size: 2 + seeded(i, 2) * 3.5,
        duration: 9 + seeded(i, 3) * 9,
        delay: -seeded(i, 4) * 18,
        sway: 14 + seeded(i, 5) * 30,
        opacity: 0.35 + seeded(i, 6) * 0.45,
      })),
    [],
  );

  if (!season) return null;

  return (
    <>
      {/* Ghirlanda di luci sull'header */}
      <div className="bakeka-garland" aria-hidden="true">
        {Array.from({ length: BULB_COUNT }, (_, i) => (
          <span
            key={i}
            className="bakeka-bulb"
            style={
              {
                "--bulb": BULB_COLORS[i % BULB_COLORS.length],
                animationDelay: `${(i % 7) * 0.28}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Neve leggera */}
      {!reducedMotion && (
        <div className="bakeka-snow" aria-hidden="true">
          {flakes.map((flake, i) => (
            <span
              key={i}
              className="bakeka-flake"
              style={
                {
                  left: flake.left,
                  width: flake.size,
                  height: flake.size,
                  opacity: flake.opacity,
                  animationDuration: `${flake.duration}s`,
                  animationDelay: `${flake.delay}s`,
                  "--sway": `${flake.sway}px`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Badge Buon Natale */}
      {badgeVisible && (
        <div
          className="fixed bottom-24 right-3 z-40 flex items-center gap-2 rounded-full border border-[#d4af37]/60 bg-[#171010]/92 py-1.5 pl-3 pr-1.5 text-xs font-bold text-[#fff8f0] shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur md:bottom-6 md:right-6 md:text-sm"
          role="status"
        >
          <span aria-hidden="true">🎄</span>
          <span>
            Buon Natale <span className="text-[#d4af37]">· 18+</span>
          </span>
          <button
            type="button"
            onClick={() => setBadgeVisible(false)}
            aria-label="Chiudi auguri di Natale"
            className="flex h-6 w-6 items-center justify-center rounded-full text-[#e0c8bd] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
