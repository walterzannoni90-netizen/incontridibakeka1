import { ArrowRight, CalendarHeart, MapPin, MessageCircle, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { useLocation } from "wouter";

/**
 * Banner promozionali interni (house ads) che promuovono il sito stesso.
 *
 * Rotazione automatica senza backend: la creatività mostrata dipende solo
 * dalla data, cambia ogni ROTATION_DAYS giorni ed è uguale per tutti i
 * visitatori nello stesso periodo:
 *   indice = Math.floor(giorniEpoch / ROTATION_DAYS) % banners.length
 * Con `slotOffset` posizioni diverse della stessa pagina mostrano banner
 * diversi nello stesso periodo.
 */

const ROTATION_DAYS = 3;
const DAY_MS = 86_400_000;

interface PromoBanner {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  href: string;
  image: string;
  imagePosition: string;
  theme: string;
  Icon: typeof Sparkles;
}

const BANNERS: PromoBanner[] = [
  {
    id: "pubblica-gratis",
    eyebrow: "Pubblica gratis",
    title: "Il tuo annuncio online in pochi minuti",
    description: "Registrati gratis, scegli categoria e città: il tuo annuncio è subito visibile a chi cerca nuove conoscenze.",
    action: "Pubblica ora gratis",
    href: "/?action=publish",
    image: "/images/hero-napoli.webp",
    imagePosition: "object-[68%_center]",
    theme: "from-violet-950/95 via-violet-900/85 to-fuchsia-900/40",
    Icon: Sparkles,
  },
  {
    id: "napoli",
    eyebrow: "Incontri a Napoli",
    title: "Nuove conoscenze nella tua città",
    description: "Sfoglia gli annunci attivi a Napoli e dintorni, con conteggi reali e contatti diretti in piattaforma.",
    action: "Vedi gli annunci a Napoli",
    href: "/incontri/napoli/",
    image: "/images/categoria-amicizia.webp",
    imagePosition: "object-[70%_center]",
    theme: "from-indigo-950/95 via-violet-950/85 to-rose-900/40",
    Icon: MapPin,
  },
  {
    id: "sicurezza",
    eyebrow: "Sicurezza prima di tutto",
    title: "Conosci e conversa in modo protetto",
    description: "Messaggi dentro la piattaforma, segnalazioni in ogni annuncio e una guida gratuita per incontri consapevoli.",
    action: "Scopri la guida gratuita",
    href: "/blog/incontri-sicuri-italia/",
    image: "/images/guida-sicurezza-incontro.jpg",
    imagePosition: "object-[72%_center]",
    theme: "from-slate-950/95 via-indigo-950/85 to-cyan-900/40",
    Icon: ShieldCheck,
  },
  {
    id: "eventi",
    eyebrow: "Eventi e feste",
    title: "Serate e occasioni per conoscersi dal vivo",
    description: "Proposte di eventi e feste pubblicate dagli utenti: guarda cosa si organizza vicino a te.",
    action: "Esplora eventi e feste",
    href: "/categoria/evento-festa/",
    image: "/images/categoria-eventi.webp",
    imagePosition: "object-[65%_center]",
    theme: "from-fuchsia-950/95 via-purple-900/85 to-amber-900/40",
    Icon: CalendarHeart,
  },
  {
    id: "categorie",
    eyebrow: "Tutte le categorie",
    title: "Trova chi cerca proprio te",
    description: "Donna cerca uomo, uomo cerca donna, coppie, amicizia e altro: sfoglia le categorie con annunci attivi.",
    action: "Sfoglia le categorie",
    href: "/#ads-section",
    image: "/images/categoria-coppie.webp",
    imagePosition: "object-[68%_center]",
    theme: "from-violet-950/95 via-fuchsia-950/85 to-pink-900/40",
    Icon: MessageCircle,
  },
  {
    id: "vetrina",
    eyebrow: "Più visibilità",
    title: "Metti il tuo annuncio in Vetrina",
    description: "Con i crediti porti il tuo annuncio in primo piano per la durata che scegli, sempre dichiarata in pagina.",
    action: "Scopri crediti e Vetrina",
    href: "/shop",
    image: "/images/categoria-donna.webp",
    imagePosition: "object-[70%_center]",
    theme: "from-amber-950/95 via-violet-950/85 to-fuchsia-900/40",
    Icon: Zap,
  },
];

export function bannerForDate(date: Date, slotOffset = 0): PromoBanner {
  const epochDays = Math.floor(date.getTime() / DAY_MS);
  const index = (Math.floor(epochDays / ROTATION_DAYS) + slotOffset) % BANNERS.length;
  return BANNERS[(index + BANNERS.length) % BANNERS.length];
}

export default function RotatingPromoBanner({
  slotOffset = 0,
  compact = false,
}: {
  slotOffset?: number;
  compact?: boolean;
}) {
  const [, navigate] = useLocation();
  const banner = bannerForDate(new Date(), slotOffset);
  const Icon = banner.Icon;

  const handleClick = () => {
    if (banner.href === "/#ads-section") {
      navigate("/");
      window.setTimeout(
        () => document.getElementById("ads-section")?.scrollIntoView({ behavior: "smooth" }),
        80,
      );
      return;
    }
    navigate(banner.href);
  };

  return (
    <section
      className={compact ? "py-6" : "container py-7 md:py-10"}
      aria-label={`Promozione: ${banner.eyebrow}`}
    >
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-violet-500/25 text-white shadow-2xl shadow-violet-950/40">
        <img
          src={banner.image}
          alt=""
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full object-cover ${banner.imagePosition}`}
          loading="lazy"
        />
        <div className={`absolute inset-0 bg-gradient-to-r ${banner.theme}`} />
        <span className="absolute right-4 top-4 rounded-full border border-white/25 bg-black/35 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/80 backdrop-blur-sm">
          Pubblicità
        </span>
        <div
          className={`relative flex items-center px-5 ${
            compact ? "min-h-44 py-7 md:px-8" : "min-h-56 py-9 md:min-h-64 md:px-10"
          }`}
        >
          <div className="max-w-2xl">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-pink-300">
              <Icon className="h-4 w-4" /> {banner.eyebrow}
            </div>
            <h2
              className={`font-poppins font-extrabold leading-tight ${
                compact ? "text-2xl md:text-3xl" : "text-3xl md:text-5xl"
              }`}
            >
              {banner.title}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/85 md:mt-3 md:text-base">
              {banner.description}
            </p>
            <button
              type="button"
              onClick={handleClick}
              aria-label={`${banner.action}: ${banner.title}`}
              className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-pink-500 px-6 py-3 font-bold text-white shadow-xl shadow-pink-950/40 transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-300"
            >
              {banner.action} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
