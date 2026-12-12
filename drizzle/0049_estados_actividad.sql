CREATE TABLE "task_today_skips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_checks" DROP CONSTRAINT "plan_checks_status_chk";--> statement-breakpoint
ALTER TABLE "activity_logs" ADD COLUMN "status" text DEFAULT 'done' NOT NULL;--> statement-breakpoint
ALTER TABLE "task_today_skips" ADD CONSTRAINT "task_today_skips_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_today_skips" ADD CONSTRAINT "task_today_skips_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_today_skips_user_date_idx" ON "task_today_skips" USING btree ("user_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "task_today_skips_task_date_unique" ON "task_today_skips" USING btree ("task_id","date");--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_status_chk" CHECK ("activity_logs"."status" IN ('done','missed','skipped'));--> statement-breakpoint
ALTER TABLE "plan_checks" ADD CONSTRAINT "plan_checks_status_chk" CHECK ("plan_checks"."status" IN ('done','missed','skipped'));