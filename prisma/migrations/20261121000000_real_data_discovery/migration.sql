-- CreateEnum
CREATE TYPE "DiscoveryKind" AS ENUM ('NEW_GYM', 'OFFER', 'PRICE', 'COUPON');

-- CreateEnum
CREATE TYPE "DiscoveryStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "gyms" ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "address" TEXT,
ADD COLUMN     "place_id" TEXT;

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "source_url" TEXT,
ADD COLUMN     "terms_known" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "discovery_runs" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "searches" INTEGER NOT NULL DEFAULT 0,
    "found" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "discovery_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discoveries" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "kind" "DiscoveryKind" NOT NULL,
    "status" "DiscoveryStatus" NOT NULL DEFAULT 'PENDING',
    "fingerprint" TEXT NOT NULL,
    "gym_id" TEXT,
    "plan_id" TEXT,
    "gym_name" TEXT NOT NULL,
    "gym_name_ar" TEXT,
    "city" TEXT NOT NULL,
    "district" TEXT,
    "gender" "Gender",
    "website" TEXT,
    "months" INTEGER,
    "price" INTEGER,
    "was_price" INTEGER,
    "title" TEXT,
    "code" TEXT,
    "coupon_kind" "CouponKind",
    "coupon_value" INTEGER,
    "starts_on" TEXT,
    "ends_on" TEXT,
    "source_url" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "confidence" TEXT NOT NULL,
    "issue" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by" TEXT,
    "result_id" TEXT,

    CONSTRAINT "discoveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discovery_runs_started_at_idx" ON "discovery_runs"("started_at");

-- CreateIndex
CREATE UNIQUE INDEX "discoveries_fingerprint_key" ON "discoveries"("fingerprint");

-- CreateIndex
CREATE INDEX "discoveries_status_created_at_idx" ON "discoveries"("status", "created_at");

-- AddForeignKey
ALTER TABLE "discoveries" ADD CONSTRAINT "discoveries_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "discovery_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
