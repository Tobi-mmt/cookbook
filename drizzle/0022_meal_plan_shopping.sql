ALTER TABLE "meal_plan_entries" ADD COLUMN "ingredients" jsonb;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD COLUMN "servings" integer DEFAULT 2 NOT NULL;