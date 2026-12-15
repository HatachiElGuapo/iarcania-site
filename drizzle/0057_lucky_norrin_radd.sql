CREATE TABLE "activity_day_adds" (
	"user_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "activity_day_adds_activity_id_date_pk" PRIMARY KEY("activity_id","date")
);
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "ad_hoc" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_day_adds" ADD CONSTRAINT "activity_day_adds_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_day_adds" ADD CONSTRAINT "activity_day_adds_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_day_adds_user_date_idx" ON "activity_day_adds" USING btree ("user_id","date");