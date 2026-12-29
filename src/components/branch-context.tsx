"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Locale } from "@/lib/i18n";
import { buildBookHref, resolveBranchCode, type BranchCode } from "@/lib/branches";

export type BranchSelectionValue = {
  branch: BranchCode;
  setBranch: (next: BranchCode) => void;
  locale: Locale;
  setLocale: (next: Locale) => void;
  bookHref: string;
  branchIds: Partial<Record<BranchCode, string>>;
};

const BranchSelectionContext = createContext<BranchSelectionValue | null>(null);

/** Returns null outside the homepage provider so other routes keep their original chrome. */
export function useBranchSelection(): BranchSelectionValue | null {
  return useContext(BranchSelectionContext);
}

export function BranchSelectionProvider({
  initialBranch,
  initialLocale,
  branchIds,
  children,
}: {
  initialBranch: BranchCode;
  initialLocale: Locale;
  branchIds?: Partial<Record<BranchCode, string>>;
  children: ReactNode;
}) {
  const [branch, setBranchState] = useState<BranchCode>(initialBranch);
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  // Reflect query-param locale on <html lang> for assistive tech (layout cannot read searchParams).
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const onPopState = () => {
      const url = new URL(window.location.href);
      setBranchState(resolveBranchCode(url.searchParams.get("branch")));
      setLocaleState(url.searchParams.get("lang") === "am" ? "am" : "en");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const syncUrl = useCallback((nextBranch: BranchCode, nextLocale: Locale) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("branch", nextBranch);
    url.searchParams.set("lang", nextLocale);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    document.documentElement.lang = nextLocale;
  }, []);

  const setBranch = useCallback(
    (next: BranchCode) => {
      setBranchState(next);
      syncUrl(next, locale);
    },
    [locale, syncUrl],
  );

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      syncUrl(branch, next);
    },
    [branch, syncUrl],
  );

  const value = useMemo<BranchSelectionValue>(
    () => ({
      branch,
      setBranch,
      locale,
      setLocale,
      bookHref: buildBookHref(locale, branch, branchIds?.[branch]),
      branchIds: branchIds ?? {},
    }),
    [branch, setBranch, locale, setLocale, branchIds],
  );

  return <BranchSelectionContext.Provider value={value}>{children}</BranchSelectionContext.Provider>;
}
