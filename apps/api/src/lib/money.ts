export function toSafePaise(value: bigint | number): number {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`Unsafe integer paise value: ${value}`);
    }
    return value;
  }

  const num = Number(value);
  if (!Number.isSafeInteger(num)) {
    throw new RangeError(`BigInt paise value exceeds safe integer range: ${value.toString()}`);
  }
  return num;
}
