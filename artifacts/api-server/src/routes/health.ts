import { Router, type IRouter } from "express";
import { Api } from "@workspace/api-zod";
import { verifyDatabaseConnection } from "@workspace/db";

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  await verifyDatabaseConnection();
  const data = Api.HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

export default router;
