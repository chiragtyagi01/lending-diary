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
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { useRef } from "react";

import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import { Doughnut, Bar } from "react-chartjs-2";
// Find your lucide-react import and add 'Download'
import { Calendar, AlertCircle, TrendingUp, Download } from "lucide-react";
import Image from "next/image";

// Register Chart.js components
ChartJS.register(
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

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

function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex justify-between gap-3 mb-4">
        <div className="flex-1">
          <div className="h-5 bg-gray-200 dark:bg-gray-800 rounded w-1/3 mb-2" />
          <div className="h-3 bg-gray-100 dark:bg-gray-800/60 rounded w-1/4 mb-3" />
          <div className="flex gap-2">
            <div className="h-5 bg-blue-100 dark:bg-blue-900/20 rounded-full w-16" />
            <div className="h-5 bg-gray-100 dark:bg-gray-800/60 rounded-full w-24" />
          </div>
        </div>
        <div className="flex gap-1.5">
          <div className="w-8 h-8 bg-gray-100 dark:bg-gray-800 rounded-lg" />
          <div className="w-8 h-8 bg-gray-100 dark:bg-gray-800 rounded-lg" />
        </div>
      </div>

      {/* Stats Grid Skeleton */}
      <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="bg-gray-50 dark:bg-gray-800/40 rounded-lg p-2 h-11"
          />
        ))}
      </div>

      {/* Progress Bar Skeleton */}
      <div className="h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full w-full mb-2" />
      <div className="h-3 bg-gray-100 dark:bg-gray-800/60 rounded w-1/4" />
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  // ── Stable supabase client ──
  const supabase = useMemo(() => createClient(), []);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  // const [dark, setDark] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 300);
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

  // ── Infinite Scroll State ──
  const ITEMS_PER_LOAD = 3;
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_LOAD);

  // ── Fix 1: The React Recommended Way to Reset State ──
  // Instead of an Effect, we track the previous values and update during the render cycle
  const [prevSearch, setPrevSearch] = useState(debouncedSearch);
  const [prevSort, setPrevSort] = useState(sort);

  if (debouncedSearch !== prevSearch || sort !== prevSort) {
    setPrevSearch(debouncedSearch);
    setPrevSort(sort);
    setVisibleCount(ITEMS_PER_LOAD); // Resets safely without triggering the warning!
  }

  // ── Fix 2: The Callback Ref Observer ──
  // This guarantees the observer only attaches when the div actually exists on the screen
  const observer = useRef<IntersectionObserver | null>(null);

  const lastElementRef = useCallback((node: HTMLDivElement | null) => {
    // If there's an existing observer, disconnect it
    if (observer.current) observer.current.disconnect();

    // If the tripwire node exists on the screen, attach the observer
    if (node) {
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting) {
            setVisibleCount((prev) => prev + ITEMS_PER_LOAD);
          }
        },
        { rootMargin: "100px" }, // Triggers slightly before they hit the bottom
      );
      observer.current.observe(node);
    }
  }, []);

  // ── Keyboard Navigation: Close Modals on Escape ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showModal) setShowModal(false);
        if (confirmDelete) setConfirmDelete(null); // Instantly clears the ID to close the modal
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showModal, confirmDelete]);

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
  const filtered = useMemo(() => {
    return loans
      .filter((l) =>
        l.name.toLowerCase().includes(debouncedSearch.toLowerCase()),
      )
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
  }, [loans, debouncedSearch, sort]);

  const visibleLoans = filtered.slice(0, visibleCount);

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
    // 1. Snapshot the current state just in case we need to roll back
    const previousLoans = [...loans];

    // 2. Optimistic Update: Instantly remove it from the UI & close the modal
    setLoans((currentLoans) => currentLoans.filter((loan) => loan.id !== id));
    setConfirmDelete(null);

    try {
      // 3. Perform the background database deletion
      const { error } = await supabase
        .from("loans") // Make sure this matches your actual table name!
        .delete()
        .eq("id", id);

      if (error) throw error;

      // If successful, do nothing! The UI is already updated.
    } catch (error) {
      console.error("Error deleting loan:", error);

      // 4. Rollback: If the database failed, put the loan back on the screen
      setLoans(previousLoans);
      alert("Failed to delete the loan. Please try again.");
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

  // ── 6-Month EMI Projection Data ──
  const projectionData = useMemo(() => {
    const labels: string[] = [];
    const data: number[] = [0, 0, 0, 0, 0, 0];
    const now = new Date();

    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      labels.push(
        d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      );
    }

    loans.forEach((loan) => {
      if (loan.itype === "emi" && loan.status !== "paid") {
        const bd = genMonthlyBreakdown(loan);
        bd.forEach((row) => {
          const idx = labels.indexOf(row.label);
          if (idx !== -1 && row.emiAmount) {
            data[idx] += row.emiAmount;
          }
        });
      }
    });

    return { labels, data };
  }, [loans]);

  // ── Chart Configurations (Memoized for Animations) ──
  const doughnutData = useMemo(
    () => ({
      labels: ["Total Principal", "Total Interest Expected"],
      datasets: [
        {
          data: [summary.lent, summary.interest],
          backgroundColor: ["#3b82f6", "#f59e0b"],
          borderWidth: 0,
        },
      ],
    }),
    [summary],
  );

  const barData = useMemo(
    () => ({
      labels: projectionData.labels,
      datasets: [
        {
          label: "Expected EMI Collections (₹)",
          data: projectionData.data,
          backgroundColor: "#10b981",
          borderRadius: 4,
        },
      ],
    }),
    [projectionData],
  );
  const doughnutOptions: ChartOptions<"doughnut"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      // ── Switched to specific 'animations' (plural) targeting the circle sweep ──
      animations: {
        circumference: {
          duration: 1500,
          easing: "easeOutQuart",
          from: 0, // Forces the circle to draw itself from 0 degrees
        },
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#9ca3af", font: { size: 11 } },
        },
      },
    }),
    [],
  );
  const barOptions: ChartOptions<"bar"> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      // ── Switched to specific 'animations' (plural) ──
      animations: {
        y: {
          duration: 1200,
          easing: "easeOutQuart",
          from: 0, // Strictly forces every bar to start at the bottom line
          delay: (context) => context.dataIndex * 150,
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => fmt(ctx.raw as number) } },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: "#9ca3af", font: { size: 11 } },
          grid: { color: "rgba(156, 163, 175, 0.1)" },
          border: { display: false },
        },
        x: {
          ticks: { color: "#9ca3af", font: { size: 11 } },
          grid: { display: false },
          border: { display: false },
        },
      },
    }),
    [],
  );

  // 1. Define the shape of the breakdown rows
  type BreakdownRow = {
    month: number | string;
    label: string;
    monthlyInterest: number;
    emiAmount?: number;
    principalPart?: number;
    balance?: number;
    cumulativeInterest?: number;
    totalDue?: number;
  };

  // 2. Apply the types to the function parameters
  const handleDownloadCSV = (
    loan: { name: string; itype: string },
    breakdown: BreakdownRow[],
  ) => {
    const isEMI = loan.itype === "emi";

    // 1. Set the correct headers based on loan type
    const headers = isEMI
      ? [
          "Month",
          "Date",
          "EMI Amount (Rs)",
          "Principal (Rs)",
          "Interest (Rs)",
          "Balance (Rs)",
        ]
      : [
          "Month",
          "Date",
          "Monthly Interest (Rs)",
          "Cumulative Interest (Rs)",
          "Total Due (Rs)",
        ];

    // 2. Map the breakdown rows to match the headers
    const rows = breakdown.map((row) => {
      if (isEMI) {
        return [
          row.month,
          `"${row.label}"`, // Wrapped in quotes to prevent date commas from breaking CSV columns
          row.emiAmount?.toFixed(2) || 0,
          row.principalPart?.toFixed(2) || 0,
          row.monthlyInterest.toFixed(2),
          row.balance?.toFixed(2) || 0,
        ];
      } else {
        return [
          row.month,
          `"${row.label}"`,
          row.monthlyInterest.toFixed(2),
          // Added ( ... || 0) to guarantee a number is passed to toFixed()
          (row.cumulativeInterest || 0).toFixed(2),
          (row.totalDue || 0).toFixed(2),
        ];
      }
    });

    // 3. Construct the CSV string
    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");

    // 4. Create a Blob and trigger the download
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;

    // Create a clean filename like "Chirag_Tyagi_Breakdown.csv"
    const safeName = loan.name.replace(/[^a-z0-9]/gi, "_").toLowerCase();
    link.setAttribute("download", `${safeName}_loan_schedule.csv`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportAllLoansCSV = () => {
    // 1. Define the columns for the master spreadsheet
    const headers = [
      "Borrower Name",
      "Amount (₹)",
      "Rate (%)",
      "Loan Date",
      "Return Date",
      "Period",
      "Interest Type",
      "Status",
      "Notes",
    ];

    // 2. Map every loan into a row
    const rows = loans.map((loan: Loan) => {
      return [
        `"${loan.name}"`, // Wrapped in quotes in case they have a comma in their name
        loan.amount,
        loan.rate,
        loan.date,
        loan.return_date || "-",
        loan.period,
        loan.itype,
        loan.status,
        `"${(loan.notes || "").replace(/"/g, '""')}"`, // Safely escape notes
      ];
    });

    // 3. Construct and trigger the download
    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;

    // Gives the file a clean name with today's date
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("download", `All_Loans_Export_${dateStr}.csv`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // if (loading) {
  //   return (
  //     <div className="max-w-4xl mx-auto px-4 py-6">
  //       {/* Mock Topbar & Summaries for a smoother transition */}
  //       <div className="flex items-center justify-between mb-6 animate-pulse">
  //         <div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-40" />
  //         <div className="h-9 bg-gray-200 dark:bg-gray-800 rounded-lg w-28" />
  //       </div>
  //       <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 animate-pulse">
  //         {[...Array(4)].map((_, i) => (
  //           <div
  //             key={i}
  //             className="h-20 bg-gray-200 dark:bg-gray-800 rounded-xl"
  //           />
  //         ))}
  //       </div>
  //       {/* Render 3 Skeleton Cards */}
  //       <div className="flex flex-col gap-4">
  //         <SkeletonCard />
  //         <SkeletonCard />
  //         <SkeletonCard />
  //       </div>
  //     </div>
  //   );
  // }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Mock Topbar with 3 Buttons */}
        <div className="flex items-center justify-between mb-6 animate-pulse">
          <div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-32" />
          <div className="flex gap-3">
            <div className="h-9 bg-gray-200 dark:bg-gray-800 rounded-lg w-20" />{" "}
            {/* Sign out */}
            <div className="h-9 bg-blue-100 dark:bg-blue-900/40 rounded-lg w-28" />{" "}
            {/* Add Loan */}
            <div className="h-9 bg-gray-200 dark:bg-gray-800 rounded-lg w-24" />{" "}
            {/* Export */}
          </div>
        </div>

        {/* Mock Summaries */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 animate-pulse">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="h-24 bg-gray-200 dark:bg-gray-800 rounded-xl"
            />
          ))}
        </div>

        {/* Mock Charts (1/3 Pie Chart, 2/3 Bar Chart) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* Pie (Donut) Chart Skeleton */}
          <div className="lg:col-span-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 animate-pulse flex flex-col">
            <div className="h-5 bg-gray-200 dark:bg-gray-800 rounded w-32 mb-8" />
            <div className="flex-1 flex flex-col items-center justify-center">
              {/* CSS Donut Shape */}
              <div className="w-40 h-40 rounded-full border-24 border-gray-100 dark:border-gray-800 mb-6 bg-transparent" />
              {/* Legend lines */}
              <div className="flex flex-col gap-2 items-center w-full">
                <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-24" />
                <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-32" />
              </div>
            </div>
          </div>

          {/* Bar Chart Skeleton */}
          <div className="lg:col-span-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5 animate-pulse flex flex-col">
            <div className="h-5 bg-gray-200 dark:bg-gray-800 rounded w-48 mb-8" />
            <div className="flex-1 flex items-end justify-around gap-4 mt-4 h-48">
              {[80, 60, 95, 50, 75, 90].map((height, i) => (
                <div
                  key={i}
                  className="w-full flex flex-col gap-3 h-full justify-end"
                >
                  {/* The bar */}
                  <div
                    className="w-full bg-gray-200 dark:bg-gray-800 rounded-t-sm"
                    style={{ height: `${height}%` }}
                  />
                  {/* X-axis date label placeholder */}
                  <div className="h-2 bg-gray-100 dark:bg-gray-800/60 rounded w-full mx-auto" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Mock Search/Filter Bar */}
        <div className="flex gap-4 mb-4 animate-pulse">
          <div className="h-10 bg-gray-200 dark:bg-gray-800 rounded-lg flex-1" />
          <div className="h-10 bg-gray-200 dark:bg-gray-800 rounded-lg w-32" />
        </div>

        {/* Render 3 Skeleton Cards (List) */}
        <div className="flex flex-col gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* Topbar */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-2 text-xl font-bold text-blue-600 dark:text-blue-400">
          <Image
            src="/lendingdiary_logo_light.svg" // Make sure you have this file, or use the dark one for both!
            alt="Lending Diary"
            width={180}
            height={50}
            className="block dark:hidden w-auto h-auto"
            priority // Loads the logo instantly
          />

          {/* Dark Mode Logo (Hidden by default, visible in dark mode) */}

          <Image
            src="/lendingdiary_logo_dark.svg"
            alt="Lending Diary"
            width={180}
            height={50}
            className="hidden dark:block"
            priority
          />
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
            className="text-sm text-gray-500 hover:text-red-500 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:cursor-pointer *:transition-all"
          >
            Sign out
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:cursor-pointer transition-all"
          >
            <Plus size={16} /> Add Loan
          </button>
          <button
            onClick={handleExportAllLoansCSV}
            disabled={loans.length === 0} // Disable if there are no loans
            className="flex items-center gap-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-800 transition-all disabled:opacity-50 hover:cursor-pointer"
          >
            <Download size={18} />
            <span className="hidden sm:inline">Export All</span>
          </button>
        </div>
      </div>

      {loans.length === 0 ? (
        // ── Show this if there are no loans ──
        <EmptyState onAddLoan={() => setShowModal(true)} />
      ) : (
        // ── Show this if they have data ──
        <>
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
                <div className={`text-xl font-bold ${s.color}`}>
                  {/* Replaced static fmt(s.val) with the AnimatedNumber component */}
                  <AnimatedNumber value={s.val} formatter={fmt} />
                </div>
              </div>
            ))}
          </div>

          {/* ── Data Visualizations ── */}
          {loans.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {/* Doughnut Chart */}
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 h-64 flex flex-col">
                <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-3 flex items-center gap-2">
                  📊 Portfolio Split
                </h3>
                <div className="flex-1 relative">
                  {/* The key ensures the chart only draws once the total amount is ready */}
                  <Doughnut
                    key={`doughnut-${summary.lent}`}
                    data={doughnutData}
                    options={doughnutOptions}
                  />
                </div>
              </div>

              {/* Bar Chart */}
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 h-64 md:col-span-2 flex flex-col">
                <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-3 flex items-center gap-2">
                  📈 6-Month EMI Projection
                </h3>
                <div className="flex-1 relative">
                  {/* By stringifying the data array as the key, React completely destroys 
        and rebuilds the canvas the moment the actual data arrives, 
        forcing Chart.js to play the animation from scratch! */}
                  <Bar
                    key={JSON.stringify(projectionData.data)}
                    data={barData}
                    options={barOptions}
                  />
                </div>
              </div>
            </div>
          )}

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
              className="text-sm border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 rounded-lg px-3 py-2 outline-none focus:border-blue-500 hover:cursor-pointer"
            >
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="amount-desc">Amount (high)</option>
              <option value="amount-asc">Amount (low)</option>
              <option value="name">Name (A-Z)</option>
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
              {visibleLoans.map((loan) => {
                const c = calcLoan(loan);
                const st = getLoanStatus(loan);
                const days = daysUntilDue(loan);
                const pct =
                  c.totalDue > 0
                    ? Math.min(
                        100,
                        Math.round((c.totalRepaid / c.totalDue) * 100),
                      )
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
                          {loan.return_date
                            ? ` · Due: ${loan.return_date}`
                            : ""}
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
                              {Math.abs(days)} day
                              {Math.abs(days) !== 1 ? "s" : ""} overdue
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
                      {pct}% repaid · {c.months} month
                      {c.months !== 1 ? "s" : ""} elapsed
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
                                    iBefore += (loan.repayments ?? [])[j]
                                      .amount;
                                  const iLeft = Math.max(
                                    0,
                                    c.interest - iBefore,
                                  );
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
                            <Check size={14} /> Fully repaid — no further
                            payments needed
                          </div>
                        )}
                      </div>
                    )}

                    {/* Breakdown Panel */}
                    {panel === "breakdown" && (
                      <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                        <div className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Table size={14} /> Month-wise Breakdown (
                            {loan.itype === "emi"
                              ? "EMI"
                              : loan.itype === "compound"
                                ? "Compound"
                                : "Simple"}{" "}
                            · {loan.period === "yearly" ? "Yearly" : "Monthly"})
                          </div>
                          <button
                            // Changed 'selectedLoan' to 'loan' here:
                            onClick={() =>
                              handleDownloadCSV(loan, genMonthlyBreakdown(loan))
                            }
                            className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/40 rounded-lg transition-colors"
                          >
                            <Download size={16} />
                            Export CSV
                          </button>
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
          {/* 👇 The Infinite Scroll Tripwire 👇 */}
          {visibleCount < filtered.length && (
            <div
              ref={lastElementRef} // 👈 Updated to use the callback ref!
              className="py-8 flex justify-center items-center text-sm text-gray-500 animate-pulse"
            >
              Loading more...
            </div>
          )}
        </>
      )}

      {/* Add/Edit Drawer */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
          {/* Clickable Backdrop with blur */}
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
            onClick={() => setShowModal(false)}
          />

          {/* Drawer Panel */}
          <div className="relative w-full max-w-md bg-white dark:bg-gray-900 h-full shadow-2xl flex flex-col border-l border-gray-200 dark:border-gray-800 animate-in slide-in-from-right duration-300">
            {/* Scrollable content area */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {editLoan ? "Edit Loan" : "Add Loan"}
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex flex-col gap-5">
                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1.5">
                    Borrower Name *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={form.name}
                    placeholder="Full name"
                    onChange={(e) => updateForm("name", e.target.value)}
                    className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {[
                    {
                      key: "amount" as const,
                      label: "Amount (₹) *",
                      type: "number",
                      placeholder: "0",
                    },
                    {
                      key: "rate" as const,
                      label: "Interest Rate (%) *",
                      type: "number",
                      placeholder: "2",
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
                  ].map((f) => (
                    <div key={f.key}>
                      <label className="text-xs font-medium text-gray-500 block mb-1.5">
                        {f.label}
                      </label>
                      <input
                        type={f.type}
                        value={form[f.key]}
                        placeholder={f.placeholder}
                        onChange={(e) => updateForm(f.key, e.target.value)}
                        className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500 transition-colors"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-4">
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
                    <div
                      key={f.key}
                      className={f.key === "status" ? "col-span-2" : ""}
                    >
                      <label className="text-xs font-medium text-gray-500 block mb-1.5">
                        {f.label}
                      </label>
                      <select
                        value={form[f.key]}
                        onChange={(e) => updateForm(f.key, e.target.value)}
                        className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500 transition-colors"
                      >
                        {f.opts.map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1.5">
                    Notes
                  </label>
                  <textarea
                    value={form.notes}
                    onChange={(e) => updateForm("notes", e.target.value)}
                    rows={3}
                    placeholder="Optional notes…"
                    className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500 resize-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Fixed footer for action buttons */}
            <div className="p-5 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="px-5 py-2 text-sm font-medium rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={saveLoan}
                disabled={saving}
                className="px-6 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors"
              >
                {saving ? "Saving…" : "Save Loan"}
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

interface AnimatedNumberProps {
  value: number;
  duration?: number;
  formatter?: (val: number) => string;
}

function AnimatedNumber({
  value,
  duration = 1200,
  formatter = (val) => val.toFixed(2),
}: AnimatedNumberProps) {
  // ── Removed 'React.' prefix here ──
  const [displayValue, setDisplayValue] = useState(0);

  // ── Removed 'React.' prefix here ──
  useEffect(() => {
    let startTime: number | null = null;
    let animationFrameId: number;

    const animate = (currentTime: number) => {
      if (startTime === null) startTime = currentTime;
      const progress = Math.min((currentTime - startTime) / duration, 1);

      // easeOutQuart formula for a smooth slowdown at the end
      const easeOut = 1 - Math.pow(1 - progress, 4);

      setDisplayValue(value * easeOut);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animate);
      } else {
        setDisplayValue(value); // Snap exactly to the target number
      }
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(animationFrameId);
  }, [value, duration]);

  return <>{formatter(displayValue)}</>;
}

// Paste at the bottom of app/page.tsx
function EmptyState({ onAddLoan }: { onAddLoan: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-white dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-700 rounded-2xl my-8">
      <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-full mb-4 text-3xl">
        📁
      </div>
      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
        No loans tracked yet
      </h3>
      <p className="text-gray-500 dark:text-gray-400 max-w-sm mb-6 mx-auto">
        Keep track of money you have lent out, monitor interest, and manage expected return dates all in one place.
      </p>
      <button
        onClick={onAddLoan}
        className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 transition-all shadow-sm mx-auto"
      >
        ➕ Add Your First Loan
      </button>
    </div>
  );
}