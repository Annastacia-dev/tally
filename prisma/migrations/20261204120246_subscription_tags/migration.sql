-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
