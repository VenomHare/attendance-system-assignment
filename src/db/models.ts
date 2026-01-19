import mongoose, { Schema, Types } from "mongoose";
mongoose.connect(process.env.MONGO_URL!);

const UserSchema = new Schema({
    name: String,
    email: {
        type: String,
        unique: true
    },
    password: String, // hashed with bcrypt
    role: {
        type: "string",
        enum: ["teacher", "student"]
    }
});

const ClassSchema = new Schema({
    className: String,
    teacherId: {
        type: Types.ObjectId,
        ref: "User"
    },
    studentIds: [{
        type: Types.ObjectId,
        ref: "User"
    }]
})

const AttendanceSchema = new Schema({
    classId: {
        type: Types.ObjectId,
        ref: "Class"
    },
    studentId: {
        type: Types.ObjectId,
        ref: "User"
    },
    status: {
        type: String,
        enum: ["present", "absent"]
    }
});

export const UsersModel = mongoose.model("User", UserSchema);
export const ClassModel = mongoose.model("Class", ClassSchema);
export const AttendanceModel = mongoose.model("Attendance", AttendanceSchema);