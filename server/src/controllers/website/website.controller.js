import mongoose from 'mongoose';

import { Audit } from '../../models/audit.model.js';
import { Website } from '../../models/website.model.js';
import { runSeoAudit } from '../../services/seo/seo-audit.service.js';
import { createWebsiteSchema } from './website.schema.js';

const activeAudits = new Set();
const recentAuditRequests = new Map();
const AUDIT_RATE_WINDOW_MS = 60 * 1000;
const MAX_AUDITS_PER_WINDOW = 5;

function isValidId(value) {
    return mongoose.isValidObjectId(value);
}

function auditRateLimitExceeded(userId, now = Date.now()) {
    const previous = recentAuditRequests.get(userId) || [];
    const recent = previous.filter(
        timestamp => now - timestamp < AUDIT_RATE_WINDOW_MS
    );

    if (recent.length >= MAX_AUDITS_PER_WINDOW) {
        recentAuditRequests.set(userId, recent);
        return true;
    }

    recent.push(now);
    recentAuditRequests.set(userId, recent);
    return false;
}

export async function listWebsites(req, res, next) {
    try {
        const websites = await Website.find({ owner: req.user.id })
            .sort({ updatedAt: -1 })
            .limit(100)
            .lean();

        return res.status(200).json({
            success: true,
            websites
        });
    } catch (error) {
        return next(error);
    }
}

export async function createWebsite(req, res, next) {
    const result = createWebsiteSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({
            success: false,
            message: 'Invalid website data.',
            errors: result.error.flatten().fieldErrors
        });
    }

    try {
        const website = await Website.create({
            owner: req.user.id,
            name: result.data.name,
            url: result.data.url
        });

        return res.status(201).json({
            success: true,
            website
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'This website URL has already been added to your account.'
            });
        }

        return next(error);
    }
}

export async function getWebsite(req, res, next) {
    if (!isValidId(req.params.websiteId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid website ID.'
        });
    }

    try {
        const website = await Website.findOne({
            _id: req.params.websiteId,
            owner: req.user.id
        }).lean();

        if (!website) {
            return res.status(404).json({
                success: false,
                message: 'Website not found.'
            });
        }

        return res.status(200).json({
            success: true,
            website
        });
    } catch (error) {
        return next(error);
    }
}

export async function listWebsiteAudits(req, res, next) {
    if (!isValidId(req.params.websiteId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid website ID.'
        });
    }

    try {
        const website = await Website.exists({
            _id: req.params.websiteId,
            owner: req.user.id
        });

        if (!website) {
            return res.status(404).json({
                success: false,
                message: 'Website not found.'
            });
        }

        const audits = await Audit.find({
            website: req.params.websiteId,
            owner: req.user.id
        })
            .sort({ createdAt: -1 })
            .limit(50)
            .select('_id website completed createdAt report.summary')
            .lean();

        return res.status(200).json({
            success: true,
            audits: audits.map(audit => ({
                id: audit._id,
                websiteId: audit.website,
                completed: audit.completed,
                createdAt: audit.createdAt,
                summary: audit.report?.summary || null
            }))
        });
    } catch (error) {
        return next(error);
    }
}

export async function runWebsiteAudit(req, res, next) {
    if (!isValidId(req.params.websiteId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid website ID.'
        });
    }

    const userId = String(req.user.id);
    const auditKey = `${userId}:${req.params.websiteId}`;

    try {
        const website = await Website.findOne({
            _id: req.params.websiteId,
            owner: req.user.id
        });

        if (!website) {
            return res.status(404).json({
                success: false,
                message: 'Website not found.'
            });
        }

        if (activeAudits.has(auditKey)) {
            return res.status(409).json({
                success: false,
                message: 'An audit is already running for this website.'
            });
        }

        if (auditRateLimitExceeded(userId)) {
            return res.status(429).json({
                success: false,
                message: 'Audit limit reached. Try again in a minute.'
            });
        }

        activeAudits.add(auditKey);

        let report;

        try {
            report = await runSeoAudit(website.url);
        } catch (error) {
            return res.status(502).json({
                success: false,
                message: 'The website could not be audited.',
                error: error.message
            });
        }

        const audit = await Audit.create({
            owner: req.user.id,
            website: website._id,
            completed: report.completed,
            report
        });

        website.lastAuditAt = audit.createdAt;
        await website.save();

        return res.status(201).json({
            success: true,
            audit: {
                id: audit._id,
                websiteId: audit.website,
                completed: audit.completed,
                createdAt: audit.createdAt,
                report
            }
        });
    } catch (error) {
        return next(error);
    } finally {
        activeAudits.delete(auditKey);
    }
}
