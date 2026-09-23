import './PageHeader.css'

interface PageHeaderProps {
  eyebrow: string
  title: string
  actionLabel?: string
  onAction?: () => void
}

export function PageHeader({ eyebrow, title, actionLabel, onAction }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header__heading">
        <p className="page-header__eyebrow">{eyebrow}</p>
        <h1 className="page-header__title">{title}</h1>
      </div>
      {actionLabel && onAction && (
        <button type="button" className="page-header__action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </header>
  )
}
