-- CreateTable
CREATE TABLE "enquiry_attachments" (
    "id" UUID NOT NULL,
    "enquiry_id" UUID,
    "green_coffee_enquiry_id" UUID,
    "object_path" VARCHAR(512) NOT NULL,
    "file_name" VARCHAR(160) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "uploaded_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "enquiry_attachments_enquiry_id_idx" ON "enquiry_attachments"("enquiry_id");

-- CreateIndex
CREATE INDEX "enquiry_attachments_green_coffee_enquiry_id_idx" ON "enquiry_attachments"("green_coffee_enquiry_id");

-- CreateIndex
CREATE INDEX "enquiry_attachments_uploaded_by_idx" ON "enquiry_attachments"("uploaded_by");

-- AddForeignKey
ALTER TABLE "enquiry_attachments" ADD CONSTRAINT "enquiry_attachments_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_attachments" ADD CONSTRAINT "enquiry_attachments_green_coffee_enquiry_id_fkey" FOREIGN KEY ("green_coffee_enquiry_id") REFERENCES "green_coffee_enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry_attachments" ADD CONSTRAINT "enquiry_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
