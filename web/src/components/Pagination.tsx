import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onChange: (nextPage: number) => void;
}

export function Pagination({ page, totalPages, total, limit, onChange }: PaginationProps) {
  if (total === 0) return null;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 22 }}>
      <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink2)' }}>
        Showing {start}–{end} of {total} readings
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" className="nm-btn xs" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={14} /> Prev
        </button>
        <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, padding: '0 4px' }}>
          {page} / {totalPages}
        </span>
        <button type="button" className="nm-btn xs" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
