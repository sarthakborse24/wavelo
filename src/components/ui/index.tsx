import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { ChevronLeft, ChevronRight, Disc3, LoaderCircle, Music2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/format'

/** Shared semantic controls and states. Supply accessible labels to icon-only actions. */
export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'icon' }) {
  return <button type="button" className={cn('button', 'button-' + variant, className)} {...props} />
}
export function IconButton({
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <Button variant="icon" aria-label={label} title={label} className={className} {...props} />
}
export function Logo() {
  return (
    <span className="logo-mark" aria-hidden="true">
      {[10, 18, 24, 16, 8].map((height, index) => (
        <i style={{ height }} key={index} />
      ))}
    </span>
  )
}
export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={cn('badge', tone && 'badge-' + tone)}>{children}</span>
}
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('skeleton', className)} aria-hidden="true" {...props} />
}
export function Spinner() {
  return <LoaderCircle size={20} role="status" aria-label="Loading" className="spinner" />
}
export function EmptyState({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Disc3 size={36} />
      </span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
    </div>
  )
}
export function Artwork({
  src,
  alt = '',
  className,
  eager = false,
  fallback,
}: {
  src?: string
  alt?: string
  className?: string
  eager?: boolean
  fallback?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string>()
  const image = src && src !== failedSrc ? src : fallback

  return (
    <span className={cn('artwork', className)}>
      <Music2 aria-hidden="true" size={24} />
      {image && (
        <img
          key={image}
          src={image}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={(e) => {
            if (image === src && image !== fallback) setFailedSrc(image)
            else e.currentTarget.hidden = true
          }}
        />
      )}
    </span>
  )
}
export function Avatar({ src, name }: { src?: string; name: string }) {
  return (
    <span className="avatar">
      {src ? <Artwork src={src} alt="" /> : name.trim().slice(0, 1).toUpperCase() || 'W'}
    </span>
  )
}
export function Tabs({
  values,
  value,
  onChange,
  label = 'Filter',
}: {
  values: readonly string[]
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {values.map((item) => (
        <button key={item} type="button" aria-pressed={value === item} onClick={() => onChange(item)}>
          {item}
        </button>
      ))}
    </div>
  )
}
export function Slider({
  label,
  value,
  max = 1,
  step = 0.01,
  onChange,
  disabled = false,
}: {
  label: string
  value: number
  max?: number
  step?: number
  onChange: (value: number) => void
  disabled?: boolean
}) {
  const safe = Math.min(max, Math.max(0, value || 0))
  return (
    <input
      className="slider"
      aria-label={label}
      type="range"
      min={0}
      max={max || 1}
      step={step}
      value={safe}
      disabled={disabled}
      style={{
        background: `linear-gradient(90deg,var(--accent) ${(safe / (max || 1)) * 100}%,var(--slider) 0)`,
      }}
      onChange={(e) => onChange(+e.target.value)}
    />
  )
}
export function Modal({
  title,
  children,
  onClose,
  className,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={cn('modal', className)}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <h2>{title}</h2>
          <IconButton label="Close dialog" onClick={onClose}>
            <X size={19} />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Dropdown({
  trigger,
  children,
  className,
  label,
}: {
  trigger: ReactNode
  children: ReactNode
  className?: string
  label?: string
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function close(event: MouseEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target))
        ref.current?.removeAttribute('open')
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [])
  return (
    <details
      ref={ref}
      className={cn('dropdown', className)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && ref.current?.open) {
          ref.current.open = false
          ref.current.querySelector('summary')?.focus()
        }
      }}
    >
      <summary aria-label={label}>{trigger}</summary>
      <div
        className="dropdown-content"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest('a,button')) {
            ref.current?.removeAttribute('open')
            ref.current?.querySelector('summary')?.focus()
          }
        }}
      >
        {children}
      </div>
    </details>
  )
}
export function Tooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="tooltip">
      {children}
      <span role="tooltip">{text}</span>
    </span>
  )
}
export function Toast({ children }: { children: ReactNode }) {
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {children && <span className="toast">{children}</span>}
    </div>
  )
}
export function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div className="carousel-wrap">
      <div className="carousel-controls">
        <IconButton
          label={'Previous ' + label}
          onClick={() => ref.current?.scrollBy({ left: -430, behavior: 'smooth' })}
        >
          <ChevronLeft size={18} />
        </IconButton>
        <IconButton
          label={'Next ' + label}
          onClick={() => ref.current?.scrollBy({ left: 430, behavior: 'smooth' })}
        >
          <ChevronRight size={18} />
        </IconButton>
      </div>
      <div className="carousel" ref={ref} role="group" aria-label={label}>
        {children}
      </div>
    </div>
  )
}
export function Shelf({
  title,
  description,
  to,
  children,
  id,
}: {
  title: string
  description?: string
  to?: string
  children: ReactNode
  id?: string
}) {
  return (
    <section className="shelf" id={id}>
      <div className="shelf-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {to && (
          <Link className="see-all" to={to}>
            See all <ChevronRight size={15} />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
