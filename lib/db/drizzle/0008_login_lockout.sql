ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "login_locked_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "login_lockout_attempts" integer DEFAULT 10 NOT NULL;
