"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBranchSelection } from "@/components/branch-context";
import {
  BRANCH_META,
  beatsForBranch,
  localized,
  zonesForBranch,
  buildBookHref,
  type BranchCode,
} from "@/lib/branches";

import { t, type Locale } from "@/lib/i18n";
import { HeroPoster, WebGLErrorBoundary, useWebGLGuard } from "./WebGLGuard";
import type { HeroZone } from "./hero3d-types";

const HeroCanvasStage = dynamic(() => import("./HeroCanvasStage"), {
  ssr: false,
  loading: () => null,
});

export default function BranchHero3D({
  initialBranch = "FULL_SPA",
  initialLocale = "en",
}: {
  initialBranch?: BranchCode;
  initialLocale?: Locale;
}) {
  const ctx = useBranchSelection();
  const [localBranch, setLocalBranch] = useState<BranchCode>(initialBranch);
  const [localLocale, setLocalLocale] = useState<Locale>(initialLocale);
  const branch = ctx ? ctx.branch : localBranch;
  const locale = ctx ? ctx.locale : localLocale;
  const [modelLoading, setModelLoading] = useState(false);
  const setBranch = useCallback(
    (next: BranchCode) => {
      if (ctx) ctx.setBranch(next);
      else setLocalBranch(next);
    },
    [ctx],
  );
  const setLocale = useCallback(
    (next: Locale) => {
      if (ctx) ctx.setLocale(next);
      else setLocalLocale(next);
    },
    [ctx],
  );
  const bookHref = ctx?.bookHref ?? buildBookHref(locale, branch);

  const meta = BRANCH_META[branch];
  const beats = useMemo(() => beatsForBranch(branch), [branch]);
  const zones = useMemo(() => zonesForBranch(branch), [branch]);

  const guard = useWebGLGuard();
  const [contextLost, setContextLost] = useState(false);
  const [optInOnly, setOptInOnly] = useState(false);
  const [inView, setInView] = useState(true);
  const [beatState, setBeatState] = useState<{ branch: BranchCode; index: number }>({ branch, index: 0 });
  const [zoneState, setZoneState] = useState<{ branch: BranchCode; id: string | null }>({ branch, id: null });
  const [hoverState, setHoverState] = useState<{ branch: BranchCode; id: string | null }>({ branch, id: null });

  const beatIndex = beatState.branch === branch ? beatState.index : 0;
  const activeZoneId = zoneState.branch === branch ? zoneState.id : null;
  const hoveredZoneId = hoverState.branch === branch ? hoverState.id : null;

  const setBeatIndex = useCallback((index: number) => setBeatState({ branch, index }), [branch]);
  const setActiveZoneId = useCallback(
    (value: string | null | ((prev: string | null) => string | null)) => {
      setZoneState({ branch, id: typeof value === "function" ? value(activeZoneId) : value });
    },
    [branch, activeZoneId],
  );
  const setHoveredZoneId = useCallback((id: string | null) => setHoverState({ branch, id }), [branch]);
  const progressRef = useRef(0);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const use3D = guard.mode === "3d" && !contextLost && !optInOnly;

  // Context-loss capture listener (fires even from child canvas elements).
  useEffect(() => {
    const onContextLost = (e: Event) => {
      if ((e.target as HTMLElement | null)?.tagName === "CANVAS") {
        setContextLost(true);
      }
    };
    window.addEventListener("webglcontextlost", onContextLost, true);
    return () => window.removeEventListener("webglcontextlost", onContextLost, true);
  }, []);

  // Sticky top offset = live header height so hero never slides under navbar.
  useEffect(() => {
    const updateTop = () => {
      const header = document.querySelector("header");
      const h = header ? Math.round(header.getBoundingClientRect().height) : 88;
      sectionRef.current?.style.setProperty("--hero-sticky-top", `${h}px`);
    };
    updateTop();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateTop) : null;
    const header = document.querySelector("header");
    if (ro && header) ro.observe(header);
    window.addEventListener("resize", updateTop);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateTop);
    };
  }, [use3D]);

  // Passive scroll + rAF scrubbed progress; throttled beat state updates.
  useEffect(() => {
    if (!use3D) return;
    let raf = 0;
    let lastBeat = -1;

    const measure = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const header = document.querySelector("header");
      const topOffset = header ? header.getBoundingClientRect().height : 88;
      const total = Math.max(rect.height - (window.innerHeight - topOffset), 1);
      const scrolled = -rect.top + topOffset;
      const p = Math.min(1, Math.max(0, scrolled / total));
      progressRef.current = p;

      const localBeats = beatsForBranch(branch);
      let idx = 0;
      for (let i = 0; i < localBeats.length; i++) {
        if (p >= localBeats[i].at - 0.16) idx = i;
      }
      if (idx !== lastBeat) {
        lastBeat = idx;
        setBeatIndex(idx);
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [use3D, branch, setBeatIndex]);

  // Pause rendering when offscreen or tab hidden.
  useEffect(() => {
    if (!use3D || !stageRef.current) return;
    const el = stageRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting && document.visibilityState === "visible");
        }
      },
      { rootMargin: "120px 0px", threshold: 0 },
    );
    io.observe(el);
    const onVisibility = () => setInView(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [use3D]);

  const scrollToBeat = useCallback(
    (index: number) => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const header = document.querySelector("header");
      const topOffset = header ? header.getBoundingClientRect().height : 88;
      const total = Math.max(el.offsetHeight - (window.innerHeight - topOffset), 1);
      const target = window.scrollY + rect.top + total * beats[index].at - topOffset;
      window.scrollTo({ top: target, behavior: "smooth" });
      setBeatIndex(index);
    },
    [beats, setBeatIndex],
  );

  const inspectedZone: HeroZone | undefined =
    zones.find((z) => z.id === (activeZoneId ?? hoveredZoneId)) ??
    (branch === "REFLEXOLOGY_ONLY" ? zones[Math.min(beatIndex, zones.length - 1)] : undefined);

  const posterReason = contextLost ? "context-lost" : optInOnly ? "runtime-disabled" : guard.reason;

  const posterFallback = (
    <HeroPoster
      branch={branch}
      locale={locale}
      title={localized(meta.title, locale)}
      tagline={localized(meta.tagline, locale)}
      description={localized(meta.description, locale)}
      bookHref={bookHref}
      reason={posterReason}
      onEnable3D={
        guard.forceable || contextLost || optInOnly
          ? () => {
              setContextLost(false);
              setOptInOnly(false);
              if (guard.forceable) guard.enable3D();
            }
          : undefined
      }
    />
  );

  return (
    <section
      ref={sectionRef}
      aria-label={localized(meta.name, locale)}
      className={`hero3d-section relative bg-[var(--hero-bg,#0b261c)] text-white ${use3D ? "h-[340vh]" : "h-auto"}`}
    >
      <div
        ref={stageRef}
        className={`${use3D ? "sticky top-[var(--hero-sticky-top,88px)] h-[calc(100svh-var(--hero-sticky-top,88px))] min-h-[540px]" : "relative min-h-[600px] h-auto"} overflow-hidden bg-[var(--hero-bg,#0b261c)]`}
      >
        {/* Subtle radial brand atmosphere shared by 3D and poster so switches never shift layout */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_36%,rgba(212,175,55,0.16),transparent_56%)]" />
        {/* Feathered left-side vignette lets the 3D scene breathe behind the headline */}
        <div className="hero3d-vignette pointer-events-none absolute inset-0" />

        {/* 3D Canvas layer (or editorial poster) */}
        <div className="absolute inset-0 transition-opacity duration-700" data-hero-mode={use3D ? "3d" : "poster"}>
          {use3D ? (
            <WebGLErrorBoundary
              fallback={posterFallback}
              onError={() => setContextLost(true)}
            >
              <HeroCanvasStage
                branch={branch}
                inView={inView}
                activeZoneId={activeZoneId ?? hoveredZoneId}
                onZoneSelect={(id) => setActiveZoneId(id)}
                onZoneHover={(id) => setHoveredZoneId(id)}
                locale={locale}
                progressRef={progressRef}
                beatIndex={beatIndex}
                onLoadingChange={setModelLoading}
              />
            </WebGLErrorBoundary>
          ) : (
            posterFallback
          )}
        </div>

        {/* Narrative overlay — pointer-events-none shell, interactive cards opt back in */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between gap-3 overflow-y-auto px-4 pt-3 pb-5 sm:px-8 sm:pt-5 sm:pb-8 lg:px-10 lg:pt-6 lg:pb-10">
          <div className="mx-auto w-full max-w-7xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label={t("selectBranch", locale)}
                  className="pointer-events-auto inline-flex items-center border border-white/10 bg-white/[0.03] p-0.5 backdrop-blur-md"
                >
                  {(["FULL_SPA", "REFLEXOLOGY_ONLY"] as const).map((code) => {
                    const active = branch === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        data-hero-branch={code}
                        aria-pressed={active}
                        onClick={() => setBranch(code)}
                        className={`px-3 py-1.5 text-[0.64rem] font-bold uppercase tracking-[0.14em] transition-colors duration-300 sm:px-4 ${
                          active ? "bg-[#f2efe8] text-[#095d40]" : "text-white/70 hover:text-white"
                        }`}
                      >
                        {localized(BRANCH_META[code].short, locale)}
                      </button>
                    );
                  })}
                </div>

                {/* EN / አማ hero switch — synced with navbar & URL */}
                <div
                  role="group"
                  aria-label="Language"
                  className="pointer-events-auto inline-flex items-center border border-white/10 bg-white/[0.03] backdrop-blur-md"
                >
                  {(["en", "am"] as const).map((code, idx) => {
                    const active = locale === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        data-hero-locale={code}
                        aria-pressed={active}
                        onClick={() => setLocale(code)}
                        className={`${idx === 1 ? "border-l border-white/10" : ""} ethiopic px-2.5 py-1.5 text-[0.64rem] font-bold tracking-[0.12em] transition-colors ${
                          active ? "text-[#f5dfb3]" : "text-white/55 hover:text-white"
                        }`}
                      >
                        {code === "en" ? "EN" : "አማ"}
                      </button>
                    );
                  })}
                </div>

                {use3D && modelLoading && (
                  <span
                    data-model-loading="true"
                    className="ethiopic pointer-events-none inline-flex items-center gap-1.5 border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[0.6rem] uppercase tracking-[0.14em] text-[#e7dbc4]"
                  >
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#d4af37]" />
                    {locale === "am" ? "3D በመጫን ላይ" : "Loading 3D"}
                  </span>
                )}
              </div>

              {use3D && (
                <button
                  type="button"
                  onClick={() => setOptInOnly(true)}
                  className="pointer-events-auto px-2 py-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-white/50 transition-colors hover:text-[#f5dfb3]"
                >
                  {locale === "am" ? "ስቲል ትወና →" : "Static view →"}
                </button>
              )}
            </div>
          </div>

          <div className="mx-auto w-full max-w-7xl">
            <div className="grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="pointer-events-auto max-w-xl [text-shadow:0_2px_20px_rgba(4,24,17,0.55)]">
                <p key={`${branch}-eyebrow`} className="hero3d-copy-enter text-[0.66rem] font-bold uppercase tracking-[0.24em] text-[#d4af37]">
                  Cape Verde St · {localized(meta.eyebrow, locale)}
                </p>
                <h1
                  key={`${branch}-title`}
                  className={`hero3d-copy-enter mt-3 text-2xl leading-[1.1] font-semibold text-white sm:text-5xl lg:text-6xl ${locale === "am" ? "ethiopic" : "font-display"}`}
                >
                  {localized(meta.title, locale)}
                </h1>
                <p key={`${branch}-tag`} className="hero3d-copy-enter font-display ethiopic mt-2 text-lg italic text-[#f0e1c4] sm:text-2xl">
                  {localized(meta.tagline, locale)}
                </p>
                <p key={`${branch}-beat`} className="hero3d-copy-enter ethiopic mt-3 hidden max-w-md text-xs leading-6 text-[#d8ebe0] sm:block sm:text-sm">
                  {use3D
                    ? localized(beats[beatIndex]?.note ?? meta.description, locale)
                    : localized(meta.description, locale)}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Link
                    href={bookHref}
                    data-hero-book-cta
                    className="btn-primary !px-4 !py-2.5 !text-sm"
                  >
                    {t("scheduleAppointment", locale)} · {localized(meta.short, locale)}
                  </Link>
                  <a
                    href={`/?lang=${locale}&branch=${branch}#services`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById("services")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="border border-white/35 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-white/90 hover:bg-white/10"
                  >
                    {t("services", locale)} ({branch === "FULL_SPA" ? (locale === "am" ? "ሙሉ ሜኑ" : "Full menu") : (locale === "am" ? "ሪፍሌክሶሎጂ" : "Reflexology")})
                  </a>
                  {!use3D && (guard.forceable || contextLost || optInOnly) && (
                    <button
                      type="button"
                      data-enable-3d
                      onClick={() => {
                        setContextLost(false);
                        setOptInOnly(false);
                        if (guard.forceable) guard.enable3D();
                      }}
                      className="px-2 text-xs font-semibold text-[#e7dbc4] underline underline-offset-4 hover:text-white"
                    >
                      {locale === "am" ? "ተገቢውን 3D ያንቁ" : "Enable interactive 3D"}
                    </button>
                  )}
                </div>
              </div>

              {/* Zone inspection + scroll beats — lightweight hairline glass */}
              <div className="pointer-events-auto space-y-2.5">
                <div className="rounded-sm border border-white/15 bg-[#071712]/75 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2 text-[0.58rem] font-bold uppercase tracking-[0.16em] text-[#d4af37]">
                    <span>{branch === "FULL_SPA" ? (locale === "am" ? "የሕክምና ክልሎች" : "Massage focus zones") : (locale === "am" ? "የሪፍሌክስ ክልሎች" : "Reflexology zones")}</span>
                    <span className="text-white/45">{use3D ? (locale === "am" ? "ጠቅ ይምረጡ" : "Hover or tap") : (locale === "am" ? "ክሊክ ያድርጉ" : "Tap to inspect")}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5" role="list">
                    {zones.map((zone) => {
                      const selected = (activeZoneId ?? hoveredZoneId) === zone.id;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          data-zone-chip={zone.id}
                          aria-pressed={selected}
                          onMouseEnter={() => setHoveredZoneId(zone.id)}
                          onMouseLeave={() => setHoveredZoneId(null)}
                          onFocus={() => setHoveredZoneId(zone.id)}
                          onBlur={() => setHoveredZoneId(null)}
                          onClick={() => setActiveZoneId((prev) => (prev === zone.id ? null : zone.id))}
                          className={`ethiopic border px-2 py-1 text-[0.68rem] transition-colors duration-200 ${
                            selected
                              ? "border-[#d4af37]/70 bg-[#d4af37]/15 font-semibold text-[#f5dfb3]"
                              : "border-white/10 bg-white/[0.03] text-white/75 hover:border-[#d4af37]/50 hover:text-white"
                          }`}
                        >
                          {localized(zone.label, locale)}
                        </button>
                      );
                    })}
                  </div>

                  {inspectedZone && (
                    <div
                      className="mt-2.5 border-t border-white/10 pt-2.5"
                      data-zone-note={inspectedZone.id}
                      aria-live="polite"
                    >
                      <p className="ethiopic text-[0.7rem] font-bold text-[#f5dfb3]">
                        {localized(inspectedZone.label, locale)}
                      </p>
                      <p className="ethiopic mt-1 text-[0.68rem] leading-4 text-white/75">
                        {localized(inspectedZone.benefit, locale)}
                      </p>
                    </div>
                  )}
                </div>

                {use3D && (
                  <div className="rounded-sm border border-white/15 bg-[#071712]/75 p-3 backdrop-blur-md" data-hero-beats>
                    <p className="ethiopic mb-2 text-[0.58rem] font-bold uppercase tracking-[0.16em] text-white/50">
                      {locale === "am" ? "ለማንቀጥ ይንሸራተቱ" : "Scroll to explore"}
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {beats.map((beat, i) => (
                        <button
                          key={beat.id}
                          type="button"
                          data-beat={beat.id}
                          aria-label={localized(beat.label, locale)}
                          aria-current={beatIndex === i ? "step" : undefined}
                          onClick={() => scrollToBeat(i)}
                          className="group text-left"
                        >
                          <span
                            className={`block h-px w-full transition-colors duration-300 ${beatIndex === i ? "bg-[#d4af37]" : "bg-white/20 group-hover:bg-white/45"}`}
                          />
                          <span className={`ethiopic mt-1.5 block text-[0.58rem] leading-3.5 ${beatIndex === i ? "text-[#f5dfb3]" : "text-white/55"}`}>
                            {localized(beat.label, locale)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CC BY 4.0 attribution for the adapted MolForge human body / foot GLB */}
        {use3D && (
          <p className="pointer-events-auto absolute right-4 bottom-2 z-10 text-[0.55rem] tracking-[0.06em] text-white/35 sm:right-8 sm:bottom-3 lg:right-10">
            <a
              href="https://molforge.github.io/human-body/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white/75"
            >
              3D anatomy: MolForge · CC BY 4.0
            </a>
          </p>
        )}
      </div>
    </section>
  );
}
