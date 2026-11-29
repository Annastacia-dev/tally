-- CreateTable
CREATE TABLE "ExchangeRate" (
    "currency" TEXT NOT NULL,
    "kesPerUnit" DOUBLE PRECISION NOT NULL,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("currency")
);

-- Starting rates (KES per unit), used until the live feed first loads.
INSERT INTO "ExchangeRate" ("currency", "kesPerUnit", "manual", "updatedAt") VALUES
  ('KES', 1, false, '2026-01-01'),
  ('USD', 129, false, '2026-01-01'),
  ('EUR', 140, false, '2026-01-01'),
  ('GBP', 164, false, '2026-01-01'),
  ('ZAR', 7.1, false, '2026-01-01'),
  ('UGX', 0.035, false, '2026-01-01'),
  ('TZS', 0.05, false, '2026-01-01')
ON CONFLICT ("currency") DO NOTHING;
