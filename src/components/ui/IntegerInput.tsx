import { formatIntegerInput, parseIntegerInput } from '../../lib/utils';
import MaskedNumberInput, { MaskedNumberInputProps } from './MaskedNumberInput';

type IntegerInputProps = Omit<MaskedNumberInputProps, 'format' | 'parse' | 'inputMode'>;

export default function IntegerInput(props: IntegerInputProps) {
  return (
    <MaskedNumberInput
      {...props}
      inputMode="numeric"
      format={formatIntegerInput}
      parse={parseIntegerInput}
    />
  );
}
