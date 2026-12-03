// Icons taken from the Pocki design (24×24 line icons).
type P = { size?: number; stroke?: number; className?: string; style?: React.CSSProperties };

const make = (d: string, defStroke = 1.8) =>
  ({ size = 20, stroke = defStroke, className, style }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}>
      <path d={d} />
    </svg>
  );

export const ChevronLeft = make('M15 18l-6-6 6-6', 2);
export const ChevronRight = make('M9 18l6-6-6-6', 2);
export const ChevronDown = make('M6 9l6 6 6-6', 2);
export const Plus = make('M12 5v14M5 12h14', 2.2);
export const Close = make('M6 6l12 12M18 6 6 18', 2.2);
export const Check = make('M5 12.5l4.5 4.5L19 7.5', 3);
export const Cross = make('M7 7l10 10M17 7 7 17', 3);
export const Home = make('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z');
export const List = make('M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01');
export const CalendarCheck = make('M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4M9 15.5l2 2 4-4');
export const Calendar = make('M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4');
export const Pie = make('M12 3a9 9 0 1 0 9 9h-9zM15 2.6A9 9 0 0 1 21.4 9H15z');
export const Sliders = make('M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4');
export const Pencil = make('M4 20h4L19 9l-4-4L4 16zM14 6l4 4');
export const Backspace = make('M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM12 9l6 6M18 9l-6 6');
export const Trash = make('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', 1.9);
export const Download = make('M12 4v11M7 10l5 5 5-5M5 20h14', 2);
export const Lock = make('M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z', 2);
export const Warning = make('M12 3 2 20h20zM12 10v4M12 17h.01', 2);
export const Wallet = make('M4 7a2 2 0 0 1 2-2h11a1 1 0 0 1 1 1v2M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2zM16 14h.01', 1.7);

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="15" cy="7.6" r="4" fill="var(--accent-soft)" />
      <path d="M4 8.5h16v5a8 8 0 0 1-16 0z" fill="var(--accent)" />
    </svg>
  );
}
