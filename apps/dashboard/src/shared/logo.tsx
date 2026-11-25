export interface LogoProps {
  /** The logo as SVG source. */
  artwork: string;
  /** Accessible name. Omit where the product's name is right beside the logo. */
  title?: string;
  className?: string;
}

/** The product's logo. It fills its height, which the page sets. */
export function Logo({ artwork, title, className = '' }: LogoProps) {
  return (
    <span
      className={'logo ' + className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: artwork }}
    />
  );
}
