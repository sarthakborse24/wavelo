import { Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
export function useDebounced<T>(value: T, wait = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), wait)
    return () => clearTimeout(id)
  }, [value, wait])
  return debounced
}
export function SearchInput({
  value,
  onChange,
  onFocus,
  onSubmit,
  placeholder = 'Search tracks, artists, albums…',
  id,
  shortcut = false,
}: {
  value: string
  onChange: (value: string) => void
  onFocus?: () => void
  onSubmit?: () => void
  placeholder?: string
  id?: string
  shortcut?: boolean
}) {
  return (
    <form
      role="search"
      className="search-box"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.()
      }}
    >
      <Search size={18} />
      <input
        id={id}
        type="search"
        maxLength={100}
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
      />
      {value ? (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={15} />
        </button>
      ) : (
        shortcut && <kbd aria-hidden="true">/</kbd>
      )}
    </form>
  )
}
