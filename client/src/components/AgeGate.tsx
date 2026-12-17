import { useState } from "react";
import { Button } from "@/components/ui/button";
import { saveAgeConsent } from "@/lib/consent";

/**
 * Age gate globale 18+: mostrato al posto del contenuto per tutte le
 * route non legali finché l'utente non dichiara di essere maggiorenne.
 * Le pagine legali (/privacy, /termini, /cookie-policy, /contatti)
 * restano sempre accessibili dai link qui sotto.
 */
export default function AgeGate({ onAccept }: { onAccept: () => void }) {
  const [rejected, setRejected] = useState(false);

  const accept = () => {
    saveAgeConsent();
    onAccept();
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#050303] p-4 text-[#fff8f0]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171010] p-6 text-center shadow-2xl md:p-8">
        <img
          src="/logo.svg"
          alt="Incontri di Bakeka"
          className="mx-auto mb-5 h-10 w-auto"
        />
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
          <span className="text-3xl font-bold text-destructive">18+</span>
        </div>
        <h1 id="age-gate-title" className="mb-3 text-xl font-bold">
          Avviso di età
        </h1>

        {rejected ? (
          <>
            <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
              Questo sito è riservato esclusivamente a persone maggiorenni.
              Se non hai compiuto 18 anni, ti chiediamo di lasciare il sito.
              Le pagine informative restano comunque consultabili.
            </p>
            <div className="flex flex-col gap-3">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setRejected(false)}
              >
                Torna indietro
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
              Questo sito contiene annunci personali destinati esclusivamente
              a un pubblico adulto. Entrando dichiari di avere almeno 18 anni
              e di accettare i nostri{" "}
              <a
                href="/termini"
                className="font-semibold text-rose-300 underline-offset-4 hover:underline"
              >
                Termini e Condizioni
              </a>{" "}
              e di aver letto la{" "}
              <a
                href="/privacy"
                className="font-semibold text-rose-300 underline-offset-4 hover:underline"
              >
                Privacy Policy
              </a>
              .
            </p>
            <div className="flex flex-col gap-3">
              <Button className="w-full" onClick={accept} autoFocus>
                Ho almeno 18 anni — Entra
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setRejected(true)}
              >
                Ho meno di 18 anni
              </Button>
            </div>
          </>
        )}

        <nav
          aria-label="Pagine legali"
          className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 border-t border-white/10 pt-4 text-xs text-muted-foreground"
        >
          <a href="/privacy" className="hover:text-rose-300">
            Privacy Policy
          </a>
          <a href="/termini" className="hover:text-rose-300">
            Termini e Condizioni
          </a>
          <a href="/cookie-policy" className="hover:text-rose-300">
            Cookie Policy
          </a>
          <a href="/contatti" className="hover:text-rose-300">
            Contatti
          </a>
        </nav>
      </div>
    </div>
  );
}
