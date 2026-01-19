import z from "zod";

export const SignupAuthRequest = z.object({
    name: z.string(),
    email: z.email(),
    password: z.string().min(6),
    role: z.enum(["teacher", "student"])
})

export const LoginAuthRequest = z.object({
    email: z.email(),
    password: z.string().min(6),
})

export const ClassRequest = z.object({
    className: z.string()
})

export const AddStudentRequest = z.object({
    studentId: z.string()
})


export const StartAttendanceRequest = z.object({
    classId: z.string()
})

export const CreateClassRequest = z.object({
    className: z.string()
})
