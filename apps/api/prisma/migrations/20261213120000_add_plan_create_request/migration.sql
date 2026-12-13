-- CreateTable
CREATE TABLE "plan_create_request" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "planId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_create_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plan_create_request_planId_accountId_key" ON "plan_create_request"("planId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_create_request_accountId_idempotencyKey_key" ON "plan_create_request"("accountId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "plan_create_request" ADD CONSTRAINT "plan_create_request_planId_accountId_fkey" FOREIGN KEY ("planId", "accountId") REFERENCES "meal_plan"("id", "accountId") ON DELETE CASCADE ON UPDATE RESTRICT;
