import { useEffect, useState } from 'react'

/** Number box that lets you type freely ("12.", "") without fighting React. */
export function NumInput({
  value, onChange, placeholder, decimal, label,
}: {
  value: number | null
  onChange: (v: number | null) => void
  placeholder?: string
  decimal?: boolean
  label: string
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  useEffect(() => {
    const parsed = text.trim() === '' ? null : Number(text)
    if (parsed !== value) setText(value == null ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      className="num"
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      placeholder={placeholder}
      value={text}
      onFocus={e => e.target.select()}
      onChange={e => {
        const t = e.target.value.replace(',', '.')
        if (!/^\d*\.?\d*$/.test(t)) return
        setText(t)
        onChange(t === '' || t === '.' ? null : Number(t))
      }}
    />
  )
}
