import type { WebSocket } from "bun";
import type { Request } from "express";

export interface AuthRequest extends Request {
    userId?: string,
    role?: "teacher" | "student"
}
export interface ActiveSession {
    teacherId: string,
    classId: string, // current active class
    startedAt: string, // ISO string
    attendance: Record<string, "present" | "absent">
} 