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
    if (window.confirm("Are you sure you want to delete your account? Your profile, addresses, reviews and wishlist will be permanently removed. Your past orders are kept for the store's records and can no longer be viewed from an account. This action cannot be undone.")) {
      setIsDeleting(true);
      try {
        await deleteAccount();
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
