// File: app/profile/profile-actions.tsx

"use client";

import { signOut } from "next-auth/react";
import { unstable_rethrow } from "next/navigation";
import { deleteAccount } from "./actions";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ProfileActions() {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (window.confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
      setIsDeleting(true);
      try {
        const result = await deleteAccount();
        if (result && !result.success) {
          alert(result.error);
          setIsDeleting(false);
        }
      } catch (error) {
        // After a deletion Next.js opens the home page and reports that as an
        // error. It has to get back to Next.js; only real failures go on.
        unstable_rethrow(error);
        console.error(error);
        alert("Failed to delete account");
        setIsDeleting(false);
      }
    }
  };

  return (
    <div className="flex gap-4">
      <Button
        onClick={() => signOut({ callbackUrl: "/" })}
        variant="default"
      >
        Sign Out
      </Button>

      <Button
        onClick={handleDelete}
        disabled={isDeleting}
        variant="destructive"
      >
        {isDeleting ? "Deleting..." : "Delete Account"}
      </Button>
    </div>
  );
}
