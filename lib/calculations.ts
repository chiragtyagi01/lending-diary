import { Loan, LoanCalc, BreakdownRow } from "@/types";

// Helper: Safely parse YYYY-MM-DD to a local Date object
const parseLocal = (dStr: string) => {
  const [y, m, d] = dStr.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// Calculates strictly completed, full calendar months (Anniversary-to-Anniversary)
export function monthsBetween(d1: string, d2: string): number {
  const a = parseLocal(d1);
  const b = parseLocal(d2);

  if (b <= a) return 0;

  let months =
    (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());

  // If the target day of the month hasn't been reached yet, subtract 1 month
  if (b.getDate() < a.getDate()) {
    months--;
  }

  return Math.max(0, months);
}

export function calcInterestForMonths(loan: Loan, months: number): number {
  const P = loan.amount;
  const r = loan.rate;
  const rm = loan.period === "yearly" ? r / 12 : r; // Get monthly rate

  if (months <= 0) return 0;
  if (loan.itype === "simple") return P * (rm / 100) * months;
  // Compound
  return P * Math.pow(1 + rm / 100, months) - P;
}

export function calcLoan(loan: Loan): LoanCalc {
  const todayStr = new Date().toISOString().slice(0, 10);
  const totalRepaid = (loan.repayments ?? []).reduce((s, r) => s + r.amount, 0);

  // ── EMI Monthly Amortization ──
  if (loan.itype === "emi") {
    if (!loan.return_date) {
      return {
        months: 0,
        interest: 0,
        totalDue: loan.amount,
        totalRepaid,
        outstanding: Math.max(0, loan.amount - totalRepaid),
        principal: loan.amount,
      };
    }

    // Standard EMI formula using full months
    const tenureMonths = Math.max(
      1,
      monthsBetween(loan.date, loan.return_date),
    );
    const rm = (loan.period === "yearly" ? loan.rate / 12 : loan.rate) / 100;
    const P = loan.amount;

    const emiAmount =
      rm === 0
        ? P / tenureMonths
        : (P * rm * Math.pow(1 + rm, tenureMonths)) /
          (Math.pow(1 + rm, tenureMonths) - 1);

    let currentBalance = P;
    let accruedInterest = 0;

    // Only process interest for STRICTLY completed months
    const monthsPassedToToday = monthsBetween(loan.date, todayStr);

    for (let m = 1; m <= monthsPassedToToday; m++) {
      accruedInterest += currentBalance * rm;

      const mStart = parseLocal(loan.date);
      mStart.setMonth(mStart.getMonth() + (m - 1));

      const mEnd = parseLocal(loan.date);
      mEnd.setMonth(mEnd.getMonth() + m);

      const repsInMonth = (loan.repayments ?? []).filter((rep) => {
        const repTime = parseLocal(rep.date).getTime();
        return repTime >= mStart.getTime() && repTime < mEnd.getTime();
      });

      for (const rep of repsInMonth) {
        let toApply = rep.amount;
        if (toApply > accruedInterest) {
          toApply -= accruedInterest;
          accruedInterest = 0;
          currentBalance = Math.max(0, currentBalance - toApply);
        } else {
          accruedInterest -= toApply;
        }
      }
    }

    const outstanding = Math.max(0, currentBalance + accruedInterest);
    const dynamicTotalDue = totalRepaid + outstanding;

    return {
      months: tenureMonths,
      interest: dynamicTotalDue - P,
      totalDue: dynamicTotalDue,
      totalRepaid,
      outstanding,
      principal: P,
      emiAmount,
    };
  }

  // ── Simple / Compound Logic (Strict Monthly Basis) ──
  const months = monthsBetween(loan.date, todayStr);
  const interest = calcInterestForMonths(loan, months);
  const totalDue = loan.amount + interest;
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

export function genMonthlyBreakdown(loan: Loan): BreakdownRow[] {
  const today = new Date().toISOString().slice(0, 10);
  const  totalMonths = Math.max(1, monthsBetween(loan.date, today));

  const P = loan.amount;
  const rm = (loan.period === "yearly" ? loan.rate / 12 : loan.rate) / 100;

  // ── EMI Schedule Generator ──
  if (loan.itype === "emi") {
    if (!loan.return_date) return [];
    const tenureMonths = Math.max(
      1,
      monthsBetween(loan.date, loan.return_date),
    );

    const emi =
      rm === 0
        ? P / tenureMonths
        : (P * rm * Math.pow(1 + rm, tenureMonths)) /
          (Math.pow(1 + rm, tenureMonths) - 1);

    let balance = P;
    let cumulativeInterest = 0;

    return Array.from({ length: tenureMonths }, (_, i) => {
      const m = i + 1;
      const mInt = balance * rm;
      const mPrin = emi - mInt;
      balance = Math.max(0, balance - mPrin);
      cumulativeInterest += mInt;

      const d = parseLocal(loan.date);
      d.setMonth(d.getMonth() + m);

      return {
        month: m,
        label: d.toLocaleDateString("en-IN", {
          month: "short",
          year: "numeric",
        }),
        monthlyInterest: mInt,
        cumulativeInterest,
        totalDue: 0,
        principalPart: mPrin,
        balance,
        emiAmount: emi,
      };
    });
  }

  // ── Simple/Compound Schedule Generator ──
  return Array.from({ length: Math.min(totalMonths, 60) }, (_, i) => {
    const m = i + 1;
    let mInt = 0;
    if (loan.itype === "simple") {
      mInt = P * rm;
    } else {
      const prev = m === 1 ? 0 : P * Math.pow(1 + rm, m - 1) - P;
      mInt = P * Math.pow(1 + rm, m) - P - prev;
    }
    const cumulativeInterest = calcInterestForMonths(loan, m);
    const d = parseLocal(loan.date);
    d.setMonth(d.getMonth() + m);

    return {
      month: m,
      label: d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      monthlyInterest: mInt,
      cumulativeInterest,
      totalDue: P + cumulativeInterest,
    };
  });
}

export function daysUntilDue(loan: Loan): number | null {
  if (!loan.return_date) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const ret = parseLocal(loan.return_date);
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
