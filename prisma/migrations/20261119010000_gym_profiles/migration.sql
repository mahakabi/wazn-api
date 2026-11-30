-- Gym public profiles (marketing): brand, cover, bio, posts (reels/photos) and followers.
-- CreateEnum
CREATE TYPE "PostType" AS ENUM ('REEL', 'PHOTO');

-- AlterTable
ALTER TABLE "gyms" ADD COLUMN     "bio_ar" TEXT,
ADD COLUMN     "bio_en" TEXT,
ADD COLUMN     "brand_color" TEXT,
ADD COLUMN     "cover_url" TEXT,
ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "logo_url" TEXT;

-- CreateTable
CREATE TABLE "gym_posts" (
    "id" TEXT NOT NULL,
    "gym_id" TEXT NOT NULL,
    "type" "PostType" NOT NULL,
    "media_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "caption_en" TEXT,
    "caption_ar" TEXT,
    "views" INTEGER NOT NULL DEFAULT 0,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gym_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gym_follows" (
    "user_id" TEXT NOT NULL,
    "gym_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gym_follows_pkey" PRIMARY KEY ("user_id","gym_id")
);

-- CreateIndex
CREATE INDEX "gym_posts_gym_id_published_at_idx" ON "gym_posts"("gym_id", "published_at");

-- CreateIndex
CREATE INDEX "gym_follows_gym_id_idx" ON "gym_follows"("gym_id");

-- AddForeignKey
ALTER TABLE "gym_posts" ADD CONSTRAINT "gym_posts_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gym_follows" ADD CONSTRAINT "gym_follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gym_follows" ADD CONSTRAINT "gym_follows_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
