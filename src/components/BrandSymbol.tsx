import './brand-symbol.css';

/** Shared wordmark from the public landing page. */
export function BrandSymbol({ className = '' }: { className?: string }) {
  return (
    <span className={`brand-symbol ${className}`} aria-hidden="true">
      b<span>.</span>
    </span>
  );
}
