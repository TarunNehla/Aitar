ALTER TABLE "repositories" ADD COLUMN "assistant_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_owner_idx" ON "repositories" USING btree ("owner_user_id","assistant_key");