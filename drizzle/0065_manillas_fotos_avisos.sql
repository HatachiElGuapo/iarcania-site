CREATE TABLE "bracelet_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"phone" text NOT NULL,
	"message" text NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bracelet_photos" (
	"design_id" uuid PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bracelet_notices" ADD CONSTRAINT "bracelet_notices_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bracelet_photos" ADD CONSTRAINT "bracelet_photos_design_id_bracelet_designs_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."bracelet_designs"("id") ON DELETE cascade ON UPDATE no action;