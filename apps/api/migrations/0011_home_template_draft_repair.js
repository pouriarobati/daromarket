import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM home_template t
    WHERE t.draft_revision_id IS NULL
      AND (SELECT count(*) FROM home_template_revision r
           WHERE r.template_id=t.id AND r.state='draft') <> 1
  ) THEN
    RAISE EXCEPTION 'Each home template without a draft pointer must have exactly one draft revision';
  END IF;
END $$;

UPDATE home_template t
SET draft_revision_id = r.id
FROM home_template_revision r
WHERE t.draft_revision_id IS NULL
  AND r.template_id = t.id
  AND r.state = 'draft';

SET CONSTRAINTS home_template_draft_revision_fk, home_template_published_revision_fk IMMEDIATE;
ALTER TABLE home_template ALTER COLUMN draft_revision_id SET NOT NULL;
SET CONSTRAINTS home_template_draft_revision_fk, home_template_published_revision_fk DEFERRED;

CREATE UNIQUE INDEX home_template_revision_one_draft
  ON home_template_revision(template_id)
  WHERE state='draft';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS home_template_revision_one_draft;
ALTER TABLE home_template ALTER COLUMN draft_revision_id DROP NOT NULL;
`,
    )
    .execute(db);
}
