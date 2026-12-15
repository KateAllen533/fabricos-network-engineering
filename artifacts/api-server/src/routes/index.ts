import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dashboardRouter from "./dashboard";
import clustersRouter from "./clusters";
import topologyRouter from "./topology";
import agentsRouter from "./agents";
import anomaliesRouter from "./anomalies";
import integrationsRouter from "./integrations";
import profileRouter from "./profile";

const router: IRouter = Router();

router.use(healthRouter);
router.use(dashboardRouter);
router.use(clustersRouter);
router.use(topologyRouter);
router.use(agentsRouter);
router.use(anomaliesRouter);
router.use(integrationsRouter);
router.use(profileRouter);

export default router;
