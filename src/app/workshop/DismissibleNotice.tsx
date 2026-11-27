import { useState } from 'react';

export function DismissibleNotice({ message, onDismiss, tone = 'info', className = '' }: {
  message: string; onDismiss?: () => void; tone?: 'info' | 'error'; className?: string;
}) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!message || dismissed === message) return null;
  return <div className={`dismissible-notice ${tone === 'error' ? 'is-error' : ''} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
    <span>{message}</span>
    <button className="nodrag nowheel" type="button" aria-label="关闭提示" onClick={() => { setDismissed(message); onDismiss?.(); }}>×</button>
  </div>;
}
