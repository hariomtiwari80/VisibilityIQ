import { Router } from 'express';

import { requireAuth } from '../middlewares/requireAuth.js';
import {
    createWebsite,
    getWebsite,
    listWebsiteAudits,
    listWebsites,
    runWebsiteAudit
} from '../controllers/website/website.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', listWebsites);
router.post('/', createWebsite);
router.get('/:websiteId', getWebsite);
router.get('/:websiteId/audits', listWebsiteAudits);
router.post('/:websiteId/audit', runWebsiteAudit);

export default router;
