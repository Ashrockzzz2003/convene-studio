import type { Registration, RegistrationGroup, RevenueReceipt } from "@/lib/users/types";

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

/**
 * Registration receipts held by the coordinator for a non-coordinator group member.
 * Returns empty for the coordinator (whose own email already owns the receipt).
 */
export function groupRegistrationReceipts(
  receipts: RevenueReceipt[],
  group?: RegistrationGroup | null,
) {
  if (!group || group.is_coordinator) return [];
  const coordinatorEmail = group.coordinator_email.trim();
  if (!coordinatorEmail) return [];
  return receiptsForEmail(receipts, coordinatorEmail, "registration");
}

export function matchesPaymentPurpose(
  person: Pick<Registration, "email" | "group">,
  receipts: RevenueReceipt[],
  purpose?: string,
) {
  if (!purpose) return true;
  if (receiptsForEmail(receipts, person.email, purpose).length > 0) return true;
  if (purpose === "registration") {
    return groupRegistrationReceipts(receipts, person.group).length > 0;
  }
  return false;
}

export function earningsCsv(receipts: RevenueReceipt[], affiliationByEmail?: Map<string, string>) {
  const header = [
    "name",
    "email",
    "phone",
    "affiliation",
    "category",
    "purpose",
    "transaction_id",
    "amount",
    "gst",
    "amount_with_gst",
    "paid_at",
  ];
  const lines = [
    header.join(","),
    ...receipts.map((receipt) =>
      [
        receipt.name,
        receipt.email,
        receipt.phone ?? "",
        affiliationByEmail?.get(receipt.email.trim().toLowerCase()) ?? "",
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
  return lines.join("\n");
}

export function downloadEarningsCsv(receipts: RevenueReceipt[], affiliationByEmail?: Map<string, string>) {
  const blob = new Blob([earningsCsv(receipts, affiliationByEmail)], { type: "text/csv;charset=utf-8" });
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
