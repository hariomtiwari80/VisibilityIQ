import { User } from '../models/user.model.js';
import { verifyAccessToken } from '../utils/token.js';

export async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Authentication is required.'
        });
    }

    let payload;

    try {
        payload = verifyAccessToken(authHeader.slice('Bearer '.length));
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired access token.'
        });
    }

    try {
        const user = await User.findById(payload.sub);

        if (!user || user.tokenVersion !== payload.tokenVersion) {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired access token.'
            });
        }

        req.user = {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            isEmailVerified: user.isEmailVerified
        };

        return next();
    } catch (error) {
        return next(error);
    }
}