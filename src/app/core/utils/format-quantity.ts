export const formatQuantity = (value: number, minDecimals = 0, maxDecimals = 12): string =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: minDecimals, maximumFractionDigits: Math.max(minDecimals, maxDecimals) })
    .format(value);
