ALTER TYPE "public"."file_type" ADD VALUE 'epub';--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "last_location" text;--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "progress" real;