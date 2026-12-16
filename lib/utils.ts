/**
 * Shared currency formatting utility.
 * All prices across the application are in PKR.
 */

/**
 * Formats a numeric amount as "PKR X,XXX" with no decimal places.
 * Example: formatPrice(5000) → "PKR 5,000"
 */
export const formatPrice = (amount: number | string | null | undefined): string => {
  const num = Number(amount ?? 0);
  if (isNaN(num)) return "PKR 0";
  return `PKR ${num.toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;
};

