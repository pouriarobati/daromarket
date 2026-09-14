import { randomUUID } from 'node:crypto';
import { sql, type Kysely, type Transaction } from 'kysely';

export type Database = Kysely<Record<string, never>>;
export type TransactionContext = Transaction<Record<string, never>>;
export interface Actor {
  principalId: string | null;
  serviceCode: string | null;
  operationId: string;
  requestId: string;
}
export const serviceActor = (serviceCode: string): Actor => ({
  principalId: null,
  serviceCode,
  operationId: randomUUID(),
  requestId: randomUUID(),
});
export async function now(tx: TransactionContext): Promise<string> {
  const result = await sql<{ value: Date }>`select transaction_timestamp() as value`.execute(tx);
  return result.rows[0]!.value.toISOString();
}
export async function writeTransaction<T>(
  db: Database,
  work: (tx: TransactionContext) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction().execute(work);
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      if (!['40001', '40P01'].includes(String(code)) || attempt >= 2) throw error;
    }
  }
}
export async function readTransaction<T>(
  db: Database,
  work: (tx: TransactionContext) => Promise<T>,
): Promise<T> {
  return db
    .transaction()
    .setIsolationLevel('repeatable read')
    .execute(async (tx) => {
      await sql`set transaction read only`.execute(tx);
      return work(tx);
    });
}
