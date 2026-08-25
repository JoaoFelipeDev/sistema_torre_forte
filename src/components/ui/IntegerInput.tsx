import { formatIntegerInput, formatPlainInteger, parseIntegerInput } from '../../lib/utils';
import MaskedNumberInput, { MaskedNumberInputProps } from './MaskedNumberInput';

type IntegerInputProps = Omit<MaskedNumberInputProps, 'format' | 'parse' | 'inputMode'> & {
  /** Sem separador de milhar — use em campos de ano (2026, não 2.026) */
  noGrouping?: boolean;
};

export default function IntegerInput({ noGrouping = false, ...props }: IntegerInputProps) {
  return (
    <MaskedNumberInput
      {...props}
      inputMode="numeric"
      format={noGrouping ? formatPlainInteger : formatIntegerInput}
      parse={parseIntegerInput}
    />
  );
}
