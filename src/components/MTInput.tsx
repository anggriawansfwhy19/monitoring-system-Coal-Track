import { formatMT, type MTParseResult } from '@/lib/mt';

export function MTInput({ label, value, result, onChange }: { label: string; value: string; result: MTParseResult; onChange: (value: string) => void }) { return <label className="input-label">{label}<input type="text" inputMode="decimal" value={value} placeholder="Contoh: 10,313.046" onChange={(event) => onChange(event.target.value)} />{result.kg !== null && <small className="input-preview">= {formatMT(result.kg)} MT</small>}{result.error && <small className="input-error">{result.error}</small>}</label>; }
