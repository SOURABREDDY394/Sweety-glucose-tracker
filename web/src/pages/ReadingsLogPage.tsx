import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import {
  SLOT_INFO,
  SLOT_LIST,
  formatGlucose,
  formatShortDate,
  getGlucoseStatus,
  type Slot,
} from '../lib/units';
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

  const [items, setItems] = useState<Reading[]>([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(12);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [slot, setSlot] = useState<'all' | Slot>('all');
  const [status, setStatus] = useState<'all' | 'low' | 'in_range' | 'high'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'value' | 'slot'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [loading, setLoading] = useState(true);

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
      if (search.trim()) params.set('search', search.trim());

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
  }, [page, limit, slot, status, sortBy, sortOrder, from, to, search, toast]);

  useEffect(() => {
    void fetchReadings();
  }, [fetchReadings, refreshKey]);

  const handleDelete = async (reading: Reading) => {
    if (!window.confirm(`Delete ${SLOT_INFO[reading.slot].label} reading (${reading.valueMgdl} mg/dL) on ${reading.readingDate}?`)) {
      return;
    }
    try {
      await apiRequest(`/readings/${reading.id}`, { method: 'DELETE' });
      toast('Reading deleted and Redis cache invalidated.', 'ok');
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
    <section className="band-paper" style={{ minHeight: '80vh', paddingTop: 40, paddingBottom: 72 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <div>
            <div className="section-mark">
              <span className="num">LG</span>
              <span className="lbl">Paginated Logbook</span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5vw, 4.4rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
              Every reading, <span className="serif-i" style={{ color: 'var(--accent-deep)', fontWeight: 400 }}>indexed.</span>
            </h1>
          </div>

          <button type="button" onClick={onNewReading} className="btn-primary">
            <Plus size={16} strokeWidth={2.8} /> Log reading
          </button>
        </div>

        {/* Filter bar — Forma underline style */}
        <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, borderBottom: '1.5px solid var(--line-light)', paddingBottom: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
              {(['all', ...SLOT_LIST] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSlot(s);
                    setPage(1);
                  }}
                  style={{
                    background: 'none',
                    border: 0,
                    padding: '4px 0',
                    cursor: 'pointer',
                    fontFamily: 'var(--sans)',
                    fontWeight: slot === s ? 800 : 500,
                    fontSize: '0.94rem',
                    color: slot === s ? 'var(--coal)' : 'var(--dim-light)',
                    borderBottom: slot === s ? '2.5px solid var(--accent)' : '2.5px solid transparent',
                  }}
                >
                  {s === 'all' ? 'All slots' : SLOT_INFO[s].label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 220 }}>
              <Search size={14} opacity={0.6} />
              <input
                type="text"
                className="input-line"
                placeholder="FIND meal tag or note..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className="mono-label" style={{ opacity: 0.56, marginRight: 4 }}>Range:</span>
              {([
                ['all', 'All'],
                ['in_range', 'In Range'],
                ['low', 'Low'],
                ['high', 'Elevated'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setStatus(key);
                    setPage(1);
                  }}
                  className={`btn-outline ${status === key ? 'active' : ''}`}
                  style={{ minHeight: 30, padding: '0 12px', fontSize: '0.67rem' }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <input
                type="date"
                aria-label="From date"
                className="input mono"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                style={{ width: 146, padding: '6px 10px', fontSize: '0.76rem' }}
              />
              <span className="mono" style={{ opacity: 0.5 }}>→</span>
              <input
                type="date"
                aria-label="To date"
                className="input mono"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                style={{ width: 146, padding: '6px 10px', fontSize: '0.76rem' }}
              />
              <select
                aria-label="Sort by"
                className="select mono"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':') as ['date' | 'value' | 'slot', 'asc' | 'desc'];
                  setSortBy(sb);
                  setSortOrder(so);
                  setPage(1);
                }}
                style={{ width: 158, padding: '6px 10px', fontSize: '0.75rem' }}
              >
                <option value="date:desc">Newest first</option>
                <option value="date:asc">Oldest first</option>
                <option value="value:desc">Highest value</option>
                <option value="value:asc">Lowest value</option>
                <option value="slot:asc">Slot order</option>
              </select>
              {(slot !== 'all' || status !== 'all' || from || to || search) && (
                <button type="button" onClick={resetFilters} className="btn-link" style={{ fontSize: '0.76rem' }}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Hairline Editorial Table */}
        <div className="index-list" style={{ marginTop: 26, opacity: loading ? 0.6 : 1, transition: 'opacity 140ms ease' }}>
          <div
            className="mono-label hide-mobile"
            style={{
              display: 'grid',
              gridTemplateColumns: '6.8rem 9rem 7.5rem 7rem 1fr 5.5rem',
              gap: 16,
              padding: '12px 4px',
              borderBottom: '1px solid var(--line-light)',
              opacity: 0.62,
            }}
          >
            <span>Date</span>
            <span>Slot</span>
            <span>Glucose</span>
            <span>Status</span>
            <span>Meal / Notes</span>
            <span style={{ textAlign: 'right' }}>Actions</span>
          </div>

          {items.map((r) => {
            const st = getGlucoseStatus(r.valueMgdl, targetLow, targetHigh);
            return (
              <div
                key={r.id}
                className="index-row"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                  gap: '8px 16px',
                  alignItems: 'center',
                  padding: '16px 4px',
                }}
              >
                <div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                    {formatShortDate(r.readingDate)}
                  </div>
                  <div className="mono" style={{ fontSize: '0.66rem', opacity: 0.56 }}>
                    {r.readingDate}
                  </div>
                </div>

                <div>
                  <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.58, marginRight: 6 }}>
                    {SLOT_INFO[r.slot].num}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.94rem' }}>{SLOT_INFO[r.slot].label}</span>
                </div>

                <div>
                  <span className="mono" style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.04em' }}>
                    {formatGlucose(r.valueMgdl, unit)}
                  </span>{' '}
                  <span className="mono" style={{ fontSize: '0.68rem', opacity: 0.62 }}>
                    {unit}
                  </span>
                </div>

                <div>
                  <span className={`status-badge ${st.key}`}>{st.label}</span>
                </div>

                <div style={{ minWidth: 160 }}>
                  {r.mealTag && (
                    <span
                      className="mono"
                      style={{
                        display: 'inline-block',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        background: '#ebe4d6',
                        padding: '2px 8px',
                        borderRadius: 6,
                        marginRight: 6,
                      }}
                    >
                      {r.mealTag}
                    </span>
                  )}
                  <span style={{ fontSize: '0.86rem', opacity: 0.78 }}>{r.notes || (r.mealTag ? '' : '—')}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => onEditReading(r)}
                    className="btn-outline"
                    title="Edit reading"
                    style={{ width: 32, height: 32, minHeight: 32, padding: 0 }}
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r)}
                    className="btn-outline"
                    title="Delete reading"
                    style={{ width: 32, height: 32, minHeight: 32, padding: 0, borderColor: 'rgba(225,45,75,0.45)', color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}

          {!loading && items.length === 0 && (
            <div style={{ padding: '44px 12px', textAlign: 'center' }}>
              <p className="serif-i" style={{ fontSize: '1.6rem', opacity: 0.62, margin: 0 }}>
                No readings match your current filters.
              </p>
              <button type="button" className="btn-primary sm" style={{ marginTop: 16 }} onClick={onNewReading}>
                <Plus size={14} /> Log a reading
              </button>
            </div>
          )}
        </div>

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onChange={setPage}
        />
      </div>
    </section>
  );
}
