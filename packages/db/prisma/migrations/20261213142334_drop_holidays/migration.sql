/*
  Warnings:

  - You are about to drop the `holidays` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "holidays" DROP CONSTRAINT "holidays_term_id_fkey";

-- DropTable
DROP TABLE "holidays";
