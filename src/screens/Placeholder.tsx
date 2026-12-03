import type { ReactNode } from 'react';

/** Temporary layout used until the real screen designs arrive. */
export default function Placeholder({ title, items, children }: { title: string; items: string[]; children?: ReactNode }) {
  return (
    <section>
      <h1>{title}</h1>
      {children}
      <div className="card">
        <p className="muted">Placeholder — this screen will show:</p>
        <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>
      </div>
    </section>
  );
}
