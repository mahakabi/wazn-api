-- Gym portal: daily marketing counters and the website's partner requests.
-- CreateEnum
CREATE TYPE "PartnerRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "gym_daily_stats" (
    "gym_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "profile_views" INTEGER NOT NULL DEFAULT 0,
    "post_views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "gym_daily_stats_pkey" PRIMARY KEY ("gym_id","day")
);

-- CreateTable
CREATE TABLE "partner_requests" (
    "id" TEXT NOT NULL,
    "gym_name" TEXT NOT NULL,
    "contact_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "branch_count" INTEGER NOT NULL,
    "message" TEXT,
    "status" "PartnerRequestStatus" NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partner_requests_status_created_at_idx" ON "partner_requests"("status", "created_at");

-- AddForeignKey
ALTER TABLE "gym_daily_stats" ADD CONSTRAINT "gym_daily_stats_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
