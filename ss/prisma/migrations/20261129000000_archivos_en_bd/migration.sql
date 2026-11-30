-- CreateTable
CREATE TABLE "archivos" (
    "clave" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,
    "creada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archivos_pkey" PRIMARY KEY ("clave")
);
