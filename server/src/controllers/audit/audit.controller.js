import mongoose from 'mongoose';

import { Audit } from '../../models/audit.model.js';

export async function getAudit(req, res, next) {
    if (!mongoose.isValidObjectId(req.params.auditId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid audit ID.'
        });
    }

    try {
        const audit = await Audit.findOne({
            _id: req.params.auditId,
            owner: req.user.id
        })
            .populate('website', 'name url')
            .lean();

        if (!audit) {
            return res.status(404).json({
                success: false,
                message: 'Audit not found.'
            });
        }

        return res.status(200).json({
            success: true,
            audit
        });
    } catch (error) {
        return next(error);
    }
}
