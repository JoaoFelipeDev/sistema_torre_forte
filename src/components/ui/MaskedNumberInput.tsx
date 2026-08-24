import { InputHTMLAttributes } from 'react';

export interface MaskedNumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  parse: (raw: string) => number;
  inputMode?: 'numeric' | 'decimal';
  min?: number;
  max?: number;
}

export default function MaskedNumberInput({
  value,
  onChange,
  format,
  parse,
  inputMode = 'numeric',
  min,
  max,
  className = 'form-input',
  disabled,
  readOnly,
  ...rest
}: MaskedNumberInputProps) {
  function handleChange(raw: string) {
    let next = parse(raw);
    if (min != null) next = Math.max(min, next);
    if (max != null) next = Math.min(max, next);
    onChange(next);
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode={inputMode}
      value={format(value)}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
      disabled={disabled}
      readOnly={readOnly}
    />
  );
}
