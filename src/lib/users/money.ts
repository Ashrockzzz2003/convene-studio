import type { RevenueReceipt } from "@/lib/users/types";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatRupees(amount: number) {
  return inr.format(amount);
}

export function taken(item: { amount: number; amount_with_gst: number }, withGst: boolean) {
  return withGst ? item.amount_with_gst : item.amount;
}

export function receiptsForEmail(receipts: RevenueReceipt[], email: string, purpose?: string) {
  const needle = email.trim().toLowerCase();
  return receipts.filter((receipt) => {
    if (receipt.email.trim().toLowerCase() !== needle) return false;
    if (purpose && receipt.purpose !== purpose) return false;
    return true;
  });
}

export function downloadEarningsCsv(receipts: RevenueReceipt[]) {
  const header = ["name", "email", "phone", "category", "purpose", "transaction_id", "amount", "gst", "amount_with_gst", "paid_at"];
  const lines = [
    header.join(","),
    ...receipts.map((receipt) =>
      [
        receipt.name,
        receipt.email,
        receipt.phone ?? "",
        receipt.category,
        receipt.purpose,
        receipt.transaction_id,
        String(receipt.amount),
        String(receipt.gst),
        String(receipt.amount_with_gst),
        receipt.paid_at,
      ]
        .map((value) => `"${value.replaceAll('"', '""')}"`)
        .join(","),
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "acm-compute-earnings.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function paidForEmail(
  receipts: RevenueReceipt[],
  email: string,
  withGst: boolean,
  purpose?: string,
) {
  const matched = receiptsForEmail(receipts, email, purpose);
  if (matched.length === 0) return null;
  return matched.reduce((total, receipt) => total + taken(receipt, withGst), 0);
}
