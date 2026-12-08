interface Props {
  className?: string;
}

/**
 * Price slot for a courtesy appointment. Used wherever an amount would go, so
 * a free appointment never renders as "$0".
 */
export default function FreeTag({ className = "" }: Props) {
  return <span className={`ui-chip ui-chip-plain ui-st-free ${className}`}>gratis</span>;
}
