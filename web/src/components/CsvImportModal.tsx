import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { usePrefs } from '../context/PrefsContext';

interface ParsedRow {
  readingDate: string;
  slot: string;
  valueMgdl: string;
  mealTag: string;
  notes: string;
}

const SAMPLE_CSV = `date,slot,value_mgdl,meal_tag,notes
2026-10-12,fasting,96,Overnight fast,Good sleep
2026-10-12,breakfast,128,Eggs & sourdough,Light morning walk
2026-10-12,lunch,142,Dal & rice,Busy afternoon
2026-10-12,dinner,124,Soup & greens,Early dinner`;

function parseCsvText(raw: string): ParsedRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length === 0) return [];

  const startIdx = lines[0].toLowerCase().includes('date') ? 1 : 0;
  return lines.slice(startIdx).map((line) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    return {
      readingDate: cols[0] ?? '',
      slot: cols[1] ?? '',
      valueMgdl: cols[2] ?? '',
      mealTag: cols[3] ?? '',
      notes: cols[4] ?? '',
    };
  });
}

export function CsvImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const { toast } = usePrefs();
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    inserted: number;
    skipped: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const preview = parseCsvText(text);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setText(content);
    setResult(null);
    setError(null);
  };

  const handleImport = async () => {
    if (preview.length === 0) {
      setError('Paste CSV rows or upload a .csv file first.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        inserted: number;
        skipped: number;
        errors: Array<{ row: number; message: string }>;
      }>('/readings/import', {
        method: 'POST',
        body: JSON.stringify({ rows: preview }),
      });
      setResult(res);
      if (res.inserted > 0) {
        toast(`Imported ${res.inserted} reading${res.inserted > 1 ? 's' : ''}!`, 'ok');
        onImported();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk import CSV readings"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-sheet" style={{ maxWidth: 620 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <span className="kicker">Bulk Importer</span>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.45rem', fontWeight: 800 }}>
              Import CSV readings.
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="nm-icon-btn sm">
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--ink2)' }}>
          Format: <code className="mono">date,slot,value_mgdl,meal_tag,notes</code> · Validates 40–600 mg/dL, blocks future dates, and skips existing duplicate slots cleanly.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <label className="nm-btn sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Upload .csv file
            <input type="file" accept=".csv,text/csv" onChange={handleFile} style={{ display: 'none' }} />
          </label>
          <button type="button" className="nm-btn sm" onClick={() => { setText(SAMPLE_CSV); setResult(null); setError(null); }}>
            <FileSpreadsheet size={14} /> Load sample rows
          </button>
        </div>

        <textarea
          className="textarea mono"
          rows={6}
          placeholder={SAMPLE_CSV}
          value={text}
          onChange={(e) => { setText(e.target.value); setResult(null); }}
          style={{ fontSize: '0.78rem' }}
        />

        {preview.length > 0 && !result && (
          <div style={{ marginTop: 10, fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink2)' }}>
            Parsed {preview.length} row{preview.length > 1 ? 's' : ''} ready to validate &amp; import.
          </div>
        )}

        {result && (
          <div className="nm-card inset sm" style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: '0.86rem', fontWeight: 700 }}>
              <span style={{ color: 'var(--ok)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={14} /> Inserted: {result.inserted}
              </span>
              <span style={{ color: 'var(--ink2)' }}>Skipped duplicates: {result.skipped}</span>
              <span style={{ color: result.errors.length ? 'var(--high)' : 'var(--ink2)' }}>Errors: {result.errors.length}</span>
            </div>
            {result.errors.length > 0 && (
              <div style={{ marginTop: 8, fontSize: '0.76rem', color: 'var(--high)' }}>
                {result.errors.slice(0, 5).map((er) => (
                  <div key={er.row}>Row {er.row}: {er.message}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && (
          <div style={{ marginTop: 12, padding: '9px 14px', borderRadius: 12, background: 'var(--high-soft)', color: 'var(--high)', fontSize: '0.84rem', fontWeight: 600 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
          <button type="button" className="nm-btn sm" onClick={onClose}>Close</button>
          <button type="button" className="nm-btn primary sm" disabled={submitting || preview.length === 0} onClick={handleImport}>
            {submitting ? 'Importing...' : `Import ${preview.length} row${preview.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
