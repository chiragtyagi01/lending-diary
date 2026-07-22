"use client";
import {
  useEffect,
  useState,
  useCallback,
  // useLayoutEffect,
  useMemo,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { Loan, Repayment } from "@/types";
import {
  calcLoan,
  getLoanStatus,
  daysUntilDue,
  fmt,
  genMonthlyBreakdown,
} from "@/lib/calculations";
import {
  Plus,
  Search,
  // Moon,
  // Sun,
  History,
  Table,
  Pencil,
  Trash2,
  AlertTriangle,
  Clock,
  Check,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {toast} from "sonner";

type SortKey =
  | "date-desc"
  | "date-asc"
  | "amount-desc"
  | "amount-asc"
  | "name"
  | "status";

interface FormState {
  name: string;
  amount: string;
  date: string;
  return_date: string;
  rate: string;
  period: string;
  itype: string;
  status: string;
  notes: string;
}

interface RepayInput {
  amount: string;
  date: string;
  note: string;
}

export default function Dashboard() {
  const router = useRouter();
  // ── Stable supabase client ──
  const supabase = useMemo(() => createClient(), []);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  // const [dark, setDark] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("date-desc");
  const [showModal, setShowModal] = useState(false);
  const [editLoan, setEditLoan] = useState<Loan | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [openPanels, setOpenPanels] = useState<
    Record<string, "repay" | "breakdown" | null>
  >({});
  const [repayInputs, setRepayInputs] = useState<Record<string, RepayInput>>(
    {},
  );
  // const [repayError, setRepayError] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>({
    name: "",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    return_date: "",
    rate: "",
    period: "monthly",
    itype: "simple",
    status: "active",
    notes: "",
  });

  // // ── Theme ──
  // useLayoutEffect(() => {
  //   const saved = localStorage.getItem("ld_dark") === "true";
  //   document.documentElement.classList.toggle("dark", saved);
  //   setDark(saved);
  // }, []);

  // const toggleDark = useCallback(() => {
  //   setDark((prev) => {
  //     const next = !prev;
  //     document.documentElement.classList.toggle("dark", next);
  //     localStorage.setItem("ld_dark", String(next));
  //     return next;
  //   });
  // }, []);

  // ── Fetch loans ──
  const fetchLoans = useCallback(async () => {
    const { data: loansData, error: loansError } = await supabase
      .from("loans")
      .select("*")
      .order("created_at", { ascending: false });
    if (loansError || !loansData) {
      setLoading(false);
      return;
    }

    const { data: repData } = await supabase
      .from("repayments")
      .select("*")
      .order("date", { ascending: true });

    const withReps: Loan[] = loansData.map((l: Loan) => ({
      ...l,
      repayments: (repData ?? []).filter((r: Repayment) => r.loan_id === l.id),
    }));
    setLoans(withReps);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchLoans();
  }, [fetchLoans]);

  // ── Sign out ──
  const signOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  // ── Summary ──
  const summary = loans.reduce(
    (acc, l) => {
      const c = calcLoan(l);
      acc.lent += c.principal;
      acc.outstanding += c.outstanding;
      acc.interest += c.interest;
      acc.repaid += c.totalRepaid;
      return acc;
    },
    { lent: 0, outstanding: 0, interest: 0, repaid: 0 },
  );

  // ── Filter + sort ──
  const filtered = loans
    .filter((l) => l.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === "date-desc")
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      if (sort === "date-asc")
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      if (sort === "amount-desc") return b.amount - a.amount;
      if (sort === "amount-asc") return a.amount - b.amount;
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "status") {
        const o: Record<string, number> = {
          overdue: 0,
          soon: 1,
          active: 2,
          paid: 3,
        };
        return o[getLoanStatus(a)] - o[getLoanStatus(b)];
      }
      return 0;
    });

  // ── Modal helpers ──
  const openAdd = () => {
    setEditLoan(null);
    setForm({
      name: "",
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      return_date: "",
      rate: "",
      period: "monthly",
      itype: "simple",
      status: "active",
      notes: "",
    });
    setShowModal(true);
  };

  const openEdit = (l: Loan) => {
    setEditLoan(l);
    setForm({
      name: l.name,
      amount: String(l.amount),
      date: l.date,
      return_date: l.return_date ?? "",
      rate: String(l.rate),
      period: l.period,
      itype: l.itype,
      status: l.status,
      notes: l.notes ?? "",
    });
    setShowModal(true);
  };

  const updateForm = (key: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // ── Save loan ──
  const saveLoan = async () => {
    if (!form.name.trim()) return toast.error("Enter borrower name");
    if (!form.amount || parseFloat(form.amount) <= 0)
      return toast.error("Enter a valid amount");
    if (!form.date) return toast.error("Select a loan date");
    if (!form.rate || parseFloat(form.rate) < 0)
      return toast.error("Enter a valid interest rate");

    // EMI requires a return date to calculate tenure
    if (form.itype === "emi" && !form.return_date) {
      return toast.error(
        "Please select a Return Date. EMI requires an end date to calculate the tenure.",
      );
    }

    setSaving(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        toast.error("You must be logged in to save a loan.");
        setSaving(false);
        return;
      }

      const payload = {
        user_id: user.id,
        name: form.name.trim(),
        amount: parseFloat(form.amount),
        date: form.date,
        return_date: form.return_date || null,
        rate: parseFloat(form.rate),
        period: form.period,
        itype: form.itype,
        status: form.status,
        notes: form.notes.trim() || null,
      };

      let dbError;

      if (editLoan) {
        const { error } = await supabase
          .from("loans")
          .update(payload)
          .eq("id", editLoan.id);
        dbError = error;
      } else {
        const { error } = await supabase.from("loans").insert(payload);
        dbError = error;
      }

      if (dbError) throw dbError; // Pass it to the catch block

      toast.success(
        editLoan ? "Loan updated successfully" : "Loan added successfully",
      );
      setShowModal(false);
      fetchLoans();
    } catch (error) {
      console.error("Supabase Error:", error);
      const message = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to save: ${message}`);
    } finally {
      // This ensures saving state resets even if it errors out
      setSaving(false);
    }
  };

  // ── Delete loan ──
  const deleteLoan = async (id: string) => {
    try {
      const { error: repError } = await supabase
        .from("repayments")
        .delete()
        .eq("loan_id", id);
      if (repError) throw repError;

      const { error: loanError } = await supabase
        .from("loans")
        .delete()
        .eq("id", id);
      if (loanError) throw loanError;

      toast.success("Loan deleted successfully");
      setConfirmDelete(null);
      fetchLoans();
    } catch (error) {
      console.error("Delete Error:", error);
      const message = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete: ${message}`);
    }
  };
  // ── Repayment helpers ──
  const getRI = (id: string): RepayInput =>
    repayInputs[id] ?? {
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      note: "",
    };

  const updateRI = (id: string, key: keyof RepayInput, value: string) =>
    setRepayInputs((prev) => ({
      ...prev,
      [id]: { ...getRI(id), [key]: value },
    }));

  const addRepayment = async (loan: Loan) => {
    const ri = getRI(loan.id);
    const c = calcLoan(loan);
    const amt = parseFloat(ri.amount);

    if (!amt || amt <= 0) return toast.error("Enter a valid amount");
    if (amt > c.outstanding + 0.01)
      return toast.error(`Max allowed: ${fmt(c.outstanding)}`);
    if (!ri.date) return toast.error("Select a date");
    if (new Date(ri.date) > new Date())
      return toast.error("Date cannot be in the future");
    if (new Date(ri.date) < new Date(loan.date))
      return toast.error("Date cannot be before loan date");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        toast.error("You must be logged in.");
        return;
      }

      const insertAmt = Math.round(amt * 100) / 100;

      const { error } = await supabase.from("repayments").insert({
        loan_id: loan.id,
        user_id: user.id,
        amount: insertAmt,
        date: ri.date,
        note: ri.note.trim() || null,
      });

      if (error) throw error;

      // Create a mock repayment to check if this pays off the loan
      const mockRep: Repayment = {
        id: "",
        loan_id: loan.id,
        user_id: user.id,
        amount: insertAmt,
        date: ri.date,
        note: ri.note,
        created_at: "",
      };

      const newC = calcLoan({
        ...loan,
        repayments: [...(loan.repayments ?? []), mockRep],
      });

      if (newC.outstanding <= 0.005) {
        const { error: updateErr } = await supabase
          .from("loans")
          .update({ status: "paid" })
          .eq("id", loan.id);
        if (updateErr) throw updateErr;
        toast.success("Loan fully repaid! 🎉");
      } else {
        toast.success("Repayment added successfully");
      }

      // Reset local inputs
      setRepayInputs((prev) => ({
        ...prev,
        [loan.id]: {
          amount: "",
          date: new Date().toISOString().slice(0, 10),
          note: "",
        },
      }));

      await fetchLoans();
      setOpenPanels((prev) => ({ ...prev, [loan.id]: "repay" }));
    } catch (error) {
      console.error("Repayment Error:", error);
      const message = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to add repayment: ${message}`);
    }
  };

  const deleteRepayment = async (loan: Loan, repId: string) => {
    try {
      const { error } = await supabase
        .from("repayments")
        .delete()
        .eq("id", repId);
      if (error) throw error;

      if (loan.status === "paid") {
        const { error: updateErr } = await supabase
          .from("loans")
          .update({ status: "active" })
          .eq("id", loan.id);
        if (updateErr) throw updateErr;
      }

      toast.success("Repayment deleted");
      await fetchLoans();
      setOpenPanels((prev) => ({ ...prev, [loan.id]: "repay" }));
    } catch (error) {
      console.error("Delete Repayment Error:", error);
      const message = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete repayment: ${message}`);
    }
  };

  const togglePanel = (id: string, panel: "repay" | "breakdown") =>
    setOpenPanels((prev) => ({
      ...prev,
      [id]: prev[id] === panel ? null : panel,
    }));

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400 text-lg animate-pulse">
          Loading your diary…
        </div>
      </div>
    );

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* Topbar */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-2 text-xl font-bold text-blue-600 dark:text-blue-400">
          <span>📒</span> Lending Diary
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* <button
            onClick={toggleDark}
            className="p-2 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button> */}
          <button
            onClick={signOut}
            className="text-sm text-gray-500 hover:text-red-500 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
          >
            Sign out
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            <Plus size={16} /> Add Loan
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          {
            label: "Total Lent",
            val: summary.lent,
            color: "text-blue-600 dark:text-blue-400",
          },
          {
            label: "Outstanding",
            val: summary.outstanding,
            color: "text-red-600 dark:text-red-400",
          },
          {
            label: "Interest Earned",
            val: summary.interest,
            color: "text-green-700 dark:text-green-400",
          },
          {
            label: "Total Repaid",
            val: summary.repaid,
            color: "text-gray-700 dark:text-gray-300",
          },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4"
          >
            <div className="text-xs text-gray-400 mb-1">{s.label}</div>
            <div className={`text-xl font-bold ${s.color}`}>{fmt(s.val)}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <div className="flex-1 min-w-48 relative">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name…"
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
        >
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="amount-desc">Amount (high)</option>
          <option value="amount-asc">Amount (low)</option>
          <option value="name">Name (A–Z)</option>
          <option value="status">Status</option>
        </select>
      </div>

      {/* Empty state */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <div className="text-5xl mb-4">📒</div>
          <p className="text-lg font-medium text-gray-500">
            {loans.length ? "No results found" : "No loans yet"}
          </p>
          <p className="text-sm">
            {loans.length
              ? "Try a different search"
              : 'Click "Add Loan" to get started'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filtered.map((loan) => {
            const c = calcLoan(loan);
            const st = getLoanStatus(loan);
            const days = daysUntilDue(loan);
            const pct =
              c.totalDue > 0
                ? Math.min(100, Math.round((c.totalRepaid / c.totalDue) * 100))
                : 0;
            const panel = openPanels[loan.id] ?? null;
            const ri = getRI(loan.id);
            const bdRows = genMonthlyBreakdown(loan);
            const borderColor =
              st === "overdue"
                ? "border-l-red-500"
                : st === "soon"
                  ? "border-l-yellow-400"
                  : "border-l-transparent";

            return (
              <div
                key={loan.id}
                className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 border-l-4 ${borderColor} rounded-xl p-5`}
              >
                {/* Card header */}
                <div className="flex justify-between gap-3 mb-3">
                  <div>
                    <div className="text-lg font-semibold">{loan.name}</div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      Loaned: {loan.date}
                      {loan.return_date ? ` · Due: ${loan.return_date}` : ""}
                    </div>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {st === "overdue" && (
                        <span className="flex items-center gap-1 text-xs font-semibold bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse inline-block" />
                          Overdue
                        </span>
                      )}
                      {st === "paid" && (
                        <span className="flex items-center gap-1 text-xs font-semibold bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400 px-2 py-0.5 rounded-full">
                          <Check size={11} />
                          Paid in Full
                        </span>
                      )}
                      {st === "soon" && (
                        <span className="flex items-center gap-1 text-xs font-semibold bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse inline-block" />
                          Due Soon
                        </span>
                      )}
                      {st === "active" && (
                        <span className="flex items-center gap-1 text-xs font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                      {st === "overdue" && days !== null && (
                        <span className="flex items-center gap-1 text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full">
                          <AlertTriangle size={11} />
                          {Math.abs(days)} day{Math.abs(days) !== 1 ? "s" : ""}{" "}
                          overdue
                        </span>
                      )}
                      {st === "soon" && days !== null && (
                        <span className="flex items-center gap-1 text-xs bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 px-2 py-0.5 rounded-full">
                          <Clock size={11} />
                          {days === 0
                            ? "Due today"
                            : `Due in ${days} day${days !== 1 ? "s" : ""}`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1.5 items-center justify-end">
                    <button
                      onClick={() => togglePanel(loan.id, "repay")}
                      title="Repayments"
                      className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
                    >
                      <History size={20} />
                    </button>
                    <button
                      onClick={() => togglePanel(loan.id, "breakdown")}
                      title="Breakdown"
                      className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
                    >
                      <Table size={20} />
                    </button>
                    <button
                      onClick={() => openEdit(loan)}
                      title="Edit"
                      className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
                    >
                      <Pencil size={20} />
                    </button>
                    <button
                      onClick={() => setConfirmDelete(loan.id)}
                      title="Delete"
                      className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-500 hover:text-red-500"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-3">
                  {(
                    [
                      {
                        l: "Principal",
                        v: fmt(c.principal),
                        c: "text-blue-600 dark:text-blue-400",
                      },
                      {
                        l: `Rate/${loan.period === "yearly" ? "yr" : "mo"} (${loan.itype === "compound" ? "CI" : "SI"})`,
                        v: `${loan.rate}%`,
                        c: "",
                      },
                      {
                        l: "Interest",
                        v: fmt(c.interest),
                        c: "text-amber-600 dark:text-amber-400",
                      },
                      { l: "Total Due", v: fmt(c.totalDue), c: "" },
                      {
                        l: "Repaid",
                        v: fmt(c.totalRepaid),
                        c: "text-green-600 dark:text-green-400",
                      },
                      {
                        l: "Outstanding",
                        v: fmt(c.outstanding),
                        c: "text-red-600 dark:text-red-400",
                      },
                    ] as const
                  ).map((s) => (
                    <div
                      key={s.l}
                      className="bg-gray-50 dark:bg-gray-800 rounded-lg p-2"
                    >
                      <div className="text-xs text-gray-400 mb-0.5 leading-tight">
                        {s.l}
                      </div>
                      <div className={`text-sm font-semibold ${s.c}`}>
                        {s.v}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Progress bar */}
                <div className="h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden mb-1">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-xs text-gray-400 mb-1">
                  {pct}% repaid · {c.months} month{c.months !== 1 ? "s" : ""}{" "}
                  elapsed
                </div>
                {loan.notes && (
                  <div className="text-xs text-gray-500 italic mt-1">
                    {loan.notes}
                  </div>
                )}

                {/* Repayment Panel */}
                {panel === "repay" && (
                  <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-3 flex items-center gap-2">
                      <History size={14} /> Repayment History
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
                      {(
                        [
                          {
                            l: "Total Repaid",
                            v: fmt(c.totalRepaid),
                            c: "text-green-600",
                          },
                          {
                            l: "Interest Covered",
                            v: fmt(Math.min(c.interest, c.totalRepaid)),
                            c: "text-amber-600",
                          },
                          {
                            l: "Principal Covered",
                            v: fmt(Math.max(0, c.totalRepaid - c.interest)),
                            c: "text-blue-600",
                          },
                          {
                            l: "Still Outstanding",
                            v: fmt(c.outstanding),
                            c: "text-red-600",
                          },
                        ] as const
                      ).map((s) => (
                        <div
                          key={s.l}
                          className="bg-gray-50 dark:bg-gray-800 rounded-lg p-2"
                        >
                          <div className="text-xs text-gray-400 mb-0.5">
                            {s.l}
                          </div>
                          <div className={`text-sm font-semibold ${s.c}`}>
                            {s.v}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden mb-3">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                            <th className="text-left px-3 py-2 text-xs text-gray-400 font-medium">
                              Date
                            </th>
                            <th className="text-left px-3 py-2 text-xs text-gray-400 font-medium">
                              Note
                            </th>
                            <th className="text-left px-3 py-2 text-xs text-gray-400 font-medium">
                              Type
                            </th>
                            <th className="text-right px-3 py-2 text-xs text-gray-400 font-medium">
                              Amount
                            </th>
                            <th className="px-2 py-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {(loan.repayments ?? []).length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="text-center py-4 text-gray-400 text-xs"
                              >
                                No repayments yet
                              </td>
                            </tr>
                          ) : (
                            (loan.repayments ?? []).map((r, i) => {
                              let iBefore = 0;
                              for (let j = 0; j < i; j++)
                                iBefore += (loan.repayments ?? [])[j].amount;
                              const iLeft = Math.max(0, c.interest - iBefore);
                              const iPaid = Math.min(r.amount, iLeft);
                              const pPaid = r.amount - iPaid;
                              const type =
                                iPaid > 0 && pPaid > 0
                                  ? "P+I"
                                  : iPaid > 0
                                    ? "Interest"
                                    : "Principal";
                              const tc =
                                iPaid > 0 && pPaid > 0
                                  ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                                  : iPaid > 0
                                    ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                                    : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400";
                              return (
                                <tr
                                  key={r.id}
                                  className="border-b border-gray-100 dark:border-gray-800 last:border-none hover:bg-gray-50 dark:hover:bg-gray-800/50"
                                >
                                  <td className="px-3 py-2 text-xs">
                                    {r.date}
                                  </td>
                                  <td className="px-3 py-2 text-xs text-gray-400">
                                    {r.note || "—"}
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${tc}`}
                                    >
                                      {type}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-right text-xs font-semibold text-green-600 dark:text-green-400">
                                    {fmt(r.amount)}
                                  </td>
                                  <td className="px-2 py-2 text-center">
                                    <button
                                      onClick={() =>
                                        deleteRepayment(loan, r.id)
                                      }
                                      className="text-gray-300 hover:text-red-500 p-0.5 rounded"
                                    >
                                      <X size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                    {c.outstanding > 0 ? (
                      <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3">
                        <div className="text-xs font-medium text-gray-500 mb-2">
                          Record New Repayment
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">
                              Amount (max {fmt(c.outstanding)})
                            </label>
                            <input
                              type="number"
                              value={ri.amount}
                              min={0}
                              max={c.outstanding}
                              onChange={(e) =>
                                updateRI(loan.id, "amount", e.target.value)
                              }
                              className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg px-3 py-1.5 outline-none focus:border-blue-500"
                              placeholder="0"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">
                              Date
                            </label>
                            <input
                              type="date"
                              value={ri.date}
                              max={new Date().toISOString().slice(0, 10)}
                              onChange={(e) =>
                                updateRI(loan.id, "date", e.target.value)
                              }
                              className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg px-3 py-1.5 outline-none focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="text-xs text-gray-400 block mb-1">
                              Note (optional)
                            </label>
                            <input
                              type="text"
                              value={ri.note}
                              onChange={(e) =>
                                updateRI(loan.id, "note", e.target.value)
                              }
                              className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg px-3 py-1.5 outline-none focus:border-blue-500"
                              placeholder="e.g. Cash, UPI"
                            />
                          </div>
                          <div className="flex items-end">
                            <button
                              onClick={() => addRepayment(loan)}
                              className="w-full flex items-center justify-center gap-1 bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-3 py-1.5 rounded-lg"
                            >
                              <Plus size={14} /> Add
                            </button>
                          </div>
                        </div>
                        {/* {repayError[loan.id] && (
                          <p className="text-xs text-red-500 mt-2">
                            ⚠ {repayError[loan.id]}
                          </p>
                        )} */}
                      </div>
                    ) : (
                      <div className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 text-sm px-4 py-2 rounded-lg flex items-center gap-2">
                        <Check size={14} /> Fully repaid — no further payments
                        needed
                      </div>
                    )}
                  </div>
                )}

                {/* Breakdown Panel */}
                {panel === "breakdown" && (
                  <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-3 flex items-center gap-2">
                      <Table size={14} /> Month-wise Breakdown (
                      {loan.itype === "emi"
                        ? "EMI"
                        : loan.itype === "compound"
                          ? "Compound"
                          : "Simple"}{" "}
                      · {loan.period === "yearly" ? "Yearly" : "Monthly"})
                    </div>
                    {bdRows.length === 0 ? (
                      <p className="text-xs text-gray-400">
                        Loan just started — check back next month.
                      </p>
                    ) : (
                      <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                        {loan.itype === "emi" ? (
                          // ── EMI AMORTIZATION SCHEDULE ──
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
                              <tr className="border-b border-gray-200 dark:border-gray-700">
                                <th className="text-left px-3 py-2 text-gray-400 font-medium">
                                  Month
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  EMI
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Principal
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Interest
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Balance
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {bdRows.map((r) => (
                                <tr
                                  key={r.month}
                                  className="border-b border-gray-100 dark:border-gray-800 last:border-none hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                  <td className="px-3 py-2">{r.label}</td>
                                  <td className="px-3 py-2 text-right font-medium">
                                    {fmt(r.emiAmount ?? 0)}
                                  </td>
                                  <td className="px-3 py-2 text-right text-blue-600 dark:text-blue-400">
                                    {fmt(r.principalPart ?? 0)}
                                  </td>
                                  <td className="px-3 py-2 text-right text-amber-600 dark:text-amber-400">
                                    {fmt(r.monthlyInterest)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold">
                                    {fmt(r.balance ?? 0)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          // ── SIMPLE/COMPOUND SCHEDULE ──
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
                              <tr className="border-b border-gray-200 dark:border-gray-700">
                                <th className="text-left px-3 py-2 text-gray-400 font-medium">
                                  #
                                </th>
                                <th className="text-left px-3 py-2 text-gray-400 font-medium">
                                  Month
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Monthly Interest
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Total Interest
                                </th>
                                <th className="text-right px-3 py-2 text-gray-400 font-medium">
                                  Total Due
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {bdRows.map((r) => (
                                <tr
                                  key={r.month}
                                  className="border-b border-gray-100 dark:border-gray-800 last:border-none hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                  <td className="px-3 py-2">{r.month}</td>
                                  <td className="px-3 py-2">{r.label}</td>
                                  <td className="px-3 py-2 text-right text-amber-600 dark:text-amber-400">
                                    {fmt(r.monthlyInterest)}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {fmt(r.cumulativeInterest)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold">
                                    {fmt(r.totalDue)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold">
                {editLoan ? "Edit Loan" : "Add Loan"}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs text-gray-500 block mb-1">
                  Borrower Name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  placeholder="Full name"
                  onChange={(e) => updateForm("name", e.target.value)}
                  className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
              {[
                {
                  key: "amount" as const,
                  label: "Amount (₹) *",
                  type: "number",
                  placeholder: "0",
                },
                {
                  key: "date" as const,
                  label: "Loan Date *",
                  type: "date",
                  placeholder: "",
                },
                {
                  key: "return_date" as const,
                  label: "Return Date",
                  type: "date",
                  placeholder: "",
                },
                {
                  key: "rate" as const,
                  label: "Interest Rate (%) *",
                  type: "number",
                  placeholder: "2",
                },
              ].map((f) => (
                <div key={f.key}>
                  <label className="text-xs text-gray-500 block mb-1">
                    {f.label}
                  </label>
                  <input
                    type={f.type}
                    value={form[f.key]}
                    placeholder={f.placeholder}
                    onChange={(e) => updateForm(f.key, e.target.value)}
                    className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              ))}
              {[
                {
                  key: "period" as const,
                  label: "Period",
                  opts: [
                    ["monthly", "Monthly"],
                    ["yearly", "Yearly"],
                  ] as [string, string][],
                },
                {
                  key: "itype" as const,
                  label: "Interest Type",
                  opts: [
                    ["simple", "Simple Interest"],
                    ["compound", "Compound Interest"],
                    ["emi", "EMI (Fixed Installments)"],
                  ] as [string, string][],
                },
                {
                  key: "status" as const,
                  label: "Status",
                  opts: [
                    ["active", "Active"],
                    ["overdue", "Overdue"],
                    ["paid", "Paid in Full"],
                  ] as [string, string][],
                },
              ].map((f) => (
                <div key={f.key}>
                  <label className="text-xs text-gray-500 block mb-1">
                    {f.label}
                  </label>
                  <select
                    value={form[f.key]}
                    onChange={(e) => updateForm(f.key, e.target.value)}
                    className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
                  >
                    {f.opts.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <div className="col-span-2">
                <label className="text-xs text-gray-500 block mb-1">
                  Notes
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) => updateForm("notes", e.target.value)}
                  rows={2}
                  placeholder="Optional notes…"
                  className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 outline-none focus:border-blue-500 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
              <button
                onClick={saveLoan}
                disabled={saving}
                className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="text-3xl mb-3">🗑️</div>
            <p className="font-semibold text-lg mb-1">Delete this loan?</p>
            <p className="text-sm text-gray-400 mb-5">
              All repayment history will also be deleted. This cannot be undone.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteLoan(confirmDelete)}
                className="px-4 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
