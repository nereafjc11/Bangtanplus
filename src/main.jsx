import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Play,
  Heart,
  ChevronRight,
  ArrowLeft,
  Home,
  Compass,
  Settings,
  LogOut,
  Clock3,
  Check,
  X,
  Menu,
  Film,
  Music2,
  Clapperboard,
  Sparkles,
  ShieldCheck,
  Database,
  ExternalLink,
  LockKeyhole,
  Mail,
  Cast,
  Volume2,
  SkipBack,
  SkipForward,
  Plus,
  Info,
  UserRound,
} from "lucide-react";
import catalogSeed from "./catalog.json";
import { supabase } from "./supabase";
import "./style.css";

const STORE = "bangtan-plus-v1";
const gradients = ["g1", "g2", "g3", "g4", "g5", "g6", "g7"];
const categories = [
  "Todo",
  "Series",
  "Conciertos",
  "Documentales",
  "Especiales",
  "Conciertos en solitario",
];

// Navegación principal de la aplicación.
const nav = [
  ["home", "Inicio", Home],
  ["explore", "Explorar", Compass],
];
const readStore = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE)) || {};
  } catch {
    return {};
  }
};
// Convierte las filas relacionadas de Supabase al formato que usa la interfaz.
function getYouTubeThumbnail(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    let videoId = "";
    if (parsed.hostname.includes("youtu.be")) videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    else if (parsed.hostname.includes("youtube.com")) {
      videoId = parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || "";
    }
    return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "";
  } catch {
    return "";
  }
}

function fromDatabase(rows) {
  const items = (rows || []).map((row) => {
    const orderedSeasons = [...(row.seasons || [])].sort((a, b) => a.season_number - b.season_number);
    if (orderedSeasons.length > 0) {
      return {
        id: row.slug,
        title: row.title,
        category: row.category,
        tags: Array.isArray(row.tags) ? row.tags : [],
        description: row.description || "",
        cover_url: row.cover_url || "",
        seasons: orderedSeasons.map((s) => ({
          name: s.title,
          seasonNumber: s.season_number,
          coverUrl: s.cover_url || "",
          episodes: [...(s.episodes || [])]
            .sort((a, b) => a.episode_number - b.episode_number)
            .map((ep) => ({
              id: ep.id,
              title: ep.title,
              episodeNumber: ep.episode_number,
              source: ep.source_url || "",
              thumbnail: ep.thumbnail_url || getYouTubeThumbnail(ep.source_url) || "",
              seasonCover: s.cover_url || row.cover_url || "",
              durationSeconds: ep.duration_seconds || null,
            })),
        })),
      };
    }
    const parts = orderedSeasons.flatMap((s) =>
      [...(s.episodes || [])].sort((a, b) => a.episode_number - b.episode_number).map((ep) => ep.title),
    );
    return {
      id: row.slug,
      title: row.title,
      category: row.category,
      tags: Array.isArray(row.tags) ? row.tags : [],
      description: row.description || "",
      cover_url: row.cover_url || "",
      parts,
    };
  });

  // Oculta títulos sin episodios cargados en ninguna temporada.
  return items.filter((item) => {
    // Solo mostrar títulos que tengan portada registrada en Supabase.
    const hasCover = typeof item.cover_url === "string" && item.cover_url.trim().length > 0;
    if (!hasCover) return false;

    // Y que además tengan al menos un episodio o elemento cargado.
    if (Array.isArray(item.seasons)) {
      return item.seasons.some(
        (season) => Array.isArray(season.episodes) && season.episodes.length > 0
      );
    }
    return Array.isArray(item.parts) && item.parts.length > 0;
  });
}

async function fetchCatalog() {
  const { data, error } = await supabase
    .from("series")
    .select("id,title,slug,description,category,tags,cover_url,seasons(id,title,season_number,cover_url,episodes(id,title,episode_number,duration_seconds,source_url,thumbnail_url))")
    .order("title");
  if (error) throw error;
  return fromDatabase(data);
}

function App() {
  const saved = readStore();

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [view, setView] = useState(() => {
    const restorableViews = ["home", "explore", "admin", "profile"];
    return restorableViews.includes(saved.view) ? saved.view : "home";
  });
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todo");
  const [catalog, setCatalog] = useState(saved.catalog || catalogSeed),
    [favorites, setFavorites] = useState([]),
    [progress, setProgress] = useState({}),
    [selected, setSelected] = useState(null),
    [playerReturnView, setPlayerReturnView] = useState("detail"),
    [season, setSeason] = useState(0),
    [episode, setEpisode] = useState(null),
    [notice, setNotice] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [cropPreview, setCropPreview] = useState("");
  const [cropFile, setCropFile] = useState(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const cropImageRef = useRef(null);
  const cropDragRef = useRef(null);
  const avatarInputRef = useRef(null);
  const searchWrapRef = useRef(null);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const featuredItems = catalog.filter((item) => item.cover_url).slice(0, 10);
  const activeFeaturedId = featuredItems[featuredIndex % Math.max(featuredItems.length, 1)]?.id;
  // El título protagonista no se repite en las filas temáticas de esta misma visita.
  const homeCatalog = catalog.filter((item) => item.id !== activeFeaturedId);
  const memberTags = ["jhope", "jin", "suga", "rm", "jungkook", "jimin", "v"];
  const memberTagCount = (item) => (item.tags || []).filter((tag) => memberTags.includes(tag)).length;

  useEffect(() => {
    if (view !== "home" || featuredItems.length < 2) return;
    const timer = window.setInterval(() => {
      setFeaturedIndex((current) => (current + 1) % featuredItems.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [view, featuredItems.length]);

  useEffect(() => {
    if (featuredIndex >= featuredItems.length) setFeaturedIndex(0);
  }, [featuredIndex, featuredItems.length]);

  useEffect(() => {
    localStorage.setItem(
      STORE,
      JSON.stringify({ catalog, view }),
    );
  }, [catalog, favorites, progress, view]);

  useEffect(() => {
    let active = true;

    const applySession = async (authUser) => {
      if (!authUser) {
        if (active) {
          setUser(null);
          setView("login");
        }
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("username, role, avatar_url")
        .eq("id", authUser.id)
        .maybeSingle();

      if (error) console.error("Error cargando perfil:", error);

      if (active) {
        setUser({
          id: authUser.id,
          email: authUser.email,
          name:
            profile?.username ||
            authUser.user_metadata?.username ||
            authUser.email?.split("@")[0] ||
            "ARMY",
          admin: profile?.role === "admin",
          avatarUrl: profile?.avatar_url || authUser.user_metadata?.avatar_url || "",
        });
        // La sección actual se conserva en localStorage. Los cambios de sesión
        // y las renovaciones de token no deben redirigir a Inicio.
      }
    };

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error("Error comprobando sesión:", error);
      return applySession(data?.session?.user || null);
    }).finally(() => {
      if (active) setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Ningún evento de refresco o sincronización de Auth cambia la sección.
      Promise.resolve().then(() => applySession(session?.user || null));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user) setProfileName(user.name || "");
  }, [user?.id, user?.name]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const syncCatalog = async () => {
      try {
        const remoteCatalog = await fetchCatalog();
        // El catálogo se administra manualmente desde Supabase Table Editor.
        // No se publican datos de demostración automáticamente.
        if (!cancelled) {
          setCatalog(remoteCatalog);
          const { data: remoteFavorites, error: favoritesError } = await supabase
            .from("user_favorites")
            .select("series_id")
            .eq("user_id", user.id);
          if (favoritesError) {
            console.warn("No se pudo sincronizar Mi lista:", favoritesError.message);
          } else if (!cancelled) {
            setFavorites((remoteFavorites || []).map((row) => String(row.series_id)));
          }
          // Recupera el progreso guardado en Supabase para que el estado "Visto"
          // no dependa únicamente del navegador/dispositivo.
          const { data: remoteProgress, error: progressError } = await supabase
            .from("watch_progress")
            .select("episode_id, position_seconds, duration_seconds, completed, updated_at")
            .eq("user_id", user.id);
          if (progressError) {
            console.warn("No se pudo sincronizar el progreso:", progressError.message);
          } else if (!cancelled && remoteProgress) {
            const progressByDatabaseId = new Map(remoteProgress.map((row) => [String(row.episode_id), row]));
            const synced = {};
            for (const item of remoteCatalog) {
              for (const ep of allEpisodes(item)) {
                if (!ep.databaseId) continue;
                const row = progressByDatabaseId.get(String(ep.databaseId));
                if (!row) continue;
                synced[ep.id] = {
                  done: !!row.completed,
                  started: true,
                  positionSeconds: Number(row.position_seconds || 0),
                  durationSeconds: Number(row.duration_seconds || ep.durationSeconds || 0),
                  updated: row.updated_at ? new Date(row.updated_at).getTime() : 0,
                };
              }
            }
            setProgress(synced);
          }
        }
      } catch (error) {
        console.error("No se pudo sincronizar el catálogo:", error);
        if (!cancelled) say("No se pudo cargar el catálogo de Supabase: " + error.message);
      }
    };
    syncCatalog();
    return () => { cancelled = true; };
  }, [user?.id, user?.admin]);

  const say = (s) => {
    setNotice(s);
    setTimeout(() => setNotice(""), 2800);
  };
  const filtered = useMemo(
    () =>
      catalog.filter(
        (x) =>
          (category === "Todo" || x.category === category) &&
          (x.title + " " + x.description)
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [catalog, category, query],
  );
  const searchResults = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];
    return catalog
      .filter((item) => `${item.title} ${item.description || ""} ${(item.tags || []).join(" ")}`.toLocaleLowerCase().includes(term))
      .slice(0, 7);
  }, [catalog, query]);

  const login = async (email, password, name, register) => {
    if (register) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username: name } },
      });

      if (error) throw error;

      return { needsConfirmation: !data.session };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;
    setView("home");
    return { needsConfirmation: false };
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const username = profileName.trim();
    if (!username) {
      say("Escribe un nombre para tu perfil.");
      return false;
    }
    setProfileSaving(true);
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ username })
      .eq("id", user.id);
    if (profileError) {
      setProfileSaving(false);
      say("No se pudo guardar el perfil: " + profileError.message);
      return false;
    }
    const { error: authError } = await supabase.auth.updateUser({
      data: { username },
    });
    if (authError) console.warn("No se pudo sincronizar el nombre de Auth:", authError.message);
    setUser((current) => ({ ...current, name: username }));
    setProfileSaving(false);
    say("Perfil actualizado.");
    return true;
  };

  const handleSaveProfile = async () => {
    const username = profileName.trim();
    if (!username) {
      say("Escribe un nombre para tu perfil.");
      return;
    }

    // La foto se guarda al confirmar el recorte. Si el nombre no ha cambiado,
    // Guardar debe cerrar el perfil igualmente sin repetir la actualización.
    if (username === (user.name || "").trim()) {
      setProfileModalOpen(false);
      say("Perfil actualizado.");
      return;
    }

    const saved = await saveProfile({ preventDefault: () => {} });
    if (saved) setProfileModalOpen(false);
  };

  const uploadAvatar = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      say("Selecciona un archivo de imagen.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      say("La imagen debe pesar menos de 5 MB.");
      event.target.value = "";
      return;
    }
    if (cropPreview) URL.revokeObjectURL(cropPreview);
    setCropFile(file);
    setCropPreview(URL.createObjectURL(file));
    setCropZoom(1);
    setCropX(50);
    setCropY(50);
    event.target.value = "";
  };

  const cancelAvatarCrop = () => {
    if (cropPreview) URL.revokeObjectURL(cropPreview);
    setCropPreview("");
    setCropFile(null);
    setCropZoom(1);
    setCropX(50);
    setCropY(50);
  };

  const startCropDrag = (event) => {
    if (!cropImageRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    cropDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      cropX,
      cropY,
    };
  };

  const moveCropDrag = (event) => {
    const drag = cropDragRef.current;
    const image = cropImageRef.current;
    if (!drag || !image || drag.pointerId !== event.pointerId) return;
    const stage = event.currentTarget.getBoundingClientRect();
    const ratio = image.naturalWidth / image.naturalHeight || 1;
    const overflowX = Math.max(0, stage.width * (Math.max(1, ratio) * cropZoom - 1));
    const overflowY = Math.max(0, stage.height * (Math.max(1, 1 / ratio) * cropZoom - 1));
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setCropX(Math.max(0, Math.min(100, drag.cropX - (overflowX ? dx / overflowX * 100 : 0))));
    setCropY(Math.max(0, Math.min(100, drag.cropY - (overflowY ? dy / overflowY * 100 : 0))));
  };

  const endCropDrag = (event) => {
    if (cropDragRef.current?.pointerId === event.pointerId) {
      cropDragRef.current = null;
    }
  };

  const saveCroppedAvatar = async () => {
    const image = cropImageRef.current;
    if (!image || !cropFile) return;
    setAvatarUploading(true);
    try {
      const side = Math.min(image.naturalWidth, image.naturalHeight) / cropZoom;
      const sx = (image.naturalWidth - side) * (cropX / 100);
      const sy = (image.naturalHeight - side) * (cropY / 100);
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext("2d");
      context.drawImage(image, sx, sy, side, side, 0, 0, 512, 512);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error("No se pudo preparar la imagen.");
      const filePath = `${user.id}/${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, blob, { upsert: true, contentType: "image/jpeg" });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
      const avatarUrl = `${data.publicUrl}?t=${Date.now()}`;
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", user.id);
      if (profileError) throw profileError;
      const { error: authError } = await supabase.auth.updateUser({
        data: { avatar_url: avatarUrl },
      });
      if (authError) console.warn("No se pudo sincronizar la foto de Auth:", authError.message);
      setUser((current) => ({ ...current, avatarUrl }));
      cancelAvatarCrop();
      say("Foto de perfil actualizada.");
    } catch (error) {
      say("No se pudo guardar la foto: " + (error.message || "Inténtalo de nuevo."));
    } finally {
      setAvatarUploading(false);
    }
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      say(error.message);
      return;
    }
    setSelected(null);
    setEpisode(null);
  };
  const toggleFav = async (id) => {
    if (!user?.id) return;
    const seriesId = String(id);
    const alreadySaved = favorites.some((value) => String(value) === seriesId);
    setFavorites((current) =>
      alreadySaved
        ? current.filter((value) => String(value) !== seriesId)
        : [...current.filter((value) => String(value) !== seriesId), seriesId],
    );
    const result = alreadySaved
      ? await supabase.from("user_favorites").delete()
          .eq("user_id", user.id).eq("series_id", seriesId)
      : await supabase.from("user_favorites").upsert(
          { user_id: user.id, series_id: seriesId },
          { onConflict: "user_id,series_id" },
        );
    if (result.error) {
      console.error("No se pudo guardar Mi lista:", result.error.message);
      say("No se pudo sincronizar Mi lista. Inténtalo de nuevo.");
      const { data } = await supabase.from("user_favorites")
        .select("series_id").eq("user_id", user.id);
      if (data) setFavorites(data.map((row) => String(row.series_id)));
    }
  };
  const openItem = (item) => {
    const episodes = allEpisodes(item);
    const isSingleMovie =
      item.category === "Películas" && episodes.length === 1;

    setSelected(item);
    setSeason(0);
    setEpisode(null);

    if (isSingleMovie) {
      // Las películas de un solo vídeo se reproducen directamente desde
      // la portada, sin abrir antes la ficha de contenido.
      setPlayerReturnView(view === "search" ? "home" : view);
      void play(episodes[0], item);
      return;
    }

    setPlayerReturnView("detail");
    setView("detail");
  };
  const allEpisodes = (item) =>
    item.seasons
      ? item.seasons.flatMap((s, si) =>
          (s.episodes || []).map((ep) => ({
            id: `${item.id}-s${s.seasonNumber ?? si + 1}-e${ep.id}`,
            databaseId: ep.id,
            title: ep.title,
            source: ep.source,
            thumbnail: ep.thumbnail || "",
            seasonCover: ep.seasonCover || s.coverUrl || item.cover_url || "",
            durationSeconds: ep.durationSeconds || null,
            season: si,
            index: ep.episodeNumber,
          })),
        )
      : (item.parts || item.years || []).map((p, i) => ({
          id: `${item.id}-p-${i}`,
          title: p,
          season: 0,
          index: i + 1,
        }));
  const episodeNavigation = (() => {
    if (!selected || !episode) return { previous: null, next: null };
    const episodes = allEpisodes(selected);
    const currentIndex = episodes.findIndex((ep) => ep.id === episode.id);
    return {
      previous: currentIndex > 0 ? episodes[currentIndex - 1] : null,
      next: currentIndex >= 0 ? episodes[currentIndex + 1] || null : null,
    };
  })();
  const nextEpisode = episodeNavigation.next;
  const playNextEpisode = () => {
    if (!nextEpisode) return;
    play(nextEpisode, selected);
  };
  const backFromPlayer = async () => {
    // Al salir del reproductor, restaura también la ventana normal del navegador.
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn("No se pudo salir de pantalla completa:", error);
    }
    setView(playerReturnView || "detail");
  };

  const play = async (ep, item = selected) => {
    // Solicita pantalla completa directamente desde el clic del episodio,
    // antes de cualquier consulta asíncrona (el navegador exige un gesto del usuario).
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        const fullscreenRequest = document.documentElement.requestFullscreen();
        fullscreenRequest?.then(() => {
          // Android y navegadores compatibles pueden girar el dispositivo.
          // En iPhone/iOS se aplica la presentación horizontal mediante CSS.
          if (screen.orientation?.lock) {
            screen.orientation.lock("landscape").catch(() => {});
          }
        }).catch((error) => {
          console.warn("El navegador no permitió activar la pantalla completa automáticamente:", error);
        });
      } else if (screen.orientation?.lock) {
        screen.orientation.lock("landscape").catch(() => {});
      }
    } catch (error) {
      console.warn("No se pudo solicitar la pantalla completa:", error);
    }

    let savedPosition = Number(progress[ep.id]?.positionSeconds || 0);
    if (ep.databaseId && user?.id) {
      const { data, error } = await supabase
        .from("watch_progress")
        .select("position_seconds, duration_seconds, completed")
        .eq("user_id", user.id)
        .eq("episode_id", ep.databaseId)
        .maybeSingle();
      if (error) console.warn("No se pudo recuperar el progreso:", error.message);
      if (data) {
        savedPosition = data.completed ? 0 : Number(data.position_seconds || 0);
        setProgress((p) => ({
          ...p,
          [ep.id]: { ...p[ep.id], done: !!data.completed, started: true, positionSeconds: Number(data.position_seconds || 0), durationSeconds: Number(data.duration_seconds || ep.durationSeconds || 0) },
        }));
      }
    }
    // Registra el episodio en "Continuar viendo" en cuanto se inicia,
    // sin esperar al primer evento periódico del reproductor (cada 10 s).
    // Si se vuelve a reproducir un episodio marcado como visto, reabre su progreso.
    setProgress((current) => ({
      ...current,
      [ep.id]: {
        ...current[ep.id],
        done: false,
        started: true,
        positionSeconds: savedPosition,
        durationSeconds: Number(current[ep.id]?.durationSeconds || ep.durationSeconds || 0),
        updated: Date.now(),
      },
    }));
    // Registra también el inicio de fuentes externas (p. ej. OK.ru).
    // Su iframe no permite consultar el tiempo exacto de reproducción.
    if (ep.databaseId && user?.id) {
      await saveEpisodeProgress(ep, savedPosition, Number(ep.durationSeconds || 0), false);
    }

    setEpisode({
      ...ep,
      itemId: item.id,
      itemTitle: item.title,
      source: ep.source || "",
      startAt: savedPosition,
    });
    setView("player");
  };

  const saveEpisodeProgress = async (ep, positionSeconds, durationSeconds = 0, completed = false) => {
    const position = Math.max(0, Math.floor(positionSeconds || 0));
    const duration = Math.max(0, Math.floor(durationSeconds || ep.durationSeconds || 0));
    setProgress((p) => {
      // Una actualización periódica de reproducción no debe convertir un
      // episodio ya visto de nuevo en "En progreso".
      const keepCompleted = !!p[ep.id]?.done || completed;
      return {
        ...p,
        [ep.id]: { ...p[ep.id], done: keepCompleted, started: true, positionSeconds: position, durationSeconds: Number(durationSeconds || p[ep.id]?.durationSeconds || 0), updated: Date.now() },
      };
    });
    const completedToSave = completed;
    if (!ep.databaseId || !user?.id) return;
    const row = {
      user_id: user.id,
      episode_id: ep.databaseId,
      position_seconds: position,
      duration_seconds: duration || null,
      completed: completedToSave,
      updated_at: new Date().toISOString(),
    };
    const { data: updatedRows, error: updateError } = await supabase
      .from("watch_progress")
      .update({ position_seconds: position, duration_seconds: duration || null, completed: completedToSave, updated_at: row.updated_at })
      .eq("user_id", user.id)
      .eq("episode_id", ep.databaseId)
      .select("episode_id");
    if (updateError) {
      console.warn("No se pudo actualizar el progreso:", updateError.message);
      return;
    }
    if (!updatedRows?.length) {
      const { error: insertError } = await supabase.from("watch_progress").insert(row);
      if (insertError) console.warn("No se pudo guardar el progreso:", insertError.message);
    }
  };

  const markProgress = (ep, done = true) => {
    setProgress((p) => ({
      ...p,
      [ep.id]: { ...p[ep.id], done, updated: Date.now() },
    }));
    if (ep.databaseId && user?.id) {
      saveEpisodeProgress(ep, done ? 0 : Number(progress[ep.id]?.positionSeconds || 0), Number(ep.durationSeconds || progress[ep.id]?.durationSeconds || 0), done);
    }
  };

  // Quita el episodio de "Continuar viendo" sin borrar el episodio del catálogo.
  const removeFromContinue = async (ep) => {
    setProgress((current) => {
      const next = { ...current };
      delete next[ep.id];
      return next;
    });
    if (ep.databaseId && user?.id) {
      const { error } = await supabase
        .from("watch_progress")
        .delete()
        .eq("user_id", user.id)
        .eq("episode_id", ep.databaseId);
      if (error) {
        console.warn("No se pudo quitar el progreso:", error.message);
        say("No se pudo quitar de Continuar viendo. Inténtalo de nuevo.");
      }
    }
  };

  // No renderizar la navegación hasta que Supabase haya resuelto la sesión.
  if (authLoading) {
    return (
      <div className="login-page">
        <div className="login-form">
          <span className="eyebrow">BANGTAN+</span>
          <h1>Preparando tu biblioteca...</h1>
          <p>Un momento, estamos comprobando tu sesión.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={login} catalog={catalog} />;
  }

  return (
    <div className="app-shell">
      <style>{`
        .bangtan-header { position: sticky; top: 0; z-index: 100; background: rgba(11, 8, 18, .96); display: flex; align-items: center; gap: clamp(14px, 2vw, 32px); }
        .bangtan-header .nav { flex: 0 0 auto; }\n        .bangtan-header .top-right { margin-left: auto; flex: 0 0 auto; }\n        .bangtan-header .header-search-centered { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: block; width: min(38vw, 620px); z-index: 30; }
        .bangtan-header .header-search-input-wrap { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 15px; border: 1px solid rgba(190, 130, 255, .42); border-radius: 999px; background: rgba(255,255,255,.065); color: #c99aff; transition: border-color .2s, background .2s, box-shadow .2s; }
        .bangtan-header .header-search-input-wrap:focus-within { border-color: #bd78ff; background: rgba(255,255,255,.095); box-shadow: 0 0 0 3px rgba(174, 91, 255, .12); }
        .bangtan-header .header-search-input-wrap input { width: 100%; min-width: 0; border: 0; outline: 0; color: #fff; background: transparent; font: inherit; }
        .bangtan-header .header-search-input-wrap input::placeholder { color: #a69bad; }
        .bangtan-header .header-search-results { position: absolute; top: calc(100% + 10px); left: 0; right: 0; max-height: min(65vh, 480px); overflow-y: auto; padding: 8px; border: 1px solid rgba(190,130,255,.25); border-radius: 14px; background: #17121e; box-shadow: 0 18px 50px rgba(0,0,0,.55); }
        .account-menu-wrap { position: relative; }
        .account-dropdown { position: absolute; z-index: 40; top: calc(100% + 12px); right: 0; display: grid; gap: 7px; width: 220px; padding: 16px; border: 1px solid rgba(190,130,255,.25); border-radius: 12px; background: #17121e; box-shadow: 0 18px 50px rgba(0,0,0,.5); }
        .account-dropdown small { color: #aaa0b5; overflow-wrap: anywhere; }
        .account-dropdown .account-role { color: #c99aff; }
        .account-dropdown button { display: flex; align-items: center; gap: 9px; margin-top: 8px; padding: 9px 10px; border: 0; border-radius: 8px; color: #fff; background: rgba(255,255,255,.08); cursor: pointer; text-align: left; }
        @media (max-width: 900px) { .bangtan-header { display: flex; gap: 10px; } .bangtan-header .nav { flex: 0 0 auto; } .bangtan-header .top-right { margin-left: auto; } .bangtan-header .header-search-centered { width: min(34vw, 460px); } .bangtan-header .header-search-input-wrap { min-height: 40px; padding: 0 11px; } .bangtan-header .header-search-input-wrap input { font-size: 13px; } }
        @media (max-width: 640px) { .bangtan-header { display: flex; flex-wrap: wrap; gap: 8px; } .bangtan-header .brand { order: 1; } .bangtan-header .mobile-toggle { order: 0; } .bangtan-header .top-right { order: 2; margin-left: auto; } .bangtan-header .header-search-centered { position: relative; left: auto; top: auto; transform: none; order: 3; flex: 1 0 100%; width: 100%; } .bangtan-header .nav { order: 4; flex: 1 0 100%; } .bangtan-header .header-search-input-wrap { min-height: 38px; } .bangtan-header .header-search-input-wrap input { font-size: 12px; } }
      `}</style>
      {view !== "player" && <header className="topbar bangtan-header">
        <button
          className="mobile-toggle icon-btn"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Abrir menú"
        >
          <Menu />
        </button>
        <button className="brand" aria-label="BANGTAN - Inicio" onClick={() => { setView("home"); setSelected(null); }}>
          <img className="brand-icon" src="/bangtan-header-icon.png" alt="" />
        </button>
        <nav className={mobileMenu ? "nav open" : "nav"}>
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              className={view === id ? "active" : ""}
              onClick={() => {
                setView(id);
                setSelected(null);
                setMobileMenu(false);
                setQuery("");
              }}
            >
              <Icon size={16} />{label}
            </button>
          ))}
        </nav>
        <div className="header-search header-search-centered" ref={searchWrapRef}>
          <div className="header-search-input-wrap">
            <Search size={20} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="¿Qué quieres ver? Busca series, películas y conciertos…"
              aria-label="Buscar contenido"
            />
            {query && <button className="header-search-clear" onClick={() => setQuery("")} aria-label="Borrar búsqueda"><X size={17} /></button>}
          </div>
          {query.trim() && (
            <div className="header-search-results">
              {searchResults.length ? searchResults.map((item) => (
                <button
                  className="header-search-result"
                  key={item.id}
                  onClick={() => {
                    setQuery("");
                    setView("home");
                    setMobileMenu(false);
                    openItem(item);
                  }}
                >
                  <span className="header-search-thumb">
                    {item.cover_url ? <img src={item.cover_url} alt="" /> : <Film size={18} />}
                  </span>
                  <span className="header-search-result-copy"><b>{item.title}</b><small>{item.category || "Contenido"}</small></span>
                  <ChevronRight size={17} />
                </button>
              )) : <p className="header-search-empty">No se ha encontrado contenido.</p>}
            </div>
          )}
        </div>
        <div className="top-right account-menu-wrap">
          {user && <button
            className="avatar"
            onClick={() => setUserMenuOpen((open) => !open)}
            aria-label="Abrir menú de cuenta"
            aria-expanded={userMenuOpen}
          >
            {user.avatarUrl
              ? <img src={user.avatarUrl} alt="" />
              : <UserRound size={21} strokeWidth={2} />}
          </button>}
          {userMenuOpen && <div className="account-dropdown profile-account-dropdown">
            <strong>{user?.name || "ARMY"}</strong>
            <small>{user?.email || ""}</small>
            {user?.admin && <small className="account-role">Administradora</small>}
            <button type="button" onClick={() => {
              setProfileName(user?.name || "");
              setUserMenuOpen(false);
              setProfileModalOpen(true);
            }}>
              <Settings size={15} /> Mi perfil
            </button>
            <button type="button" onClick={() => {
              setUserMenuOpen(false);
              logout();
            }}>
              <LogOut size={15} /> Cerrar sesión
            </button>
          </div>}
        </div>
      </header>}
      {profileModalOpen && (
        <div className="profile-popup-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setProfileModalOpen(false);
        }}>
          <section className="profile-popup" role="dialog" aria-modal="true" aria-labelledby="profile-popup-title">
            <button className="profile-popup-close" type="button" onClick={() => setProfileModalOpen(false)} aria-label="Cerrar">
              <X size={19} />
            </button>
            <span className="eyebrow">BANGTAN+ · TU CUENTA</span>
            <h2 id="profile-popup-title">Mi perfil</h2>
            <div className="profile-popup-user">
              <div className="profile-avatar profile-avatar-photo">
                {user.avatarUrl
                  ? <img src={user.avatarUrl} alt={`Foto de ${user.name}`} />
                  : (user.name || user.email || "A").slice(0, 1).toUpperCase()}
              </div>
              <div className="profile-popup-identity">
                <strong>{user.name || "ARMY"}</strong>
                <small>{user.admin ? "Administradora" : "Miembro ARMY"}</small>
              </div>
            </div>
            <input
              ref={avatarInputRef}
              className="profile-file-input"
              type="file"
              accept="image/*"
              onChange={uploadAvatar}
            />
            <div className="profile-popup-fields">
              <label>
                <span>Nombre de usuario</span>
                <input
                  type="text"
                  value={profileName}
                  onChange={(event) => setProfileName(event.target.value)}
                  placeholder="Tu nombre"
                  maxLength={40}
                />
              </label>
              <label>
                <span>Correo electrónico</span>
                <input type="email" value={user.email || ""} readOnly />
              </label>
            </div>
            <div className="profile-popup-actions">
              <button
                className="btn secondary"
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Settings size={16} /> {avatarUploading ? "Subiendo..." : "Cambiar foto"}
              </button>
              <button
                className="btn primary"
                type="button"
                disabled={profileSaving || !profileName.trim()}
                onClick={handleSaveProfile}
              >
                {profileSaving ? "Guardando..." : "Guardar"}
              </button>
            </div>
            <div className="profile-popup-footer">
              <span>Cerrar sesión en este dispositivo</span>
              <button type="button" onClick={() => { setProfileModalOpen(false); logout(); }}>
                <LogOut size={16} /> Cerrar sesión
              </button>
            </div>
          </section>
        </div>
      )}

      {cropPreview && (
        <div className="profile-popup-backdrop crop-popup-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !avatarUploading) cancelAvatarCrop();
        }}>
          <section className="profile-popup crop-popup" role="dialog" aria-modal="true" aria-labelledby="crop-popup-title">
            <button className="profile-popup-close" type="button" onClick={cancelAvatarCrop} aria-label="Cancelar recorte" disabled={avatarUploading}>
              <X size={19} />
            </button>
            <span className="eyebrow">BANGTAN+ · FOTO DE PERFIL</span>
            <h2 id="crop-popup-title">Ajustar foto</h2>
            <p className="crop-instructions">Arrastra la foto con el ratón o el dedo para encuadrarla. También puedes ajustar el zoom.</p>
            <div
              className="avatar-crop-stage"
              onPointerDown={startCropDrag}
              onPointerMove={moveCropDrag}
              onPointerUp={endCropDrag}
              onPointerCancel={endCropDrag}
              onLostPointerCapture={endCropDrag}
              role="application"
              aria-label="Arrastra la imagen para ajustar el encuadre"
            >
              <img
                ref={cropImageRef}
                src={cropPreview}
                alt="Vista previa del recorte"
                style={{
                  objectPosition: `${cropX}% ${cropY}%`,
                  transform: `scale(${cropZoom})`,
                }}
              />
              <span className="crop-circle-guide" />
            </div>
            <div className="crop-controls">
              <label>
                <span>Zoom <b>{cropZoom.toFixed(1)}×</b></span>
                <input type="range" min="1" max="3" step="0.05" value={cropZoom} onChange={(event) => setCropZoom(Number(event.target.value))} />
              </label>
            </div>
            <div className="profile-popup-actions crop-actions">
              <button className="btn secondary" type="button" disabled={avatarUploading} onClick={cancelAvatarCrop}>Cancelar</button>
              <button className="btn primary" type="button" disabled={avatarUploading} onClick={saveCroppedAvatar}>
                {avatarUploading ? "Guardando foto..." : "Guardar recorte"}
              </button>
            </div>
          </section>
        </div>
      )}

      <main className={`main-wrap ${view === "player" ? "main-wrap-player" : ""} ${view === "home" ? "main-wrap-home" : ""}`} >
        {view === "home" && (
          <>
            {featuredItems.length > 0 && (() => {
              const featured = featuredItems[featuredIndex % featuredItems.length];
              const firstEpisode = allEpisodes(featured)[0];
              return (
                <section className="home-featured" aria-label="Contenido destacado" onMouseEnter={() => {}} key={featured.id}>
                  <img className="home-featured-image" src={featured.cover_url} alt="" />
                  <div className="home-featured-shade" />
                  <div className="home-featured-content">
                    <span className="eyebrow"><Sparkles size={14} /> DESTACADO EN BANGTAN+</span>
                    <h1>{featured.title}</h1>
                    <p>{featured.description || `Descubre ${featured.title} y disfruta de tus momentos favoritos de BTS.`}</p>
                    <div className="home-featured-actions">
                      <button className="home-featured-play" onClick={() => firstEpisode ? play(firstEpisode, featured) : openItem(featured)}><Play size={17} fill="currentColor" /> Reproducir</button>
                      <button className="home-featured-info" onClick={() => openItem(featured)}><Info size={17} /> Más información</button>
                    </div>
                  </div>
                  <div className="home-featured-controls">
                    <button aria-label="Contenido anterior" onClick={() => setFeaturedIndex((i) => (i - 1 + featuredItems.length) % featuredItems.length)}><ChevronRight size={19} style={{ transform: "rotate(180deg)" }} /></button>
                    <div className="home-featured-dots">
                      {featuredItems.map((item, index) => <button key={item.id} aria-label={`Mostrar ${item.title}`} className={index === featuredIndex ? "active" : ""} onClick={() => setFeaturedIndex(index)} />)}
                    </div>
                    <button aria-label="Siguiente contenido" onClick={() => setFeaturedIndex((i) => (i + 1) % featuredItems.length)}><ChevronRight size={19} /></button>
                  </div>
                </section>
              );
            })()}
            <HomeRail
              title="Mi lista"
              subtitle="Tus favoritos guardados"
              items={catalog.filter((item) => favorites.includes(item.id))}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
            <SectionTitle
              title="Continuar viendo"
              subtitle="Sigue justo donde lo dejaste"
            />
            <div className="continue-row">
              {(() => {
                // Una sola tarjeta por serie: conserva el episodio pendiente
                // con actividad más reciente de cada título.
                const latestBySeries = new Map();
                Object.entries(progress)
                  .filter(([, p]) => !p.done)
                  .sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0))
                  .forEach(([id, p]) => {
                    // Algunas series comparten prefijo (por ejemplo, "run-bts" y
                    // "run-bts-2-0"). Elegimos siempre el identificador más largo
                    // para asociar el progreso a la serie correcta.
                    const item = catalog
                      .filter((c) => id.startsWith(c.id + "-"))
                      .sort((a, b) => b.id.length - a.id.length)[0];
                    if (!item || latestBySeries.has(item.id)) return;
                    const ep = allEpisodes(item).find((e) => e.id === id);
                    if (ep) latestBySeries.set(item.id, { id, p, item, ep });
                  });
                const resumeItems = [...latestBySeries.values()].slice(0, 6);
                return resumeItems.map(({ id, p, item, ep }) => {
                  const duration = Number(ep.durationSeconds || p.durationSeconds || 0);
                  const watched = Number(p.positionSeconds || 0);
                  const percent = duration > 0
                    ? Math.min(100, Math.max(0, (watched / duration) * 100))
                    : 0;
                  const image = ep.thumbnail || item.cover_url || "";
                  return (
                    <article className="continue-card" key={item.id}>
                      <button
                        type="button"
                        className="continue-main"
                        onClick={() => play(ep, item)}
                        aria-label={`Continuar ${item.title}, ${ep.title}`}
                      >
                        <div className="continue-art">
                          {image ? (
                            <img src={image} alt={`Portada de ${ep.title}`} loading="lazy" />
                          ) : (
                            <div className="continue-art-placeholder">
                              <span>B<span>+</span></span>
                            </div>
                          )}
                        </div>
                        <span className="continue-progress" aria-label={`${Math.round(percent)}% reproducido`}>
                          <i style={{ width: `${percent}%` }} />
                        </span>
                        <span className="continue-copy">
                          <b>{item.title}</b>
                          <small>{ep.title}</small>
                        </span>
                      </button>
                      <div className="continue-hover-panel">
                        <div className="continue-hover-art" onClick={() => play(ep, item)} role="button" tabIndex={0} aria-label={`Continuar ${item.title}, ${ep.title}`} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(ep, item); } }}>
                          {image ? <img src={image} alt={`Vista previa de ${ep.title}`} loading="lazy" /> : <div className="continue-art-placeholder"><span>B<span>+</span></span></div>}
                        </div>
                        <div className="continue-hover-actions">
                          <button type="button" className="continue-action continue-action-primary" aria-label="Continuar reproduciendo" title="Continuar" onClick={() => play(ep, item)}>
                            <Play size={16} fill="currentColor" />
                          </button>
                          <button type="button" className={`continue-action ${favorites.includes(item.id) ? "is-active" : ""}`} aria-label={favorites.includes(item.id) ? "Quitar de mi lista" : "Añadir a mi lista"} title={favorites.includes(item.id) ? "Quitar de mi lista" : "Añadir a mi lista"} onClick={() => toggleFav(item.id)}>
                            {favorites.includes(item.id) ? <Heart size={16} fill="currentColor" /> : <Plus size={17} />}
                          </button>
                          <button type="button" className="continue-action" aria-label="Ver ficha" title="Ver ficha" onClick={() => openItem(item)}>
                            <Info size={16} />
                          </button>
                          <button type="button" className="continue-action continue-action-remove" aria-label="Quitar de Continuar viendo" title="Quitar de Continuar viendo" onClick={() => removeFromContinue(ep)}>
                            <X size={16} />
                          </button>
                          <span className="continue-hover-percent">{Math.round(percent)}%</span>
                        </div>
                        <div className="continue-hover-heading">
                          <div><b>{item.title}</b><small>{ep.title}</small></div>
                        </div>
                        <div className="continue-hover-timeline">
                          <span><i style={{ width: `${percent}%` }} /></span>
                          <small>{duration > 0 ? `${Math.max(0, Math.ceil((duration - watched) / 60))} min restantes` : "En reproducción"}</small>
                        </div>
                      </div>
                    </article>
                  );
                });
              })()}
              {!Object.values(progress).some((p) => !p.done) && (
                <p className="muted empty-inline">
                  Todavía no tienes episodios en curso. ¡Elige algo para
                  empezar!
                </p>
              )}
            </div>
            <HomeRail
              title="Viajes y convivencia"
              subtitle="Aventuras, viajes y momentos juntos"
              items={homeCatalog.filter((item) => item.tags?.some((tag) => ["viajes", "convivencia"].includes(tag)))}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
            <HomeRail
              title="Conciertos y giras"
              subtitle="En directo, sobre el escenario"
              items={homeCatalog.filter((item) => item.tags?.includes("conciertos"))}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
            <HomeRail
              title="Programas y variedades"
              subtitle="Juegos, retos y entretenimiento"
              items={homeCatalog.filter((item) => item.tags?.includes("variedades") && !item.tags?.some((tag) => ["viajes", "convivencia", "conciertos"].includes(tag)))}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
            {[
              { name: "j-hope", tag: "jhope" },
              { name: "Jin", tag: "jin" },
              { name: "SUGA", tag: "suga" },
              { name: "RM", tag: "rm" },
              { name: "Jungkook", tag: "jungkook" },
              { name: "Jimin", tag: "jimin" },
              { name: "V", tag: "v" },
            ]
              // Solo se muestran títulos individuales exclusivos de ese miembro.
              // Los conciertos y programas ya agrupados arriba no se repiten aquí.
              .map((member) => ({
                ...member,
                items: homeCatalog.filter((item) =>
                  item.tags?.includes(member.tag) &&
                  !item.tags?.some((tag) => ["viajes", "convivencia", "conciertos", "variedades"].includes(tag)) &&
                  memberTagCount(item) === 1
                ),
              }))
              .filter((member) => member.items.length > 0)
              .map((member) => (
                <HomeRail
                  key={member.name}
                  title={member.name}
                  subtitle={`Contenido individual de ${member.name}`}
                  items={member.items}
                  favorites={favorites}
                  onOpen={openItem}
                  onFav={toggleFav}
                />
              ))}
            <HomeRail
              title="Colaboraciones entre miembros"
              subtitle="Proyectos compartidos"
              items={homeCatalog.filter((item) => memberTagCount(item) > 1)}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
          </>
        )}
        {view === "explore" && (
          <>
            <PageHeading
              title="Explorar contenido"
              sub="Encuentra tu próximo maratón."
            />
            <CategoryTiles active={category} onChange={setCategory} />
            <SectionTitle
              title={category === "Todo" ? "Todo el catálogo" : category}
              subtitle={`${filtered.length} títulos`}
            />
            <CatalogGrid
              items={filtered}
              favorites={favorites}
              onOpen={openItem}
              onFav={toggleFav}
              onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }}
            />
          </>
        )}
        {view === "detail" && selected && (
          <div className="detail-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setView("explore"); }}>
            <div className="detail-modal-catalog" aria-hidden="true">
              <CatalogGrid items={catalog} favorites={favorites} onOpen={openItem} onFav={toggleFav} onPlay={(item) => { const ep = allEpisodes(item)[0]; if (ep) play(ep, item); else openItem(item); }} />
            </div>
            <section className="detail-modal-panel" role="dialog" aria-modal="true" aria-label={`Ficha de ${selected.title}`}>
              <button className="detail-modal-close" onClick={() => setView("explore")} aria-label="Cerrar ficha"><X size={20} /></button>
            <section className="detail-hero">
              <Poster item={selected} large />
              <div className="detail-info">
                <span className="eyebrow">FICHA DE CONTENIDO</span>
                <h1>{selected.title}</h1>
                <p>{selected.description}</p>
                <div className="detail-tags">
                  <span>{selected.category}</span>
                  <span>
                    {selected.seasons
                      ? selected.seasons.length + " temporadas"
                      : (selected.parts || selected.years || []).length +
                        " partes / ediciones"}
                  </span>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => toggleFav(selected.id)}
                >
                  <Heart
                    size={16}
                    fill={
                      favorites.includes(selected.id) ? "currentColor" : "none"
                    }
                  />
                  {favorites.includes(selected.id)
                    ? "En mi lista"
                    : "Añadir a mi lista"}
                </button>
              </div>
            </section>
            <div className="season-head">
              <div>
                <h2>Episodios y contenido</h2>
                <p className="muted">
                  Selecciona un episodio para abrir el reproductor.
                </p>
              </div>
              {selected.seasons?.length > 1 && (
                <select
                  value={season}
                  onChange={(e) => setSeason(Number(e.target.value))}
                >
                  {selected.seasons.map((s, i) => (
                    <option value={i} key={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="episode-list">
              {allEpisodes(selected)
                .filter((ep) => !selected.seasons || ep.season === season)
                .map((ep) => (
                  <div
                    className="episode-row episode-row-clickable"
                    key={ep.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => play(ep)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        play(ep);
                      }
                    }}
                  >
                    <div className="episode-thumb">
                      {(ep.thumbnail || ep.seasonCover || selected.cover_url) ? (
                        <img src={ep.thumbnail || ep.seasonCover || selected.cover_url} alt={`Imagen de ${ep.title}`} loading="lazy" />
                      ) : (
                        <div className="episode-thumb-placeholder">
                          <span>B<span>+</span></span>
                          <small>Fotograma pendiente</small>
                        </div>
                      )}
                    </div>
                    <div className="episode-info episode-info-clean">
                      <span className="episode-kicker">EPISODIO {String(ep.index).padStart(2, "0")}</span>
                      <b>{ep.title}</b>
                      {(() => {
                        const saved = progress[ep.id];
                        const duration = Number(saved?.durationSeconds || ep.durationSeconds || 0);
                        const hasProgress = !!saved && (saved.started || saved.done || Number(saved.positionSeconds || 0) > 0);
                        const percent = saved?.done ? 100 : duration > 0
                          ? Math.min(100, Math.max(0, Number(saved?.positionSeconds || 0) / duration * 100))
                          : 0;
                        return hasProgress ? (
                          <div className="episode-watch-progress" aria-label={saved.done ? "Visto" : `Visto ${Math.round(percent)} por ciento`}>
                            <span style={{ width: `${saved.done ? 100 : percent}%` }} />
                          </div>
                        ) : null;
                      })()}
                    </div>
                  </div>
                ))}
            </div>
            </section>
          </div>
        )}
        {view === "player" && episode && (
          <section className="player-wrap player-cinema" id="bangtan-player">
            <button className="player-back" onClick={backFromPlayer}>
              <ArrowLeft size={18} /> Volver
            </button>
            <div className="player-episode-controls" aria-label="Navegación de capítulos">
              <button
                className="player-next"
                onClick={playNextEpisode}
                disabled={!nextEpisode}
                title={nextEpisode ? `Siguiente: ${nextEpisode.title}` : "No hay más episodios"}
              >
                Siguiente <SkipForward size={18} />
              </button>
            </div>
            <div className="player-screen player-screen-cinema">
              {episode.source ? (
                <YouTubePlayer
                  key={episode.id}
                  source={episode.source}
                  title={episode.title}
                  startAt={episode.startAt || 0}
                  onProgress={(seconds, durationSeconds, completed = false) => saveEpisodeProgress(episode, seconds, durationSeconds, completed)}
                  onEnded={nextEpisode ? playNextEpisode : undefined}
                />
              ) : (
                <div className="player-placeholder">
                  <div className="player-logo">B<span>+</span></div>
                  <p>La fuente de reproducción aún no está configurada.</p>
                </div>
              )}
            </div>
          </section>
        )}
        {view === "admin" && (
          <>
            <PageHeading
              title="Administración"
              sub="Consulta el catálogo. La edición se realiza directamente en Supabase."
            />
            <div className="admin-bar">
              <div>
                <b>{catalog.length} títulos en catálogo</b>
                <small>El catálogo se consulta desde Supabase. Para añadir, editar o eliminar contenido, utiliza Table Editor.</small>
              </div>
            </div>
            <div className="admin-list">
              {catalog.length ? catalog.map((item) => (
                <div className="admin-item" key={item.id}>
                  <div className="admin-poster">
                    <Poster item={item} />
                  </div>
                  <div>
                    <b>{item.title}</b>
                    <small>{item.category}</small>
                  </div>
                </div>
              )) : (
                <div className="empty-state">
                  <Database size={28} />
                  <b>Tu catálogo todavía está vacío</b>
                  <small>Añade títulos desde Supabase → Table Editor → series.</small>
                </div>
              )}
            </div>
            <div className="notice">
              <ShieldCheck size={16} /> Panel de solo consulta. Para gestionar el catálogo, abre Supabase → Table Editor y modifica las tablas series, seasons y episodes. Los cambios aparecerán aquí al recargar la página.
            </div>
          </>
        )}
      </main>
      {view !== "player" && <footer>
        <b>
          BANGTAN<span>+</span>
        </b>
        <p>Proyecto fan no oficial · No afiliado a HYBE ni a BIGHIT MUSIC.</p>
      </footer>}
      {notice && <div className="toast">{notice}</div>}
    </div>
  );
}
function getYouTubeVideoId(source) {
  try {
    const url = new URL(source);

    if (url.hostname.includes("youtu.be")) {
      return url.pathname.slice(1).split("/")[0] || null;
    }

    if (url.hostname.includes("youtube.com")) {
      // Una playlist no tiene ID de vídeo: debe abrirse como playlist iframe.
      if (
        url.pathname === "/playlist" ||
        url.pathname === "/embed/videoseries" ||
        (url.searchParams.has("list") && !url.searchParams.has("v"))
      ) {
        return null;
      }

      if (url.pathname === "/watch") {
        return url.searchParams.get("v");
      }

      const parts = url.pathname.split("/").filter(Boolean);
      const embedIndex = parts.findIndex((part) =>
        ["embed", "shorts", "live"].includes(part)
      );

      if (embedIndex >= 0 && parts[embedIndex + 1] !== "videoseries") {
        return parts[embedIndex + 1] || null;
      }
    }
  } catch {
    // URL no válida
  }

  return null;
}

function getYouTubeEmbedSource(source) {
  try {
    const url = new URL(source);

    if (
      url.hostname.includes("youtube.com") &&
      (url.pathname === "/playlist" || url.pathname === "/embed/videoseries")
    ) {
      const list = url.searchParams.get("list");
      if (list) {
        const index = url.searchParams.get("index");
        return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(list)}${index ? `&index=${encodeURIComponent(index)}` : ""}`;
      }
    }
  } catch {
    // Si la URL no se puede interpretar, se conserva la original.
  }

  return source;
}

function YouTubePlayer({ source, title, startAt = 0, onProgress, onEnded }) {
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const latestProgress = useRef(onProgress);
  const latestOnEnded = useRef(onEnded);
  const [nextCountdown, setNextCountdown] = useState(null);
  const [autoNextCancelled, setAutoNextCancelled] = useState(false);
  const videoId = getYouTubeVideoId(source);

  useEffect(() => { latestProgress.current = onProgress; }, [onProgress]);
  useEffect(() => { latestOnEnded.current = onEnded; }, [onEnded]);

  const advanceOnceRef = useRef(false);
  const advanceToNext = () => {
    if (advanceOnceRef.current) return;
    advanceOnceRef.current = true;
    setNextCountdown(null);
    setAutoNextCancelled(true);
    latestOnEnded.current?.();
  };

  useEffect(() => {
    if (nextCountdown === null || autoNextCancelled) return;
    if (nextCountdown <= 0) {
      advanceToNext();
      return;
    }
    const timer = window.setTimeout(() => setNextCountdown((n) => n === null ? null : n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, autoNextCancelled]);

  useEffect(() => {
    advanceOnceRef.current = false;
    setNextCountdown(null);
    setAutoNextCancelled(false);
  }, [videoId, startAt]);

  useEffect(() => {
    if (!videoId || !hostRef.current) return;
    let cancelled = false;
    let timer = null;
    let player = null;
    let ended = false;
    const save = (completed = false) => {
      if (!player || typeof player.getCurrentTime !== "function") return;
      try { latestProgress.current?.(player.getCurrentTime(), player.getDuration?.() || 0, completed); } catch (e) { console.warn(e); }
    };
    const init = () => {
      if (cancelled || !window.YT?.Player || !hostRef.current) return;
      player = new window.YT.Player(hostRef.current, {
        videoId,
        playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1, start: Math.floor(startAt || 0) },
        events: {
          onReady: (event) => {
            if (startAt > 0) event.target.seekTo(startAt, true);
            // Intentamos reproducir con sonido; el navegador puede exigir una interacción previa.
            event.target.unMute();
            event.target.playVideo();
            timer = window.setInterval(() => save(false), 10000);
          },
          onStateChange: (event) => {
            if (event.data === window.YT.PlayerState.PAUSED) save(false);
            if (event.data === window.YT.PlayerState.ENDED) {
              ended = true;
              save(true);
              advanceOnceRef.current = false;
              setNextCountdown(5);
              setAutoNextCancelled(false);
            }
          },
        },
      });
      playerRef.current = player;
    };
    if (window.YT?.Player) init();
    else {
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        init();
      };
    }
    const onVisibility = () => { if (document.visibilityState === "hidden") save(false); };
    window.addEventListener("pagehide", onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      if (!ended) save(false);
      window.removeEventListener("pagehide", onVisibility);
      document.removeEventListener("visibilitychange", onVisibility);
      try { player?.destroy(); } catch { /* El reproductor ya se ha cerrado */ }
      playerRef.current = null;
    };
  }, [videoId, startAt]);

  if (!videoId) {
    return <iframe src={getYouTubeEmbedSource(source)} title={title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />;
  }
  return (
    <div className="youtube-player-shell">
      <div className="youtube-player-host" ref={hostRef} aria-label={`Reproductor de ${title}`} />
      {nextCountdown !== null && !autoNextCancelled && (
        <div className="auto-next-overlay" role="status">
          <b>Siguiente capítulo en {nextCountdown}…</b>
          <div className="auto-next-actions">
            <button type="button" onClick={advanceToNext}>Reproducir ahora</button>
            <button type="button" onClick={() => { advanceOnceRef.current = true; setAutoNextCancelled(true); setNextCountdown(null); }}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Login({ onLogin, catalog = [] }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const loginCovers = useMemo(
    () =>
      (catalog || [])
        .filter((item) => item && (item.cover_url || item.coverUrl))
        .map((item) => ({
          id: item.id || item.slug || item.title,
          title: item.title || "BANGTAN+",
          image: item.cover_url || item.coverUrl,
        })),
    [catalog],
  );
  const [coverOffset, setCoverOffset] = useState(() =>
    loginCovers.length > 1
      ? Math.floor(Math.random() * loginCovers.length)
      : 0,
  );

  useEffect(() => {
    if (loginCovers.length < 2) {
      setCoverOffset(0);
      return undefined;
    }

    // Elegir una portada aleatoria al cargar o cuando cambia el catálogo.
    setCoverOffset(Math.floor(Math.random() * loginCovers.length));

    // Cada 15 segundos, elegir otra portada distinta al azar.
    const interval = window.setInterval(() => {
      setCoverOffset((current) => {
        const currentIndex = current % loginCovers.length;
        const randomStep = 1 + Math.floor(Math.random() * (loginCovers.length - 1));
        return (currentIndex + randomStep) % loginCovers.length;
      });
    }, 15000);

    return () => window.clearInterval(interval);
  }, [loginCovers.length]);

  const activeCover = loginCovers.length
    ? loginCovers[coverOffset % loginCovers.length]
    : null;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const result = await onLogin(email.trim(), password, name.trim(), invite);

      if (result?.needsConfirmation) {
        setMessage("Cuenta creada. Revisa tu correo para confirmar el registro.");
      }
    } catch (err) {
      setError(
        err.message === "Invalid login credentials"
          ? "Correo o contraseña incorrectos."
          : err.message || "No se pudo completar la operación.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-art login-carousel" aria-label="Portadas del catálogo BANGTAN+">
        {activeCover ? (
          <img
            className="login-carousel-cover"
            key={activeCover.id}
            src={activeCover.image}
            alt={activeCover.title}
          />
        ) : (
          <div className="login-carousel-empty">BANGTAN+</div>
        )}
        <div className="login-carousel-shade" />
        <div className="login-carousel-caption">
          <span className="eyebrow">DESCUBRE TU UNIVERSO ARMY</span>
          <strong>{activeCover?.title || "Todo BANGTAN+, en un solo lugar"}</strong>
        </div>
      </div>
      <form className="login-form" onSubmit={submit}>
        <span className="eyebrow">BIENVENIDA DE NUEVO</span>
        <h1>{invite ? "Únete a BANGTAN+" : "Tu rincón ARMY te espera"}</h1>
        <p>
          {invite
            ? "Regístrate gratis y guarda tu actividad en tu propia cuenta."
            : "Inicia sesión para continuar donde lo dejaste."}
        </p>

        {invite && (
          <label>
            Nombre de perfil
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tu nombre"
              autoComplete="name"
              required
            />
          </label>
        )}

        <div className="login-fields-row">
          <label>
            Correo electrónico
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              autoComplete="email"
              required
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
              autoComplete={invite ? "new-password" : "current-password"}
              minLength={6}
              required
            />
          </label>
        </div>

        <button className="btn primary full" type="submit" disabled={loading}>
          {loading
            ? "Un momento..."
            : invite
              ? "Crear cuenta"
              : "Iniciar sesión"}
          <ChevronRight size={17} />
        </button>

        {error && <p role="alert" className="auth-error">{error}</p>}
        {message && <p role="status" className="auth-message">{message}</p>}

        <button
          type="button"
          className="text-button"
          onClick={() => {
            setInvite(!invite);
            setError("");
            setMessage("");
          }}
        >
          {invite
            ? "¿Ya tienes cuenta? Inicia sesión"
            : "¿Aún no tienes cuenta? Crear cuenta gratis"}
        </button>
        <small className="login-disclaimer">
          Crea tu cuenta personal para guardar tu lista y tu progreso de reproducción.
        </small>
      </form>
    </div>
  );
}
function Poster({ item, large = false }) {
  const index = Math.max(
    0,
    Array.from(item.id).reduce((a, c) => a + c.charCodeAt(0), 0) %
      gradients.length,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const cover = item.cover_url || item.coverUrl || "";
  return (
    <div
      className={`poster ${gradients[index]} ${large ? "poster-large" : ""} ${cover && !imageFailed ? "poster-with-image" : ""}`}
    >
      {cover && !imageFailed ? (
        <img
          className="poster-cover-image"
          src={cover}
          alt={`Portada de ${item.title}`}
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <>
          <span className="poster-kicker">BANGTAN+ LIBRARY</span>
          <strong>{item.title}</strong>
          <small>{item.category}</small>
          <span className="poster-watermark">
            B<span>+</span>
          </span>
        </>
      )}
    </div>
  );
}
function HomeRail({ title, subtitle, items, favorites, onOpen, onFav, onPlay }) {
  const trackRef = useRef(null);
  const cycleWidthRef = useRef(0);
  const [hasOverflow, setHasOverflow] = useState(false);

  // Solo duplicamos las tarjetas cuando la fila realmente necesita desplazamiento.
  // Si caben todas en pantalla, se muestra una única copia sin flechas ni loop.
  const loopItems = hasOverflow && items?.length > 1
    ? [0, 1, 2].flatMap((cycle) => items.map((item, index) => ({ item, cycle, index })))
    : (items || []).map((item, index) => ({ item, cycle: 1, index }));

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !items?.length) return;

    let frame = 0;
    const measure = () => {
      // Primera medición: solo hay una copia. Determinamos si desborda.
      if (!hasOverflow) {
        const canScroll = track.scrollWidth > track.clientWidth + 4;
        if (canScroll && items.length > 1) setHasOverflow(true);
        else {
          cycleWidthRef.current = 0;
          track.scrollLeft = 0;
        }
        return;
      }

      // Con desbordamiento se muestran tres copias y arrancamos en la central.
      const first = track.children[0];
      const secondCopy = track.children[items.length];
      if (!first || !secondCopy) return;
      const cycleWidth = secondCopy.offsetLeft - first.offsetLeft;
      if (cycleWidth <= track.clientWidth + 4) {
        cycleWidthRef.current = 0;
        track.dataset.loopReady = "false";
        setHasOverflow(false);
        track.scrollLeft = 0;
        return;
      }
      cycleWidthRef.current = cycleWidth;
      if (cycleWidth > 0 && track.dataset.loopReady !== "true") {
        track.scrollLeft = cycleWidth;
        track.dataset.loopReady = "true";
      }
    };

    frame = window.requestAnimationFrame(measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(track);
    if (track.parentElement) observer?.observe(track.parentElement);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [items?.length, title, hasOverflow]);

  if (!items || items.length === 0) return null;

  const handleRailScroll = () => {
    const track = trackRef.current;
    const cycleWidth = cycleWidthRef.current;
    if (!track || !hasOverflow || !cycleWidth) return;

    // La zona central es el recorrido real. Al cruzar cualquiera de sus
    // extremos, saltamos a la copia equivalente sin animar el reajuste.
    if (track.scrollLeft < cycleWidth) {
      track.scrollLeft += cycleWidth;
    } else if (track.scrollLeft >= cycleWidth * 2) {
      track.scrollLeft -= cycleWidth;
    }
  };

  const moveRail = (direction) => {
    const track = trackRef.current;
    if (!track) return;
    const step = Math.max(260, Math.round(track.clientWidth * 0.78));
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <section className="home-rail">
      <SectionTitle title={title} subtitle={subtitle} />
      <div className="home-rail-shell">
        {hasOverflow && <button className="home-rail-arrow home-rail-arrow-left" onClick={() => moveRail(-1)} aria-label="Desplazar a la izquierda"><ChevronRight size={22} /></button>}
        <div className="home-rail-track" ref={trackRef} onScroll={handleRailScroll}>
          {loopItems.map(({ item, cycle, index }) => {
            const firstEpisode = item.seasons?.flatMap((s) => s.episodes || [])[0];
            const cover = item.cover_url || "";
            return (
              <article className="home-rail-card media-hover-card" key={`${title}-${cycle}-${item.id}`} aria-hidden={cycle !== 1 ? "true" : undefined}>
                <button className="home-rail-poster" onClick={() => onOpen(item)} aria-label={`Abrir ${item.title}`} tabIndex={cycle === 1 ? 0 : -1}>
                  <Poster item={item} />
                </button>
                <button className={`heart-btn ${favorites.includes(item.id) ? "liked" : ""}`} onClick={() => onFav(item.id)} aria-label="Añadir a mi lista" tabIndex={cycle === 1 ? 0 : -1}>
                  <Heart size={16} fill={favorites.includes(item.id) ? "currentColor" : "none"} />
                </button>
                <button className="home-rail-caption" onClick={() => onOpen(item)} tabIndex={cycle === 1 ? 0 : -1}>
                  <b>{item.title}</b>
                  <small>{item.category}</small>
                </button>
                <div className="media-hover-panel">
                  <button className="media-hover-image" onClick={() => firstEpisode ? onPlay(item) : onOpen(item)} aria-label={`Reproducir ${item.title}`} tabIndex={cycle === 1 ? 0 : -1}>
                    {cover ? <img src={cover} alt={item.title} loading="lazy" /> : <Poster item={item} />}
                    <span className="media-hover-play"><Play size={22} fill="currentColor" /></span>
                  </button>
                  <div className="media-hover-actions">
                    <button className="continue-action continue-action-primary" onClick={() => firstEpisode ? onPlay(item) : onOpen(item)} aria-label="Reproducir" title="Reproducir" tabIndex={cycle === 1 ? 0 : -1}><Play size={16} fill="currentColor" /></button>
                    <button className={`continue-action ${favorites.includes(item.id) ? "is-active" : ""}`} onClick={() => onFav(item.id)} aria-label="Añadir o quitar de Mi lista" title="Mi lista" tabIndex={cycle === 1 ? 0 : -1}>{favorites.includes(item.id) ? <Heart size={16} fill="currentColor" /> : <Plus size={17} />}</button>
                    <button className="continue-action" onClick={() => onOpen(item)} aria-label="Más información" title="Más información" tabIndex={cycle === 1 ? 0 : -1}><Info size={16} /></button>
                  </div>
                  <div className="media-hover-title"><b>{item.title}</b><small>{item.category}</small></div>
                </div>
              </article>
            );
          })}
        </div>
        {hasOverflow && <button className="home-rail-arrow home-rail-arrow-right" onClick={() => moveRail(1)} aria-label="Desplazar a la derecha"><ChevronRight size={22} /></button>}
      </div>
    </section>
  );
}

function CatalogGrid({ items, favorites, onOpen, onFav, onPlay }) {
  if (!items.length)
    return (
      <EmptyState
        text="No hay títulos aquí todavía."
        sub="Prueba otra categoría o añade contenido a tu lista."
      />
    );
  return (
    <div className="catalog-grid">
      {items.map((item) => {
        const firstEpisode = item.seasons?.flatMap((s) => s.episodes || [])[0];
        return (
          <article className="catalog-card media-hover-card" key={item.id}>
            <button className="poster-button" onClick={() => onOpen(item)}>
              <Poster item={item} />
            </button>
            <button
              className={`heart-btn ${favorites.includes(item.id) ? "liked" : ""}`}
              onClick={() => onFav(item.id)}
              aria-label="Añadir a mi lista"
            >
              <Heart size={17} fill={favorites.includes(item.id) ? "currentColor" : "none"} />
            </button>
            <button className="card-caption" onClick={() => onOpen(item)}>
              <b>{item.title}</b>
              <small>
                {item.category} · {item.seasons
                  ? item.seasons.reduce((total, season) => total + (Array.isArray(season.episodes) ? season.episodes.length : Number(season.episodes) || 0), 0) + " episodios"
                  : (item.parts || item.years || []).length + " elementos"}
              </small>
            </button>
            <div className="media-hover-panel">
              <button className="media-hover-image" onClick={() => firstEpisode ? onPlay(item) : onOpen(item)} aria-label={`Reproducir ${item.title}`}>
                {item.cover_url ? <img src={item.cover_url} alt={item.title} loading="lazy" /> : <Poster item={item} />}
                <span className="media-hover-play"><Play size={22} fill="currentColor" /></span>
              </button>
              <div className="media-hover-actions">
                <button className="continue-action continue-action-primary" onClick={() => firstEpisode ? onPlay(item) : onOpen(item)} aria-label="Reproducir" title="Reproducir"><Play size={16} fill="currentColor" /></button>
                <button className={`continue-action ${favorites.includes(item.id) ? "is-active" : ""}`} onClick={() => onFav(item.id)} aria-label="Añadir o quitar de Mi lista" title="Mi lista">{favorites.includes(item.id) ? <Heart size={16} fill="currentColor" /> : <Plus size={17} />}</button>
                <button className="continue-action" onClick={() => onOpen(item)} aria-label="Más información" title="Más información"><Info size={16} /></button>
              </div>
              <div className="media-hover-title"><b>{item.title}</b><small>{item.category}</small></div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
function SectionTitle({ title, subtitle, action, onAction }) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button onClick={onAction}>
          {action} <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
function PageHeading({ title, sub }) {
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      <p>{sub}</p>
    </div>
  );
}
function CategoryTiles({ active, onChange }) {
  const icons = [Film, Music2, Clapperboard, Sparkles, Music2];
  return (
    <div className="category-tiles">
      {categories.slice(1).map((c, i) => {
        const Icon = icons[i];
        return (
          <button
            key={c}
            className={active === c ? "chosen" : ""}
            onClick={() => onChange(active === c ? "Todo" : c)}
          >
            <Icon />
            <b>{c}</b>
          </button>
        );
      })}
    </div>
  );
}
function EmptyState({ text, sub }) {
  return (
    <div className="empty-state">
      <div>♡</div>
      <h3>{text}</h3>
      <p>{sub}</p>
    </div>
  );
}
function Stat({ icon, n, label }) {
  return (
    <div className="stat-card">
      {icon}
      <b>{n}</b>
      <small>{label}</small>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
