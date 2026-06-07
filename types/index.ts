export type LoanStatus = "active" | "overdue" | "paid";
export type InterestType = "simple" | "compound";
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
}
