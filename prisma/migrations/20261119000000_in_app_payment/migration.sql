-- In-app payment (mock gateway): bookings start PENDING_PAYMENT and become ISSUED once paid.
-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'PENDING_PAYMENT';

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('MADA', 'APPLE_PAY', 'CARD');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "joining_fee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "paid_at" TIMESTAMP(3),
ADD COLUMN     "payment_method" "PaymentMethod",
ADD COLUMN     "payment_ref" TEXT,
ADD COLUMN     "refunded_at" TIMESTAMP(3);
