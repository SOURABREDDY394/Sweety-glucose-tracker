import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit3, Plus, Search, Trash2, Upload } from 'lucide-react';
import { CsvImportModal } from '../components/CsvImportModal';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { SLOT_INFO, SLOT_LIST, formatGlucose, formatShortDate, getGlucoseStatus, type Slot } from '../lib/units';
import type { Reading } from '../lib/types';
import { Pagination } from '../components/Pagination';

interface ReadingsLogPageProps {
  refreshKey: number;
  onNewReading: () => void;
  onEditReading: (reading: Reading) => void;
}

export function ReadingsLogPage({
  refreshKey,
  onNewReading,
  onEditReading,
}: ReadingsLogPageProps) {
  const { user } = useAuth();
  const { unit, toast } = usePrefs();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState<Reading[]>([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(12);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [slot, setSlot] = useState<'all' | Slot>(() => {
    const q = searchParams.get('slot');
    return q && ['fasting', 'breakfast', 'lunch', 'dinner'].includes(q) ? (q as Slot) : 'all';
  });
  const [status, setStatus] = useState<'all' | 'low' | 'in_range' | 'high'>(() => {
    const q = searchParams.get('status');
    return q && ['low', 'in_range', 'high'].includes(q) ? (q as 'low' | 'in_range' | 'high') : 'all';
  });
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') ?? '');
  const [sortBy, setSortBy] = useState<'date' | 'value' | 'slot'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);

  // Sync URL query params (e.g. clicking a Meal Impact row in Reports)
  useEffect(() => {
    const qSearch = searchParams.get('search') ?? '';
    const qSlot = searchParams.get('slot');
    const qStatus = searchParams.get('status');
    setSearch(qSearch);
    setDebouncedSearch(qSearch);
    if (qSlot && ['fasting', 'breakfast', 'lunch', 'dinner'].includes(qSlot)) {
      setSlot(qSlot as Slot);
    }
    if (qStatus && ['low', 'in_range', 'high'].includes(qStatus)) {
      setStatus(qStatus as 'low' | 'in_range' | 'high');
    }
    setPage(1);
  }, [searchParams]);

  // Debounce free-text search so fast typing doesn't spam Postgres
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(id);
  }, [search]);

  const fetchReadings = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        slot,
        status,
        sortBy,
        sortOrder,
      });
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());

      const res = await apiRequest<{
        items: Reading[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/readings?${params.toString()}`);

      setItems(res.items);
      setPagination(res.pagination);
    } catch {
      toast('Could not load readings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, limit, slot, status, sortBy, sortOrder, from, to, debouncedSearch, toast]);

  useEffect(() => {
    void fetchReadings();
  }, [fetchReadings, refreshKey]);

  const handleDelete = async (reading: Reading) => {
    if (!window.confirm(`Delete ${SLOT_INFO[reading.slot].label} reading (${reading.valueMgdl} mg/dL) on ${reading.readingDate}?`)) return;
    try {
      await apiRequest(`/readings/${reading.id}`, { method: 'DELETE' });
      toast('Reading deleted & cache invalidated.', 'ok');
      void fetchReadings();
    } catch {
      toast('Failed to delete reading.', 'error');
    }
  };

  const resetFilters = () => {
    setSlot('all');
    setStatus('all');
    setFrom('');
    setTo('');
    setSearch('');
    setSortBy('date');
    setSortOrder('desc');
    setPage(1);
  };

  const targetLow = user?.targetLow ?? 70;
  const targetHigh = user?.targetHigh ?? 180;

  return (
    <section style={{ paddingTop: 30, paddingBottom: 56 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <div>
            <span className="kicker">Paginated Logbook</span>
            <h1 className="t-h2" style={{ marginTop: 10 }}>
              Every reading, <span className="muted">indexed.</span>
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => setImportOpen(true)} className="nm-btn sm">
              <Upload size={14} /> Import CSV
            </button>
            <button type="button" onClick={onNewReading} className="nm-btn primary sm">
              <Plus size={15} /> Log reading
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="nm-card sm" style={{ marginTop: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div className="seg" style={{ overflowX: 'auto', maxWidth: '100%' }}>
              {(['all', ...SLOT_LIST] as const).map((s) => (
                <button key={s} type="button" className={slot === s ? 'active' : ''} onClick={() => { setSlot(s); setPage(1); }}>
                  {s === 'all' ? 'All' : SLOT_INFO[s].short}
                </button>
              ))}
            </div>

            <div className="nm-search-pill" style={{ minWidth: 250 }}>
              <Search size={14} color="var(--ink3)" />
              <input type="text" placeholder="Search meal tag or notes..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {([['all', 'All ranges'], ['in_range', 'In range'], ['low', 'Low'], ['high', 'Elevated']] as const).map(([key, label]) => (
                <button key={key} type="button" onClick={() => { setStatus(key); setPage(1); }} className={`nm-btn xs ${status === key ? 'primary' : ''}`}>
                  {label}
                </button>
              ))}
              {loading && (
                <span className="chip neutral" style={{ textTransform: 'none', letterSpacing: 0 }}>Updating...</span>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <input type="date" aria-label="From date" className="input mono" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} style={{ width: 144, padding: '6px 10px', fontSize: '0.78rem', borderRadius: 999 }} />
              <span style={{ color: 'var(--ink3)' }}>→</span>
              <input type="date" aria-label="To date" className="input mono" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} style={{ width: 144, padding: '6px 10px', fontSize: '0.78rem', borderRadius: 999 }} />
              <select aria-label="Sort by" className="select" value={`${sortBy}:${sortOrder}`} onChange={(e) => { const [sb, so] = e.target.value.split(':') as ['date' | 'value' | 'slot', 'asc' | 'desc']; setSortBy(sb); setSortOrder(so); setPage(1); }} style={{ width: 152, padding: '6px 12px', fontSize: '0.8rem', borderRadius: 999 }}>
                <option value="date:desc">Newest first</option>
                <option value="date:asc">Oldest first</option>
                <option value="value:desc">Highest first</option>
                <option value="value:asc">Lowest first</option>
                <option value="slot:asc">Slot order</option>
              </select>
              {(slot !== 'all' || status !== 'all' || from || to || search) && (
                <button type="button" onClick={resetFilters} className="nm-btn xs">Reset</button>
              )}
            </div>
          </div>
        </div>

        {/* Sculpted Table Card */}
        <div className="nm-card" style={{ marginTop: 22, opacity: loading ? 0.6 : 1, transition: 'opacity 140ms ease' }}>
          <div className="kicker plain hide-mobile logbook-grid" style={{ padding: '0 6px 12px', color: 'var(--ink3)', borderBottom: '1px solid var(--line2)' }}>
            <span>Date</span>
            <span>Slot</span>
            <span>Glucose</span>
            <span>Status</span>
            <span>Meal / Notes</span>
            <span style={{ textAlign: 'right' }}>Actions</span>
          </div>

          <div className="rows" style={{ borderTop: 0 }}>
            {items.map((r) => {
              const st = getGlucoseStatus(r.valueMgdl, targetLow, targetHigh);
              return (
                <div key={r.id} className="row logbook-grid" style={{ padding: '14px 6px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{formatShortDate(r.readingDate)}</div>
                    <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink3)' }}>{r.readingDate}</div>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                    <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink3)', marginRight: 6 }}>{SLOT_INFO[r.slot].num}</span>
                    {SLOT_INFO[r.slot].label}
                  </div>
                  <div className="tabular">
                    <span className="t-num" style={{ fontSize: '1.35rem', fontWeight: 800 }}>{formatGlucose(r.valueMgdl, unit)}</span>{' '}
                    <span style={{ fontSize: '0.7rem', color: 'var(--ink2)' }}>{unit}</span>
                  </div>
                  <div>
                    <span className={`chip ${st.key}`}>{st.label}</span>
                  </div>
                  <div style={{ minWidth: 140, fontSize: '0.84rem', color: 'var(--ink2)' }}>
                    {r.mealTag && <span className="chip neutral" style={{ marginRight: 6, textTransform: 'none', letterSpacing: 0 }}>{r.mealTag}</span>}
                    {r.notes || (r.mealTag ? '' : '—')}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" onClick={() => onEditReading(r)} className="nm-icon-btn sm" title="Edit"><Edit3 size={13} /></button>
                    <button type="button" onClick={() => handleDelete(r)} className="nm-icon-btn sm" title="Delete" style={{ color: 'var(--high)' }}><Trash2 size={13} /></button>
                  </div>
                </div>
              );
            })}
          </div>

          {!loading && items.length === 0 && (
            <div style={{ padding: '40px 12px', textAlign: 'center' }}>
              <p style={{ color: 'var(--ink2)', margin: 0 }}>No readings match your current filters.</p>
              <button type="button" className="nm-btn primary sm" style={{ marginTop: 14 }} onClick={onNewReading}><Plus size={14} /> Log reading</button>
            </div>
          )}

          <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit} onChange={setPage} />
        </div>
      </div>

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => { setPage(1); void fetchReadings(); }}
      />
    </section>
  );
}
