/**
 * Official Ashara Wellness brand mark (user-supplied assets in /public).
 * Prefers the crisp transparent SVG, with the transparent PNG as fallback.
 */
export function BrandLogo({
  className = "h-12 w-auto",
  alt = "Ashara Wellness",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <picture>
      <source srcSet="/Ashara.svg" type="image/svg+xml" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/Ashara.png"
        alt={alt}
        width={1344}
        height={756}
        decoding="async"
        className={`${className} object-contain`}
      />
    </picture>
  );
}
