"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { useBranchSelection } from "@/components/branch-context";
import { buildBookHref, buildHomeHref } from "@/lib/branches";
import type { Locale } from "@/lib/i18n";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  className?: string;
  children: ReactNode;
};

/** Homepage in-page nav links preserve the active branch in the query string. */
export function BranchAwareNavLink({
  href,
  ...rest
}: LinkProps & { href: string; locale: Locale }) {
  const ctx = useBranchSelection();
  const finalHref = ctx && href.startsWith("/?lang=") ? buildHomeHref(ctx.locale, ctx.branch) + href.slice(href.indexOf("#")) : href;
  return <Link href={finalHref} {...rest} />;
}

/** Booking CTAs follow the active branch; outside the provider they behave as before. */
export function BranchAwareBookLink({
  locale,
  children,
  ...rest
}: LinkProps & { locale: Locale }) {
  const ctx = useBranchSelection();
  const href = ctx ? ctx.bookHref : `/book?lang=${locale}`;
  return <Link href={href} {...rest}>{children}</Link>;
}

/** Direct branch CTA for branch cards, independent of current active branch. */
export function BranchBookLink({
  locale,
  branchCode,
  branchId,
  children,
  ...rest
}: LinkProps & { locale: Locale; branchCode: "FULL_SPA" | "REFLEXOLOGY_ONLY"; branchId?: string }) {
  return <Link href={buildBookHref(locale, branchCode, branchId)} {...rest}>{children}</Link>;
}
