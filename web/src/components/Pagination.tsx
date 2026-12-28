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
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingTop: 18,
        marginTop: 4,
      }}
    >
      <span className="mono-label" style={{ opacity: 0.72 }}>
        Showing {start}–{end} of {total} readings
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="btn-outline"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          style={{ minHeight: 34, padding: '0 12px', opacity: page <= 1 ? 0.4 : 1 }}
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, padding: '0 6px' }}>
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="btn-outline"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          style={{ minHeight: 34, padding: '0 12px', opacity: page >= totalPages ? 0.4 : 1 }}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
