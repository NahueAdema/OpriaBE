CREATE TYPE "app"."device_token_owner_type" AS ENUM('customer', 'staff');--> statement-breakpoint
CREATE TYPE "app"."notification_channel" AS ENUM('email', 'push');--> statement-breakpoint
CREATE TABLE "app"."device_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"owner_type" "app"."device_token_owner_type" NOT NULL,
	"owner_id" uuid NOT NULL,
	"token" varchar(512) NOT NULL,
	"platform" varchar(16) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."notification_jobs" ADD COLUMN "channel" "app"."notification_channel" DEFAULT 'email' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."device_tokens" ADD CONSTRAINT "device_tokens_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "device_tokens_token_uq" ON "app"."device_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "device_tokens_owner_idx" ON "app"."device_tokens" USING btree ("tenant_id","owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "device_tokens_tenant_idx" ON "app"."device_tokens" USING btree ("tenant_id");
