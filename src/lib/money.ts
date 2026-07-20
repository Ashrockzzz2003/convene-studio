/** Convert paise (integer, 1/100th of a rupee) into a display string like "₹1,234.56". */
export function formatINR(paise: number): string {
  const rupees = paise / 100
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees)
  return `₹${formatted}`
}
