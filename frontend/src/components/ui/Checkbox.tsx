import React, { forwardRef } from 'react'

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
}

const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, className = '', ...props }, ref) => {
    return (
      <label className="inline-flex min-h-11 items-center cursor-pointer">
        <input
          ref={ref}
          type="checkbox"
          className={`app-checkbox ${className}`}
          {...props}
        />
        {label && (
          <span className="ml-2.5 text-sm" style={{ color: 'var(--color-ink-secondary)' }}>{label}</span>
        )}
      </label>
    )
  }
)

Checkbox.displayName = 'Checkbox'

export default Checkbox
