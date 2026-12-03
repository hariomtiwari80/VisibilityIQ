import { Schema, model } from 'mongoose';

const auditSchema = new Schema({
    owner: {
        type: Schema.Types.ObjectId,
        ref: 'user',
        required: true,
        index: true
    },
    website: {
        type: Schema.Types.ObjectId,
        ref: 'website',
        required: true,
        index: true
    },
    report: {
        type: Schema.Types.Mixed,
        required: true
    },
    completed: {
        type: Boolean,
        required: true,
        default: false
    }
}, {
    timestamps: true
});

auditSchema.index({ owner: 1, website: 1, createdAt: -1 });

export const Audit = model('audit', auditSchema);
