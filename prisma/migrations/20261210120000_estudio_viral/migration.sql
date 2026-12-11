-- CreateTable
CREATE TABLE "EstudioEstetica" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT NOT NULL DEFAULT '',
    "dados" JSONB NOT NULL DEFAULT '{}',
    "capaUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstudioEstetica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudioPersonagem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT NOT NULL DEFAULT '',
    "referencias" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EstudioPersonagem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudioInspiracao" (
    "id" TEXT NOT NULL,
    "imageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EstudioInspiracao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudioIdeiaLote" (
    "id" TEXT NOT NULL,
    "semana" TEXT NOT NULL,
    "idioma" TEXT NOT NULL DEFAULT 'pt',
    "dados" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EstudioIdeiaLote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudioIdeiaSalva" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ideia" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EstudioIdeiaSalva_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EstudioEstetica_workspaceId_createdAt_idx" ON "EstudioEstetica"("workspaceId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "EstudioPersonagem_workspaceId_createdAt_idx" ON "EstudioPersonagem"("workspaceId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "EstudioInspiracao_imageId_key" ON "EstudioInspiracao"("imageId");

-- CreateIndex
CREATE INDEX "EstudioInspiracao_createdAt_idx" ON "EstudioInspiracao"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "EstudioIdeiaLote_semana_idioma_key" ON "EstudioIdeiaLote"("semana", "idioma");

-- CreateIndex
CREATE INDEX "EstudioIdeiaSalva_workspaceId_createdAt_idx" ON "EstudioIdeiaSalva"("workspaceId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "EstudioEstetica" ADD CONSTRAINT "EstudioEstetica_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudioPersonagem" ADD CONSTRAINT "EstudioPersonagem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudioInspiracao" ADD CONSTRAINT "EstudioInspiracao_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "GeneratedImage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudioIdeiaSalva" ADD CONSTRAINT "EstudioIdeiaSalva_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

