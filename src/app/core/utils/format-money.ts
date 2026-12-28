import { formatQuantity } from './format-quantity';

export const formatUnitCost = (value: number): string => formatQuantity(value, 2, 4);

// Prices and amounts.
export const formatAmount = (value: number): string => formatQuantity(value, 2, 2);
