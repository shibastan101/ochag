import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import { initials } from '../utils';
import type { Priority } from '../types';
import { PRIORITY_META } from '../utils';

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className={`logo${light ? ' logo--light' : ''}${compact ? ' logo--compact' : ''}`}>
      <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
        <path
          d="M6.5 18.4 20 5.8l13.5 12.6v15.1a2 2 0 0 1-2 2H8.5a2 2 0 0 1-2-2V18.4Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M20 30.6c-4.5-3.4-6.7-6.3-6.7-9.1a3.9 3.9 0 0 1 6.7-2.5 3.9 3.9 0 0 1 6.7 2.5c0 2.8-2.2 5.7-6.7 9.1Z"
          fill="currentColor"
        />
      </svg>
      <span className="logo-word">очаг</span>
      {!compact && <span className="logo-dot" aria-hidden="true" />}
    </span>
  );
}

export function Avatar({
  name,
  color,
  size = 36,
  online = false,
  className = '',
}: {
  name: string;
  color: string;
  size?: number;
  online?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`avatar ${className}`}
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb, ${color} 18%, var(--surface))`,
        color,
        fontSize: Math.max(10, Math.round(size * 0.33)),
      }}
      title={name}
      aria-label={name}
    >
      {initials(name)}
      {online && <span className="avatar-online" aria-label="онлайн" />}
    </span>
  );
}

export function AvatarStack({
  people,
  size = 32,
  onlineIds = [],
  limit = 4,
}: {
  people: { id: string; name: string; color: string }[];
  size?: number;
  onlineIds?: string[];
  limit?: number;
}) {
  const visible = people.slice(0, limit);
  const rest = people.length - visible.length;
  return (
    <span className="avatar-stack">
      {visible.map((person) => (
        <Avatar
          key={person.id}
          name={person.name}
          color={person.color}
          size={size}
          online={onlineIds.includes(person.id)}
        />
      ))}
      {rest > 0 && (
        <span
          className="avatar avatar--more"
          style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)) }}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'soft' | 'outline' | 'ghost' | 'danger' | 'on-dark' | 'travel';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="btn-spinner" size={17} /> : icon}
      <span>{children}</span>
    </button>
  );
}

export function IconButton({
  label,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`icon-btn ${className}`.trim()}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  optional = false,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`field ${error ? 'field--error' : ''} ${className}`.trim()}>
      <span className="field-label">
        {label}
        {optional && <span className="field-optional">необязательно</span>}
      </span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`toggle-row ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        {description && <span className="toggle-description">{description}</span>}
      </span>
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb">
          {checked && <Check size={12} strokeWidth={3} />}
        </span>
      </span>
    </button>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span className={`priority-badge priority-badge--${meta.tone}`}>
      <span className="priority-dot" />
      {meta.label}
    </span>
  );
}

export function ProgressRing({
  value,
  size = 164,
  stroke = 11,
  caption = 'цели собрано',
}: {
  value: number;
  size?: number;
  stroke?: number;
  caption?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeValue = Math.max(0, Math.min(100, value));
  const offset = circumference * (1 - safeValue / 100);
  return (
    <div className="progress-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          className="progress-ring-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className="progress-ring-value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="progress-ring-label">
        <strong>{Math.floor(safeValue)}%</strong>
        <span>{caption}</span>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  className = '',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => panelRef.current?.focus(), 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`modal modal--${size} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={panelRef}
      >
        <header className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton label="Закрыть" onClick={onClose} className="modal-close">
            <X size={19} />
          </IconButton>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Удалить',
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="confirm-copy">
        <span className="confirm-icon">
          <AlertTriangle size={20} />
        </span>
        <p>{description}</p>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  compact = false,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`empty-state ${compact ? 'empty-state--compact' : ''}`.trim()}>
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Spinner({ size = 20 }: { size?: number }) {
  return <Loader2 className="spinner" size={size} aria-label="Загрузка" />;
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <div className="inline-error" role="alert">
      <AlertTriangle size={16} />
      <span>{children}</span>
    </div>
  );
}

export interface ToastItem {
  id: number;
  title: string;
  message?: string;
  tone?: 'success' | 'error' | 'info';
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return createPortal(
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone || 'success'}`}>
          <span className="toast-mark">
            {toast.tone === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
          </span>
          <div className="toast-copy">
            <strong>{toast.title}</strong>
            {toast.message && <span>{toast.message}</span>}
          </div>
          <IconButton label="Закрыть" onClick={() => onDismiss(toast.id)} className="toast-close">
            <X size={15} />
          </IconButton>
        </div>
      ))}
    </div>,
    document.body,
  );
}
