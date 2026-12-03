import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Close } from './icons';

/** Bottom sheet with a dimmed background. Tapping the background closes it. */
export function Sheet({ onClose, children, tall, label }: {
  onClose: () => void; children: ReactNode; tall?: boolean; label: string;
}) {
  // Stop the page behind from scrolling while the sheet is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <section className={'sheet' + (tall ? ' tall' : '')} role="dialog" aria-label={label}>
        <div className="grabber" />
        {children}
      </section>
    </>,
    document.body,
  );
}

/** Title + optional subtitle + round close button, as used on most sheets. */
export function SheetHead({ title, sub, subClass, onClose, lead }: {
  title: ReactNode; sub?: ReactNode; subClass?: string; onClose: () => void; lead?: ReactNode;
}) {
  return (
    <div className="sheet-head">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        {lead}
        <div>
          <div className="sheet-title">{title}</div>
          {sub && <div className={'sheet-sub ' + (subClass ?? '')}>{sub}</div>}
        </div>
      </div>
      <button className="round-btn soft" aria-label="Close" onClick={onClose}><Close size={18} /></button>
    </div>
  );
}
