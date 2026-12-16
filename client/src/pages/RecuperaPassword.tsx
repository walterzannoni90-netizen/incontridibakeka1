import { useEffect, useState } from "react";
import { Link } from "wouter";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Stato = "verifica" | "pronto" | "non-valido" | "fatto";

export default function RecuperaPassword() {
  const { updatePassword } = useAuth();
  const [stato, setStato] = useState<Stato>("verifica");
  const [password, setPassword] = useState("");
  const [conferma, setConferma] = useState("");
  const [errore, setErrore] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setStato("non-valido");
      return;
    }
    let attivo = true;
    // Supabase (detectSessionInUrl) legge il token dal link email e
    // emette PASSWORD_RECOVERY; in alternativa la sessione è già attiva.
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (!attivo) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setStato((prev) => (prev === "fatto" ? prev : "pronto"));
      }
    });
    const controlla = async () => {
      const { data } = await client.auth.getSession();
      if (!attivo) return;
      if (data.session) {
        setStato((prev) => (prev === "fatto" ? prev : "pronto"));
      } else {
        // Piccola attesa: il token nell'URL potrebbe essere ancora in lettura.
        setTimeout(() => {
          if (attivo) setStato((prev) => (prev === "verifica" ? "non-valido" : prev));
        }, 2500);
      }
    };
    void controlla();
    return () => {
      attivo = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const salva = async () => {
    setErrore("");
    if (password.length < 8) {
      setErrore("La password deve avere almeno 8 caratteri.");
      return;
    }
    if (password !== conferma) {
      setErrore("Le due password non coincidono.");
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      setStato("fatto");
    } catch {
      setErrore("Non è stato possibile aggiornare la password. Il link potrebbe essere scaduto: richiedine uno nuovo dalla pagina di accesso.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0a0618] p-4 text-[#f5f0ff]">
      <Card className="w-full max-w-md border-violet-500/30 bg-[#17102a] p-6 text-[#f5f0ff] shadow-2xl">
        <h1 className="mb-2 text-2xl font-bold">Imposta una nuova password</h1>

        {stato === "verifica" && (
          <p className="text-violet-200">Verifica del link in corso…</p>
        )}

        {stato === "non-valido" && (
          <div className="space-y-4">
            <p className="text-violet-200">
              Questo link non è valido o è scaduto. Torna alla home, premi
              «Accedi» e poi «Password dimenticata?» per ricevere un nuovo
              link via email.
            </p>
            <Button asChild className="w-full">
              <Link href="/">Torna alla home</Link>
            </Button>
          </div>
        )}

        {stato === "pronto" && (
          <div className="space-y-4">
            <p className="text-violet-200">
              Scegli la nuova password per il tuo account (almeno 8 caratteri).
            </p>
            <Input
              placeholder="Nuova password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              placeholder="Ripeti la nuova password"
              type="password"
              autoComplete="new-password"
              value={conferma}
              onChange={(e) => setConferma(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void salva()}
            />
            {errore && <p className="text-sm text-rose-300">{errore}</p>}
            <Button className="w-full" onClick={() => void salva()} disabled={busy}>
              {busy ? "Attendi…" : "Salva la nuova password"}
            </Button>
          </div>
        )}

        {stato === "fatto" && (
          <div className="space-y-4">
            <p className="text-emerald-300">
              Password aggiornata. Ora puoi accedere con la nuova password.
            </p>
            <Button asChild className="w-full">
              <Link href="/">Vai alla home e accedi</Link>
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
