import { Router, type IRouter, type Request, type RequestHandler } from "express";
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { getSession } from "./orders"; // Assuming getSession is exported from orders route
import { uploadReceiptBufferToSupabase } from "../lib/supabase-storage";
import { logger } from "../lib/logger";
import { asyncHandler, ApiError } from "../lib/http";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
const parseUpload: RequestHandler = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "حجم الملف يتجاوز الحد المسموح." });
      return;
    }
    next(error);
  });
};

const allowedFileTypes = new Map([
  ["image/jpeg", { extension: "jpg", extensions: new Set(["jpg", "jpeg"]) }],
  ["image/png", { extension: "png", extensions: new Set(["png"]) }],
  ["image/webp", { extension: "webp", extensions: new Set(["webp"]) }],
  ["application/pdf", { extension: "pdf", extensions: new Set(["pdf"]) }],
]);

router.post("/storage/upload", parseUpload, asyncHandler(async (req: Request, res): Promise<void> => {
  const { userId } = getSession(req);
  if (!userId) {
    res.status(401).json({ error: "غير مصرح" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "لم يتم إرفاق أي ملف." });
    return;
  }

  const filenameExtension = req.file.originalname.split(".").pop()?.toLowerCase();
  const detectedType = await fileTypeFromBuffer(req.file.buffer);
  const fileType = detectedType ? allowedFileTypes.get(detectedType.mime) : undefined;
  if (
    !detectedType ||
    !fileType ||
    !filenameExtension ||
    !fileType.extensions.has(filenameExtension)
  ) {
    throw new ApiError(415, "نوع الملف غير مدعوم أو امتداده لا يطابق محتواه", {
      code: "UNSUPPORTED_UPLOAD_TYPE",
    });
  }

  const receipt = await uploadReceiptBufferToSupabase(
    req.file.buffer,
    userId,
    detectedType.mime,
    fileType.extension,
  );
  logger.info({ userId }, "Private receipt uploaded");
  res.status(201).json({ url: receipt.signedUrl, path: receipt.path, expiresAt: receipt.expiresAt });
}));

export default router;