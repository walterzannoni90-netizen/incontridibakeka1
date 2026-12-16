export const SITE_URL = "https://incontridibakeka.com";
export const SITE_NAME = "Incontri di Bakeka";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/images/site-promo-banner.png`;
export const INDEX_ROBOTS = "index,follow,max-image-preview:large";
export const NOINDEX_ROBOTS = "noindex,follow";

function ensureMeta(
  selector: string,
  attribute: "name" | "property",
  value: string,
) {
  let element = document.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, value);
    document.head.appendChild(element);
  }
  return element;
}

export function canonicalUrl(path = "/"): string {
  const cleanPath = `/${path}`.replace(/\/{2,}/g, "/").split(/[?#]/)[0];
  const normalizedPath =
    cleanPath === "/" || cleanPath.endsWith("/") ? cleanPath : `${cleanPath}/`;
  return `${SITE_URL}${normalizedPath}`;
}

export interface PageMetadata {
  title: string;
  description: string;
  path: string;
  image?: string;
  robots?: string;
  type?: "website" | "article";
}

export function setPageMetadata({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
  robots = INDEX_ROBOTS,
  type = "website",
}: PageMetadata) {
  const canonical = canonicalUrl(path);
  document.title = title;

  ensureMeta('meta[name="description"]', "name", "description").content =
    description;
  // Default esplicito: evita che un noindex di una pagina precedente
  // (navigazione SPA) resti attivo sulla pagina successiva.
  ensureMeta('meta[name="robots"]', "name", "robots").content = robots;
  ensureMeta('meta[property="og:title"]', "property", "og:title").content =
    title;
  ensureMeta(
    'meta[property="og:description"]',
    "property",
    "og:description",
  ).content = description;
  ensureMeta('meta[property="og:url"]', "property", "og:url").content =
    canonical;
  ensureMeta('meta[property="og:type"]', "property", "og:type").content =
    type;
  ensureMeta(
    'meta[property="og:site_name"]',
    "property",
    "og:site_name",
  ).content = SITE_NAME;
  ensureMeta('meta[property="og:locale"]', "property", "og:locale").content =
    "it_IT";
  ensureMeta('meta[property="og:image"]', "property", "og:image").content =
    image;
  ensureMeta('meta[name="twitter:card"]', "name", "twitter:card").content =
    "summary_large_image";
  ensureMeta('meta[name="twitter:title"]', "name", "twitter:title").content =
    title;
  ensureMeta(
    'meta[name="twitter:description"]',
    "name",
    "twitter:description",
  ).content = description;
  ensureMeta('meta[name="twitter:image"]', "name", "twitter:image").content =
    image;

  let canonicalLink = document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (!canonicalLink) {
    canonicalLink = document.createElement("link");
    canonicalLink.rel = "canonical";
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.href = canonical;
}

export function slugifyPath(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

/**
 * Formati title/description condivisi tra pagine React e pagine statiche
 * generate in build (scripts/generate-static-seo-pages.mjs usa le stesse
 * stringhe). Il title NON contiene il numero di annunci: così non cambia
 * dopo il rendering/fetch e resta identico a quello statico. Il conteggio,
 * quando noto, sta solo nella description; senza annunci la pagina è
 * noindex e resta fuori dalla sitemap.
 */
export function citySeo(city: string, count?: number): PageMetadata {
  return {
    title: `Incontri a ${city} — Annunci personali | ${SITE_NAME}`,
    description:
      count && count > 0
        ? `Consulta ${count} ${count === 1 ? "annuncio personale attivo" : "annunci personali attivi"} a ${city} su ${SITE_NAME}: profili pubblicati da utenti maggiorenni, organizzati per categoria.`
        : `Annunci personali per maggiorenni a ${city} su ${SITE_NAME}: scopri i profili attivi o pubblica gratis il tuo annuncio.`,
    path: `/incontri/${slugifyPath(city)}/`,
    robots: count && count > 0 ? INDEX_ROBOTS : NOINDEX_ROBOTS,
  };
}

export function categorySeo(
  category: { id: string; name: string; description: string },
  count?: number,
): PageMetadata {
  return {
    title: `${category.name} — Annunci personali in Italia | ${SITE_NAME}`,
    description:
      count && count > 0
        ? `${category.description} Consulta ${count} ${count === 1 ? "annuncio attivo" : "annunci attivi"} su ${SITE_NAME}.`
        : `${category.description} Scopri gli annunci attivi o pubblica gratis il tuo su ${SITE_NAME}.`,
    path: `/categoria/${category.id}/`,
    robots: count && count > 0 ? INDEX_ROBOTS : NOINDEX_ROBOTS,
  };
}

/** Route canonica della scheda annuncio, come quella generata in build. */
export function adPath(ad: { id: string; title?: string | null }): string {
  return `/ad/${slugifyPath(ad.title || "annuncio")}-${ad.id}/`;
}

export function replaceJsonLd(id: string, value: Record<string, unknown>) {
  document.getElementById(id)?.remove();
  const script = document.createElement("script");
  script.id = id;
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(value);
  document.head.appendChild(script);
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: canonicalUrl(item.path),
    })),
  };
}
