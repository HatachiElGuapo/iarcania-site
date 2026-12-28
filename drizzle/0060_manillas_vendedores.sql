CREATE TABLE "bracelet_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"seller_name" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bracelet_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "bracelet_shop" ADD COLUMN "seller_name" text;--> statement-breakpoint
ALTER TABLE "bracelet_shop" ADD COLUMN "payment_info" text;--> statement-breakpoint
ALTER TABLE "bracelet_invites" ADD CONSTRAINT "bracelet_invites_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;