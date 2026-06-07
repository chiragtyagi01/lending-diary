import { Loan, LoanCalc } from "@/types";

export function monthsBetween(d1: string, d2: string): number {
  const a = new Date(d1),
    b = new Date(d2);
  return Math.max(
    0,
    (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()),
  );
}

export function calcInterestForMonths(loan: Loan, months: number): number {
  const P = loan.amount;
  const r = loan.rate;
  const rm = loan.period === "yearly" ? r / 12 : r;
  if (months <= 0) return 0;
  if (loan.itype === "simple") return P * (rm / 100) * months;
  return P * Math.pow(1 + rm / 100, months) - P;
}

export function calcLoan(loan: Loan): LoanCalc {
  const today = new Date().toISOString().slice(0, 10);
  const months = monthsBetween(loan.date, today);
  const interest = calcInterestForMonths(loan, months);
  const totalDue = loan.amount + interest;
  const totalRepaid = (loan.repayments ?? []).reduce((s, r) => s + r.amount, 0);
  const outstanding = Math.max(0, totalDue - totalRepaid);
  return {
    months,
    interest,
    totalDue,
    totalRepaid,
    outstanding,
    principal: loan.amount,
  };
}

export function genMonthlyBreakdown(loan: Loan) {
  const today = new Date().toISOString().slice(0, 10);
  const totalMonths = monthsBetween(loan.date, today);
  if (totalMonths === 0) return [];

  const P = loan.amount;
  const r = loan.rate;
  const rm = loan.period === "yearly" ? r / 12 : r;

  return Array.from({ length: Math.min(totalMonths, 60) }, (_, i) => {
    const m = i + 1;
    let mInt = 0;
    if (loan.itype === "simple") {
      mInt = (P * rm) / 100;
    } else {
      const prev = m === 1 ? 0 : P * Math.pow(1 + rm / 100, m - 1) - P;
      mInt = P * Math.pow(1 + rm / 100, m) - P - prev;
    }
    const cumInt = calcInterestForMonths(loan, m);
    const d = new Date(loan.date);
    d.setMonth(d.getMonth() + m);
    return {
      month: m,
      label: d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      monthlyInterest: mInt,
      cumulativeInterest: cumInt,
      totalDue: P + cumInt,
    };
  });
}

export function daysUntilDue(loan: Loan): number | null {
  if (!loan.return_date) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const ret = new Date(loan.return_date);
  ret.setHours(0, 0, 0, 0);
  return Math.round((ret.getTime() - now.getTime()) / 86400000);
}

export function getLoanStatus(
  loan: Loan,
): "paid" | "overdue" | "soon" | "active" {
  if (loan.status === "paid") return "paid";
  const days = daysUntilDue(loan);
  if (days !== null && days < 0) return "overdue";
  if (loan.status === "overdue") return "overdue";
  if (days !== null && days <= 7) return "soon";
  return "active";
}

export const fmt = (n: number) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
