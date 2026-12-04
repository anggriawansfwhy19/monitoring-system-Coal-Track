import { Check } from 'lucide-react';

export function Toast({ message }: { message: string }) { return <div className="toast"><Check size={17} />{message}</div>; }
