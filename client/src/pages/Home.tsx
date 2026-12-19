import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/hooks/useRouter";
import { useAuth } from "@/hooks/useAuth";
import { useStripe } from "@/hooks/useStripe";
import { supabase } from "@/lib/supabaseClient";
import { purchaseBoost } from "@/lib/boost";
import { fetchPublicAdFacets, searchPublicAds } from "@/lib/ads-search";
import { useTheme } from "@/contexts/ThemeContext";
import { ITALIAN_CITIES, COUNTRIES, slugify } from "@shared/data";
import { Heart, MapPin, Star, Search, LogOut, LogIn, Menu, X, Plus, ChevronDown, MessageCircle, Moon, Sun, Bookmark, Shield, Eye, Sparkles, ImagePlus, Lock, Loader2, Clock, Calendar, Crown, Package, TrendingUp, CheckCircle2, Coins, Instagram } from "lucide-react";
import RotatingPromoBanner from "@/components/RotatingPromoBanner";
import SafetyGuidePromo from "@/components/SafetyGuidePromo";
import { trackEvent } from "@/lib/analytics";
import { openCookiePreferences } from "@/lib/consent";
import BoostConfirmDialog, { type PendingBoost } from "@/components/BoostConfirmDialog";
import AdPhotoWatermark from "@/components/AdPhotoWatermark";
import { watermarkAdPhotos } from "@/lib/ad-photo-watermark";
import { CATEGORIES } from "@/data/categories";
import { setPageMetadata } from "@/lib/seo";
import {
  isAdPromoted,
  isPremiumActive,
  isVetrinaActive,
} from "@/lib/ad-visibility";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const SUPABASE_CONFIGURED = SUPABASE_URL && SUPABASE_KEY && !SUPABASE_URL.includes("your-project");

const PAGE_SIZE = 12;

// Costo in crediti per la vetrina in base alla durata (giorni)
const VETRINA_COSTS: Record<number, number> = { 1: 10, 3: 30, 7: 70 };

const HAIR_COLORS = ["neri", "castani", "biondi", "rossi", "grigi", "altri"];
const BODY_TYPES = ["snello", "normale", "formoso", "sportivo", "curvy"];
const SERVICE_OPTIONS = [
  "Massaggio corpo a corpo",
  "Sex protetto",
  "Sex non protetto",
  "Disponibile per coppia",
  "Uomo con uomo",
  "Donna con donna",
  "Uomo con donna",
  "Videochiamata",
];

interface Ad {
  id: string;
  title: string;
  description: string;
  city: string;
  country?: string;
  age: number;
  image: string;
  images?: string[];
  category: string;
  price?: string;
  rating: number;
  review_count: number;
  is_premium: boolean;
  is_sponsored: boolean;
  is_verified?: boolean;
  views?: number;
  user_id?: string;
  has_paid?: boolean;
  // Campi dettaglio
  hair_color?: string;
  body_type?: string;
  ethnicity?: string;
  services?: string;
  availability_hours?: string;
  height?: number;
  weight?: number;
  // Vetrina / boost
  boosted_until?: string;
  premium_until?: string;
  vetrina_until?: string;
  vetrina_scheduled_at?: string;
  vetrina_duration_days?: number;
  created_at?: string;
}

function formatPhone(val: string): string {
  const digits = val.replace(/\D/g, "");
  if (val.startsWith("+")) return val;
  if (!digits) return val;
  return "+39" + digits;
}

// No demo data - real data only from Supabase
const DEMO_ADS: Ad[] = [];

export default function Home({
  initialCity,
  initialCategory,
}: {
  initialCity?: string | null;
  initialCategory?: string | null;
}) {
  const { navigate } = useRouter();
  const { user: currentUser, login, register, requestPasswordReset, logout, updateUser } = useAuth();
  const { handlePaymentCallback: stripePaymentCallback } = useStripe();
  const { theme, toggleTheme } = useTheme();
  const [ads, setAds] = useState<Ad[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [cityCounts, setCityCounts] = useState<Record<string, number>>({});
  const [countsLoaded, setCountsLoaded] = useState(false);
  const [selectedAd, setSelectedAd] = useState<Ad | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  // Totale esatto dei risultati filtrati lato server (non la pagina caricata).
  const [totalResults, setTotalResults] = useState(0);
  const [adsPage, setAdsPage] = useState(0);
  const [adsError, setAdsError] = useState(false);
  const [adsReloadKey, setAdsReloadKey] = useState(0);
  const adsRequestRef = useRef(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(initialCategory || null);
  const [authModal, setAuthModal] = useState<"login" | "register" | "forgot" | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [resetInviato, setResetInviato] = useState(false);
  const [resetErrore, setResetErrore] = useState<string | null>(null);
  const [publishForm, setPublishForm] = useState({
    title: "",
    description: "",
    city: "Roma",
    country: "IT",
    age: "25",
    category: CATEGORIES[0].id,
    image: "",
    price: "",
    phone: "",
    whatsapp: "",
    hair_color: "",
    body_type: "",
    ethnicity: "",
    services: "",
    availability_hours: "",
    height: "",
    weight: "",
    calls_only: false,
  });
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviewUrls, setPhotoPreviewUrls] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  // Scheduling vetrina
  const [scheduleVetrina, setScheduleVetrina] = useState(false);
  const [publishBoostConfirm, setPublishBoostConfirm] = useState<PendingBoost | null>(null);
  const [vetrinaDuration, setVetrinaDuration] = useState(1);
  const [vetrinaStartAt, setVetrinaStartAt] = useState("");
  // Limite annunci giornaliero
  const [adsPostedToday, setAdsPostedToday] = useState(0);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [successModal, setSuccessModal] = useState<{ title: string; vetrina: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialPublishHandled = useRef(false);
  const [selectedCity, setSelectedCity] = useState<string | null>(initialCity || null);
  const [selectedCountry, setSelectedCountry] = useState("IT");
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<string | null>(null);
  const [registerConsent, setRegisterConsent] = useState(false);
  const [savedAds, setSavedAds] = useState<string[]>([]);
  // Statistiche personali per la dashboard
  const [myStats, setMyStats] = useState({ adsCount: 0, boostedCount: 0 });

  // Ogni nuovo annuncio nasce con una sola foto. Le altre si aggiungono
  // dopo la pubblicazione, sponsorizzando quello specifico annuncio.
  const maxPhotos = 1;
  const hasPaid = !!currentUser?.has_paid;
  const dailyLimit = hasPaid ? 2 : 1;
  const currentUserId = currentUser?.id;

  useEffect(() => {
    handlePaymentResult();
    // L'age gate 18+ è globale (App.tsx): qui non serve più il disclaimer locale.
    setSavedAds(JSON.parse(localStorage.getItem("savedAds") || "[]"));
    // Questa inizializzazione deve essere eseguita una sola volta al mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // I conteggi mostrati nelle categorie arrivano dagli annunci attivi reali.
  useEffect(() => {
    if (!SUPABASE_CONFIGURED || !supabase) { setCountsLoaded(true); return; }
    (async () => {
      // Solo categoria/città per i conteggi: mai contatti, paginato a blocchi.
      const data = await fetchPublicAdFacets(supabase).catch(() => null);
      if (!data) { setCountsLoaded(true); return; }
      const counts = data.reduce<Record<string, number>>((result, row) => {
        if (row.category) result[row.category] = (result[row.category] ?? 0) + 1;
        return result;
      }, {});
      const cities = data.reduce<Record<string, number>>((result, row) => {
        if (row.city) result[row.city] = (result[row.city] ?? 0) + 1;
        return result;
      }, {});
      setCategoryCounts(counts);
      setCityCounts(cities);
      setCountsLoaded(true);
    })();
  }, []);

  // Carica statistiche personali per la dashboard
  useEffect(() => {
    if (!currentUserId || !SUPABASE_CONFIGURED || !supabase) return;
    (async () => {
      try {
        const token = (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) return;
        const [adsRes, boostedRes] = await Promise.all([
          fetch(`${SUPABASE_URL}/rest/v1/ads?select=id&user_id=eq.${currentUserId}&is_active=eq.true`, {
            headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
          }),
          fetch(`${SUPABASE_URL}/rest/v1/ads?select=id&user_id=eq.${currentUserId}&or=(is_sponsored.eq.true,is_premium.eq.true)`, {
            headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
          }),
        ]);
        const adsData = await adsRes.json();
        const boostedData = await boostedRes.json();
        setMyStats({
          adsCount: Array.isArray(adsData) ? adsData.length : 0,
          boostedCount: Array.isArray(boostedData) ? boostedData.length : 0,
        });
      } catch {
        // Le statistiche sono accessorie: la home resta utilizzabile se falliscono.
      }
    })();
  }, [currentUserId]);

  useEffect(() => {
    let title = "Incontri di Bakeka — Annunci personali per adulti in Italia";
    let desc = "Scopri e pubblica annunci personali per adulti nelle città italiane, con messaggi e strumenti di segnalazione.";
    let path = "/";
    let robots = "index,follow,max-image-preview:large";
    if (selectedCity && categoryFilter) {
      const cat = CATEGORIES.find(c => c.id === categoryFilter);
      title = `${cat?.name || "Annunci"} a ${selectedCity} — Incontri di Bakeka`;
      desc = `Consulta gli annunci attivi di ${cat?.name?.toLowerCase() || "incontri"} dichiarati dagli utenti a ${selectedCity}.`;
      path = `/incontri/${slugify(selectedCity)}/`;
      robots = cityCounts[selectedCity] ? "index,follow,max-image-preview:large" : "noindex,follow";
    } else if (selectedCity) {
      title = `Incontri a ${selectedCity} — Annunci di incontri | Incontri di Bakeka`;
      desc = `Consulta gli annunci personali attivi pubblicati dagli utenti a ${selectedCity}.`;
      path = `/incontri/${slugify(selectedCity)}/`;
      robots = cityCounts[selectedCity] ? "index,follow,max-image-preview:large" : "noindex,follow";
    } else if (categoryFilter) {
      const cat = CATEGORIES.find(c => c.id === categoryFilter);
      title = `${cat?.name || "Annunci"} — Incontri di Bakeka`;
      desc = cat?.description || "Consulta gli annunci personali attivi su Incontri di Bakeka.";
      path = `/categoria/${categoryFilter}/`;
      robots = categoryCounts[categoryFilter] ? "index,follow,max-image-preview:large" : "noindex,follow";
    }
    setPageMetadata({ title, description: desc, path, robots });
  }, [selectedCity, categoryFilter, categoryCounts, cityCounts]);

  // Processa il risultato del callback Stripe (usando useStripe) e aggiorna i crediti
  const handlePaymentResult = async () => {
    const result = stripePaymentCallback();
    if (!result) return;
    const newUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, "", newUrl);

    if (!result.success) {
      alert("Pagamento annullato.");
      return;
    }
    if (currentUser) {
      try {
        const { data: profile } = await supabase!
          .from("profiles")
          .select("credits, has_paid")
          .eq("id", currentUser.id)
          .single();
        if (profile) {
          updateUser({ credits: profile.credits, has_paid: profile.has_paid });
        }
      } catch (e) {
        console.error("Errore aggiornamento crediti:", e);
      }
    }
    void trackEvent("payment_completed");
    alert("Pagamento riuscito! I crediti sono stati aggiunti.");
  };

  // Debounce della parola chiave: la ricerca avviene sul server, non
  // filtrando in locale la prima pagina scaricata.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearchTerm(searchTerm.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  // Ricerca server-side: filtri (parola chiave/categoria/città) e prima
  // pagina arrivano da Supabase; le colonne pubbliche escludono i contatti.
  useEffect(() => {
    const requestId = ++adsRequestRef.current;
    if (!SUPABASE_CONFIGURED || !supabase) {
      setAds(DEMO_ADS);
      setTotalResults(0);
      setHasMore(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setAdsError(false);
    searchPublicAds(supabase, {
      query: debouncedSearchTerm,
      category: categoryFilter,
      city: selectedCity,
      page: 0,
      pageSize: PAGE_SIZE,
    })
      .then((result) => {
        if (adsRequestRef.current !== requestId) return;
        setAds(result.ads as unknown as Ad[]);
        setTotalResults(result.total);
        setAdsPage(result.page);
        setHasMore(result.hasMore);
      })
      .catch((error) => {
        if (adsRequestRef.current !== requestId) return;
        console.error("Errore caricamento annunci:", error);
        setAds([]);
        setTotalResults(0);
        setHasMore(false);
        setAdsError(true);
      })
      .finally(() => {
        if (adsRequestRef.current === requestId) setLoading(false);
      });
  }, [debouncedSearchTerm, categoryFilter, selectedCity, adsReloadKey]);

  const loadMore = async () => {
    if (loadingMore || loading || !hasMore || !supabase) return;
    const requestId = adsRequestRef.current;
    const nextPage = adsPage + 1;
    setLoadingMore(true);
    try {
      const result = await searchPublicAds(supabase, {
        query: debouncedSearchTerm,
        category: categoryFilter,
        city: selectedCity,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      // Se nel frattempo i filtri sono cambiati, la pagina è obsoleta.
      if (adsRequestRef.current !== requestId) return;
      setAds((prev) => {
        const seen = new Set(prev.map((ad) => ad.id));
        const fresh = (result.ads as unknown as Ad[]).filter(
          (ad) => !seen.has(ad.id),
        );
        return [...prev, ...fresh];
      });
      setTotalResults(result.total);
      setAdsPage(result.page);
      setHasMore(result.hasMore);
      setAdsError(false);
    } catch (error) {
      console.error("Errore caricamento annunci:", error);
      setAdsError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  // Carica le foto su Supabase Storage (bucket 'ads') e ritorna gli URL pubblici
  const uploadPhotos = async (files: File[]): Promise<string[]> => {
    if (!supabase) throw new Error("Database non configurato");
    const { data: session } = await supabase.auth.getSession();
    const token = session?.session?.access_token;
    if (!token) throw new Error("Utente non autenticato");
    const urls: string[] = [];
    const watermarkedFiles = await watermarkAdPhotos(files);
    for (const file of watermarkedFiles) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${currentUser?.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/ads/${path}`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": file.type || "image/jpeg",
        },
        body: file,
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Upload foto non riuscito: ${res.status} ${txt}`);
      }
      urls.push(`${SUPABASE_URL}/storage/v1/object/public/ads/${path}`);
    }
    return urls;
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remaining = maxPhotos - photoFiles.length;
    const toAdd = files.slice(0, remaining);
    setPhotoFiles((prev) => [...prev, ...toAdd]);
    setPhotoPreviewUrls((prev) => [...prev, ...toAdd.map((f) => URL.createObjectURL(f))]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removePhoto = (idx: number) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== idx));
    setPhotoPreviewUrls((prev) => {
      URL.revokeObjectURL(prev[idx]);
      return prev.filter((_, i) => i !== idx);
    });
  };

  // Conta quanti annunci l'utente ha pubblicato nelle ultime 24 ore
  const checkDailyLimit = useCallback(async (): Promise<number> => {
    if (!currentUser || !SUPABASE_CONFIGURED || !supabase) return 0;
    const { data: session } = await supabase.auth.getSession();
    const token = session?.session?.access_token;
    if (!token) return 0;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    try {
      const resp = await fetch(
        `${SUPABASE_URL}/rest/v1/ads?select=id&user_id=eq.${currentUser.id}&created_at=gte.${since}`,
        { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } }
      );
      const data = await resp.json();
      return Array.isArray(data) ? data.length : 0;
    } catch {
      return 0;
    }
  }, [currentUser]);

  const runSearch = () => {
    const section = document.getElementById("ads-section");
    if (!section) return;
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openPublish = useCallback(async () => {
    if (!currentUser) {
      setAuthModal("login");
      return;
    }
    // Verifica il limite giornaliero di annunci
    const count = await checkDailyLimit();
    setAdsPostedToday(count);
    if (count >= dailyLimit) {
      setLimitMessage(
        hasPaid
          ? "Hai raggiunto il limite di 2 annunci al giorno."
          : "Hai raggiunto il limite di 1 annuncio gratuito al giorno. Acquista crediti per pubblicarne di piu."
      );
      setPublishOpen(true);
      return;
    }
    setLimitMessage(null);
    setPublishOpen(true);
  }, [currentUser, checkDailyLimit, dailyLimit, hasPaid]);

  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get("action");
    if (action === "login" && !initialPublishHandled.current) {
      if (!currentUser) setAuthModal("login");
      else initialPublishHandled.current = true;
      return;
    }
    const publishIntent = action === "publish";
    if (!publishIntent || initialPublishHandled.current) return;
    if (!currentUser) {
      setAuthModal("register");
      return;
    }
    initialPublishHandled.current = true;
    void openPublish();
  }, [currentUser, openPublish]);

  const toggleSaveAd = (adId: string) => {
    const current = JSON.parse(localStorage.getItem("savedAds") || "[]");
    const isSaved = current.includes(adId);
    const next = isSaved
      ? current.filter((id: string) => id !== adId)
      : [...new Set([...current, adId])];
    localStorage.setItem("savedAds", JSON.stringify(next));
    setSavedAds(next);
  };

  const handleAuth = async () => {
    if (authModal === "forgot") {
      const email = authForm.email.trim();
      setResetErrore(null);
      setResetInviato(false);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setResetErrore("Inserisci un indirizzo email valido, ad esempio nome@email.it.");
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(email);
        setResetInviato(true);
      } catch (error) {
        console.error("[auth] Invio link di recupero fallito:", error);
        const raw = error instanceof Error ? error.message : "";
        const msg = /rate limit|too many|security purposes/i.test(raw)
          ? "Hai richiesto troppi link di recupero. Aspetta qualche minuto e riprova."
          : /invalid.*email|email.*invalid/i.test(raw)
            ? "L'indirizzo email non è valido. Controllalo e riprova."
            : `Non è stato possibile inviare l'email${raw ? `: ${raw}` : ""}. Riprova tra qualche minuto.`;
        setResetErrore(msg);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!authForm.email || !authForm.password || (authModal === "register" && !authForm.name)) {
      alert("Compila tutti i campi richiesti.");
      return;
    }
    if (authModal === "register" && !registerConsent) {
      alert("Per registrarti devi dichiarare di avere almeno 18 anni e accettare Termini e Privacy Policy.");
      return;
    }

    setBusy(true);
    try {
      if (authModal === "register") {
        await register(authForm.email, authForm.password, authForm.name || authForm.email.split("@")[0]);
        void trackEvent("sign_up");
      } else {
        await login(authForm.email, authForm.password);
        void trackEvent("login");
      }
      setAuthModal(null);
      setAuthForm({ name: "", email: "", password: "" });
      setRegisterConsent(false);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Accesso non riuscito.");
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (confirmedBoost = false) => {
    if (!supabase) return;
    const { data: session } = await supabase.auth.getSession();
    const token = session?.session?.access_token;
    if (!currentUser || !token) {
      setAuthModal("login");
      return;
    }
    if (!publishForm.title || !publishForm.description) {
      alert("Titolo e descrizione sono obbligatori.");
      return;
    }

    if (scheduleVetrina && !confirmedBoost) {
      setPublishBoostConfirm({
        adTitle: publishForm.title,
        credits: VETRINA_COSTS[vetrinaDuration] ?? 0,
        days: vetrinaDuration,
        type: "vetrina",
      });
      return;
    }

    if (!SUPABASE_CONFIGURED) {
      alert("Database non configurato. Crea un file .env con le credenziali Supabase per pubblicare annunci reali.");
      return;
    }

    // Controllo limite giornaliero prima di pubblicare
    const count = await checkDailyLimit();
    if (count >= dailyLimit) {
      setAdsPostedToday(count);
      setLimitMessage(
        hasPaid
          ? "Hai raggiunto il limite di 2 annunci al giorno."
          : "Hai raggiunto il limite di 1 annuncio gratuito al giorno. Acquista crediti per pubblicarne di piu."
      );
      return;
    }

    setBusy(true);
    try {
      // 1. Upload delle foto su Supabase Storage
      let uploadedImages: string[] = [];
      if (photoFiles.length > 0) {
        setUploadingPhotos(true);
        uploadedImages = await uploadPhotos(photoFiles);
        setUploadingPhotos(false);
      }
      const mainImage = uploadedImages[0] || null;

      // 2. Validazione vetrina; il costo verrà applicato atomicamente dal database.
      let vetrinaScheduledAt: string | null = null;
      if (scheduleVetrina) {
        const cost = VETRINA_COSTS[vetrinaDuration] ?? 0;
        const userCredits = currentUser.credits || 0;
        if (cost > 0 && userCredits < cost) {
          alert(`Non hai abbastanza crediti per la vetrina. Servono ${cost} crediti.`);
          setBusy(false);
          return;
        }
        const startAt = vetrinaStartAt ? new Date(vetrinaStartAt) : new Date();
        if (isNaN(startAt.getTime())) {
          alert("Data di inizio vetrina non valida.");
          setBusy(false);
          return;
        }
        vetrinaScheduledAt = startAt.toISOString();
      }

      const payload = {
        title: publishForm.title,
        description: publishForm.description,
        city: publishForm.city,
        country: publishForm.country || "IT",
        age: Number(publishForm.age) || null,
        category: publishForm.category,
        image: mainImage,
        images: uploadedImages.length > 0 ? uploadedImages : null,
        price: publishForm.price || null,
        phone: publishForm.phone || null,
        whatsapp: publishForm.whatsapp || null,
        user_id: currentUser.id,
        hair_color: publishForm.hair_color || null,
        body_type: publishForm.body_type || null,
        ethnicity: publishForm.ethnicity || null,
        services: publishForm.services || null,
        availability_hours: publishForm.availability_hours || null,
        height: publishForm.height ? Number(publishForm.height) : null,
        weight: publishForm.weight ? Number(publishForm.weight) : null,
        calls_only: publishForm.calls_only || false,
        is_active: true,
      };
      const response = await fetch(`${SUPABASE_URL}/rest/v1/ads`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || data.error || "Pubblicazione non riuscita");

      let vetrinaApplied = false;
      const createdAd = Array.isArray(data) ? data[0] : data;
      if (scheduleVetrina && createdAd?.id) {
        try {
          const result = await purchaseBoost({
            adId: createdAd.id,
            days: vetrinaDuration,
            type: "vetrina",
            startAt: vetrinaScheduledAt,
          });
          updateUser({ credits: result.remaining_credits });
          vetrinaApplied = true;
        } catch (boostError) {
          alert(
            `Annuncio pubblicato, ma la vetrina non è stata applicata: ${
              boostError instanceof Error ? boostError.message : "errore sconosciuto"
            }`,
          );
        }
      }

      // Reset form
      setPublishOpen(false);
      setPublishForm({ title: "", description: "", city: "Roma", country: "IT", age: "25", category: CATEGORIES[0].id, image: "", price: "", phone: "", whatsapp: "", hair_color: "", body_type: "", ethnicity: "", services: "", availability_hours: "", height: "", weight: "", calls_only: false });
      photoFiles.forEach((_, i) => URL.revokeObjectURL(photoPreviewUrls[i]));
      setPhotoFiles([]);
      setPhotoPreviewUrls([]);
      setScheduleVetrina(false);
      setVetrinaDuration(1);
      setVetrinaStartAt("");
      setLimitMessage(null);
      setAdsReloadKey((key) => key + 1);
      void trackEvent("ad_publish", { category: publishForm.category, city: publishForm.city });
      setSuccessModal({ title: publishForm.title, vetrina: vetrinaApplied });
      setPublishBoostConfirm(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Errore pubblicazione.");
    } finally {
      setUploadingPhotos(false);
      setBusy(false);
    }
  };

  const handleCountrySelect = (code: string) => {
    setSelectedCountry(code);
    setCountryDropdownOpen(false);
    if (code !== "IT") {
      alert("Presto disponibile in altri paesi. Al momento gli annunci sono disponibili solo in Italia.");
      setSelectedCountry("IT");
    }
  };

  const openInfoModal = (type: string) => {
    setInfoModal(type);
  };

  // Gli annunci in `ads` sono già filtrati e paginati dal server.
  const activeFooterCities = ITALIAN_CITIES.filter((city) => (cityCounts[city] ?? 0) > 0)
    .sort((a, b) => (cityCounts[b] ?? 0) - (cityCounts[a] ?? 0));
  // Con conteggi reali disponibili mostriamo solo le città con annunci;
  // prima del caricamento (o senza dati) una selezione breve, senza claim.
  const footerCities = activeFooterCities.length > 0 ? activeFooterCities : ITALIAN_CITIES.slice(0, 12);
  const sortedCities = [...ITALIAN_CITIES].sort((a, b) => (cityCounts[b] ?? 0) - (cityCounts[a] ?? 0));
  const sortedCategories = [...CATEGORIES].sort((a, b) => (categoryCounts[b.id] ?? 0) - (categoryCounts[a.id] ?? 0));
  const totalActiveAds = Object.values(cityCounts).reduce((sum, n) => sum + n, 0);
  const hasActiveFilters = Boolean(searchTerm || categoryFilter || selectedCity);
  const resetFilters = () => { setSearchTerm(""); setDebouncedSearchTerm(""); setCategoryFilter(null); setSelectedCity(null); };
  const currentCategory = CATEGORIES.find((category) => category.id === categoryFilter);
  const marketingHeading = selectedCity
    ? `Annunci personali a ${selectedCity}`
    : currentCategory
      ? currentCategory.name
      : "Annunci personali per adulti";
  const marketingSubheading = selectedCity
    ? `Annunci attivi pubblicati dagli utenti a ${selectedCity}. Se la bacheca è ancora vuota, puoi essere tra i primi a pubblicare gratis.`
    : currentCategory
      ? currentCategory.description
      : "La bacheca italiana degli annunci personali 18+: cerca per categoria e città, contatta in piattaforma con discrezione, oppure pubblica gratis il tuo annuncio in pochi minuti.";

  const INFO_CONTENT: Record<string, { title: string; body: string }> = {
    "chi-siamo": { title: "Chi Siamo", body: "Incontri di Bakeka è una piattaforma italiana per annunci personali tra adulti. Offriamo strumenti per pubblicare, cercare, contattare e segnalare contenuti, con attenzione a privacy e sicurezza." },
    "blog": { title: "Blog", body: "Nel blog trovi guide su sicurezza negli incontri, privacy e consigli pratici per scrivere annunci chiari e rispettosi. Lo trovi nella sezione Blog del sito." },
  };

  return (
    <div className="min-h-screen bg-background">
      {/* NAVBAR */}
      <nav className="sticky top-0 z-50 border-b border-white/10 bg-[#050303]/85 shadow-[0_8px_30px_rgba(69,10,10,0.08)] backdrop-blur-xl dark:border-gray-800 dark:bg-gray-950/85">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/")}>
            <img src="/logo.svg?v=2" alt="Incontri di Bakeka" className="h-9 w-auto" />
          </div>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center gap-2">
            {/* City selector */}
            <div className="relative">
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 text-sm hover:bg-white/10 dark:hover:bg-gray-800 transition-colors"
                onClick={() => { setCityDropdownOpen(!cityDropdownOpen); setCountryDropdownOpen(false); }}
              >
                <MapPin className="w-4 h-4 text-gray-400 dark:text-gray-400" />
                {selectedCity || "Tutte le città"}
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 dark:text-gray-400" />
              </button>
              {cityDropdownOpen && (
                <div className="absolute top-full right-0 mt-1 w-56 max-h-72 overflow-y-auto bg-[#171010] dark:bg-gray-900 border border-white/10 dark:border-gray-700 rounded-lg shadow-lg z-50 py-1">
                  <button
                    className="w-full text-left px-3 py-2 text-sm text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800"
                    onClick={() => { setCityDropdownOpen(false); navigate("/"); }}
                  >
                    Tutte le città
                  </button>
                  {sortedCities.map((city) => {
                    const count = cityCounts[city] ?? 0;
                    const empty = countsLoaded && count === 0;
                    return (
                    <button
                      key={city}
                      className={`w-full text-left px-3 py-2 text-sm text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800 ${empty ? "opacity-55" : ""}`}
                      onClick={() => { setCityDropdownOpen(false); navigate(`/incontri/${slugify(city)}/`); }}
                    >
                      {city}{count > 0 ? <span className="text-xs text-muted-foreground"> · {count} {count === 1 ? "annuncio" : "annunci"}</span> : empty ? <span className="text-xs text-muted-foreground"> · nessun annuncio</span> : null}
                    </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Country selector */}
            <div className="relative">
              <button
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 text-sm hover:bg-white/10 dark:hover:bg-gray-800 transition-colors"
                onClick={() => { setCountryDropdownOpen(!countryDropdownOpen); setCityDropdownOpen(false); }}
              >
                {COUNTRIES.find(c => c.code === selectedCountry)?.flag} {COUNTRIES.find(c => c.code === selectedCountry)?.name}
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 dark:text-gray-400" />
              </button>
              {countryDropdownOpen && (
                <div className="absolute top-full right-0 mt-1 w-48 max-h-72 overflow-y-auto bg-[#171010] dark:bg-gray-900 border border-white/10 dark:border-gray-700 rounded-lg shadow-lg z-50 py-1">
                  {COUNTRIES.map((c) => (
                    <button
                      key={c.code}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-white/10 dark:hover:bg-gray-800 flex items-center gap-2 text-gray-300 dark:text-gray-200"
                      onClick={() => handleCountrySelect(c.code)}
                    >
                      <span>{c.flag}</span> {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dark mode toggle */}
            {toggleTheme && (
              <button
                className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800 transition-colors"
                onClick={toggleTheme}
                aria-label="Cambia tema"
              >
                {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            )}

            <Input
              placeholder="Cerca annunci..."
              aria-label="Cerca annunci per parola chiave"
              className="w-48 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 bg-[#171010] dark:bg-gray-900"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runSearch()}
            />
            <Button
              size="sm"
              className="hidden lg:inline-flex gap-1.5 bg-gradient-to-r from-rose-600 to-amber-600 text-white hover:opacity-90"
              onClick={currentUser ? openPublish : () => setAuthModal("register")}
            >
              <Plus className="w-4 h-4" /> Pubblica annuncio
            </Button>
            {currentUser ? (
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/shop")}
                  className="gap-1.5 text-gray-300 dark:text-gray-200"
                >
                  <span className="text-accent">💰</span>
                  <span className="font-semibold">{currentUser.credits || 0}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/blog")}
                  className="gap-1.5 text-gray-300 dark:text-gray-200 hidden md:inline-flex"
                  title="Blog"
                >
                  <span className="text-xs">📖</span>
                  <span className="text-xs">Blog</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/messages")}
                  className="gap-1.5 text-gray-300 dark:text-gray-200"
                  title="Messaggi"
                >
                  <MessageCircle className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/my-ads")}
                  className="gap-1.5 text-gray-300 dark:text-gray-200"
                  title="I miei annunci"
                >
                  <Package className="w-4 h-4" />
                </Button>
                <button
                  onClick={() => navigate("/profile")}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg bg-white/10 dark:bg-gray-800 border border-white/10 dark:border-gray-700 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center text-primary font-bold text-sm">
                    {currentUser.name?.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-sm font-medium text-gray-300 dark:text-gray-200">{currentUser.name}</span>
                </button>
                {currentUser.is_admin && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/admin")}
                    className="gap-1.5 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                  >
                    <span>⚙️</span> Admin
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={logout}
                  className="gap-1.5 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                >
                  <LogOut className="w-4 h-4" /> Esci
                </Button>
              </div>
            ) : (
              <Button size="sm" className="gap-1.5" onClick={() => setAuthModal("login")}>
                <LogIn className="w-4 h-4" /> Accedi
              </Button>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            {toggleTheme && (
              <button
                className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800 transition-colors"
                onClick={toggleTheme}
                aria-label="Cambia tema"
              >
                {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </button>
            )}
            <button
              className="flex items-center justify-center w-10 h-10 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800 transition-colors"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? "Chiudi menu" : "Apri menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 dark:border-gray-800 bg-[#171010] dark:bg-gray-950">
            <div className="container py-4 space-y-3">
                {/* City selector mobile */}
                <div>
                  <label className="text-xs text-gray-400 dark:text-gray-400 mb-1 block">Città</label>
                  <button
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 text-sm"
                    onClick={() => setCityDropdownOpen(!cityDropdownOpen)}
                  >
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-gray-400 dark:text-gray-400" />
                      {selectedCity || "Tutte le città"}
                    </span>
                    <ChevronDown className="w-4 h-4 text-gray-400 dark:text-gray-400" />
                  </button>
                  {cityDropdownOpen && (
                    <div className="mt-1 w-full max-h-48 overflow-y-auto border border-white/10 dark:border-gray-700 rounded-lg py-1 bg-[#171010] dark:bg-gray-900">
                      <button
                        className="w-full text-left px-3 py-2 text-sm text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800"
                        onClick={() => { setCityDropdownOpen(false); setMobileMenuOpen(false); navigate("/"); }}
                      >
                        Tutte le città
                      </button>
                      {sortedCities.map((city) => {
                        const count = cityCounts[city] ?? 0;
                        const empty = countsLoaded && count === 0;
                        return (
                        <button
                          key={city}
                          className={`w-full text-left px-3 py-2 text-sm text-gray-300 dark:text-gray-200 hover:bg-white/10 dark:hover:bg-gray-800 ${empty ? "opacity-55" : ""}`}
                          onClick={() => { setCityDropdownOpen(false); setMobileMenuOpen(false); navigate(`/incontri/${slugify(city)}/`); }}
                        >
                          {city}{count > 0 ? <span className="text-xs text-muted-foreground"> · {count} {count === 1 ? "annuncio" : "annunci"}</span> : empty ? <span className="text-xs text-muted-foreground"> · nessun annuncio</span> : null}
                        </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Country selector mobile */}
                <div>
                  <label className="text-xs text-gray-400 dark:text-gray-400 mb-1 block">Paese</label>
                  <button
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 text-sm"
                    onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
                  >
                    <span className="flex items-center gap-1.5">
                      {COUNTRIES.find(c => c.code === selectedCountry)?.flag} {COUNTRIES.find(c => c.code === selectedCountry)?.name}
                    </span>
                    <ChevronDown className="w-4 h-4 text-gray-400 dark:text-gray-400" />
                  </button>
                  {countryDropdownOpen && (
                    <div className="mt-1 w-full max-h-48 overflow-y-auto border border-white/10 dark:border-gray-700 rounded-lg py-1 bg-[#171010] dark:bg-gray-900">
                      {COUNTRIES.map((c) => (
                        <button
                          key={c.code}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-white/10 dark:hover:bg-gray-800 flex items-center gap-2 text-gray-300 dark:text-gray-200"
                          onClick={() => handleCountrySelect(c.code)}
                        >
                          <span>{c.flag}</span> {c.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search */}
              <Input
                placeholder="Cerca annunci..."
                aria-label="Cerca annunci per parola chiave"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && runSearch()}
                className="border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200 bg-[#171010] dark:bg-gray-900"
              />

              {currentUser ? (
                <>
                  {/* User info bar */}
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white/10 dark:bg-gray-800 border border-white/10 dark:border-gray-700">
                    <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center text-primary font-bold">
                      {currentUser.name?.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-300 dark:text-gray-200 truncate">{currentUser.name}</p>
                      <button
                        className="text-xs text-accent font-semibold flex items-center gap-1"
                        onClick={() => { navigate("/shop"); setMobileMenuOpen(false); }}
                      >
                        <span>💰</span> {currentUser.credits || 0} crediti
                      </button>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <Button
                    variant="default"
                    className="w-full gap-2"
                    onClick={() => { openPublish(); setMobileMenuOpen(false); }}
                  >
                    <Plus className="w-4 h-4" /> Pubblica Annuncio
                  </Button>

                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                    onClick={() => { navigate("/profile"); setMobileMenuOpen(false); }}
                  >
                    <Package className="w-4 h-4" /> Il mio Profilo
                  </Button>

                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                    onClick={() => { navigate("/messages"); setMobileMenuOpen(false); }}
                  >
                    <MessageCircle className="w-4 h-4" /> Messaggi
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                    onClick={() => { navigate("/my-ads"); setMobileMenuOpen(false); }}
                  >
                    <Package className="w-4 h-4" /> I miei Annunci
                  </Button>

                  {currentUser.is_admin && (
                    <Button
                      variant="outline"
                      className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                      onClick={() => { navigate("/admin"); setMobileMenuOpen(false); }}
                    >
                      <span>⚙️</span> Pannello Admin
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                    onClick={() => { navigate("/shop"); setMobileMenuOpen(false); }}
                  >
                    <span>💰</span> Acquista Crediti
                  </Button>

                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-destructive hover:bg-destructive/5"
                    onClick={() => { logout(); setMobileMenuOpen(false); }}
                  >
                    <LogOut className="w-4 h-4" /> Esci
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    className="w-full gap-2"
                    onClick={() => { setAuthModal("login"); setMobileMenuOpen(false); }}
                  >
                    <LogIn className="w-4 h-4" /> Accedi
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full gap-2 border-white/20 dark:border-gray-600 text-gray-300 dark:text-gray-200"
                    onClick={() => { setAuthModal("register"); setMobileMenuOpen(false); }}
                  >
                    <Sparkles className="w-4 h-4" /> Registrati
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        <BoostConfirmDialog
          boost={publishBoostConfirm}
          balance={currentUser?.credits || 0}
          loading={busy}
          onCancel={() => setPublishBoostConfirm(null)}
          onConfirm={() => handlePublish(true)}
        />
      </nav>

      {/* HERO SECTION — DASHBOARD per loggati, MARKETING per visitatori */}
        <section className="relative flex min-h-[520px] items-center overflow-hidden md:min-h-[600px]">
          <div className="absolute inset-0 bg-gradient-to-br from-red-900 via-primary to-red-600" />
          <img
            src="/images/hero-napoli.webp"
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full scale-105 object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-red-950/90 via-red-950/65 to-amber-950/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-red-950/80 via-transparent to-red-950/20" />
          <div className="relative container z-10 py-16 text-white md:py-24">
            {currentUser ? (
              /* DASHBOARD UTENTE LOGGATO */
              <div className="max-w-3xl mx-auto">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white text-2xl font-bold shrink-0 border-2 border-white/30">
                    {currentUser.name?.charAt(0).toUpperCase() || "?"}
                  </div>
                  <div>
                    <h1 className="text-2xl md:text-3xl font-bold font-poppins">{currentUser.name}</h1>
                    <p className="text-white/70 text-sm">{currentUser.email}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                    <p className="text-2xl md:text-3xl font-bold">{myStats.adsCount}</p>
                    <p className="text-[10px] md:text-xs text-white/70 mt-1">Annunci pubblicati</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                    <p className="text-2xl md:text-3xl font-bold">{currentUser.credits || 0}</p>
                    <p className="text-[10px] md:text-xs text-white/70 mt-1">Crediti</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                    <p className="text-2xl md:text-3xl font-bold">{myStats.boostedCount}</p>
                    <p className="text-[10px] md:text-xs text-white/70 mt-1">Annunci in vetrina</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                    <p className="text-2xl md:text-3xl font-bold">{currentUser.has_paid ? "Sì" : "No"}</p>
                    <p className="text-[10px] md:text-xs text-white/70 mt-1">Ha acquistato crediti</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button size="lg" className="gap-2 shadow-lg flex-1" onClick={openPublish}>
                    <Plus className="w-5 h-5" /> Pubblica Annuncio
                  </Button>
                  <Button size="lg" variant="secondary" className="gap-2 shadow-lg flex-1" onClick={() => navigate("/my-ads")}>
                    <Package className="w-5 h-5" /> I miei Annunci
                  </Button>
                  <Button size="lg" variant="outline" className="gap-2 bg-white/20 hover:bg-white/30 border-white/40 text-white shadow-lg flex-1" onClick={() => navigate("/shop")}>
                    <Coins className="w-5 h-5" /> Acquista Crediti
                  </Button>
                </div>
              </div>
            ) : (
              /* HERO MARKETING PER VISITATORI */
              <div className="flex flex-col items-center justify-center text-center">
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm shadow-lg backdrop-blur-md">
                  <Shield className="w-4 h-4" />
                  <span>🔞 Solo maggiorenni · Bacheca annunci personali · Discrezione e segnalazioni</span>
                </div>
                <h1 className="mb-5 max-w-4xl font-poppins text-5xl font-extrabold leading-[1.02] tracking-tight drop-shadow-2xl md:text-7xl">
                  {marketingHeading}
                </h1>
                <p className="mb-9 max-w-2xl px-2 text-lg leading-relaxed text-white/90 md:text-2xl">
                  {marketingSubheading}
                </p>
                <div className="flex flex-col sm:flex-row gap-3 md:gap-4 w-full sm:w-auto px-4 sm:px-0">
                  <Button size="lg" variant="secondary" className="h-14 w-full gap-2 rounded-full px-8 text-base font-bold shadow-2xl transition hover:-translate-y-0.5 sm:w-auto" onClick={runSearch} aria-label="Vai all'elenco degli annunci con filtri">
                    <Search className="w-5 h-5" /> Scopri gli annunci
                  </Button>
                  <Button size="lg" variant="outline" className="h-14 w-full gap-2 rounded-full border-white bg-white/95 px-8 text-base font-bold text-primary shadow-2xl transition hover:-translate-y-0.5 hover:bg-[#171010] sm:w-auto" onClick={() => setAuthModal("register")} aria-label="Registrati e pubblica gratis il tuo annuncio">
                    <Sparkles className="w-5 h-5" /> Pubblica gratis
                  </Button>
                </div>
                <nav aria-label="Categorie in evidenza" className="mt-8 flex max-w-3xl flex-wrap justify-center gap-2 px-2">
                  {sortedCategories.slice(0,6).map((cat)=>(
                    <a key={cat.id} href={`/categoria/${cat.id}/`} className="rounded-full border border-white/30 bg-black/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white hover:text-rose-950">
                      {cat.name}{(categoryCounts[cat.id]??0)>0 ? ` · ${categoryCounts[cat.id]}` : ""}
                    </a>
                  ))}
                </nav>
                <p className="mt-5 text-sm font-medium text-white/85" aria-live="polite">
                  {countsLoaded ? `${totalActiveAds} ${totalActiveAds===1?"annuncio attivo":"annunci attivi"} · ${activeFooterCities.length} ${activeFooterCities.length===1?"città":"città"} con annunci · conteggi reali` : "Annunci pubblicati dagli utenti, conteggi reali"}
                </p>
              </div>
            )}
          </div>
        </section>

        <RotatingPromoBanner slotOffset={0} />

        {/* ADS SECTION */}
        <section className="scroll-mt-20 bg-background py-14 text-foreground md:py-24" id="ads-section">
          <div className="container">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h2 className="font-poppins text-3xl font-extrabold tracking-tight text-foreground md:text-5xl">
                  {hasActiveFilters ? "Risultati della ricerca" : "Annunci attivi"}
                </h2>
                <p className="text-sm text-muted-foreground mt-1" aria-live="polite">
                  {loading
                    ? "Caricamento annunci…"
                    : hasActiveFilters
                      ? `${totalResults} ${totalResults === 1 ? "risultato" : "risultati"}${categoryFilter ? ` in ${CATEGORIES.find((c) => c.id === categoryFilter)?.name}` : ""}${selectedCity ? ` a ${selectedCity}` : ""}${searchTerm.trim() ? ` per “${searchTerm.trim()}”` : ""}`
                      : countsLoaded
                        ? `${totalActiveAds} ${totalActiveAds === 1 ? "annuncio attivo" : "annunci attivi"} in totale · numeri reali, aggiornati dalla bacheca`
                        : "Annunci pubblicati dagli utenti"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {savedAds.length > 0 && (
                  <Button variant="ghost" className="gap-2 text-muted-foreground">
                    <Bookmark className="w-4 h-4" />
                    {savedAds.length} salvati
                  </Button>
                )}
                {hasActiveFilters && (
                  <Button variant="outline" onClick={() => { resetFilters(); navigate("/"); }}>
                    Cancella filtri
                  </Button>
                )}
              </div>
            </div>

            <form
              className="mb-8 grid gap-3 rounded-[1.75rem] border border-rose-500/30 bg-[#171010] p-4 text-[#fff8f0] shadow-[0_18px_45px_rgba(0,0,0,0.35)] sm:grid-cols-[1.4fr_1fr_1fr] md:p-5"
              role="search"
              aria-label="Filtra gli annunci"
              onSubmit={(event) => event.preventDefault()}
            >
              <div>
                <label htmlFor="ads-filter-search" className="mb-1 block text-xs font-semibold text-rose-200">Parola chiave</label>
                <Input
                  id="ads-filter-search"
                  type="search"
                  placeholder="Cerca nel titolo o nella descrizione…"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="border-rose-500/30 bg-[#050303] text-[#fff8f0] placeholder:text-rose-300/60"
                />
              </div>
              <div>
                <label htmlFor="ads-filter-city" className="mb-1 block text-xs font-semibold text-rose-200">Città</label>
                <select
                  id="ads-filter-city"
                  value={selectedCity ?? ""}
                  onChange={(event) => setSelectedCity(event.target.value || null)}
                  className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] [color-scheme:dark] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <option value="">Tutte le città</option>
                  {selectedCity && (cityCounts[selectedCity] ?? 0) === 0 && (
                    <option value={selectedCity}>{selectedCity} (nessun annuncio)</option>
                  )}
                  {activeFooterCities.map((city) => (
                    <option key={city} value={city}>{city} ({cityCounts[city]})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ads-filter-category" className="mb-1 block text-xs font-semibold text-rose-200">Categoria</label>
                <select
                  id="ads-filter-category"
                  value={categoryFilter ?? ""}
                  onChange={(event) => setCategoryFilter(event.target.value || null)}
                  className="h-10 w-full rounded-md border border-rose-500/30 bg-[#050303] px-3 text-sm text-[#fff8f0] [color-scheme:dark] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <option value="">Tutte le categorie</option>
                  {sortedCategories.map((cat) => {
                    const count = categoryCounts[cat.id] ?? 0;
                    const empty = countsLoaded && count === 0;
                    return (
                      <option key={cat.id} value={cat.id} disabled={empty && categoryFilter !== cat.id}>
                        {cat.name}{countsLoaded ? (empty ? " (ancora vuota)" : ` (${count})`) : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </form>

            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="rounded-xl overflow-hidden bg-card border border-border">
                    <div className="h-36 md:h-52 bg-gradient-to-r from-muted via-muted/50 to-muted animate-shimmer relative overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#0d0608]/10 to-transparent animate-shimmer" />
                    </div>
                    <div className="p-4 space-y-2.5">
                      <div className="h-4 bg-gradient-to-r from-muted to-muted/50 rounded w-3/4 animate-shimmer" />
                      <div className="h-3 bg-gradient-to-r from-muted to-muted/50 rounded w-full animate-shimmer" />
                      <div className="h-3 bg-gradient-to-r from-muted to-muted/50 rounded w-1/2 animate-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            ) : ads.length === 0 ? (
              <div className="mx-auto max-w-xl rounded-3xl border border-dashed border-border bg-muted/20 px-5 py-12 text-center md:py-16">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
                  <Search className="h-6 w-6" />
                </div>
                <h3 className="font-poppins text-xl font-bold text-foreground">
                  {adsError
                    ? "Annunci momentaneamente non disponibili"
                    : hasActiveFilters
                      ? "Nessun annuncio con questi filtri"
                      : "La bacheca è ancora vuota"}
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                  {adsError
                    ? "Non siamo riusciti a caricare gli annunci. Riprova tra poco."
                    : hasActiveFilters
                      ? "Prova ad allargare la ricerca, oppure pubblica tu il primo annuncio per questa città o categoria: è gratis e richiede pochi minuti."
                      : "Siamo agli inizi e gli annunci arrivano direttamente dagli utenti. Pubblica gratis il tuo e fatti trovare nella tua città."}
                </p>
                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                  {adsError ? (
                    <Button className="gap-2" onClick={() => setAdsReloadKey((key) => key + 1)}>
                      Riprova
                    </Button>
                  ) : (
                    <Button className="gap-2" onClick={currentUser ? openPublish : () => setAuthModal("register")}>
                      <Plus className="h-4 w-4" /> Pubblica gratis
                    </Button>
                  )}
                  {hasActiveFilters && (
                    <Button variant="outline" onClick={() => { resetFilters(); navigate("/"); }}>
                      Mostra tutti gli annunci
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6">
                {ads.map((ad) => {
                const boosted = isAdPromoted(ad);
                const isSaved = savedAds.includes(ad.id);
                return (
                <Card
                  key={ad.id}
                  className={`group cursor-pointer overflow-hidden rounded-[1.75rem] border-0 shadow-[0_16px_40px_rgba(15,23,42,0.12)] transition-all duration-500 ${
                    ad.is_sponsored ? "ring-1 ring-accent/40" : ""
                  } ${isAdPromoted(ad) ? "ring-1 ring-primary/30" : ""} hover:shadow-2xl hover:-translate-y-1.5`}
                  onClick={() => navigate(`/ad/${slugify(ad.title)}-${ad.id}`)}
                >
                    <div className="@container relative h-44 overflow-hidden bg-gradient-to-br from-primary/20 to-red-300/20 md:h-64">
                      {ad.image ? (
                        <>
                        <img
                          src={ad.image}
                          alt={`Foto dell'annuncio “${ad.title}”${ad.city ? ` a ${ad.city}` : ""}`}
                          className={`w-full h-full object-cover transition-all duration-700 ${
                            !boosted ? "blur-xl scale-110 group-hover:scale-125" : "group-hover:scale-110"
                          }`}
                          loading="lazy"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        <AdPhotoWatermark />
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-4xl md:text-5xl transition-transform duration-500 group-hover:scale-110">
                          {ad.category === "uomo-cerca-donna" ? "👨" : ad.category === "trans" ? "⚧️" : "👤"}
                        </div>
                      )}
                      {/* Lock overlay migliorato */}
                      {!boosted && ad.image && (
                        <div className="absolute inset-0 z-[6] flex flex-col items-center justify-center bg-gradient-to-t from-black/70 via-black/20 to-transparent transition-opacity duration-300 group-hover:opacity-90">
                          <div className="bg-black/70 text-white px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm shadow-lg animate-float">
                            <Lock className="w-3 h-3" /> Annuncio Premium
                          </div>
                          <span className="text-[10px] text-white/60 mt-2 flex items-center gap-1">
                            <Eye className="w-3 h-3" /> Clicca per vedere
                          </span>
                        </div>
                      )}
                      {/* Badge sponsorizzati/premium migliorati */}
                      {isVetrinaActive(ad) && (
                        <div className="absolute right-2 top-2 z-10 bg-gradient-to-r from-accent to-amber-600 text-white px-2.5 py-1 rounded-full text-[10px] md:text-xs font-bold shadow-lg flex items-center gap-1">
                          <Star className="w-3 h-3 fill-white" /> SuperTop
                        </div>
                      )}
                      {isPremiumActive(ad) && (
                        <div className="absolute right-2 top-2 z-10 bg-gradient-to-r from-primary to-red-600 text-white px-2.5 py-1 rounded-full text-[10px] md:text-xs font-bold shadow-lg flex items-center gap-1">
                          <Crown className="w-3 h-3" /> Premium
                        </div>
                      )}
                      {ad.is_verified && (
                        <div className="absolute left-2 top-2 z-10 bg-gradient-to-r from-green-500 to-emerald-600 text-white px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-lg">
                          <CheckCircle2 className="w-3 h-3" /> Verificato
                        </div>
                      )}
                      <button
                        className={`absolute bottom-2 right-2 z-10 rounded-full p-2 shadow-lg transition-all duration-300 active:scale-90 hover:scale-110 ${
                          isSaved ? "bg-primary text-primary-foreground scale-110" : "bg-white/90 hover:bg-[#171010] text-primary backdrop-blur-sm"
                        }`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaveAd(ad.id);
                        }}
                        aria-label={isSaved ? `Rimuovi “${ad.title}” dagli annunci salvati` : `Salva l'annuncio “${ad.title}”`}
                        aria-pressed={isSaved}
                      >
                        <Heart className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />
                      </button>
                      {/* Overlay gradient al hover */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/0 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                    </div>
                    <div className="p-3 md:p-4">
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <h3 className="font-bold text-sm md:text-base line-clamp-1 group-hover:text-primary transition-colors duration-300">
                          {ad.title}
                        </h3>
                        {isPremiumActive(ad) && (
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mb-3 line-clamp-2 leading-relaxed">
                        {ad.description}
                      </p>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <MapPin className="w-3 h-3" />
                          <span className="truncate max-w-[60px]">{ad.city || "Italia"}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-primary" />
                          <span className="font-medium">{ad.views || 0}{" "}visite</span>
                        </div>
                      </div>
                      {ad.price && (
                        <p className="text-xs font-bold text-accent mt-2 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" /> {ad.price}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5">
                        <span className="text-[10px] text-muted-foreground">
                          {ad.created_at ? new Date(ad.created_at).toLocaleDateString("it-IT", { day: "2-digit", month: "short" }) : "Nuovo"}
                        </span>
                        <span className="text-[10px] font-semibold text-primary">Visualizza →</span>
                      </div>
                    </div>
                  </Card>
                );
              })}
              </div>
            )}

            {/* PAGINAZIONE - Carica altri */}
            {!loading && ads.length > 0 && hasMore && (
              <div className="flex justify-center mt-8">
                <Button variant="outline" size="lg" onClick={loadMore} disabled={loadingMore} className="gap-2">
                  {loadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Caricamento...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" /> Carica altri annunci
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </section>


        {/* CATEGORIES */}
        <section className="bg-gradient-to-b from-rose-950/60 via-background to-background py-14 text-foreground md:py-24">
          <div className="container">
            <h2 className="mb-3 text-center font-poppins text-3xl font-extrabold tracking-tight text-foreground md:text-5xl">
            Sfoglia per Categoria
          </h2>
          <p className="text-center text-muted-foreground mb-6 md:mb-12">Le categorie con annunci attivi sono in primo piano; quelle ancora vuote sono in attesa del primo annuncio.</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-6 lg:grid-cols-5">
            {sortedCategories.map((cat, catIndex) => {
              const count = categoryCounts[cat.id] ?? 0;
              const empty = countsLoaded && count === 0;
              const selected = categoryFilter === cat.id;
              const destination = selected ? "/" : `/categoria/${cat.id}/`;
              return (
              <a
                className="block h-full"
                key={cat.id}
                href={destination}
                aria-label={empty ? `${cat.name}: ancora nessun annuncio, pubblica il primo` : `${cat.name}: ${count} annunci attivi`}
                aria-current={selected ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  navigate(destination);
                  window.setTimeout(() => document.getElementById("ads-section")?.scrollIntoView({ behavior: "smooth" }), 0);
                }}
              >
              <Card className={`group h-full cursor-pointer gap-0 overflow-hidden rounded-[1.75rem] border-0 bg-card py-0 shadow-[0_18px_45px_rgba(69,10,10,0.16)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_28px_60px_rgba(69,10,10,0.28)] ${empty ? "opacity-70 saturate-[.55] hover:opacity-100 hover:saturate-100" : ""}`}>
                <div className="relative aspect-[3/4] h-full w-full overflow-hidden bg-gradient-to-br from-rose-600 via-red-600 to-amber-500">
                  <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                    <Heart className="h-12 w-12 text-white/40" />
                  </div>
                  <img
                    src={cat.image}
                    alt=""
                    aria-hidden="true"
                    onError={(event) => { event.currentTarget.style.display = "none"; }}
                    className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110"
                    loading="lazy"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t transition-all ${["from-rose-950/90 via-rose-950/10","from-amber-950/90 via-amber-950/10","from-rose-950/90 via-rose-950/10","from-rose-950/90 via-rose-950/10","from-red-950/90 via-red-950/10"][catIndex % 5]} to-transparent`} />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-left md:p-5">
                    <p className="font-poppins text-base font-extrabold leading-tight text-white drop-shadow-lg md:text-lg">{cat.name}</p>
                    <p className="mt-0.5 text-[10px] font-medium text-white/75">
                      {!countsLoaded ? "…" : empty ? "Ancora nessun annuncio · pubblica il primo" : `${count} ${count === 1 ? "annuncio attivo" : "annunci attivi"}`}
                    </p>
                  </div>
                  {selected && (
                    <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                      <span className="text-white text-xs">✓</span>
                    </div>
                  )}
                </div>
              </Card>
              </a>
            );})}
          </div>
          </div>
        </section>

        {/* COME FUNZIONA + FAQ */}
        <section className="border-t border-border bg-[#090404] py-14 text-foreground md:py-20" aria-labelledby="come-funziona">
          <div className="container">
            <h2 id="come-funziona" className="mb-3 text-center font-poppins text-3xl font-extrabold md:text-5xl">Come funziona Bakeka</h2>
            <p className="mx-auto mb-10 max-w-2xl text-center text-muted-foreground">Niente giri di parole: è una bacheca di annunci personali per adulti. Tu cerchi o pubblichi, noi teniamo ordine, discrezione e segnalazioni.</p>
            <div className="grid gap-4 md:grid-cols-3 md:gap-6">
              {[
                ["1 · Cerca","Scegli categoria e città, filtra per parola chiave e apri solo gli annunci che ti interessano."],
                ["2 · Contatta con discrezione","Iscriviti gratis e scrivi in piattaforma: decidi tu quando condividere i tuoi recapiti."],
                ["3 · Pubblica gratis","Crea il tuo annuncio in pochi minuti, gestiscilo dal profilo e segnala chi non rispetta le regole."],
              ].map(([t,d])=>(
                <article key={t} className="rounded-3xl border border-rose-500/25 bg-[#171010] p-6 shadow-xl">
                  <h3 className="mb-2 font-poppins text-xl font-extrabold text-white">{t}</h3>
                  <p className="text-sm leading-relaxed text-rose-200/85">{d}</p>
                </article>
              ))}
            </div>
            <div className="mx-auto mt-12 max-w-3xl">
              <h2 className="mb-6 text-center font-poppins text-3xl font-extrabold">Domande frequenti</h2>
              {[
                ["Chi può usare Incontri di Bakeka?","Solo persone maggiorenni. Gli annunci sono personali e pubblicati dagli utenti: controlla sempre età, intenzioni e sicurezza prima di incontrarti."],
                ["Pubblicare un annuncio è gratis?","Sì, la pubblicazione di base è gratuita. Eventuali crediti servono solo per opzioni extra di visibilità, se le scegli tu."],
                ["Come proteggo la mia privacy?","Usa i messaggi in piattaforma, non condividere subito telefono, indirizzo o documenti e segnala comportamenti scorretti dal pulsante presente negli annunci."],
                ["Gli annunci sono veri?","Mostriamo conteggi reali e annunci pubblicati dagli utenti, senza numeri gonfiati. Se un annuncio sembra falso o offensivo, segnalalo: verrà controllato."],
              ].map(([q,a])=>(
                <details key={q} className="group mb-3 rounded-2xl border border-border bg-card px-5 py-4">
                  <summary className="cursor-pointer list-none font-bold text-foreground marker:hidden">{q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* TRUST BADGES SECTION */}
        <section className="py-8 md:py-12 bg-muted/30 border-t border-border text-foreground">
          <div className="container">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8">
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <Shield className="w-6 h-6 text-green-600" />
                </div>
                <h3 className="font-bold text-sm mb-1 text-foreground">Segnalazioni semplici</h3>
                <p className="text-xs text-muted-foreground">Ogni scheda annuncio ha un pulsante per segnalare contenuti non conformi</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-primary/10 flex items-center justify-center">
                  <Eye className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-bold text-sm mb-1 text-foreground">Privacy sotto il tuo controllo</h3>
                <p className="text-xs text-muted-foreground">I contatti sono visibili solo agli utenti registrati: decidi tu cosa mostrare</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-accent/10 flex items-center justify-center">
                  <Star className="w-6 h-6 text-accent" />
                </div>
                <h3 className="font-bold text-sm mb-1 text-foreground">Numeri trasparenti</h3>
                <p className="text-xs text-muted-foreground">Mostriamo solo i conteggi reali degli annunci attivi, senza numeri gonfiati</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-secondary/10 flex items-center justify-center">
                  <MessageCircle className="w-6 h-6 text-secondary" />
                </div>
                <h3 className="font-bold text-sm mb-1 text-foreground">Messaggi in piattaforma</h3>
                <p className="text-xs text-muted-foreground">Contatta gli altri utenti senza esporre subito i tuoi recapiti personali</p>
              </div>
            </div>
          </div>
        </section>

        {/* INFO MODAL */}
        {infoModal && INFO_CONTENT[infoModal] && (
          <div
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => setInfoModal(null)}
          >
            <Card className="w-full max-w-lg max-h-[80vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold font-poppins">{INFO_CONTENT[infoModal].title}</h2>
                <button onClick={() => setInfoModal(null)} className="text-2xl text-muted-foreground hover:text-foreground">×</button>
              </div>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {INFO_CONTENT[infoModal].body}
              </p>
            </Card>
          </div>
        )}

        {/* AD QUICK-MODAL (Heart click) */}
        {selectedAd && (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedAd(null)}
          >
            <Card
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-2xl font-bold font-poppins mb-2">
                      {selectedAd.title}
                    </h2>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="w-4 h-4" />
                      {selectedAd.city} • {selectedAd.age} anni
                      {selectedAd.is_verified && (
                        <span className="text-green-600 font-semibold text-sm">✓ Verificato</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedAd(null)}
                    className="text-2xl text-muted-foreground hover:text-foreground"
                  >
                    ✕
                  </button>
                </div>

                {selectedAd.image && (
                  <div className="@container relative mb-4 overflow-hidden rounded-lg">
                    <img
                      src={selectedAd.image}
                      alt={`Foto dell'annuncio “${selectedAd.title}”`}
                      loading="lazy"
                      className="h-64 w-full object-cover"
                    />
                    <AdPhotoWatermark variant="detail" />
                  </div>
                )}

                <p className="text-foreground mb-4">{selectedAd.description}</p>

                {selectedAd.price && (
                  <p className="text-lg font-bold text-accent mb-4">
                    💰 {selectedAd.price}
                  </p>
                )}

                <div className="flex gap-2">
                  {/* I contatti non sono nel payload pubblico: da anonimo
                      sono mascherati, da autenticato si vedono in scheda. */}
                  <Button
                    className="flex-1 gap-2 bg-green-600 hover:bg-green-700"
                    onClick={() => {
                      if (!currentUser) {
                        setSelectedAd(null);
                        setAuthModal("login");
                        return;
                      }
                      navigate(`/ad/${slugify(selectedAd.title)}-${selectedAd.id}`);
                    }}
                  >
                    <MessageCircle className="w-4 h-4" />
                    {currentUser ? "Vedi contatti" : "Contatti ••• — Accedi"}
                  </Button>
                  <Button
                    variant={savedAds.includes(selectedAd.id) ? "default" : "outline"}
                    className="flex-1 gap-2"
                    onClick={() => toggleSaveAd(selectedAd.id)}
                  >
                    <Heart className={`w-4 h-4 ${savedAds.includes(selectedAd.id) ? "fill-current" : ""}`} />
                    {savedAds.includes(selectedAd.id) ? "Salvato" : "Salva"}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* AUTH MODAL */}
        {authModal && (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            onClick={() => setAuthModal(null)}
          >
            <Card className="w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold font-poppins">
                  {authModal === "login" ? "Accedi" : authModal === "register" ? "Registrati" : "Password dimenticata"}
                </h2>
                <button onClick={() => setAuthModal(null)} className="text-2xl text-muted-foreground hover:text-foreground">×</button>
              </div>

              <div className="space-y-4">
                {authModal === "register" && (
                  <Input
                    placeholder="Nome"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  />
                )}
                <Input
                  placeholder="Email"
                  type="email"
                  value={authForm.email}
                  disabled={busy}
                  onChange={(e) => { setAuthForm({ ...authForm, email: e.target.value }); setResetErrore(null); setResetInviato(false); }}
                  onKeyDown={(e) => e.key === "Enter" && handleAuth()}
                />
                {authModal === "forgot" && !resetInviato && (
                  <p className="text-sm text-muted-foreground">
                    Inserisci l'email del tuo account: ti invieremo un link per
                    impostare una nuova password.
                  </p>
                )}
                {authModal === "forgot" && resetInviato && (
                  <div role="status" className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-4 text-sm font-medium text-emerald-200">
                    ✅ Email inviata a <strong>{authForm.email.trim()}</strong>. Se l'email è registrata,
                    riceverai un link per impostare una nuova password. Controlla anche la cartella spam.
                  </div>
                )}
                {authModal === "forgot" && resetErrore && (
                  <div role="alert" className="rounded-xl border border-red-400/50 bg-red-500/15 p-4 text-sm font-medium text-red-200">
                    ⚠️ {resetErrore}
                  </div>
                )}
                {authModal !== "forgot" && (
                <Input
                  placeholder="Password"
                  type="password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && handleAuth()}
                />
                )}
                {authModal === "login" && (
                  <button
                    type="button"
                    className="text-sm text-rose-300 underline-offset-4 hover:underline"
                    onClick={() => { setResetInviato(false); setResetErrore(null); setAuthModal("forgot"); }}
                  >
                    Password dimenticata?
                  </button>
                )}

                {authModal === "register" && (
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={registerConsent}
                      onChange={(e) => setRegisterConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-rose-600"
                      aria-required="true"
                    />
                    <span>
                      Dichiaro di avere almeno <strong className="text-foreground">18 anni</strong>,
                      accetto i{" "}
                      <a
                        href="/termini"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-rose-300 underline-offset-4 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Termini e Condizioni
                      </a>{" "}
                      e ho letto la{" "}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-rose-300 underline-offset-4 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Privacy Policy
                      </a>
                      .
                    </span>
                  </label>
                )}

                <Button className="w-full" onClick={handleAuth} disabled={busy || (authModal === "register" && !registerConsent)}>
                  {busy ? (authModal === "forgot" ? "Invio in corso..." : "Attendi...") : authModal === "login" ? "Entra" : authModal === "register" ? "Crea account" : "Invia link di recupero"}
                </Button>

                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => setAuthModal(authModal === "login" ? "register" : "login")}
                >
                  {authModal === "login" ? "Non hai un account? Registrati" : authModal === "register" ? "Hai gia un account? Accedi" : "Torna ad Accedi"}
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* PUBLISH MODAL */}
        {publishOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            onClick={() => setPublishOpen(false)}
          >
            <Card className="w-full max-w-4xl max-h-[94vh] overflow-y-auto p-4 sm:p-7 relative border-rose-500/30 shadow-2xl dark:border-rose-900" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 p-4 text-white shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-lg shadow-red-500/20">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold font-poppins">Pubblica Annuncio</h2>
                    <p className="text-xs text-white/80">Segui le sezioni, controlla l’anteprima e pubblica</p>
                  </div>
                </div>
                <button onClick={() => setPublishOpen(false)} className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors" aria-label="Chiudi">×</button>
              </div>

              {/* Messaggio limite giornaliero */}
              {limitMessage ? (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-lg p-4 mb-6">
                  <div className="flex items-start gap-3">
                    <span className="text-2xl">⚠️</span>
                    <div>
                      <p className="text-sm font-semibold text-amber-300 dark:text-amber-200">{limitMessage}</p>
                      {!hasPaid && (
                        <Button
                          size="sm"
                          className="mt-3 gap-1.5"
                          onClick={() => { setPublishOpen(false); navigate("/shop"); }}
                        >
                          💰 Acquista crediti
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Info limite */}
                  <div className="flex items-center justify-between text-xs mb-5 bg-gradient-to-r from-red-950/60 to-amber-950/40 dark:from-red-950/20 dark:to-amber-950/20 border border-red-500/30/50 dark:border-red-800/30 rounded-xl px-4 py-3">
                    <span className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-red-500" />
                      Annunci oggi: <strong className="text-foreground">{adsPostedToday}/{dailyLimit}</strong>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {hasPaid ? <><Crown className="w-3.5 h-3.5 text-amber-500" /><span className="text-amber-700 dark:text-amber-400 font-medium">Premium</span></> : <span className="text-muted-foreground">Gratuito</span>}
                    </span>
                  </div>

                  {/* UPLOAD FOTO */}
                  <div className="mb-6 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-950/60 to-amber-950/40 p-4 dark:border-rose-900 dark:from-rose-950/30 dark:to-amber-950/20">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div><Label className="block text-base font-bold">1. Scegli la foto principale</Label><p className="text-xs text-muted-foreground">Ogni nuovo annuncio parte con una foto. Dopo la pubblicazione puoi sponsorizzarlo e aggiungerne fino a 5.</p></div>
                      <span className="rounded-full bg-[#171010] px-3 py-1 text-xs font-bold text-rose-300 shadow-sm dark:bg-background">{photoPreviewUrls.length}/{maxPhotos}</span>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple={false}
                      className="hidden"
                      onChange={handlePhotoSelect}
                    />
                    {photoPreviewUrls.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
                        {photoPreviewUrls.map((url, idx) => (
                          <div key={idx} className="@container relative group aspect-square rounded-lg overflow-hidden border border-border">
                            <img src={url} alt={`anteprima ${idx + 1}`} className="w-full h-full object-cover" />
                            <AdPhotoWatermark variant="thumb" />
                            <button
                              type="button"
                              onClick={() => removePhoto(idx)}
                              className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center bg-red-600 hover:bg-red-700 text-white rounded-full shadow-lg transition-transform hover:scale-110"
                              aria-label="Rimuovi foto"
                            >
                              <X className="w-4 h-4" />
                            </button>
                            {idx === 0 && (
                              <span className="absolute bottom-1 left-1 z-10 bg-primary text-primary-foreground text-[9px] px-1.5 py-0.5 rounded font-bold">Principale</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {photoPreviewUrls.length < maxPhotos && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhotos}
                        className="w-full border-2 border-dashed border-border rounded-lg py-6 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                      >
                        {uploadingPhotos ? (
                          <><Loader2 className="w-6 h-6 animate-spin" /> Caricamento...</>
                        ) : (
                          <>
                            <ImagePlus className="w-6 h-6" />
                            <span className="text-sm font-medium">Carica foto</span>
                            <span className="text-xs">PNG, JPG o WEBP · una foto principale</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="mb-6 rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
                    <div className="mb-4"><h3 className="text-base font-bold">2. Informazioni principali</h3><p className="text-xs text-muted-foreground">I campi con il punto colorato sono importanti per presentare bene l’annuncio.</p></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="md:col-span-2">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">TITOLO ANNUNCIO</span>
                      </div>
                      <Input
                        placeholder="Es. Bionda mozzafiato offre compagnia a Roma"
                        value={publishForm.title}
                        onChange={(e) => setPublishForm({ ...publishForm, title: e.target.value })}
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">CATEGORIA</span>
                      </div>
                      <select
                        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        value={publishForm.category}
                        onChange={(e) => setPublishForm({ ...publishForm, category: e.target.value })}
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">CITTÀ</span>
                      </div>
                      <select
                        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        value={publishForm.city}
                        onChange={(e) => setPublishForm({ ...publishForm, city: e.target.value })}
                      >
                        {ITALIAN_CITIES.map((city) => (
                          <option key={city} value={city}>{city}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">ETÀ</span>
                      </div>
                      <Input
                        placeholder="es. 25"
                        type="number"
                        min="18"
                        value={publishForm.age}
                        onChange={(e) => setPublishForm({ ...publishForm, age: e.target.value })}
                      />
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">PREZZO / INFO</span>
                      </div>
                      <Input
                        placeholder="es. 50€ ora / trattabile"
                        value={publishForm.price}
                        onChange={(e) => setPublishForm({ ...publishForm, price: e.target.value })}
                      />
                    </div>

                    <div className="relative">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">WHATSAPP</span>
                      </div>
                      <Input
                        placeholder="es. 333 1234567"
                        value={publishForm.whatsapp}
                        onChange={(e) => setPublishForm({ ...publishForm, whatsapp: formatPhone(e.target.value) })}
                        className={publishForm.calls_only ? "opacity-40" : ""}
                        disabled={publishForm.calls_only}
                      />
                      {publishForm.calls_only && (
                        <span className="absolute right-3 top-9 text-xs text-muted-foreground">disabilitato</span>
                      )}
                    </div>

                    <div className="md:col-span-2 flex items-center gap-3 py-1">
                      <button
                        type="button"
                        onClick={() => setPublishForm({ ...publishForm, calls_only: !publishForm.calls_only })}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          publishForm.calls_only ? "bg-primary" : "bg-input"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-[#171010] shadow-sm transition-transform ${
                            publishForm.calls_only ? "translate-x-[22px]" : "translate-x-[2px]"
                          }`}
                        />
                      </button>
                      <span className="text-sm font-medium">Solo chiamate</span>
                      {publishForm.calls_only && (
                        <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">WhatsApp disabilitato</span>
                      )}
                    </div>

                    <div className="md:col-span-2">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">DESCRIZIONE</span>
                      </div>
                      <Textarea
                        rows={4}
                        placeholder="Descrivi te stesso/a, cosa offri e cosa cerchi..."
                        value={publishForm.description}
                        onChange={(e) => setPublishForm({ ...publishForm, description: e.target.value })}
                      />
                    </div>
                  </div>
                  </div>

                  {/* CAMPI DETTAGLIO */}
                  <div className="mt-6 pt-6 border-t border-border">
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-red-500 to-amber-500 flex items-center justify-center shadow-sm">
                        <Sparkles className="w-3.5 h-3.5 text-white" />
                      </div>
                      <h3 className="text-sm font-bold">Dettagli aggiuntivi</h3>
                      <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">opzionale</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">Colore capelli</Label>
                        <select
                          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                          value={publishForm.hair_color}
                          onChange={(e) => setPublishForm({ ...publishForm, hair_color: e.target.value })}
                        >
                          <option value="">Seleziona...</option>
                          {HAIR_COLORS.map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">Corporatura</Label>
                        <select
                          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                          value={publishForm.body_type}
                          onChange={(e) => setPublishForm({ ...publishForm, body_type: e.target.value })}
                        >
                          <option value="">Seleziona...</option>
                          {BODY_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">Orari disponibilità</Label>
                        <Input
                          placeholder="es. 10:00-22:00"
                          value={publishForm.availability_hours}
                          onChange={(e) => setPublishForm({ ...publishForm, availability_hours: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">Altezza (cm)</Label>
                        <Input
                          type="number"
                          min="100"
                          max="250"
                          placeholder="es. 170"
                          value={publishForm.height}
                          onChange={(e) => setPublishForm({ ...publishForm, height: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">Peso (kg)</Label>
                        <Input
                          type="number"
                          min="30"
                          max="200"
                          placeholder="es. 60"
                          value={publishForm.weight}
                          onChange={(e) => setPublishForm({ ...publishForm, weight: e.target.value })}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="mb-2 block text-xs font-medium text-muted-foreground">Servizi offerti</Label>
                        <div className="flex flex-wrap gap-2">
                          {SERVICE_OPTIONS.map((svc) => {
                            const selected = publishForm.services?.split(",").map(s => s.trim()).includes(svc);
                            return (
                              <button
                                key={svc}
                                type="button"
                                onClick={() => {
                                  const current = (publishForm.services || "").split(",").map(s => s.trim()).filter(Boolean);
                                  const next = selected
                                    ? current.filter(s => s !== svc)
                                    : [...current, svc];
                                  setPublishForm({ ...publishForm, services: next.join(", ") });
                                }}
                                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all duration-200 ${
                                  selected
                                    ? "bg-gradient-to-r from-red-600 to-amber-600 text-white border-red-600 shadow-lg shadow-red-600/30 scale-105"
                                    : "bg-background text-muted-foreground border-border hover:border-red-400 hover:text-red-300 hover:bg-red-500/10/50"
                                }`}
                              >
                                {selected && <span className="mr-1">✓ </span>}
                                {svc}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SCHEDULAZIONE VETRINA */}
                  {(currentUser?.credits || 0) > 0 && (
                    <div className="mt-6 pt-6 border-t border-border">
                      <label className="flex items-center gap-3 cursor-pointer mb-3">
                        <input
                          type="checkbox"
                          checked={scheduleVetrina}
                          onChange={(e) => setScheduleVetrina(e.target.checked)}
                          className="w-4 h-4 rounded accent-primary"
                        />
                        <span className="text-sm font-bold flex items-center gap-2 text-accent">
                          <Sparkles className="w-4 h-4" /> Metti in vetrina (boost)
                        </span>
                      </label>
                      {scheduleVetrina && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-accent/5 rounded-lg p-4">
                          <div>
                            <Label className="mb-1.5 block text-xs flex items-center gap-1"><Clock className="w-3 h-3" /> Durata vetrina</Label>
                            <select
                              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                              value={vetrinaDuration}
                              onChange={(e) => setVetrinaDuration(Number(e.target.value))}
                            >
                              <option value={1}>1 giorno ({VETRINA_COSTS[1]} crediti)</option>
                              <option value={3}>3 giorni ({VETRINA_COSTS[3]} crediti)</option>
                              <option value={7}>7 giorni ({VETRINA_COSTS[7]} crediti)</option>
                            </select>
                          </div>
                          <div>
                            <Label className="mb-1.5 block text-xs flex items-center gap-1"><Calendar className="w-3 h-3" /> Inizio (opzionale, altrimenti subito)</Label>
                            <Input
                              type="datetime-local"
                              value={vetrinaStartAt}
                              onChange={(e) => setVetrinaStartAt(e.target.value)}
                            />
                          </div>
                          <p className="md:col-span-2 text-xs text-muted-foreground">
                            Costo: <strong className="text-foreground">{VETRINA_COSTS[vetrinaDuration]} crediti</strong> • Saldo attuale: <strong className="text-foreground">{currentUser?.credits || 0} crediti</strong>
                            {(currentUser?.credits || 0) < (VETRINA_COSTS[vetrinaDuration] ?? 0) && (
                              <span className="text-destructive font-semibold"> • Crediti insufficienti</span>
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 mt-8 pt-6 border-t border-border">
                    <Button className="flex-1 h-12 text-base gap-2" onClick={() => handlePublish()} disabled={busy}>
                      {busy ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> {uploadingPhotos ? "Caricamento foto..." : "Pubblicazione..."}</>
                      ) : (
                        <><Sparkles className="w-5 h-5" /> Pubblica Annuncio</>
                      )}
                    </Button>
                    <Button variant="outline" className="flex-1 h-12" onClick={() => setPublishOpen(false)}>
                      Annulla
                    </Button>
                  </div>
                </>
              )}
            </Card>
          </div>
        )}

        {/* SUCCESS MODAL MIGLIORATO */}
        {successModal && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <Card className="w-full max-w-md p-8 text-center animate-fade-up">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-green-500/30 animate-scale-check">
                <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold font-poppins mb-1">Annuncio pubblicato!</h2>
              <p className="text-muted-foreground text-sm mb-1">&quot;{successModal.title}&quot;</p>
              <div className="inline-flex items-center gap-1.5 bg-red-500/10 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs px-3 py-1.5 rounded-full mb-6">
                <Sparkles className="w-3 h-3" />
                {successModal.vetrina ? "Vetrina programmata con successo" : "Ora visibile a tutti gli utenti"}
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button className="flex-1 gap-2" onClick={() => { setSuccessModal(null); window.scrollTo(0, 0); }}>
                  <CheckCircle2 className="w-4 h-4" /> OK, grazie!
                </Button>
                <Button variant="outline" className="flex-1 gap-2" onClick={() => { setSuccessModal(null); }}>
                  <Plus className="w-4 h-4" /> Pubblica altro
                </Button>
              </div>
            </Card>
          </div>
        )}

        <RotatingPromoBanner slotOffset={3} />

        <SafetyGuidePromo />

        {/* FOOTER */}
        <footer className="bg-muted/50 dark:bg-card/50 border-t border-border py-8 md:py-12 mt-0 text-foreground">
            <div className="container">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <img src="/logo.svg?v=2" alt="Incontri di Bakeka" className="h-8 w-auto" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    La bacheca italiana degli annunci personali per adulti: cerca per categoria e città, contatta con discrezione o pubblica gratis il tuo annuncio. Solo maggiorenni.
                  </p>
                </div>
                <div>
                  <h4 className="font-bold mb-4 text-foreground">Link Utili</h4>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li><button onClick={() => openInfoModal("chi-siamo")} className="hover:text-primary transition-colors text-left">Chi Siamo</button></li>
                    <li><a href="/contatti" className="hover:text-primary transition-colors">Contatti</a></li>
                     <li><a href="/blog" className="hover:text-primary transition-colors">Blog</a></li>
                     <li><a href="/bacheca-incontri/" className="hover:text-primary transition-colors">Bacheca incontri</a></li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold mb-4 text-foreground">Legale</h4>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li><a href="/termini" className="hover:text-primary transition-colors">Termini e Condizioni</a></li>
                    <li><a href="/privacy" className="hover:text-primary transition-colors">Privacy Policy</a></li>
                    <li><a href="/cookie-policy" className="hover:text-primary transition-colors">Cookie Policy</a></li>
                    <li><a href="/contatti" className="hover:text-primary transition-colors">Contatti</a></li>
                    <li><button onClick={openCookiePreferences} className="hover:text-primary transition-colors text-left">Preferenze cookie</button></li>
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold mb-4 text-foreground">Seguici</h4>
                  <a
                    href="https://www.instagram.com/incontridibakeka/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Incontri di Bakeka su Instagram (@incontridibakeka)"
                    className="inline-flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-rose-600 to-amber-600 text-white">
                      <Instagram className="h-4 w-4" aria-hidden="true" />
                    </span>
                    @incontridibakeka
                  </a>
                  <p className="mt-2 text-xs text-muted-foreground">Novità e consigli sul nostro profilo Instagram.</p>
                </div>
              </div>

              {/* Categories grid (crawlable) */}
              <nav className="border-t border-border pt-6 mb-6" aria-label="Categorie di annunci">
                <h4 className="font-bold mb-3 text-sm text-foreground">Annunci per categoria</h4>
                <div className="flex flex-wrap gap-2">
                  {sortedCategories.map((cat) => {
                    const count = categoryCounts[cat.id] ?? 0;
                    const empty = countsLoaded && count === 0;
                    return (
                      <a
                        key={cat.id}
                        href={`/categoria/${cat.id}/`}
                        className={`text-xs px-2 py-1 rounded transition-colors ${empty ? "text-muted-foreground/60 hover:text-primary hover:bg-muted" : "text-muted-foreground hover:text-primary hover:bg-muted"}`}
                      >
                        {cat.name}{count > 0 ? ` (${count})` : ""}
                      </a>
                    );
                  })}
                </div>
              </nav>

              {/* Cities grid */}
              <nav className="border-t border-border pt-6 mb-6" aria-label="Incontri per città">
                <h4 className="font-bold mb-3 text-sm text-foreground">
                  {activeFooterCities.length > 0 ? "Città con annunci attivi" : "Incontri per città"}
                </h4>
                <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1">
                  {footerCities.map((city) => (
                    <a
                      key={city}
                      href={`/incontri/${slugify(city)}/`}
                      className={`text-xs px-2 py-1 rounded transition-colors ${
                        selectedCity === city
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-primary hover:bg-muted"
                      }`}
                    >
                      {city}{(cityCounts[city] ?? 0) > 0 ? ` (${cityCounts[city]})` : ""}
                    </a>
                  ))}
                </div>
              </nav>

              {/* CTA finale */}
              <div className="border-t border-border pt-6 mb-6 text-center">
                {currentUser ? (
                  <Button onClick={openPublish} className="gap-2">
                    <Plus className="w-4 h-4" /> Pubblica Annuncio
                  </Button>
                ) : (
                  <Button onClick={() => setAuthModal("register")} className="gap-2">
                    <Sparkles className="w-4 h-4" /> Iscriviti — Pubblica il tuo annuncio
                  </Button>
                )}
              </div>

              <div className="border-t border-border pt-6 text-center text-sm text-muted-foreground">
                <p className="mb-2">Tutti gli annunci sono destinati a maggiori di 18 anni.</p>
                <p>&copy; 2026 Incontri di Bakeka. Tutti i diritti riservati.</p>
              </div>
            </div>
          </footer>

          <div className="h-20 md:hidden" aria-hidden="true" />
          <div
            className="fixed inset-x-3 bottom-3 z-40 md:hidden"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            <Button
              className="h-12 w-full gap-2 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 text-base font-bold shadow-2xl shadow-rose-950/30"
              onClick={currentUser ? openPublish : () => setAuthModal("register")}
              aria-label={currentUser ? "Pubblica gratis il tuo annuncio" : "Registrati e pubblica gratis il tuo annuncio"}
            >
              <Plus className="h-5 w-5" />
              Pubblica gratis
            </Button>
          </div>
      </div>
    );
  }
