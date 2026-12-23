// app/error.tsx

"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

export default function Error({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container mx-auto px-4 py-16 text-center">
      <h1 className="text-4xl font-bold mb-4">Something went wrong!</h1>
      <p className="text-gray-600 mb-8">This page could not be loaded. Please try again in a minute.</p>
      {/* reset() would only draw the same failed page again. */}
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </div>
  );
}
