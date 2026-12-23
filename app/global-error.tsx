"use client";

// Replaces the whole page when the layout itself fails, usually because the
// database cannot be reached. Next.js loads no stylesheet for it, so the
// styles are written here.
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f3f4f6", fontFamily: "system-ui, sans-serif" }}>
        <div style={{ margin: 16, padding: 32, borderRadius: 8, background: "#fff", boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)", textAlign: "center" }}>
          <h2 style={{ margin: "0 0 16px", fontSize: 24, color: "#dc2626" }}>Something went wrong!</h2>
          <p style={{ margin: "0 0 24px", color: "#4b5563" }}>
            The store is temporarily unavailable. Please try again in a minute.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: "8px 16px", border: 0, borderRadius: 4, background: "#2563eb", color: "#fff", fontSize: 16, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
