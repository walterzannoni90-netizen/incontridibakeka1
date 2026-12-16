# Piano di crescita — Incontri di Bakeka (incontridibakeka.com)

> Piano organico e legale per far crescere una bacheca italiana di annunci personali per adulti.
> Punto di partenza reale (dicembre 2026): circa **3 annunci**, città pilota **Napoli** (proprietario a Napoli) e **Bologna**, Instagram **@incontridibakeka** già esistente, TikTok da valutare.
> Regole non negoziabili: **niente spam, niente annunci falsi, niente account fake, niente pratiche ingannevoli**. La crescita lenta ma vera è l'unica che regge: in questo settore la fiducia è il prodotto.

---

## 1. Posizionamento onesto

### Cosa siamo (e va detto chiaramente)
- Una bacheca **giovane e piccola**, italiana, per annunci personali tra adulti (18+).
- Pubblicazione **gratuita**, messaggistica interna (non serve esporre telefono/email), guida sicurezza PDF scaricabile.
- Leve differenzianti rispetto ai grandi portali: **moderazione umana e rapida, privacy (contatti solo interni), trasparenza sui numeri reali, zero annunci inventati**.

Frase guida da usare ovunque (sito, social, presentazioni):
> "Siamo piccoli e lo diciamo. Ogni annuncio che vedi è di una persona vera, controllato da una persona vera."

### Cosa NON promettere mai
- ❌ "Migliaia di utenti / annunci" se non è vero (niente contatori gonfiati, niente "online ora" falsi).
- ❌ Risultati garantiti ("troverai sicuramente qualcuno", "risposte in 5 minuti").
- ❌ Sicurezza assoluta: si promettono **strumenti e controlli**, non l'impossibile ("moderiamo e rispondiamo alle segnalazioni entro X ore", non "qui non succede mai nulla").
- ❌ Contenuti espliciti o sollecitazione sessuale sui social: Instagram e TikTok li vietano e bannano (vedi §5).
- ❌ Anonimato totale: la privacy è protetta, ma in caso di illeciti si collabora con le autorità. Dirlo aumenta la fiducia, non la riduce.

### Perché questo posizionamento funziona
I grandi concorrenti hanno volume ma anche truffe, profili falsi e zero assistenza. Un sito piccolo che risponde, modera e dice la verità ha una nicchia reale: chi cerca **pochi contatti ma veri e sicuri**, soprattutto a livello locale.

---

## 2. Obiettivi 30 / 60 / 90 giorni

Numeri volutamente realistici per un sito che parte da ~3 annunci. Se si superano, ottimo; se si inseguono numeri irreali si finisce a fare spam o annunci falsi, che è esattamente ciò che uccide il progetto.

| Metrica | Oggi | 30 giorni | 60 giorni | 90 giorni |
|---|---|---|---|---|
| Annunci reali attivi (totale) | ~3 | 15–25 | 40–70 | 80–150 |
| Annunci reali attivi a Napoli | — | 10–15 | 25–40 | 50–90 |
| Iscritti registrati (cumulati) | — | 50–100 | 150–300 | 350–700 |
| Visite organiche/mese (Google) | ~0 | 200–500 | 800–1.500 | 2.000–4.000 |
| Sessioni totali/mese (tutti i canali) | — | 500–1.000 | 1.500–3.000 | 4.000–8.000 |
| Tasso di risposta ai messaggi* | n.d. | misurarlo | ≥ 25% | ≥ 35% |
| Segnalazioni gestite entro 24h | — | 100% | 100% | 100% |
| Follower Instagram | esistente | +100–200 | +300–500 | +600–1.000 |

\* Tasso di risposta = conversazioni con almeno una risposta / conversazioni avviate. È la metrica di salute più importante: se la gente scrive e nessuno risponde, il sito muore anche con tanti annunci.

**Regola di lettura:** a 30 giorni conta solo Napoli (massa critica locale). Bologna resta "in osservazione": si investe lì solo quando Napoli ha almeno ~30 annunci attivi e risposte reali, altrimenti si disperdono le energie su due città vuote.

### Come misurare (strumenti già presenti + da attivare)

Già nel codice (`client/src/lib/analytics.ts`): analytics proprietaria su Supabase (Edge Function `analytics-event`), senza cookie di terze parti, con eventi:
`page_view`, `sign_up`, `login`, `ad_publish`, `contact_open`, `checkout_start`, `checkout_created`, `payment_completed`, `share`, più attribuzione UTM (`utm_source/medium/campaign/content`) e referrer. 

Questo basta per quasi tutto:
- **Iscritti** → eventi `sign_up` (per fonte UTM: capisci se arrivano da Instagram, QR, blog…).
- **Annunci pubblicati** → `ad_publish` (con categoria e città nei metadati).
- **Interesse reale** → `contact_open` per annuncio/città.
- **Visite per canale** → `page_view` raggruppate per `source/medium`.

Da attivare subito (gratis, 30 minuti):
1. **Google Search Console** per incontridibakeka.com: query, impressioni, clic, posizione media, pagine indicizzate. È l'unica fonte vera per la SEO.
2. **Bing Webmaster Tools** (importa da Search Console): Bing alimenta anche altri motori.
3. Un semplice foglio di calcolo settimanale (o tabella Supabase) con le metriche della tabella sopra, compilato ogni lunedì. 10 minuti, sempre lo stesso giorno.

Non serve Google Analytics all'inizio: l'analytics proprietaria è più leggera e più rispettosa della privacy (argomento vendibile in questo settore). Valutare GA4 solo se servono analisi che Supabase non dà.

**UTM obbligatori** su ogni link condiviso fuori dal sito:
`?utm_source=instagram&utm_medium=social&utm_campaign=napoli-lancio` (idem `tiktok`, `qr-volantino`, `partner-<nome>`). Senza UTM non saprai mai cosa funziona.

---

## 3. SEO locale

### Principio: una città alla volta, Napoli prima
Il codice ha già pagine città (`/incontri/<città>/`, es. `/incontri/napoli/`) e pagine categoria per le 10 categorie esistenti (Donna cerca uomo, Uomo cerca donna, Trans, Donna cerca donna, Uomo cerca uomo, Coppie, Massaggi, Accompagnatrici, Eventi e feste, Amicizia). La lista città in `shared/data.ts` ne contiene ~90: **non spingerle tutte**. Pagine città vuote o con 1 annuncio sono "thin content": Google le ignora o le penalizza, e l'utente che ci arriva scappa.

- **Napoli**: unica città da promuovere attivamente nei primi 90 giorni (Walter è lì: può fare passaparola, partner locali, QR veri).
- **Bologna**: seconda pilota solo dopo la soglia Napoli (§2). Nel frattempo la pagina esiste ma non la si spinge.
- **Altre città**: lasciare le pagine raggiungibili ma non promuoverle; valutare `noindex` per le città con 0 annunci finché non hanno almeno 3–5 annunci reali (da decidere col codice, non in questo piano).

### Pagine città e categoria: cosa devono contenere
Per Napoli (e poi Bologna) la pagina deve essere utile anche con pochi annunci:
- Titolo/H1 chiari: "Incontri a Napoli — annunci personali" (già impostato in `CityPage.tsx`).
- 150–300 parole originali sulla città: zone, come funziona la bacheca lì, consigli sicurezza locali. Niente testo copiato uguale per ogni città cambiando solo il nome: Google lo riconosce.
- Annunci attivi reali, con data di pubblicazione visibile (freschezza = fiducia).
- Link interni: alle categorie presenti a Napoli, agli articoli blog pertinenti, alla guida sicurezza.
- FAQ brevi (3–5) specifiche: "È gratis pubblicare a Napoli?", "Devo mostrare il mio numero?", "Come segnalo un annuncio?".
- Se gli annunci sono pochi, dirlo: "Stiamo crescendo a Napoli: pubblica gratis il tuo annuncio" con CTA. L'onestà converte più del vuoto travestito.

Stesso schema per le pagine categoria, ma solo per le categorie con annunci reali.

### Google Business Profile: no (per ora)
Un profilo Google Business ha senso per un'attività con sede aperta al pubblico. Incontri di Bakeka è un servizio online senza vetrina fisica: creare una scheda con indirizzo inventato o di casa viola le linee guida Google e rischia sospensione e problemi di privacy per Walter. **Da non fare.** Se in futuro ci sarà una sede/ufficio vero e verificabile, si rivaluta. Per la SEO locale online contano pagine città, contenuti e link, non la scheda Maps.

### Keyword: intenti realistici
Non inseguire "incontri" (dominata da colossi). Puntare su intenti lunghi e locali, dove un sito piccolo può entrare:
- Locali: "annunci personali napoli", "bacheca incontri napoli", "conoscere persone a napoli", "annunci amicizia napoli", "eventi single napoli".
- Sicurezza/fiducia (poca concorrenza, alta fiducia): "come riconoscere annunci falsi incontri", "incontri sicuri consigli", "truffe annunci personali come evitarle".
- Informativi: "come scrivere un annuncio personale efficace", "cosa scrivere nel primo messaggio".
- Categoria+città solo dove ci sono annunci veri: "amicizia napoli annunci", ecc.

Verificare volumi e posizioni reali in Search Console dopo 30 giorni e aggiustare: i dati veri battono le ipotesi.

### Internal linking (regole semplici)
- Ogni articolo blog linka: 1 pagina città (Napoli) + 1 categoria + guida sicurezza o pagina "come funziona".
- Pagina città Napoli linka: categorie attive, 2–3 articoli, guida sicurezza.
- Homepage linka Napoli in evidenza finché è la pilota ("Partiamo da Napoli").
- Testo dei link descrittivo ("annunci personali a Napoli"), mai "clicca qui".

### Contenuti evergreen
Blog e guida sicurezza sono l'asset SEO principale (§4). Aggiornare gli articoli esistenti ogni 3–6 mesi (data di aggiornamento visibile) vale più che pubblicarne di nuovi e deboli.

---

## 4. Blog: calendario 12 articoli

Già presenti in `client/src/data/blog-data.ts` (8 articoli): Come funziona Incontri di Bakeka; Come creare un annuncio chiaro ed efficace; Incontri più sicuri: controlli prima di vedersi; Pubblicazione gratuita, Premium e Vetrina; Come funzionano moderazione e segnalazioni; Privacy nei messaggi e nei contatti; Come riconoscere un annuncio sospetto; Gestire annunci, visibilità e scadenze.

I 12 nuovi, uno a settimana (3 mesi), riusando la **guida sicurezza PDF** come contenuto scaricabile collegato (lead magnet onesto: niente email obbligatoria per scaricarla, o al massimo facoltativa):

| # | Titolo | Intento di ricerca | CTA |
|---|---|---|---|
| 1 | Annunci personali a Napoli: come funziona la bacheca e come iniziare | Locale/transazionale | Pubblica gratis a Napoli |
| 2 | Primo messaggio a uno sconosciuto: 7 esempi che non fanno scappare | Informativo | Vedi annunci Napoli |
| 3 | Truffe negli annunci personali: i 10 segnali da riconoscere subito | Sicurezza | Scarica la guida sicurezza |
| 4 | Foto nell'annuncio: cosa mostrare e cosa non mostrare mai | Pubblicare | Crea il tuo annuncio |
| 5 | Conoscere persone nuove a Napoli da adulti: idee e luoghi sociali | Locale/informativo | Categoria Amicizia/Eventi Napoli |
| 6 | Perché nessuno risponde al tuo annuncio (e come rimediare) | Pubblicare | Modifica/pubblica annuncio |
| 7 | Privacy online: proteggere numero, social e identità quando conosci qualcuno | Sicurezza | Guida sicurezza PDF |
| 8 | Amicizia da adulti: perché è difficile e dove trovare persone affini | Informativo | Categoria Amicizia |
| 9 | Primo incontro dal vivo: checklist di sicurezza completa | Sicurezza | Guida sicurezza PDF |
| 10 | Annunci veri vs profili falsi: come distinguiamo e moderiamo noi | Fiducia/piattaforma | Come funziona + segnala |
| 11 | Eventi e serate per single e nuove conoscenze: come proporli in bacheca | Locale/community | Categoria Eventi e feste |
| 12 | 90 giorni di bacheca a Napoli: numeri veri, cosa abbiamo imparato | Trasparenza | Pubblica gratis / seguici su Instagram |

Regole editoriali:
- 800–1.200 parole, linguaggio semplice, esempi concreti, niente contenuti espliciti (il blog deve restare indicizzabile e condivisibile ovunque).
- Ogni articolo: link interni (§3), CTA unica e chiara, data e autore ("Redazione Incontri di Bakeka" va bene; se firma Walter, ancora più fiducia).
- Ogni articolo diventa 1 carosello Instagram + 1 reel (§5): un contenuto, tre usi.
- L'articolo 12 (trasparenza) è strategico: pubblicare i numeri veri a 90 giorni, anche se piccoli, è il miglior marketing possibile in questo settore.

---

## 5. Social: Instagram e TikTok

### Regola zero: policy delle piattaforme
Instagram e TikTok **vietano contenuti sessuali espliciti, nudità, sollecitazione sessuale e promozione di servizi sessuali**. Un account di una bacheca per adulti vive sul filo: si parla di **sicurezza, dating tips, community, dietro le quinte, umorismo leggero non esplicito**. Mai: foto di annunci, screenshot di chat, corpi, doppi sensi spinti, link a contenuti per adulti con linguaggio esplicito, "scrivi in DM per incontri".

Conseguenze pratiche:
- Bio sobria: "Bacheca italiana di annunci personali 18+ · Sicurezza e consigli per conoscere persone · Napoli 📍" + link al sito (con UTM).
- Account impostato come business/creator, età minima 18+ se la piattaforma lo consente nelle impostazioni.
- **TikTok: sì, ma dopo Instagram.** Aprire TikTok quando Instagram ha una cadenza stabile (settimana 3–4), riusando gli stessi reel. Non partire con due canali da zero insieme.
- Mai comprare follower, mai follow/unfollow di massa, mai commenti spam sotto post altrui: oltre a essere pratiche scorrette, gli algoritmi le puniscono.

### Cadenza sostenibile (poche ore/settimana)
- **Instagram**: 3 reel/settimana + 2 caroselli/settimana (riuso blog) + storie nei giorni di pubblicazione (sondaggi, domande).
- **TikTok**: gli stessi 3 reel, ripubblicati senza watermark (montare il video una volta, caricarlo su entrambe le piattaforme).
- Batch: girare tutti i video in **una sessione da 1–2 ore a settimana**. Walter in faccia ai video (o voce fuori campo) funziona molto meglio di grafiche anonime: è il "fondatore vero" il differenziale.

### 20 idee concrete policy-safe
Hook = prime 2 secondi / prima riga. CTA standard: "Link in bio: bacheca gratuita, partiamo da Napoli" (variare solo il motivo).

1. **Reel** — Hook: "3 segnali che un annuncio è una truffa". CTA: guida sicurezza gratuita sul sito.
2. **Carosello** — "Checklist primo incontro dal vivo" (5 slide). CTA: salva il post + guida PDF.
3. **Reel** — "Perché ho creato una bacheca piccola invece di un'altra app" (dietro le quinte, Walter). CTA: seguici, partiamo da Napoli.
4. **Reel** — "Il primo messaggio che fa scappare tutti" (umorismo leggero, esempi inventati e dichiarati tali). CTA: articolo sul blog.
5. **Carosello** — "Foto sì / foto no nel tuo annuncio". CTA: pubblica gratis.
6. **Reel** — "Cosa controllo prima di approvare un annuncio" (moderazione trasparente). CTA: come funziona la moderazione (blog).
7. **Reel** — "Napoli: 3 posti tranquilli per un primo caffè conoscitivo" (locale, utile, condivisibile). CTA: annunci Napoli.
8. **Carosello** — "Privacy: 5 cose da non condividere subito con uno sconosciuto". CTA: guida sicurezza.
9. **Reel** — Sondaggio parlato: "Meglio scrivere subito o aspettare?" + risposte nelle storie. CTA: commenta.
10. **Reel** — "Numeri veri del mese: annunci, iscritti, segnalazioni gestite" (trasparenza mensile). CTA: aiutaci a crescere a Napoli.
11. **Carosello** — "Come scrivere un annuncio chiaro in 4 righe" (template). CTA: copia il template sul sito.
12. **Reel** — "Red flag nelle chat: ti chiede soldi/gift card = blocca e segnala". CTA: come segnalare.
13. **Reel** — Dietro le quinte: "Oggi modero gli annunci di Napoli, ecco cosa scarto e perché" (senza mostrare contenuti reali). CTA: fiducia/moderazione.
14. **Carosello** — "Amicizia da adulti a Napoli: non sei l'unico a cercarla". CTA: categoria Amicizia.
15. **Reel** — "3 errori che rendono il tuo annuncio invisibile". CTA: articolo blog.
16. **Reel** — Q&A: rispondere a una domanda vera dei follower (anonima). CTA: fai la tua domanda nelle storie.
17. **Carosello** — "Eventi e serate: come proporre la tua idea in bacheca". CTA: categoria Eventi e feste.
18. **Reel** — "Perché da noi non vedi numeri di telefono" (privacy come scelta). CTA: messaggistica interna.
19. **Reel** — Umorismo leggero: "Tipi di annunci spiegati male" (senza prendere in giro categorie di persone). CTA: seguici.
20. **Carosello/Reel** — "90 giorni a Napoli: cosa abbiamo imparato" (bilancio onesto). CTA: pubblica il tuo annuncio gratis.

### Cosa evitare per non farsi bannare
- Niente linguaggio esplicito, emoji con doppi sensi sessuali, hashtag tipo #incontrisessuali o simili.
- Niente immagini di corpi/lingerie, niente foto prese dagli annunci degli utenti (anche con consenso: policy + privacy).
- Niente promesse ("trova compagnia stasera"), niente inviti a contatti privati a scopo sessuale.
- Niente link a pagine con contenuti espliciti descritti come tali; il link va alla home/blog, con testo sobrio.
- Commenti: rispondere a tutti, rimuovere spam e molestie, fissare un commento con le regole della community.
- Se un contenuto viene rimosso: non ripubblicarlo uguale, leggere la motivazione, adattare. Un account bannato a 3 mesi è un danno enorme per un progetto piccolo.

---

## 6. Acquisizione dei primi annunci reali a Napoli

Il problema classico: senza annunci non arrivano utenti, senza utenti nessuno pubblica. Si rompe **localmente e di persona**, non con trucchi online.

### Canali leciti (in ordine di priorità)
1. **Passaparola e rete personale di Walter a Napoli**: amici, conoscenti, attività che frequenta. Messaggio onesto: "Ho aperto una bacheca gratuita, partiamo da Napoli, cerco i primi annunci veri: amicizia, eventi, conoscenze". Le prime 10 persone si trovano così, non con la SEO.
2. **Partner locali**: bar, pub, locali con serate, palestre, scuole di ballo, associazioni culturali/sportive, negozi con bacheca fisica. Proposta: volantino/QR in vetrina o in bacheca in cambio di visibilità gratuita nella categoria Eventi e feste (il locale pubblica le sue serate gratis). Accordo verbale semplice, niente soldi all'inizio.
3. **QR code fisici**: volantini A5 e biglietti con QR → pagina Napoli con UTM (`utm_source=qr&utm_medium=offline&utm_campaign=napoli-lancio`). Luoghi: partner locali, bacheche universitarie/associative **dove consentito** (chiedere sempre il permesso: volantinaggio abusivo = multe e cattiva reputazione).
4. **Community online esistenti, con permesso**: gruppi Facebook locali napoletani, forum, subreddit locali — **solo** dove le regole lo permettono e presentandosi da fondatore, senza spam ripetuto. Un post onesto ogni tanto vale più di 50 commenti copia-incolla (che fanno bannare).
5. **Instagram locale**: contenuti su Napoli (§5), collaborazioni con micro-pagine locali non a tema adulti (eventi, vita di quartiere), geotag Napoli.
6. **Incentivi alla pubblicazione (trasparenti)**: per i primi 90 giorni, **boost Vetrina gratuito temporaneo** ai primi annunci reali di Napoli (es. 7 giorni gratis ai primi 50 annunci approvati) e pubblicazione sempre gratuita. Va scritto chiaro: "promozione di lancio, gratuita, senza carta". Mai incentivi a pubblicare contenuti falsi o recensioni finte.

### Onboarding e moderazione rapida
- Pubblicazione in pochi minuti, senza chiedere dati inutili; email + conferma età 18+ come minimo.
- **Approvazione rapida ma umana**: obiettivo < 4 ore in orario diurno per i primi 90 giorni (Walter o Yamal in supporto). Chi pubblica e aspetta 2 giorni non torna.
- Email/messaggio di benvenuto con: come funziona, consigli sicurezza, link guida PDF, "rispondi ai messaggi: è così che la bacheca vive".
- Promemoria gentile a chi ha un annuncio senza foto o con testo troppo corto: suggerimenti concreti, non rimproveri.
- Scadenza annunci chiara e rinnovo semplice: annunci vecchi e abbandonati uccidono il tasso di risposta.

### Anti-spam, anti-truffa, verifica età
- **18+**: dichiarazione di maggiore età all'iscrizione + contenuti e linguaggio da adulti; rimozione immediata e segnalazione alle autorità di qualsiasi sospetto coinvolgimento di minori (tolleranza zero, procedura scritta).
- Moderazione preventiva sui primi annunci di ogni nuovo utente; controlli su testo duplicato, link esterni, numeri di telefono/WhatsApp nel testo (da bloccare: i contatti restano interni, è anche la promessa privacy).
- Segnali truffa da bloccare in moderazione: richieste di soldi/gift card, "investimenti", link a siti esterni, foto palesemente rubate/da stock spacciate per proprie, testi copia-incolla in serie.
- Rate limit: pochi annunci per utente, niente pubblicazione di massa.
- Ogni annuncio ha pulsante **segnala** visibile; ogni segnalazione ha un esito (§7).

---

## 7. Fiducia e sicurezza

È il posizionamento (§1), quindi va reso visibile e misurabile:
- **Moderazione**: umana, con regole pubbliche (cosa è ammesso, cosa viene rimosso e perché). Pagina "Moderazione e segnalazioni" già presente nel blog: linkarla da footer e da ogni annuncio.
- **Segnalazioni**: presa in carico entro **24 ore** (obiettivo interno: poche ore in orario diurno); esito comunicato a chi segnala ("grazie, abbiamo rimosso / verificato"). 100% gestite entro 24h è una metrica del piano (§2).
- **Tempi di risposta pubblici**: scrivere sul sito "rispondiamo alle segnalazioni entro 24 ore, alle email entro 48" — e rispettarlo. Una promessa piccola mantenuta vale più di dieci slogan.
- **Trasparenza numeri reali**: una riga in home o pagina dedicata, aggiornata mensilmente: annunci attivi, iscritti, segnalazioni gestite. Anche se i numeri sono piccoli. Mai gonfiarli.
- **Guida sicurezza PDF**: promossa in home, blog, social, email di benvenuto. È lo strumento che trasforma "sito per adulti" in "sito serio".
- **Privacy**: messaggistica interna, niente numeri esposti, analytics proprietaria senza tracker di terze parti (§2): dirlo esplicitamente è un vantaggio competitivo.

---

## 8. Monetizzazione futura (solo dopo massa critica)

Nel codice esistono già **shop crediti e boost** (`client/src/pages/Shop.tsx`, `client/src/lib/boost.ts`, pagamenti Stripe): pacchetti 10/30/70/150 crediti (€4,99–€34,99), Vetrina (1–7 giorni) e Premium (30 giorni, badge, fino a 5 foto).

Regole:
- **Pubblicazione e messaggistica restano gratuite sempre**: è la promessa di posizionamento. Si monetizza solo la **visibilità extra**, mai l'accesso alle persone.
- **Non spingere i boost finché non c'è traffico vero**: vendere visibilità su un sito vuoto distrugge la fiducia e genera rimborsi/recensioni negative.
- Soglie per iniziare a promuovere attivamente lo shop (tutte, non una):
  - ≥ 80–100 annunci attivi, di cui ≥ 50 a Napoli;
  - ≥ 4.000 sessioni/mese;
  - tasso di risposta ≥ 30%;
  - almeno qualche `contact_open` quotidiano spontaneo.
  Indicativamente: non prima del giorno 90, probabilmente oltre. Fino ad allora i boost si regalano come incentivo di lancio (§6) e lo shop resta accessibile ma non promosso.
- Quando si parte: prima i boost singoli a basso prezzo (Vetrina 1–3 giorni), niente abbonamenti forzati, niente crediti che scadono in modo oscuro, prezzi e condizioni chiari, rimborso semplice se il boost non viene erogato.
- Altre entrate future da valutare solo dopo: partnership locali a pagamento (locali/eventi in evidenza, dichiarati come sponsorizzati), mai vendita di dati, mai pubblicità invasiva di terze parti in un contesto così delicato per la privacy.

---

## 9. Checklist settimanale operativa

Impegno realistico: **3–5 ore/settimana di Walter**. Il resto è delegabile a Yamal (bozze, calendari, montaggi leggeri, report numeri, risposte tipo da approvare), ma **moderazione finale, rapporti con partner locali e faccia nei video restano di Walter**: sono la fiducia del progetto.

### Ogni giorno (10–15 minuti)
- [ ] Moderare nuovi annunci (obiettivo < 4h in orario diurno).
- [ ] Gestire segnalazioni (entro 24h, sempre).
- [ ] Rispondere a email/messaggi di supporto.

### Ogni settimana
| Attività | Chi | Tempo |
|---|---|---|
| Girare 3 reel in batch (idee §5) | Walter (Yamal prepara scalette/hook) | 1–1,5 h |
| Pubblicare 3 reel + 2 caroselli (IG, poi TikTok) | Yamal prepara, Walter approva | 30 min |
| 1 articolo blog (calendario §4) | Yamal bozza, Walter rivede/firma | 30–45 min |
| 2–3 contatti partner locali a Napoli (visita o messaggio) | Walter | 1 h |
| Controllare numeri: analytics Supabase + Search Console, aggiornare foglio metriche | Yamal raccoglie, Walter legge | 15 min |
| Rispondere a commenti/DM social | Walter/Yamal con approvazione | 30 min |
| Aggiornare numeri trasparenti sul sito (mensile) | Yamal | 10 min/mese |

### Ogni mese
- [ ] Reel/post "numeri veri del mese" (§5, idea 10).
- [ ] Revisione: cosa ha portato iscritti/annunci (UTM), tagliare ciò che non funziona.
- [ ] Aggiornare 1–2 articoli blog esistenti.
- [ ] Verificare soglie monetizzazione (§8) e avanzamento Bologna (§2).

### Rischi principali
- **Policy piattaforme social**: ban Instagram/TikTok per contenuti al limite → attenersi a §5, mai contenuti espliciti o sollecitazione; tenere il sito/blog come canale proprietario che nessuno può chiudere.
- **Privacy e GDPR**: dati personali e categorie particolari (orientamento, vita sessuale dedotta dalle categorie) richiedono base giuridica, informativa chiara, minimizzazione, sicurezza (Supabase/Stripe già nel codice), gestione richieste di cancellazione. Far revisionare informativa e termini da un professionista prima di crescere; niente vendita/condivisione dati.
- **Contenuti adulti e minori**: 18+ dichiarato e fatto rispettare, moderazione attiva, rimozione immediata e segnalazione alle autorità per qualsiasi sospetto coinvolgimento di minori; contenuti illegali rimossi e, dove dovuto, denunciati.
- **Truffe verso gli utenti**: moderazione preventiva, contatti interni, guida sicurezza, segnalazioni rapide (§6–7). Una truffa non gestita fa più danno di 100 annunci in meno.
- **Reputazione locale**: Walter ci mette la faccia a Napoli; partner e volantini solo con permesso, linguaggio sempre sobrio e rispettoso.
- **Crescita troppo lenta**: è il rischio normale, non un fallimento. Se a 90 giorni Napoli non arriva a ~50 annunci veri nonostante il lavoro, si rivede il posizionamento/categorie — **non** si passa a spam o annunci falsi.

---

*Piano redatto sulla base dello stato reale del repo: analytics proprietaria Supabase con UTM (`client/src/lib/analytics.ts`), blog con 8 articoli (`client/src/data/blog-data.ts`), 10 categorie (`shared/categories.json`), pagine città `/incontri/<città>/` e categoria, shop crediti/boost Vetrina e Premium con Stripe. Da aggiornare a 30/60/90 giorni con i numeri veri.*
