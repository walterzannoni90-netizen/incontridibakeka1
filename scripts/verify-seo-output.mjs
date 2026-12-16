import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const SITE_URL = "https://incontridibakeka.com";
const OUTPUT_DIR = resolve("dist/public");

function fail(message) {
  throw new Error(message);
}

function htmlFileFor(url) {
  const pathname = new URL(url).pathname;
  return pathname === "/"
    ? resolve(OUTPUT_DIR, "index.html")
    : resolve(OUTPUT_DIR, pathname.replace(/^\//, ""), "index.html");
}

function extractAttribute(html, pattern, label, file) {
  const match = html.match(pattern);
  if (!match) fail(`${label} mancante in ${file}`);
  return match[1];
}

function main() {
  const sitemapPath = resolve(OUTPUT_DIR, "sitemap.xml");
  if (!existsSync(sitemapPath)) fail("sitemap.xml non generata");
  const sitemap = readFileSync(sitemapPath, "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1],
  );

  if (urls.length < 12) fail(`Sitemap troppo piccola: ${urls.length} URL`);
  if (new Set(urls).size !== urls.length)
    fail("La sitemap contiene URL duplicate");

  // Citta/categorie/annunci in sitemap devono venire dal manifest SEO
  // con annunci attivi (count > 0): niente pagine vuote indicizzabili.
  const seoManifestPath = resolve(OUTPUT_DIR, "seo-urls.json");
  const seoManifest = existsSync(seoManifestPath)
    ? JSON.parse(readFileSync(seoManifestPath, "utf8"))
    : [];
  const indexableSeoUrls = new Set(
    seoManifest
      .filter((entry) => entry.count === undefined || entry.count > 0)
      .map((entry) => entry.loc),
  );

  const forbidden = [
    "/admin",
    "/profile",
    "/my-ads",
    "/messages",
    "/shop",
    "?",
    "#",
  ];
  const titles = new Map();
  const descriptions = new Map();
  for (const url of urls) {
    if (!url.startsWith(`${SITE_URL}/`))
      fail(`Dominio inatteso nella sitemap: ${url}`);
    if (forbidden.some((part) => url.includes(part)))
      fail(`URL non indicizzabile nella sitemap: ${url}`);
    const pathname = new URL(url).pathname;
    if (pathname !== "/" && !pathname.endsWith("/"))
      fail(`Slash finale mancante: ${url}`);
    if (
      (pathname.startsWith("/incontri/") ||
        pathname.startsWith("/categoria/") ||
        pathname.startsWith("/ad/")) &&
      !indexableSeoUrls.has(url)
    ) {
      fail(`Pagina senza annunci attivi (o fuori manifest SEO) in sitemap: ${url}`);
    }

    const file = htmlFileFor(url);
    if (!existsSync(file))
      fail(`La sitemap punta a una pagina non generata: ${url}`);
    const html = readFileSync(file, "utf8");
    const canonical = extractAttribute(
      html,
      /<link rel="canonical" href="([^"]+)"\s*\/?>(?:\s*)/i,
      "Canonical",
      file,
    );
    if (canonical !== url) fail(`Canonical errato per ${url}: ${canonical}`);
    const robots = extractAttribute(
      html,
      /<meta name="robots" content="([^"]+)"\s*\/?>(?:\s*)/i,
      "Meta robots",
      file,
    );
    if (/noindex/i.test(robots))
      fail(`Pagina noindex presente nella sitemap: ${url}`);
    if (!/<h1(?:\s[^>]*)?>[\s\S]*?<\/h1>/i.test(html)) {
      fail(`H1 mancante nella pagina indicizzabile: ${url}`);
    }

    // Title/description stabili e unici, OG coerenti col canonical.
    // (Le schede annuncio sono escluse dal controllo di unicita: due
    // annunci reali possono avere stesso titolo e citta.)
    const title = extractAttribute(html, /<title>([^<]+)<\/title>/i, "Title", file);
    const description = extractAttribute(
      html,
      /<meta name="description" content="([^"]+)"\s*\/?>/i,
      "Meta description",
      file,
    );
    const ogUrl = extractAttribute(
      html,
      /<meta property="og:url" content="([^"]+)"\s*\/?>/i,
      "og:url",
      file,
    );
    if (ogUrl !== url) fail(`og:url errato per ${url}: ${ogUrl}`);
    const ogTitle = extractAttribute(
      html,
      /<meta property="og:title" content="([^"]+)"\s*\/?>/i,
      "og:title",
      file,
    );
    if (ogTitle !== title)
      fail(`og:title diverso dal title per ${url}: ${ogTitle} != ${title}`);
    if (!pathname.startsWith("/ad/")) {
      if (titles.has(title))
        fail(`Title duplicato: "${title}" in ${url} e ${titles.get(title)}`);
      titles.set(title, url);
      if (descriptions.has(description))
        fail(
          `Description duplicata in ${url} e ${descriptions.get(description)}`,
        );
      descriptions.set(description, url);
    }
    // Il title citta/categoria non contiene il conteggio annunci: deve
    // restare identico tra HTML statico e rendering React.
    if (
      pathname.startsWith("/incontri/") &&
      !/^Incontri a .+ — Annunci personali \| Incontri di Bakeka$/.test(title)
    ) {
      fail(`Title citta non stabile per ${url}: ${title}`);
    }
    if (
      pathname.startsWith("/categoria/") &&
      !/^.+ — Annunci personali in Italia \| Incontri di Bakeka$/.test(title)
    ) {
      fail(`Title categoria non stabile per ${url}: ${title}`);
    }
    // Identita visiva unica: tema scuro coerente anche nel prerender SEO.
    if (!/color-scheme[^>]{0,40}dark/i.test(html))
      fail(`Prerender non in tema scuro nella pagina indicizzabile: ${url}`);
    // Link interni reali con slash finale verso le sezioni SEO.
    for (const match of html.matchAll(
      /href="(\/(?:incontri|categoria|blog|ad)\/[^"#?]*)"/g,
    )) {
      if (!match[1].endsWith("/"))
        fail(`Link interno senza slash finale in ${url}: ${match[1]}`);
    }
  }

  const robotsPath = resolve(OUTPUT_DIR, "robots.txt");
  if (!existsSync(robotsPath)) fail("robots.txt non pubblicato");
  const robots = readFileSync(robotsPath, "utf8");
  if (!robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`))
    fail("robots.txt non indica la sitemap canonica");
  for (const section of ["/blog", "/incontri", "/categoria", "/ad"]) {
    if (new RegExp(`^Disallow:\\s*${section}(/|\\s|$)`, "m").test(robots))
      fail(`robots.txt blocca una sezione utile: ${section}`);
  }

  // Ogni pagina citta/categoria generata ma fuori sitemap (vuota) deve
  // essere noindex,follow: mai indicizzabile per errore.
  for (const section of ["incontri", "categoria"]) {
    const sectionDir = resolve(OUTPUT_DIR, section);
    if (!existsSync(sectionDir)) continue;
    for (const entry of readdirSync(sectionDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const url = `${SITE_URL}/${section}/${entry.name}/`;
      if (urls.includes(url)) continue;
      const file = resolve(sectionDir, entry.name, "index.html");
      if (!existsSync(file)) continue;
      const html = readFileSync(file, "utf8");
      if (!/content="noindex,follow"/i.test(html))
        fail(`Pagina vuota fuori sitemap non noindex: ${url}`);
    }
  }

  console.log(
    `Verifica SEO superata: ${urls.length} URL, canonical, title unici e pagine vuote noindex coerenti`,
  );
}

try {
  main();
} catch (error) {
  console.error(
    "Verifica SEO fallita:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
}
