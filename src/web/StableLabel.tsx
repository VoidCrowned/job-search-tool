import type { ReactNode } from 'react';

/**
 * A button label that switches between texts. Only the current one is rendered, so the button is exactly as
 * wide as what it says (an earlier version reserved room for the widest label, which left gaps).
 */
export function StableLabel({ labels, show }: { labels: ReactNode[]; show: number }) {
  return (
    <span className="stable-label">
      <span>{labels[show]}</span>
    </span>
  );
}
