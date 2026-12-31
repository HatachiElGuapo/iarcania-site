ALTER TABLE "bracelet_shop" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "bracelet_shop" ADD CONSTRAINT "bracelet_shop_slug_unique" UNIQUE("slug");