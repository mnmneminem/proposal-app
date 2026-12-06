CREATE INDEX "sessions_status_idx" ON "sessions" USING btree ("status");--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photo_mime_allowed" CHECK ("photos"."mime_type" in ('image/jpeg', 'image/png', 'image/webp'));--> statement-breakpoint
ALTER TABLE "photostrips" ADD CONSTRAINT "photostrip_format_allowed" CHECK ("photostrips"."format" in ('image/png', 'image/jpeg'));