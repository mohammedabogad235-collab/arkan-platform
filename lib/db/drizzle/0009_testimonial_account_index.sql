ALTER TABLE "testimonials"
  ADD COLUMN IF NOT EXISTS "user_id" integer;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'testimonials_user_id_users_id_fk'
      AND conrelid = 'testimonials'::regclass
  ) THEN
    ALTER TABLE "testimonials"
      ADD CONSTRAINT "testimonials_user_id_users_id_fk"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "testimonials_user_id_idx"
  ON "testimonials" USING btree ("user_id");
