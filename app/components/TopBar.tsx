'use client';

interface Props {
  /** The product name slot — in the references this reads "Cloud Email
   *  Protection"; here it is whichever screen is open. */
  context: string;
  /** Right-hand slot: score, round counter, whatever the screen owns. */
  meta?: string;
}

/**
 * The Fortra topbar. DESIGNSPEC §5.1.
 *
 * This is the one element that appears byte-for-byte identical in all three
 * product references, which makes it the strongest single signal that this
 * booth game belongs to the same family as the thing being demoed. It is the
 * reason a practitioner glances at the screen and reads "Fortra product"
 * before they read a single word.
 *
 * The wordmark is `--brand-cyan` and nothing else in the app uses that colour,
 * so FORTRA never reads as a button — that separation is the references' own
 * discipline (DESIGNSPEC §2).
 */
export default function TopBar({ context, meta }: Props) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="topbar-glyph" aria-hidden="true"></span>
        <span className="topbar-logo">FORTR𝚫</span>
        <span className="topbar-divider" aria-hidden="true" />
        <span className="topbar-context">{context}</span>
      </div>
      {meta && <div className="topbar-right topbar-meta">{meta}</div>}
    </header>
  );
}
