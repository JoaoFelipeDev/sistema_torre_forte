import { useMemo } from 'react';
import { formatDecimalInput, parseDecimalInput } from '../../lib/utils';
import MaskedNumberInput, { MaskedNumberInputProps } from './MaskedNumberInput';

type DecimalInputProps = Omit<MaskedNumberInputProps, 'format' | 'parse' | 'inputMode'> & {
  fractionDigits?: number;
};

export default function DecimalInput({ fractionDigits = 1, ...props }: DecimalInputProps) {
  const format = useMemo(() => (v: number) => formatDecimalInput(v, fractionDigits), [fractionDigits]);
  const parse = useMemo(() => (raw: string) => parseDecimalInput(raw, fractionDigits), [fractionDigits]);

  return (
    <MaskedNumberInput
      {...props}
      inputMode="decimal"
      format={format}
      parse={parse}
    />
  );
}
