import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  COOKIE_PREFERENCES_EVENT,
  getCookieConsent,
  saveCookieConsent,
  type CookieChoice,
} from "@/lib/consent";

/**
 * Banner cookie: gli analytics restano spenti finché l'utente non
 * accetta esplicitamente. "Solo necessari" è un rifiuto pieno e
 * cancella gli identificativi analytics eventualmente già creati.
 * Il banner si può riaprire in qualsiasi momento dal link
 * "Preferenze cookie" nel footer (evento COOKIE_PREFERENCES_EVENT).
 */
export default function CookieConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!getCookieConsent()) setOpen(true);
    const reopen = () => setOpen(true);
    window.addEventListener(COOKIE_PREFERENCES_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_PREFERENCES_EVENT, reopen);
  }, []);

  if (!open) return null;

  const choose = (choice: CookieChoice) => {
    saveCookieConsent(choice);
    setOpen(false);
  };

  return (
    <div
      role="region"
      aria-label="Preferenze cookie"
      className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-2xl rounded-2xl border border-white/15 bg-[#171010]/95 p-4 text-[#fff8f0] shadow-2xl backdrop-blur md:inset-x-6 md:bottom-6 md:p-5"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <h2 className="mb-1 text-base font-bold">Cookie e analytics</h2>
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        Usiamo strumenti tecnici necessari per far funzionare il sito
        (accesso, sicurezza, preferenze). Gli analytics, che ci aiutano a
        capire come viene usato il sito, partono solo se li accetti: senza
        il tuo consenso non vengono inviati eventi né creati identificativi
        di tracciamento. Dettagli nella{" "}
        <a
          href="/cookie-policy"
          className="font-semibold text-rose-300 underline-offset-4 hover:underline"
        >
          Cookie Policy
        </a>
        .
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="flex-1" onClick={() => choose("analytics")}>
          Accetta analytics
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          onClick={() => choose("necessary")}
        >
          Solo necessari
        </Button>
      </div>
    </div>
  );
}
