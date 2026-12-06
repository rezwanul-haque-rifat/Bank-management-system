import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { cx } from '../utils.js';

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

export function Button({
  as,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  iconRight: IconRight,
  className,
  children,
  disabled,
  ...rest
}) {
  const Component = as || 'button';
  const isButton = Component === 'button';

  return (
    <Component
      className={cx('btn', `btn-${variant}`, `btn-${size}`, loading && 'is-loading', className)}
      {...(isButton ? { type: rest.type || 'button', disabled: loading || disabled } : {})}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={16} /> : null}
      {children != null && <span>{children}</span>}
      {IconRight ? <IconRight size={16} /> : null}
    </Component>
  );
}

export function IconButton({ label, icon: Icon, variant = 'ghost', size = 'md', className, ...rest }) {
  return (
    <button
      type="button"
      className={cx('btn-icon', `btn-icon-${variant}`, `btn-icon-${size}`, className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon size={size === 'sm' ? 16 : 19} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({ as: Component = 'section', className, children, ...rest }) {
  return (
    <Component className={cx('card', className)} {...rest}>
      {children}
    </Component>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, className }) {
  return (
    <div className={cx('card-header', className)}>
      <div className="card-heading">
        {Icon && (
          <span className="card-heading-icon" aria-hidden="true">
            <Icon size={18} />
          </span>
        )}
        <div>
          <h2 className="card-title">{title}</h2>
          {subtitle && <p className="card-subtitle">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="card-action">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

export function Field({ label, hint, error, required, htmlFor, children, className }) {
  return (
    <div className={cx('field', error && 'has-error', className)}>
      {label && (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
          {required && <span className="req" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="field-error">{error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }) {
  return <input className={cx('input', className)} {...props} />;
}

export function Select({ children, className, ...props }) {
  return (
    <select className={cx('select', className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }) {
  return <textarea className={cx('textarea', className)} {...props} />;
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <div className={cx('toggle-row', disabled && 'is-disabled')}>
      <div className="toggle-copy">
        {label && <span className="toggle-label">{label}</span>}
        {description && <span className="toggle-description">{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={typeof label === 'string' ? label : 'Toggle'}
        disabled={disabled}
        className={cx('toggle', checked && 'is-on')}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-knob" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */

export function Badge({ tone = 'neutral', children, dot = false, className }) {
  return (
    <span className={cx('badge', `badge-${tone}`, className)}>
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <span className="spinner-wrap" role="status" aria-label={label}>
      <Loader2 size={20} className="spin" />
    </span>
  );
}

export function Skeleton({ className, style }) {
  return <span className={cx('skeleton', className)} style={style} aria-hidden="true" />;
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cx('empty-state', className)}>
      {Icon && (
        <span className="empty-icon" aria-hidden="true">
          <Icon size={22} />
        </span>
      )}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', className }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className={cx('modal', `modal-${size}`, className)}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        {(title || onClose) && (
          <div className="modal-header">
            <div>
              {title && <h2 className="modal-title">{title}</h2>}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            {onClose && (
              <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------------------------ */
/* Page building blocks                                                */
/* ------------------------------------------------------------------ */

export function PageHeader({ eyebrow, title, subtitle, actions, className }) {
  return (
    <header className={cx('page-header', className)}>
      <div className="page-header-copy">
        {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cx('tabs', className)} role="tablist">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx('tab', active && 'is-active')}
            onClick={() => onChange(tab.value)}
          >
            {Icon && <Icon size={15} />}
            <span>{tab.label}</span>
            {tab.count != null && <span className="tab-count">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Avatar({ name, size = 'md', className }) {
  const letters = String(name || 'FR')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <span className={cx('avatar', `avatar-${size}`, className)} aria-hidden="true">
      {letters || 'FR'}
    </span>
  );
}

export function CopyButton({ value, label = 'Copy', onCopied }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value));
      onCopied?.(value);
    } catch {
      onCopied?.(null);
    }
  }
  return (
    <button type="button" className="copy-btn" onClick={copy} title={label}>
      {label}
    </button>
  );
}
