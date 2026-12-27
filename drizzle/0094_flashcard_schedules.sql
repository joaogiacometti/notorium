CREATE TYPE "public"."flashcard_type" AS ENUM('basic', 'cloze', 'image_occlusion');--> statement-breakpoint
CREATE TABLE "flashcard_schedule" (
	"flashcard_id" text NOT NULL,
	"part" integer NOT NULL,
	"user_id" text NOT NULL,
	"state" "flashcard_state" DEFAULT 'new' NOT NULL,
	"due_at" timestamp DEFAULT now() NOT NULL,
	"stability" numeric(10, 4),
	"stability_fast" numeric(10, 4),
	"difficulty" numeric(10, 4),
	"interval_days" double precision DEFAULT 0 NOT NULL,
	"learning_step" integer,
	"last_reviewed_at" timestamp,
	"review_count" integer DEFAULT 0 NOT NULL,
	"lapse_count" integer DEFAULT 0 NOT NULL,
	"removed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "flashcard_schedule_flashcard_id_part_pk" PRIMARY KEY("flashcard_id","part")
);
--> statement-breakpoint
DROP INDEX "flashcard_userId_dueAt_idx";--> statement-breakpoint
DROP INDEX "flashcard_review_log_userId_flashcardId_reviewedAt_idx";--> statement-breakpoint
ALTER TABLE "flashcard" ADD COLUMN "type" "flashcard_type" DEFAULT 'basic' NOT NULL;--> statement-breakpoint
ALTER TABLE "flashcard" ADD COLUMN "occlusion" jsonb;--> statement-breakpoint
ALTER TABLE "flashcard_review_log" ADD COLUMN "part" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "flashcard_schedule" ADD CONSTRAINT "flashcard_schedule_flashcard_id_flashcard_id_fk" FOREIGN KEY ("flashcard_id") REFERENCES "public"."flashcard"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flashcard_schedule" ADD CONSTRAINT "flashcard_schedule_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flashcard_schedule_userId_dueAt_idx" ON "flashcard_schedule" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE INDEX "flashcard_review_log_userId_flashcardId_part_reviewedAt_idx" ON "flashcard_review_log" USING btree ("user_id","flashcard_id","part","reviewed_at");--> statement-breakpoint
-- Every existing card is a basic card: its scheduling becomes its only part.
INSERT INTO "flashcard_schedule" ("flashcard_id", "part", "user_id", "state", "due_at", "stability", "stability_fast", "difficulty", "interval_days", "learning_step", "last_reviewed_at", "review_count", "lapse_count", "created_at", "updated_at")
SELECT "id", 1, "user_id", "state", "due_at", "stability", "stability_fast", "difficulty", "interval_days", "learning_step", "last_reviewed_at", "review_count", "lapse_count", "created_at", "updated_at"
FROM "flashcard";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "state";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "due_at";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "stability";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "stability_fast";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "difficulty";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "interval_days";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "learning_step";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "last_reviewed_at";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "review_count";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "lapse_count";--> statement-breakpoint
ALTER TABLE "flashcard" ADD CONSTRAINT "flashcard_occlusion_matches_type" CHECK (("flashcard"."type" = 'image_occlusion') = ("flashcard"."occlusion" is not null));