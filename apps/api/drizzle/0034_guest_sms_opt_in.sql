ALTER TABLE "orders" ADD COLUMN "guest_sms_opt_in" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "guest_sms_opt_in" boolean DEFAULT true NOT NULL;