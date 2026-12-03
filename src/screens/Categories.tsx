import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, type Category } from '../db';
import { deleteCategory, restoreCategory, saveCategory } from '../data/actions';
import { PALETTE, colorVar, type ColorName } from '../lib/palette';
import { useApp } from '../ui/app-context';
import { CategoryTile, NavBar } from '../ui/common';
import { ChevronDown, ChevronRight, Plus } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';

export default function Categories() {
  const { back, toast } = useApp();
  const data = useLiveQuery(async () => {
    const [cats, txs] = await Promise.all([db.categories.orderBy('order').toArray(), db.transactions.toArray()]);
    const counts = new Map<string, number>();
    for (const t of txs) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1);
    return { cats, counts };
  }, []);
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [showArchived, setShowArchived] = useState(true);

  if (!data) return <div className="screen no-tabs" />;
  const active = data.cats.filter((c) => !c.archived);
  const archived = data.cats.filter((c) => c.archived);

  return (
    <div className="screen no-tabs" style={{ gap: 16 }}>
      <NavBar backLabel="Settings" onBack={back} />
      <h1 className="large-title" style={{ margin: '0 4px' }}>Categories</h1>

      <div className="list" style={{ borderRadius: 20 }}>
        {active.map((c) => (
          <button key={c.id} className="row" onClick={() => setEditing(c)}>
            <CategoryTile small color={c.color} />
            <span className="grow">{c.name}</span>
            <span className="faint" style={{ fontSize: 14 }}>{data.counts.get(c.id) ?? 0}</span>
            <ChevronRight size={16} className="chev" />
          </button>
        ))}
        <button className="row action" onClick={() => setEditing('new')}>
          <span className="icon-tile sm" style={{ background: 'var(--accent-soft)' }}><Plus size={16} stroke={2.4} /></span>
          Add category
        </button>
      </div>

      {archived.length > 0 && (
        <div className="list" style={{ borderRadius: 20 }}>
          <button className="row muted" style={{ minHeight: 52 }} aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
            <span className="grow">Archived ({archived.length})</span>
            <ChevronDown size={16} className="chev" style={{ transform: showArchived ? 'rotate(180deg)' : undefined }} />
          </button>
          {showArchived && archived.map((c) => {
            const n = data.counts.get(c.id) ?? 0;
            return (
              <div key={c.id} className="row" style={{ minHeight: 56, paddingRight: 10 }}>
                <CategoryTile small faded color={c.color} />
                <span className="grow"><span className="muted">{c.name}</span><span className="sub">{n} past transaction{n === 1 ? '' : 's'} kept</span></span>
                <button className="pill-btn" onClick={async () => { await restoreCategory(c.id); toast(`${c.name} restored`); }}>Restore</button>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <CategorySheet category={editing === 'new' ? undefined : editing}
          usedCount={editing === 'new' ? 0 : data.counts.get(editing.id) ?? 0}
          onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

const LABELS: Record<ColorName, string> = {
  lavender: 'Lavender', sky: 'Sky', coral: 'Coral', rose: 'Rose', teal: 'Teal',
  green: 'Green', amber: 'Amber', plum: 'Plum', indigo: 'Indigo', slate: 'Slate',
};

function CategorySheet({ category, usedCount, onClose }: { category?: Category; usedCount: number; onClose: () => void }) {
  const { toast, confirm } = useApp();
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<ColorName>(category?.color ?? 'lavender');
  const valid = name.trim().length > 0;

  const save = async () => {
    if (!valid) return;
    await saveCategory({ id: category?.id, name: name.trim(), color });
    onClose();
    toast(category ? 'Category saved' : `${name.trim()} added`);
  };

  const remove = async () => {
    if (!category) return;
    const ok = await confirm(usedCount > 0
      ? {
          title: `Delete “${category.name}”?`,
          message: <>{category.name} has {usedCount} transaction{usedCount === 1 ? '' : 's'}, so it will be <b style={{ color: 'var(--text)' }}>archived</b> instead: hidden from pickers, kept in your history. You can restore it anytime.</>,
          confirm: 'Archive category', destructive: true,
        }
      : { title: `Delete “${category.name}”?`, message: 'It has no transactions, so it will be removed completely.', confirm: 'Delete category', destructive: true });
    if (!ok) return;
    const result = await deleteCategory(category.id);
    onClose();
    toast(result === 'archived' ? `${category.name} archived` : `${category.name} deleted`);
  };

  return (
    <Sheet onClose={onClose} label={category ? 'Edit category' : 'New category'}>
      <SheetHead title={category ? 'Edit category' : 'New category'} onClose={onClose} />
      <label className="field">
        <span className="field-label">Name</span>
        <span className="input-box">
          <span className="dot" style={{ width: 14, height: 14, background: colorVar(color) }} />
          <input type="text" value={name} placeholder="e.g. Gifts" maxLength={30} autoFocus={!category} onChange={(e) => setName(e.target.value)} />
        </span>
      </label>
      <div className="field" style={{ gap: 8 }}>
        <span className="field-label">Colour</span>
        <div className="color-grid" role="radiogroup" aria-label="Colour">
          {PALETTE.map((p) => (
            <button key={p} role="radio" aria-checked={p === color} aria-label={LABELS[p]} onClick={() => setColor(p)}>
              <span className="sw" style={{ background: colorVar(p) }} />
            </button>
          ))}
        </div>
      </div>
      <button className="btn" disabled={!valid} onClick={save}>Save</button>
      {category && <button className="btn text" onClick={remove}>Delete category</button>}
    </Sheet>
  );
}
