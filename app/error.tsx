// app/error.tsx
"use client"; // Error components must be Client Components

import { useEffect } from "react";
import { AlertOctagon, RefreshCcw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // In a production environment, you would log this to a service like Sentry
    console.error("Application crashed:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 p-4">
      <div className="bg-white dark:bg-gray-900 border border-red-200 dark:border-red-900/50 p-8 rounded-2xl shadow-sm max-w-md w-full text-center">
        <div className="mx-auto bg-red-100 dark:bg-red-900/20 w-16 h-16 rounded-full flex items-center justify-center mb-6">
          <AlertOctagon className="text-red-600 dark:text-red-400" size={32} />
        </div>

        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-3">
          Something went wrong!
        </h2>

        <p className="text-gray-500 dark:text-gray-400 mb-8 text-sm">
          We encountered an unexpected error while loading your dashboard. Your
          data is safe.
        </p>

        <button
          onClick={() => reset()} // This function tells Next.js to try re-rendering the segment
          className="flex items-center justify-center gap-2 w-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 px-4 py-3 rounded-xl font-medium hover:bg-gray-800 dark:hover:bg-gray-100 transition-all"
        >
          <RefreshCcw size={18} />
          Try Again
        </button>
      </div>
    </div>
  );
}
