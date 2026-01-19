import express from 'express'
import cors from 'cors';
import dotenv from "dotenv";
import authRouter from './routes/auth';
import { authMiddleware, TeacherOnlyMiddleware } from "./middleware/auth-middleware";
import type { ActiveSession, AuthRequest } from "./types";
import { AddStudentRequest, ClassRequest, CreateClassRequest, StartAttendanceRequest } from "./zod-schemas/schema";
import { AttendanceModel, ClassModel, UsersModel } from "./db/models";
import expressWs from "express-ws";
import jwt, { type JwtPayload } from "jsonwebtoken";
dotenv.config();

const app = express()
app.use(cors());
app.use(express.json());

app.use(async (req, res, next) => {
    console.log(req.method + " " + req.url + " " + JSON.stringify(req.body));
    next();
})
app.use("/auth", authRouter);

let activeSession: ActiveSession | null = null

const debug = (...obj: any | any[]) => {
    if (true) {
        console.log("0-----------0");
        console.log(...obj);
        console.log("0-----------0");
    }
}

app.post("/class", authMiddleware, TeacherOnlyMiddleware, async (req: AuthRequest, res) => {
    try {
        const { success, data } = CreateClassRequest.safeParse(req.body);
        if (!success) {
            res.status(400).json({
                "success": false,
                "error": "Invalid request schema",
            })
            return
        }

        const classObj = await ClassModel.create({
            className: data.className,
            teacherId: req.userId,
            studentIds: []
        });
        await classObj.save();

        res.status(201).json(
            {
                "success": true,
                "data": classObj
            }
        )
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
app.post("/class/:id/add-student", authMiddleware, TeacherOnlyMiddleware, async (req: AuthRequest, res) => {
    try {
        const classId = req.params.id;
        const { success, data } = AddStudentRequest.safeParse(req.body);
        if (!success) {
            res.status(400).json({
                "success": false,
                "error": "Invalid request schema",
            })
            return
        }

        const classData = await ClassModel.findById(classId);
        if (!classData) {
            res.status(404).json({
                "success": false,
                "error": "Class not found"
            })
            return
        }

        if (classData.teacherId?.toString() !== req.userId?.toString()) {
            res.status(403).json({
                "success": false,
                "error": "Forbidden, not class teacher"
            })
            return
        }

        const studentData = await UsersModel.findById(data.studentId);

        if (!studentData) {
            res.status(404).json({
                "success": false,
                "error": "Student not found"
            })
            return
        }

        if (classData.studentIds.map(x => x.toString()).includes(data.studentId)) {
            res.json({
                "success": true,
                "data": {
                    "_id": classId,
                    "className": classData.className,
                    "teacherId": classData.teacherId,
                    "studentIds": classData?.studentIds.map(x => x.toString())
                }
            })
            return;
        }

        await ClassModel.findByIdAndUpdate(classId, {
            $push: {
                studentIds: data.studentId
            }
        });
        const updatedClassData = await ClassModel.findById(classId);
        res.json({
            "success": true,
            "data": {
                "_id": classId,
                "className": classData.className,
                "teacherId": classData.teacherId,
                "studentIds": updatedClassData?.studentIds.map(x => x.toString())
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

app.get("/class/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
        const classId = req.params.id;
        const classData = await ClassModel.findById(classId);
        if (!classData) {
            res.status(404).json({
                "success": false,
                "error": "Class not found"
            })
            return
        }
        debug("Teacher Id: ", classData.teacherId?.toString(), "Userid: ", req.userId, "role: ", req.role);
        if (req.role == "teacher" && classData.teacherId?.toString() !== req.userId) {
            debug("Invalid Teacher");
            res.status(403).json({
                "success": false,
                "error": "Forbidden, not class teacher"
            })
            return
        }

        if (req.role == "student" && !classData.studentIds.map(x => x.toString()).includes(req.userId!)) {
            debug("Invalid Student");
            res.status(403).json({
                "success": false,
                "error": "Forbidden, not class teacher"
            });
            return;
        }
        let students: any[] = [];
        debug(classData.studentIds);
        for (let i = 0; i < classData.studentIds.length; i++) {
            const data = await UsersModel.findById(classData.studentIds[i]);
            debug("Recieved Data", data);
            students.push(data);
        }

        debug("Fetched Students", students);
        res.json({
            "success": true,
            "data": {
                "_id": classData._id,
                "className": classData.className,
                "teacherId": classData.teacherId,
                "students": students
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

app.get("/students", authMiddleware, TeacherOnlyMiddleware, async (req: AuthRequest, res) => {
    try {
        const allStudents = await UsersModel.find({ role: "student" });
        res.json({
            "success": true,
            "data": allStudents.map(data => ({
                "_id": data._id,
                "name": data.name,
                "email": data.email
            }
            ))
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

app.get("/class/:id/my-attendance", authMiddleware, async (req: AuthRequest, res) => {
    try {
        if (req.role == "teacher") {
            res.status(403).json({
                "success": false,
                "error": "Forbidden, student only "
            })
        }
        debug("Verified Student");
        const classId = req.params.id;
        const classData = await ClassModel.findById(classId);
        if (!classData || !classData.studentIds) {
            res.status(404).json({
                "success": false,
                "error": "Class not found"
            })
            return
        }
        debug("Checking the student is enrolled in class");
        if (!classData.studentIds.map(x => x.toString()).includes(req.userId!)) {
            res.status(403).json({
                "success": false,
                "error": "Forbidden"
            })
            return
        }
        debug("Checking for student's attendance");
        const ClassAttendance = await AttendanceModel.findOne({
            classId: classId,
            studentId: req.userId
        });

        debug(ClassAttendance);
        debug(classId, req.userId);
        if (ClassAttendance) {
            res.json({
                "success": true,
                "data": {
                    "classId": classId,
                    "status": "present"
                }
            })
            return
        }
        else {
            res.json({
                "success": true,
                "data": {
                    "classId": classId,
                    "status": null
                }
            })
            return
        }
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

app.post("/attendance/start", authMiddleware, TeacherOnlyMiddleware, async (req: AuthRequest, res) => {
    try {
        const { success, data } = StartAttendanceRequest.safeParse(req.body);
        if (!success) {
            res.status(400).json({
                "success": false,
                "error": "Invalid request schema",
            })
            return
        }

        const classData = await ClassModel.findById(data.classId);
        if (!classData) {
            res.status(404).json({
                "success": false,
                "error": "Class not found"
            })
            return
        }
        if (classData.teacherId?.toString() !== req.userId) {
            res.status(403).json({
                "success": false,
                "error": "Forbidden, not class teacher"
            })
            return
        }

        activeSession = {
            teacherId: req.userId!,
            classId: data.classId,
            startedAt: new Date().toISOString(),
            attendance: {}
        }

        res.json({
            "success": true,
            "data": {
                "classId": activeSession.classId,
                "startedAt": activeSession.startedAt
            }
        })
        return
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

const { app: wsApp } = expressWs(app);
let wsConnections: any[] = [];

wsApp.ws("/ws", (ws: any, req) => {
    try {
        debug("[ws]: Connection Request Recieved!");
        const token = req.query.token?.toString().replace("Bearer ", "");

        const JWT_SECRET = process.env.JWT_SECRET!;
        if (!token) {
            throw new Error("Token Not Found");
        }

        const verified_data = jwt.verify(token, JWT_SECRET) as JwtPayload;
        ws.user = { userId: verified_data.userId, role: verified_data.role };
        debug("[ws]: Connection Verified ", ws.user);

        wsConnections.push(ws);
        ws.on("close", () => {
            wsConnections = wsConnections.filter((con) => con !== ws);
        })

        ws.on("message", async (message: string) => {
            debug("[ws]: Message Recieved", message);
            let data;
            try {
                data = JSON.parse(message);
            }
            catch (err) {
                debug("Invalid Token");
                ws.send(JSON.stringify({
                    "event": "ERROR",
                    "data": {
                        "message": "Invalid message format"
                    }
                }))
                return;
            }
            debug("[ws]: Event Recieved", data.event);
            switch (data.event) {
                case "ATTENDANCE_MARKED":
                    debug("Active Session: ", activeSession);
                    if (!activeSession) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "No active attendance session"
                            }
                        }))
                        break;
                    }
                    debug("Looking for teacher role");
                    if (ws.user.role !== "teacher") {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "Forbidden, teacher event only"
                            }
                        }))
                        break;
                    }

                    debug("Looking for class teacher ");
                    if (activeSession?.teacherId !== ws.user.userId) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "You aren't class teacher"
                            }
                        }))
                        break;
                    }
                    debug("Marking attendance");
                    activeSession.attendance[data.data.studentId] = data.data.status;
                    debug(activeSession.attendance[data.data.studentId] );
                    wsConnections.forEach((con) => {
                        con.send(JSON.stringify({
                            "event": "ATTENDANCE_MARKED",
                            "data": {
                                "studentId": data.data.studentId,
                                "status": data.data.status
                            }
                        }))
                    })
                    break;
                case "TODAY_SUMMARY":
                    debug("Active Session", activeSession);
                    if (!activeSession) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "No active attendance session"
                            }
                        }))
                        break;
                    }
                    debug("Checking for teacher Role");
                    if (ws.user.role !== "teacher") {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "Forbidden, teacher event only"
                            }
                        }))
                        break;
                    }
                    debug("Checking for class teacher");
                    if (activeSession?.teacherId !== ws.user.userId) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "You aren't class teacher"
                            }
                        }))
                        break;
                    }
                    debug("Started Calculations");
                    const total = Object.keys(activeSession.attendance).length;
                    const present = Object.values(activeSession.attendance).filter(x => x === "present").length;
                    const absent = total - present;

                    debug("Sending data");
                    wsConnections.forEach((con) => {
                        debug(con.readyState);
                        con.send(JSON.stringify({
                            "event": "TODAY_SUMMARY",
                            "data": {
                                "present": present,
                                "absent": absent,
                                "total": total
                            }
                        }))
                    })
                    break;

                case "MY_ATTENDANCE":
                    debug("Active Sesssion", activeSession)
                    if (!activeSession) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "No active attendance session"
                            }
                        }))
                        break;
                    }
                    debug("Looking for student role");
                    if (ws.user.role !== "student") {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "Forbidden, student event only"
                            }
                        }))
                        break;
                    }
                    
                    debug("Looking For user attendance")
                    const userAttendance = activeSession?.attendance[ws.user.userId];
                    debug(userAttendance);
                    if (userAttendance == "present") {
                        ws.send(JSON.stringify({
                            "event": "MY_ATTENDANCE",
                            "data": {
                                "status": "present"
                            }
                        }))
                    }
                    else {
                        ws.send(JSON.stringify({
                            "event": "MY_ATTENDANCE",
                            "data": {
                                "status": "not yet updated"
                            }
                        }))
                    }
                    break;

                case "DONE":
                    debug("Active Session: ", activeSession);
                    if (!activeSession) {
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "No active attendance session"
                            }
                        }))
                        break;
                    }
                    debug("Verifying teacher");
                    if (ws.user.role !== "teacher") {
                        activeSession = null;
                        ws.send(JSON.stringify({
                            "event": "ERROR",
                            "data": {
                                "message": "Forbidden, teacher event only"
                            }
                        }))
                        break;
                    }
                    const classData = await ClassModel.findById(activeSession.classId);
                    const students = classData?.studentIds || [];
                    debug("Found Students, Sorting and marking Students");
                    students.forEach(async studentId => {
                        const attendace = activeSession?.attendance[studentId.toString()]
                        if (!attendace && activeSession) {
                            activeSession.attendance[studentId.toString()] = "absent";
                        }
                        const attendanceObj = await AttendanceModel.create({
                            classId: activeSession?.classId,
                            studentId,
                            status: activeSession!.attendance[studentId.toString()]
                        });
                        await attendanceObj.save();
                    });
                    debug("Calculations started");
                    const finalTotal = Object.keys(activeSession.attendance).length;
                    const finalPresent = Object.values(activeSession.attendance).filter(x => x === "present").length;
                    const finalAbsent = finalTotal - finalPresent;
                    debug("Reseting Session and broadcasting message");
                    activeSession = null;
                    wsConnections.forEach((con) => {
                        con.send(JSON.stringify({
                            "event": "DONE",
                            "data": {
                                "message": "Attendance persisted",
                                "present": finalPresent,
                                "absent": finalAbsent,
                                "total": finalTotal
                            }
                        }))
                    })
                    break;
                default:
                    ws.send(JSON.stringify({
                        "event": "ERROR",
                        "data": {
                            "message": "Unknown event"
                        }
                    }))
            }
        })
    }
    catch (err) {
        console.log(err);
        ws.send(JSON.stringify({
            "event": "ERROR",
            "data": {
                "message": "Unauthorized or invalid token"
            }
        }));
        ws.close();
    }
});

app.listen(3000, () => {
    console.log("Server running on port 3000");
})
