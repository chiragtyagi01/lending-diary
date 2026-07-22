export type LoanStatus = "active" | "overdue" | "paid";
export type InterestType = "simple" | "compound" | "emi"; // Added "emi"
export type InterestPeriod = "monthly" | "yearly";

export interface Loan {
  id: string;
  user_id: string;
  name: string;
  amount: number;
  date: string;
  return_date: string | null;
  rate: number;
  period: InterestPeriod;
  itype: InterestType;
  status: LoanStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  repayments?: Repayment[];
}

export interface Repayment {
  id: string;
  loan_id: string;
  user_id: string;
  amount: number;
  date: string;
  note: string | null;
  created_at: string;
}

export interface LoanCalc {
  months: number;
  interest: number;
  totalDue: number;
  totalRepaid: number;
  outstanding: number;
  principal: number;
  emiAmount?: number; // Added for EMI tracking
}

// Added for the genMonthlyBreakdown return type used in the Dashboard
export interface BreakdownRow {
  month: number;
  label: string;
  monthlyInterest: number;
  cumulativeInterest: number;
  totalDue: number;
  // Added optional fields specifically for the EMI Amortization schedule
  emiAmount?: number;
  principalPart?: number;
  balance?: number;
}
