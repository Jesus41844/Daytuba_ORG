"use server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { mapCategory } from "@/db/mappers";
import { categories } from "@/db/schema";
import type { Category } from "@/types";
import { requireSession } from "@/lib/auth/session";

export async function getUserCategories(): Promise<Category[]> {
  const session = await requireSession();

  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, session.uid))
    .orderBy(asc(categories.name));

  return rows.map(mapCategory);
}
