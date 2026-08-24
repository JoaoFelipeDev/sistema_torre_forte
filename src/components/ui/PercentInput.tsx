import { useMemo } from 'react';
import { formatPercentInput, parsePercentInput } from '../../lib/utils';
import MaskedNumberInput, { MaskedNumberInputProps } from './MaskedNumberInput';

type PercentInputProps = Omit<MaskedNumberInputProps, 'format' | 'parse' | 'inputMode'> & {
  fractionDigits?: number;
};

export default function PercentInput({ fractionDigits = 2, ...props }: PercentInputProps) {
  const format = useMemo(() => (v: number) => formatPercentInput(v, fractionDigits), [fractionDigits]);
  const parse = useMemo(() => (raw: string) => parsePercentInput(raw, fractionDigits), [fractionDigits]);

  return (
    <MaskedNumberInput
      {...props}
      inputMode="decimal"
      format={format}
      parse={parse}
      min={props.min ?? 0}
      max={props.max ?? 100}
    />
  );
}
