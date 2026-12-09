-- AlterTable
ALTER TABLE "Scan" ADD COLUMN     "fileName" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "cancelledAt" TIMESTAMP(3);
