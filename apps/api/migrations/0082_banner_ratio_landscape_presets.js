import { sql } from 'kysely';

// Add practical width:height options without invalidating existing portrait banners.
export async function up(db) {
  await sql
    .raw(
      `
    alter table merchandising_banner drop constraint if exists merchandising_banner_ratio_check;
    alter table merchandising_banner add constraint merchandising_banner_ratio_check
      check (ratio in ('1:5','1:3','1:2','3:4','1:1','16:9','2:1','21:9','3:1','4:3','4:1','5:1'));
  `,
    )
    .execute(db);
}

// Rollback will intentionally fail if a banner is already using one of the new values.
export async function down(db) {
  await sql
    .raw(
      `
    alter table merchandising_banner drop constraint if exists merchandising_banner_ratio_check;
    alter table merchandising_banner add constraint merchandising_banner_ratio_check
      check (ratio in ('1:5','1:3','1:2','3:4','1:1','16:9','2:1','21:9','3:1'));
  `,
    )
    .execute(db);
}
