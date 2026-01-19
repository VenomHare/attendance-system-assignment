import jwt, { type JwtPayload } from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import type { AuthRequest } from "../types";

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const JWT_SECRET = process.env.JWT_SECRET!;
        const auth_token = req.headers.authorization?.replace("Bearer ", "");
        if (!auth_token) {
            throw new Error("Token Not Found");
        }

        const verified_data = jwt.verify(auth_token, JWT_SECRET) as JwtPayload;
        req.userId = verified_data.userId;
        req.role = verified_data.role
        next();
    }
    catch (err) {
        res.status(401).json(
            {
                "success": false,
                "error": "Unauthorized, token missing or invalid"
            }
        )
        return
    }
}

export const TeacherOnlyMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.role == "teacher") {
        next();
    }
    else {
        res.status(403).json({
            "success": false,
            "error": "Forbidden, teacher access required"
        })
        return;
    }
}