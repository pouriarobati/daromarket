import { sql } from 'kysely';

export async function up(db) {
  await sql`
    alter table identity_session
      drop constraint identity_session_proof_strength_check,
      add constraint identity_session_proof_strength_check
        check (proof_strength in ('password','password_totp'))
  `.execute(db);
}

export async function down(db) {
  const row = (
    await sql`select exists(select 1 from identity_session where proof_strength='password') as present`.execute(
      db,
    )
  ).rows[0];
  if (row?.present)
    throw new Error('Password-only development sessions must expire before downgrade');
  await sql`
    alter table identity_session
      drop constraint identity_session_proof_strength_check,
      add constraint identity_session_proof_strength_check
        check (proof_strength='password_totp')
  `.execute(db);
}
