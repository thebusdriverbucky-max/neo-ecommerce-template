// File: app/profile/actions.ts

"use server";

import { auth, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recalculateProductRating } from "@/lib/product-rating";

// Empty strings mean "not changed" (the profile form sends them for untouched fields).
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const profileSchema = z.object({
  name: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1, "Name must be between 1 and 50 characters").max(50, "Name must be between 1 and 50 characters").optional(),
  ),
  currentPassword: z.preprocess(emptyToUndefined, z.string().max(200).optional()),
  newPassword: z.preprocess(
    emptyToUndefined,
    z.string().min(8, "New password must be between 8 and 100 characters").max(100, "New password must be between 8 and 100 characters").optional(),
  ),
});

export type UpdateProfileResult = { success: true } | { success: false; error: string };

// Refusals the customer should read are returned, not thrown: Next.js hides the
// message of a thrown server action error in production builds.
function refuse(error: string): UpdateProfileResult {
  return { success: false, error };
}

export async function updateProfile(data: {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<UpdateProfileResult> {
  const session = await auth();
  if (!session?.user) {
    return refuse("Your session has ended. Please sign in again.");
  }

  const parsed = profileSchema.safeParse(data ?? {});
  if (!parsed.success) {
    return refuse(parsed.error.issues[0]?.message ?? "Invalid profile data");
  }
  const { name, currentPassword, newPassword } = parsed.data;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    return refuse("Your session has ended. Please sign in again.");
  }

  const updateData: { name?: string; password?: string } = {};

  if (name) {
    updateData.name = name;
  }

  if (newPassword) {
    if (!currentPassword) {
      return refuse("Current password is required to set a new password");
    }

    if (!user.password) {
      return refuse("This account signs in with Google and has no password to change");
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      return refuse("Invalid current password");
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    updateData.password = hashedPassword;
  }

  await db.user.update({
    where: { id: session.user.id },
    data: updateData,
  });

  revalidatePath("/profile");
  return { success: true };
}

export async function deleteAccount() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const userId = session.user.id;

  try {
    // Orders are financial records: they are kept (detached from the account)
    // so refunds, taxes and accounting stay intact. Everything else that
    // belongs to the customer is removed in one atomic step.
    await db.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { id: true, email: true },
        });
        if (!user) return;

        // Keep a contact address on orders that only referenced the account.
        await tx.order.updateMany({
          where: { userId, guestEmail: null },
          data: { guestEmail: user.email, userId: null },
        });
        await tx.order.updateMany({
          where: { userId },
          data: { userId: null },
        });

        // Addresses used by an order must survive; the rest are deleted.
        await tx.address.updateMany({
          where: {
            userId,
            OR: [{ shippingOrders: { some: {} } }, { billingOrders: { some: {} } }],
          },
          data: { userId: null },
        });
        await tx.address.deleteMany({ where: { userId } });

        // Cart.userId has no foreign key, so it is not removed by the cascade.
        await tx.cart.deleteMany({ where: { userId } });

        const reviews = await tx.review.findMany({
          where: { userId },
          select: { productId: true },
        });
        const productIds = Array.from(new Set(reviews.map((review) => review.productId)));

        // Accounts, sessions, reviews and wishlists cascade with the user.
        await tx.user.delete({ where: { id: userId } });

        for (const productId of productIds) {
          await recalculateProductRating(tx, productId);
        }
      },
      { timeout: 20000 },
    );
  } catch (error) {
    console.error("Failed to delete user:", error);
    throw new Error("Failed to delete account");
  }

  await signOut({ redirectTo: "/" });
}
