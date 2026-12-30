"use client";

// Shown when a page or a save fails unexpectedly. Details go to the terminal running the app, not the screen.
export default function CrmError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-lg border border-red-200 bg-surface p-6 text-center shadow-sm">
      <h2 className="text-lg font-bold">Something went wrong</h2>
      <p className="mt-2 text-[15px] text-muted">
        That didn&apos;t work. Your saved data is safe. Try again, and if it keeps happening, restart the app.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-dark"
      >
        Try again
      </button>
    </div>
  );
}
