import { Router } from 'express';

import { getAudit } from '../controllers/audit/audit.controller.js';
import { requireAuth } from '../middlewares/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/:auditId', getAudit);

export default router;
