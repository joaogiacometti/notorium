CREATE TABLE "concept_map" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"content" jsonb NOT NULL,
	"content_text" text DEFAULT '' NOT NULL,
	"folder_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "concept_map" ADD CONSTRAINT "concept_map_folder_id_folder_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folder"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concept_map" ADD CONSTRAINT "concept_map_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concept_map_folderId_idx" ON "concept_map" USING btree ("folder_id");--> statement-breakpoint
CREATE INDEX "concept_map_userId_updatedAt_idx" ON "concept_map" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "concept_map_title_unaccent_trgm_idx" ON "concept_map" USING gin (immutable_unaccent("title") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "concept_map_content_unaccent_trgm_idx" ON "concept_map" USING gin (immutable_unaccent("content_text") gin_trgm_ops);