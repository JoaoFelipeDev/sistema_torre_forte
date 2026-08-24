import { formatCurrencyInput, parseCurrencyInput } from '../../lib/utils';
import MaskedNumberInput, { MaskedNumberInputProps } from './MaskedNumberInput';

type CurrencyInputProps = Omit<MaskedNumberInputProps, 'format' | 'parse' | 'inputMode'>;

export default function CurrencyInput(props: CurrencyInputProps) {
  return (
    <MaskedNumberInput
      {...props}
      inputMode="numeric"
      format={formatCurrencyInput}
      parse={parseCurrencyInput}
    />
  );
}
