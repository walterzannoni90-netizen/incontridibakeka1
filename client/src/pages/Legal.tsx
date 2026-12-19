import { useEffect } from "react";
import { Instagram } from "lucide-react";
import { setPageMetadata } from "@/lib/seo";
import { openCookiePreferences } from "@/lib/consent";

export type LegalPageId = "privacy" | "termini" | "cookie-policy" | "contatti";

const INSTAGRAM_URL = "https://www.instagram.com/incontridibakeka/";
const LAST_UPDATED = "19 dicembre 2026";

interface Section {
  heading: string;
  paragraphs?: string[];
  list?: string[];
}

interface LegalContent {
  title: string;
  description: string;
  path: string;
  intro: string;
  sections: Section[];
}

const LEGAL_LINKS: { id: LegalPageId; label: string; href: string }[] = [
  { id: "privacy", label: "Privacy Policy", href: "/privacy" },
  { id: "termini", label: "Termini e Condizioni", href: "/termini" },
  { id: "cookie-policy", label: "Cookie Policy", href: "/cookie-policy" },
  { id: "contatti", label: "Contatti", href: "/contatti" },
];

const CONTENT: Record<LegalPageId, LegalContent> = {
  privacy: {
    title: "Privacy Policy",
    description:
      "Come Incontri di Bakeka tratta i dati personali degli utenti maggiorenni: dati raccolti, finalità, diritti e contatti.",
    path: "/privacy",
    intro:
      "Questa informativa descrive come vengono trattati i dati personali di chi usa Incontri di Bakeka, la bacheca italiana di annunci personali riservata a persone maggiorenni, ai sensi del Regolamento (UE) 2016/679 (GDPR) e della normativa italiana applicabile.",
    sections: [
      {
        heading: "Titolare del trattamento",
        paragraphs: [
          "Il titolare del trattamento è Incontri di Bakeka, gestore del sito incontridibakeka.com. Per qualsiasi richiesta relativa ai tuoi dati personali puoi contattarci tramite il profilo Instagram ufficiale @incontridibakeka, indicato anche nella pagina Contatti.",
        ],
      },
      {
        heading: "Dati che trattiamo",
        list: [
          "Dati account: nome o nickname, indirizzo email e credenziali di accesso (la password è gestita in forma protetta dal fornitore di autenticazione e non è leggibile dal gestore del sito).",
          "Contenuti pubblicati da te: annunci, descrizioni, fotografie, città, categoria ed eventuali recapiti (telefono, WhatsApp o altri) che scegli volontariamente di mostrare nell'annuncio.",
          "Messaggi scambiati con altri utenti all'interno della piattaforma e segnalazioni di contenuti o comportamenti.",
          "Dati relativi ad acquisti di crediti o opzioni di visibilità: l'operazione di pagamento è gestita dal fornitore di pagamento (Stripe); non riceviamo né conserviamo i dati completi della tua carta.",
          "Dati tecnici di navigazione necessari per sicurezza e funzionamento (ad esempio log tecnici e informazioni sul dispositivo/browser).",
          "Dati analytics (pagine visitate, eventi di utilizzo, identificativo casuale del visitatore e provenienza della visita) solo se hai prestato il consenso tramite il banner cookie: senza consenso gli analytics restano spenti.",
        ],
      },
      {
        heading: "Finalità e basi giuridiche",
        list: [
          "Creare e gestire il tuo account e permetterti di pubblicare annunci e contattare altri utenti (esecuzione del contratto / misure precontrattuali).",
          "Gestire acquisti di crediti e opzioni di visibilità (esecuzione del contratto e obblighi di legge, ad esempio contabili).",
          "Prevenire abusi, frodi e contenuti vietati, moderare la piattaforma e tutelare la sicurezza degli utenti (legittimo interesse e obblighi di legge).",
          "Rispondere a richieste di supporto e segnalazioni (legittimo interesse / esecuzione del contratto).",
          "Misurare l'utilizzo del sito tramite analytics (solo con il tuo consenso, revocabile in qualsiasi momento).",
        ],
      },
      {
        heading: "Annunci e recapiti pubblici",
        paragraphs: [
          "Gli annunci sono visibili pubblicamente sul sito. Non inserire nell'annuncio dati che non vuoi rendere pubblici: se pubblichi un numero di telefono, un profilo social o altri recapiti, chiunque potrà vederli e contattarti anche fuori dalla piattaforma. Puoi modificare o rimuovere l'annuncio in qualsiasi momento dal tuo account.",
          "È vietato pubblicare dati personali, fotografie o recapiti di altre persone senza il loro consenso.",
        ],
      },
      {
        heading: "Chi può accedere ai dati",
        paragraphs: [
          "I dati sono trattati dal gestore del sito e dai fornitori tecnici che erogano i servizi necessari al funzionamento della piattaforma (hosting, database e autenticazione tramite Supabase; pagamenti tramite Stripe; distribuzione del sito), in qualità di responsabili del trattamento o titolari autonomi secondo i rispettivi ruoli. Non vendiamo i tuoi dati personali a terzi. I dati possono essere comunicati alle autorità competenti quando richiesto dalla legge.",
        ],
      },
      {
        heading: "Conservazione",
        paragraphs: [
          "I dati dell'account e gli annunci sono conservati finché l'account resta attivo o finché non li rimuovi. Dopo la cancellazione dell'account, i dati vengono eliminati o anonimizzati, salvo quelli che dobbiamo conservare per obblighi di legge (ad esempio documentazione contabile) o per tutelare i nostri diritti in caso di abusi o controversie. I dati analytics, raccolti solo con consenso, sono conservati per il tempo necessario alle finalità statistiche.",
        ],
      },
      {
        heading: "I tuoi diritti",
        paragraphs: [
          "Puoi esercitare i diritti previsti dagli articoli 15-22 del GDPR: accesso, rettifica, cancellazione, limitazione, portabilità, opposizione al trattamento e revoca del consenso (senza pregiudicare la liceità del trattamento precedente). Per esercitarli contattaci tramite Instagram (@incontridibakeka) indicando l'email del tuo account, così da poterti identificare.",
          "Hai inoltre il diritto di proporre reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).",
        ],
      },
      {
        heading: "Minori",
        paragraphs: [
          "Il sito è riservato esclusivamente a persone maggiorenni. Non raccogliamo consapevolmente dati di minori: se veniamo a conoscenza di un account appartenente a un minore, lo rimuoviamo.",
        ],
      },
      {
        heading: "Cookie e strumenti di tracciamento",
        paragraphs: [
          "Per cookie e strumenti analoghi (localStorage e sessionStorage) consulta la Cookie Policy: gli analytics sono attivi solo dopo il tuo consenso esplicito.",
        ],
      },
      {
        heading: "Modifiche a questa informativa",
        paragraphs: [
          "Possiamo aggiornare questa informativa, ad esempio per modifiche normative o del servizio. La versione aggiornata sarà pubblicata su questa pagina con la data di ultimo aggiornamento.",
        ],
      },
    ],
  },
  termini: {
    title: "Termini e Condizioni",
    description:
      "Condizioni d'uso di Incontri di Bakeka: requisiti 18+, regole sugli annunci, contenuti vietati, crediti e responsabilità.",
    path: "/termini",
    intro:
      "Questi termini regolano l'uso di Incontri di Bakeka (incontridibakeka.com), bacheca di annunci personali riservata esclusivamente a persone maggiorenni. Usando il sito o creando un account dichiari di averli letti e accettati.",
    sections: [
      {
        heading: "Chi può usare il sito",
        paragraphs: [
          "Il servizio è riservato a chi ha compiuto 18 anni. Registrandoti dichiari di essere maggiorenne e che i dati forniti sono veritieri. Possiamo sospendere o chiudere account di minori o creati con dati falsi.",
        ],
      },
      {
        heading: "Natura del servizio",
        paragraphs: [
          "Incontri di Bakeka è una bacheca: mette a disposizione strumenti per pubblicare annunci personali, cercare annunci di altri utenti e contattarsi tramite messaggi in piattaforma. Gli annunci sono pubblicati dagli utenti, che ne sono gli unici responsabili. Non verifichiamo l'identità degli utenti né garantiamo la veridicità degli annunci, l'esito dei contatti o eventuali incontri, che avvengono sotto la responsabilità delle persone coinvolte.",
        ],
      },
      {
        heading: "Regole sugli annunci e contenuti vietati",
        paragraphs: ["Pubblicando un annuncio o un messaggio ti impegni a non inserire:"],
        list: [
          "contenuti che coinvolgono minori, in qualsiasi forma;",
          "contenuti illegali, o che promuovono attività illegali, secondo la legge italiana;",
          "fotografie, dati personali o recapiti di altre persone senza il loro consenso;",
          "contenuti non consensuali, molestie, minacce, discriminazioni o incitazione all'odio;",
          "annunci falsi, ingannevoli, duplicati in massa o spam;",
          "richieste di denaro, truffe o tentativi di frode ai danni di altri utenti;",
          "contenuti che violano diritti di terzi (ad esempio diritti d'autore o di immagine).",
        ],
      },
      {
        heading: "Moderazione e segnalazioni",
        paragraphs: [
          "Possiamo rimuovere annunci e contenuti che violano questi termini o la legge, e sospendere o chiudere gli account responsabili, anche senza preavviso in caso di violazioni gravi. Se vedi un contenuto scorretto, segnalalo tramite gli strumenti presenti sul sito o contattandoci su Instagram (@incontridibakeka).",
        ],
      },
      {
        heading: "Sicurezza personale",
        paragraphs: [
          "Non condividere subito recapiti personali, indirizzo o documenti con persone conosciute tramite la bacheca. Incontra eventuali contatti in luoghi pubblici, avvisa una persona di fiducia e interrompi qualsiasi contatto che ti mette a disagio. Non inviare denaro a sconosciuti.",
        ],
      },
      {
        heading: "Crediti e opzioni a pagamento",
        paragraphs: [
          "La pubblicazione di base degli annunci è gratuita. Alcune opzioni di visibilità aggiuntiva (ad esempio vetrina o promozione dell'annuncio) possono richiedere crediti acquistabili sul sito: prezzo, durata e caratteristiche sono mostrati prima dell'acquisto. I pagamenti sono gestiti tramite Stripe. Restano fermi i diritti riconosciuti dalla legge ai consumatori, inclusi quelli in materia di recesso e rimborsi ove applicabili.",
        ],
      },
      {
        heading: "Responsabilità",
        paragraphs: [
          "Ci impegniamo a mantenere il servizio funzionante e sicuro, ma non garantiamo che sia sempre disponibile o privo di errori. Nei limiti consentiti dalla legge, non rispondiamo dei contenuti pubblicati dagli utenti, dei rapporti tra utenti né di danni derivanti da incontri o contatti avvenuti fuori dalla piattaforma. Nulla in questi termini limita responsabilità che non possono essere escluse per legge.",
        ],
      },
      {
        heading: "Proprietà intellettuale",
        paragraphs: [
          "Marchio, grafica e contenuti del sito (esclusi gli annunci degli utenti) appartengono a Incontri di Bakeka o ai rispettivi titolari. Pubblicando un annuncio ci concedi una licenza gratuita e non esclusiva per mostrarlo sul sito e promuoverlo nei canali del servizio, finché l'annuncio resta pubblicato. Per proteggere gli annunci dalla copia non autorizzata, sulle fotografie caricate può essere applicata la firma «incontridibakeka.com».",
        ],
      },
      {
        heading: "Divieto di copia e raccolta automatica",
        paragraphs: [
          "Senza il nostro permesso scritto, e salvo che si tratti del tuo stesso annuncio, è vietato copiare, ripubblicare o riutilizzare su altri siti o servizi annunci, fotografie, testi o recapiti presenti su Incontri di Bakeka. È altresì vietato raccoglierli in modo automatico o sistematico, anche tramite scraping, bot, feed o strumenti analoghi, e rimuovere, coprire o alterare la firma «incontridibakeka.com» applicata alle fotografie. Restano fermi i diritti dei singoli utenti sui propri contenuti e gli usi consentiti dalla legge.",
        ],
      },
      {
        heading: "Modifiche ai termini",
        paragraphs: [
          "Possiamo aggiornare questi termini per esigenze normative o del servizio. La versione aggiornata sarà pubblicata su questa pagina con la data di ultimo aggiornamento; continuando a usare il sito dopo la pubblicazione accetti i nuovi termini.",
        ],
      },
      {
        heading: "Legge applicabile",
        paragraphs: [
          "Questi termini sono regolati dalla legge italiana. Per i consumatori restano ferme le tutele e il foro previsti dalla normativa a loro protezione.",
        ],
      },
    ],
  },
  "cookie-policy": {
    title: "Cookie Policy",
    description:
      "Cookie e strumenti di archiviazione usati da Incontri di Bakeka: tecnici sempre attivi, analytics solo dopo consenso.",
    path: "/cookie-policy",
    intro:
      "Questa pagina spiega quali cookie e strumenti analoghi (localStorage e sessionStorage del browser) usa Incontri di Bakeka e come gestire le tue preferenze.",
    sections: [
      {
        heading: "Strumenti tecnici (sempre attivi)",
        paragraphs: [
          "Sono necessari per far funzionare il sito e non richiedono consenso:",
        ],
        list: [
          "sessione e autenticazione: mantengono l'accesso al tuo account;",
          "verifica età: ricorda che hai dichiarato di avere almeno 18 anni;",
          "preferenze: tema grafico, annunci salvati e la scelta stessa sui cookie;",
          "sicurezza: protezione del servizio da abusi e accessi non autorizzati.",
        ],
      },
      {
        heading: "Analytics (solo con il tuo consenso)",
        paragraphs: [
          "Gli analytics ci aiutano a capire in forma aggregata come viene usato il sito (pagine visitate, eventi come registrazione o pubblicazione di un annuncio, provenienza della visita). Sono spenti per impostazione predefinita: nessun evento viene inviato e nessun identificativo analytics viene creato finché non premi «Accetta analytics» nel banner. Se scegli «Solo necessari», gli analytics restano disattivati.",
          "Quando attivi, gli analytics salvano nel browser un identificativo casuale del visitatore e, per la durata della sessione, le informazioni di provenienza della visita (ad esempio parametri di campagna o sito di provenienza).",
        ],
      },
      {
        heading: "Cookie di terze parti",
        paragraphs: [
          "Alcune funzioni possono comportare l'uso di strumenti di fornitori terzi, ad esempio per i pagamenti (Stripe) quando acquisti crediti, o per contenuti e link esterni (ad esempio Instagram). Tali fornitori trattano i dati secondo le proprie informative, consultabili sui rispettivi siti.",
        ],
      },
      {
        heading: "Come cambiare la tua scelta",
        paragraphs: [
          "Puoi modificare o revocare il consenso in qualsiasi momento dal link «Preferenze cookie» presente nel footer del sito: se revochi il consenso, gli identificativi analytics salvati nel browser vengono rimossi. Puoi inoltre cancellare cookie e dati dei siti dalle impostazioni del tuo browser; in quel caso alcune funzioni (ad esempio l'accesso all'account o la verifica età) ti saranno richieste di nuovo.",
        ],
      },
      {
        heading: "Aggiornamenti",
        paragraphs: [
          "Se introdurremo nuovi strumenti di tracciamento, aggiorneremo questa pagina e, ove richiesto, ti chiederemo nuovamente il consenso tramite il banner.",
        ],
      },
    ],
  },
  contatti: {
    title: "Contatti",
    description:
      "Come contattare Incontri di Bakeka: profilo Instagram ufficiale, segnalazioni e richieste privacy.",
    path: "/contatti",
    intro:
      "Per domande sul sito, supporto sull'account, segnalazioni e richieste relative ai tuoi dati personali, il canale di contatto attuale è il nostro profilo Instagram ufficiale.",
    sections: [
      {
        heading: "Instagram",
        paragraphs: [
          "Scrivici in direct su Instagram a @incontridibakeka: è il canale ufficiale per supporto e segnalazioni. Indica, se riguarda il tuo account, l'email con cui ti sei registrato, così possiamo identificarti. Non inviarci mai la tua password: non te la chiederemo in nessun caso.",
        ],
      },
      {
        heading: "Segnalare un annuncio o un utente",
        paragraphs: [
          "Se un annuncio o un comportamento viola i Termini e Condizioni (ad esempio contenuti falsi, molestie o dati di terzi senza consenso), usa gli strumenti di segnalazione presenti sul sito oppure scrivici su Instagram indicando il link dell'annuncio e il motivo della segnalazione. Le segnalazioni urgenti riguardanti minori o attività illegali possono anche essere rivolte direttamente alle autorità competenti.",
        ],
      },
      {
        heading: "Richieste privacy",
        paragraphs: [
          "Per esercitare i diritti previsti dal GDPR (accesso, cancellazione, rettifica e gli altri indicati nella Privacy Policy) contattaci su Instagram @incontridibakeka indicando l'email del tuo account.",
        ],
      },
      {
        heading: "Tempi di risposta",
        paragraphs: [
          "Rispondiamo appena possibile, in ordine di arrivo e priorità: le segnalazioni di sicurezza e abuso hanno la precedenza.",
        ],
      },
    ],
  },
};

function IncompleteDataNote() {
  return (
    <aside className="mb-8 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-100">
      <strong className="font-semibold">Nota — dati da completare:</strong>{" "}
      i dati identificativi completi del gestore (denominazione o ragione
      sociale, sede, codice fiscale / partita IVA ed eventuale indirizzo
      email o PEC dedicato) saranno inseriti in questa pagina appena
      disponibili. Nel frattempo il titolare è indicato in forma generica
      come «Incontri di Bakeka» e il contatto ufficiale è il profilo
      Instagram{" "}
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline-offset-4 hover:underline"
      >
        @incontridibakeka
      </a>
      .
    </aside>
  );
}

export default function LegalPage({ page }: { page: LegalPageId }) {
  const content = CONTENT[page];

  useEffect(() => {
    setPageMetadata({
      title: `${content.title} | Incontri di Bakeka`,
      description: content.description,
      path: content.path,
    });
  }, [content]);

  return (
    <div className="min-h-screen bg-[#050303] text-[#fff8f0]">
      <header className="border-b border-white/10">
        <div className="container flex h-16 items-center justify-between">
          <a href="/" aria-label="Incontri di Bakeka — torna alla home">
            <img src="/logo.svg" alt="Incontri di Bakeka" className="h-9 w-auto" />
          </a>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold transition-colors hover:border-rose-400/50 hover:text-rose-200"
            aria-label="Incontri di Bakeka su Instagram (@incontridibakeka)"
          >
            <Instagram className="h-4 w-4" aria-hidden="true" />
            @incontridibakeka
          </a>
        </div>
      </header>

      <main className="container max-w-3xl py-10 md:py-14">
        <h1 className="mb-3 text-3xl font-extrabold md:text-4xl">
          {content.title}
        </h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Ultimo aggiornamento: {LAST_UPDATED} · Servizio riservato a
          maggiorenni (18+)
        </p>
        <p className="mb-8 leading-relaxed text-muted-foreground">
          {content.intro}
        </p>

        <IncompleteDataNote />

        {page === "contatti" && (
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-10 inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-3 font-bold text-white shadow-lg transition hover:brightness-110"
          >
            <Instagram className="h-5 w-5" aria-hidden="true" />
            Scrivici su Instagram — @incontridibakeka
          </a>
        )}

        <div className="space-y-8">
          {content.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="mb-2 text-xl font-bold">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 40)}
                  className="mb-3 leading-relaxed text-muted-foreground"
                >
                  {paragraph}
                </p>
              ))}
              {section.list && (
                <ul className="list-disc space-y-2 pl-5 leading-relaxed text-muted-foreground">
                  {section.list.map((item) => (
                    <li key={item.slice(0, 40)}>{item}</li>
                  ))}
                </ul>
              )}
              {page === "cookie-policy" &&
                section.heading.startsWith("Come cambiare") && (
                  <button
                    type="button"
                    onClick={openCookiePreferences}
                    className="mt-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold transition-colors hover:border-rose-400/50 hover:text-rose-200"
                  >
                    Apri le preferenze cookie
                  </button>
                )}
            </section>
          ))}
        </div>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="container flex flex-col items-center gap-4 text-center">
          <nav
            aria-label="Pagine legali"
            className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground"
          >
            {LEGAL_LINKS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                aria-current={link.id === page ? "page" : undefined}
                className={
                  link.id === page
                    ? "font-semibold text-rose-300"
                    : "hover:text-rose-300"
                }
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={openCookiePreferences}
              className="hover:text-rose-300"
            >
              Preferenze cookie
            </button>
          </nav>
          <p className="text-sm text-muted-foreground">
            Tutti gli annunci sono destinati a maggiori di 18 anni.
          </p>
          <p className="text-sm text-muted-foreground">
            &copy; 2026 Incontri di Bakeka. Tutti i diritti riservati.
          </p>
        </div>
      </footer>
    </div>
  );
}
