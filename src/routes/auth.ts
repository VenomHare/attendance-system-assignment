import { Router } from "express";
import { LoginAuthRequest, SignupAuthRequest } from "../zod-schemas/schema";
import { UsersModel } from "../db/models";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { authMiddleware } from "../middleware/auth-middleware";
import type { AuthRequest } from "../types";

const authRouter = Router();

authRouter.post("/signup", async (req, res) => {
    try {
        const { success, data } = SignupAuthRequest.safeParse(req.body);
        if (!success) {
            res.status(400).json({
                "success": false,
                "error": "Invalid request schema",
            })
            return
        }

        const ExistingUser = await UsersModel.findOne({
            email: data.email
        });
        if (ExistingUser) {
            res.status(400).json({
                "success": false,
                "error": "Email already exists"
            });
            return
        }

        const hashedPassword = await bcrypt.hash(data.password, 10);
        const user = await UsersModel.create({
            ...data,
            password: hashedPassword
        });
        await user.save();

        res.status(201).json({
            "success": true,
            "data": {
                "_id": user._id,
                "name": user.name,
                "email": user.email,
                "role": user.role
            }
        })
        return;
    }
    catch (err) {
        console.log(err);
        res.status(500).json(
            {
                "success": false,
                "error": "Something went wrong!",
            }
        )
        return
    }
})

authRouter.post("/login", async (req, res) => {
    try {
        const JWT_SECRET = process.env.JWT_SECRET!;
        console.log(JWT_SECRET);
        const { success, data } = LoginAuthRequest.safeParse(req.body);
        if (!success) {
            res.status(400).json({
                "success": false,
                "error": "Invalid request schema",
            })
            return
        }

        const ExistingUser = await UsersModel.findOne({
            email: data.email
        });

        if (!ExistingUser || !ExistingUser.password) {

            res.status(400).json({
                "success": false,
                "error": "Invalid email or password"
            })
            return
        }

        const isPasswordCorrect = await bcrypt.compare(data.password, ExistingUser.password);
        if (!isPasswordCorrect) {
            res.status(400).json({
                "success": false,
                "error": "Invalid email or password"
            })
            return
        }

        const jwt_token = jwt.sign({ userId: ExistingUser._id, role: ExistingUser.role }, JWT_SECRET);

        res.json({
            "success": true,
            "data": {
                "token": jwt_token
            }
        })
    }
    catch (err) {
        console.log(err);
        res.status(500).json(
            {
                "success": false,
                "error": "Something went wrong!",
            }
        )
        return
    }
})

authRouter.get("/me", authMiddleware, async (req: AuthRequest, res) => {
    const userData = await UsersModel.findById(req.userId);
    if (!userData) {
        res.status(401).json(
            {
                "success": false,
                "error": "Unauthorized, token missing or invalid"
            }
        )
        return
    }
    res.json({
        "success": true,
        "data": {
            "_id": userData._id,
            "name": userData.name,
            "email": userData.email,
            "role": userData.role
        }
    })
})

export default authRouter;