CREATE TABLE "bookstore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"whatsapp" text,
	"about" text,
	"is_open" boolean DEFAULT false NOT NULL,
	"sold" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookstore_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "bookstore" ADD CONSTRAINT "bookstore_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;