import { Schema, model } from 'mongoose';

const websiteSchema = new Schema({
    owner: {
        type: Schema.Types.ObjectId,
        ref: 'user',
        required: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    url: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2048
    },
    lastAuditAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

websiteSchema.index({ owner: 1, url: 1 }, { unique: true });

export const Website = model('website', websiteSchema);
