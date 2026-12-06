CREATE TYPE "public"."participant_role" AS ENUM('creator', 'partner');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('CREATED', 'CREATOR_COMPLETED', 'WAITING_FOR_PARTNER', 'PARTNER_IN_PROGRESS', 'PARTNER_COMPLETED', 'COMPLETED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"role" "participant_role" NOT NULL,
	"nickname" text NOT NULL,
	"access_token_hash" text,
	"completed_at" timestamp with time zone,
	CONSTRAINT "participant_id_session_idx" UNIQUE("id","session_id"),
	CONSTRAINT "participant_nickname_nonempty" CHECK (length(trim("participants"."nickname")) > 0)
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"pose_number" integer NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photo_pose_range" CHECK ("photos"."pose_number" between 1 and 4),
	CONSTRAINT "photo_dimensions_positive" CHECK ("photos"."width" > 0 and "photos"."height" > 0)
);
--> statement-breakpoint
CREATE TABLE "photostrips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"format" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limit_count_nonnegative" CHECK ("rate_limits"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creator_name" text NOT NULL,
	"partner_name" text,
	"status" "session_status" DEFAULT 'CREATED' NOT NULL,
	"invite_token_hash" text NOT NULL,
	"owner_token_hash" text NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"invite_consumed_at" timestamp with time zone,
	"invite_revoked_at" timestamp with time zone,
	CONSTRAINT "session_names_nonempty" CHECK (length(trim("sessions"."creator_name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photo_participant_session_fk" FOREIGN KEY ("participant_id","session_id") REFERENCES "public"."participants"("id","session_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photostrips" ADD CONSTRAINT "photostrips_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "participant_session_role_idx" ON "participants" USING btree ("session_id","role");--> statement-breakpoint
CREATE UNIQUE INDEX "photos_participant_pose_idx" ON "photos" USING btree ("participant_id","pose_number");--> statement-breakpoint
CREATE INDEX "photos_session_idx" ON "photos" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "photostrips_session_idx" ON "photostrips" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_invite_hash_idx" ON "sessions" USING btree ("invite_token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_owner_hash_idx" ON "sessions" USING btree ("owner_token_hash");--> statement-breakpoint
CREATE INDEX "sessions_expiry_idx" ON "sessions" USING btree ("expires_at");