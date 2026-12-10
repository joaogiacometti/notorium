CREATE TABLE "quiz" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"questions" jsonb NOT NULL,
	"folder_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quiz" ADD CONSTRAINT "quiz_folder_id_folder_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folder"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz" ADD CONSTRAINT "quiz_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quiz_folderId_idx" ON "quiz" USING btree ("folder_id");--> statement-breakpoint
CREATE INDEX "quiz_userId_idx" ON "quiz" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "quiz_userId_updatedAt_idx" ON "quiz" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "quiz_title_unaccent_trgm_idx" ON "quiz" USING gin (immutable_unaccent("title") gin_trgm_ops);