import { sql } from 'kysely';

// The existing ratio values remain valid; add portrait presets used by the Admin editor.
export async function up(db) {
  await sql
    .raw(
      `\n    alter table merchandising_banner drop constraint if exists merchandising_banner_ratio_check;
    alter table merchandising_banner add constraint merchandising_banner_ratio_check
      check (ratio in ('1:5','1:3','1:2','3:4','1:1','16:9','2:1','21:9','3:1'));
  `,
    )
    .execute(db);
}

// PostgreSQL refuses the rollback if any banners still use newly added presets.
export async function down(db) {
  await sql
    .raw(
      `\n    alter table merchandising_banner drop constraint if exists merchandising_banner_ratio_check;
    alter table merchandising_banner add constraint merchandising_banner_ratio_check
      check (ratio in ('21:9','16:9','3:1','2:1','1:1'));
  `,
    )
    .execute(db);
}
