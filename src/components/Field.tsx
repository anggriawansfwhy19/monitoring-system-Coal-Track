export function Field({ label, value }: { label: string; value: string }) { return <div className="field"><span>{label}</span><b>{value || '-'}</b></div>; }
