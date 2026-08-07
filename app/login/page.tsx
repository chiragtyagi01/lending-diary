"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { toast } from "sonner"; // <-- Added Sonner
import Image from "next/image";

type Mode = "login" | "signup" | "forgot";

export default function LoginPage() {
  const supabase = createClient();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<Mode>("login");

  const switchMode = (m: Mode) => {
    setMode(m);
  };

  const handleSubmit = async () => {
    if (!email.trim()) return toast.error("Please enter your email");

    // ── Forgot password ──
    if (mode === "forgot") {
      setLoading(true);
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
        },
      );
      setLoading(false);

      if (error) return toast.error(error.message);

      toast.success("Password reset email sent! Check your inbox.");
      return;
    }

    if (!password) return toast.error("Please enter your password");
    if (password.length < 6)
      return toast.error("Password must be at least 6 characters");

    setLoading(true);

    // ── Sign up ──
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      setLoading(false);

      if (error) return toast.error(error.message);

      toast.success("Account created! You can now sign in.");
      switchMode("login");
      return;
    }

    // ── Sign in ──
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);

    if (error) return toast.error(error.message);

    if (data.session) {
      toast.success("Welcome back!");
      router.push("/");
      router.refresh();
    } else {
      toast.error("No session returned. Please try again.");
    }
  };

  const handleGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });

    if (error) toast.error(error.message);
  };

  // return (
  //   <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 px-4">
  //     <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-8 w-full max-w-md">
  //       {/* Header */}
  //       <div className="text-center mb-8 flex flex-col items-center">
          
  //         <Image
  //           src="/lendingdiary_logo_dark.svg"
  //           alt="Lending Diary Logo"
  //           width={180}
  //           height={50}
  //           className="mx-auto ml-25 mb-4 w-auto h-auto" // mx-auto centers the image
  //           priority
  //         />

  //         <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
  //           Track your loans, effortlessly
  //         </p>
  //       </div>

  //       {/* Tabs — only show for login/signup */}
  //       {mode !== "forgot" && (
  //         <div className="flex mb-6 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
  //           <button
  //             onClick={() => switchMode("login")}
  //             className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${mode === "login" ? "bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white" : "text-gray-500"}`}
  //           >
  //             Sign In
  //           </button>
  //           <button
  //             onClick={() => switchMode("signup")}
  //             className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${mode === "signup" ? "bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white" : "text-gray-500"}`}
  //           >
  //             Sign Up
  //           </button>
  //         </div>
  //       )}

  //       {/* Forgot password header */}
  //       {mode === "forgot" && (
  //         <div className="mb-6">
  //           <button
  //             onClick={() => switchMode("login")}
  //             className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 mb-4"
  //           >
  //             ← Back to sign in
  //           </button>
  //           <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
  //             Forgot your password?
  //           </h2>
  //           <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
  //             Enter your email and we will send you a reset link.
  //           </p>
  //         </div>
  //       )}

  //       {/* Form */}
  //       <div className="flex flex-col gap-3">
  //         <div>
  //           <label className="text-xs text-gray-500 block mb-1">Email</label>
  //           <input
  //             type="email"
  //             value={email}
  //             onChange={(e) => setEmail(e.target.value)}
  //             placeholder="you@example.com"
  //             className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500"
  //           />
  //         </div>

  //         {mode !== "forgot" && (
  //           <div>
  //             <div className="flex items-center justify-between mb-1">
  //               <label className="text-xs text-gray-500">Password</label>
  //               {mode === "login" && (
  //                 <button
  //                   onClick={() => switchMode("forgot")}
  //                   className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
  //                 >
  //                   Forgot password?
  //                 </button>
  //               )}
  //             </div>
  //             <input
  //               type="password"
  //               value={password}
  //               onChange={(e) => setPassword(e.target.value)}
  //               placeholder="••••••••"
  //               onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
  //               className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:border-blue-500"
  //             />
  //           </div>
  //         )}

  //         {/* Submit button */}
  //         <button
  //           onClick={handleSubmit}
  //           disabled={loading}
  //           className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg text-sm disabled:opacity-50 transition-all mt-1"
  //         >
  //           {loading
  //             ? "Please wait…"
  //             : mode === "login"
  //               ? "Sign In"
  //               : mode === "signup"
  //                 ? "Create Account"
  //                 : "Send Reset Link"}
  //         </button>

  //         {/* Google OAuth — only on login/signup */}
  //         {mode !== "forgot" && (
  //           <>
  //             <div className="relative my-1">
  //               <div className="absolute inset-0 flex items-center">
  //                 <div className="w-full border-t border-gray-200 dark:border-gray-700" />
  //               </div>
  //               <div className="relative flex justify-center">
  //                 <span className="bg-white dark:bg-gray-900 px-3 text-xs text-gray-400">
  //                   or
  //                 </span>
  //               </div>
  //             </div>
  //             <button
  //               onClick={handleGoogle}
  //               className="w-full flex items-center justify-center gap-3 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium py-2.5 rounded-lg text-sm transition-all"
  //             >
  //               <svg width="18" height="18" viewBox="0 0 48 48">
  //                 <path
  //                   fill="#EA4335"
  //                   d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
  //                 />
  //                 <path
  //                   fill="#4285F4"
  //                   d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
  //                 />
  //                 <path
  //                   fill="#FBBC05"
  //                   d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
  //                 />
  //                 <path
  //                   fill="#34A853"
  //                   d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
  //                 />
  //               </svg>
  //               Continue with Google
  //             </button>
  //           </>
  //         )}
  //       </div>
  //     </div>
  //   </div>
  // );
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 px-4">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8 flex flex-col items-center">
          <Image
            src="/lendingdiary_logo_dark.svg"
            alt="Lending Diary Logo"
            width={180}
            height={50}
            className="mx-auto mb-4 ml-28 w-auto h-auto"
            priority
          />
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Track your loans, effortlessly
          </p>
        </div>

        {/* Tabs — only show for login/signup */}
        {mode !== "forgot" && (
          <div className="flex mb-6 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
            <button
              onClick={() => switchMode("login")}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset ${mode === "login" ? "bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:cursor-pointer"}`}
            >
              Sign In
            </button>
            <button
              onClick={() => switchMode("signup")}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset ${mode === "signup" ? "bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:cursor-pointer"}`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Forgot password header */}
        {mode === "forgot" && (
          <div className="mb-6">
            <button
              onClick={() => switchMode("login")}
              className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1 hover:cursor-pointer"
            >
              ← Back to sign in
            </button>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white hover:cursor-pointer">
              Forgot your password?
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Enter your email and we will send you a reset link.
            </p>
          </div>
        )}

        {/* ── NEW: Semantic Form Wrapper ── */}
        <form
          onSubmit={(e) => {
            e.preventDefault(); // Prevents the page from refreshing on enter
            handleSubmit();
          }}
          className="flex flex-col gap-3"
        >
          {/* Email Input */}
          <div>
            <label
              htmlFor="email-input"
              className="text-xs text-gray-500 block mb-1"
            >
              Email
            </label>
            <input
              id="email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
          </div>

          {/* Password Input */}
          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="password-input"
                  className="text-xs text-gray-500"
                >
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button" // Prevents this from submitting the form!
                    onClick={() => switchMode("forgot")}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1 hover:cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full text-sm border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
            </div>
          )}

          {/* Submit button (Now type="submit") */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg text-sm disabled:opacity-50 transition-all mt-1 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 hover:cursor-pointer"
          >
            {loading
              ? "Please wait…"
              : mode === "login"
                ? "Sign In"
                : mode === "signup"
                  ? "Create Account"
                  : "Send Reset Link"}
          </button>

          {/* Google OAuth */}
          {mode !== "forgot" && (
            <>
              <div className="relative my-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200 dark:border-gray-700" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white dark:bg-gray-900 px-3 text-xs text-gray-400">
                    or
                  </span>
                </div>
              </div>

              <button
                type="button" // CRITICAL: Prevents Enter key from triggering Google Auth
                onClick={handleGoogle}
                className="w-full flex items-center justify-center gap-3 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium py-2.5 rounded-lg text-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 hover:cursor-pointer"
              >
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                Continue with Google
              </button>
            </>
          )}
        </form>
        {/* ── END OF FORM ── */}
      </div>
    </div>
  );
}
