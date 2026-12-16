import "server-only";
import type { QueryResultRow } from "pg";
import { withTransaction } from "@/lib/db";

export async function querySitemap<T extends QueryResultRow>(sql: string, values: unknown[], timeoutMs: number): Promise<T[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new Error("Sitemap database deadline exceeded"));
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      deadline,
      withTransaction(async (client) => {
        // Bound server work independently of the response deadline and pool wait.
        if (expired) throw new Error("Sitemap connection arrived after deadline");
        await client.query("SELECT set_config('statement_timeout', $1, true)", [String(timeoutMs)]);
        if (expired) throw new Error("Sitemap setup exceeded deadline");
        return (await client.query<T>(sql, values)).rows;
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
