import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import connectDB from "./config/db.js";
import { Server } from "socket.io";
import http from "http";
import { v2 as cloudinary } from "cloudinary";
import jwt from "jsonwebtoken";
import User from "./models/userModel.cjs";
import { Merchant, Branch } from "./models/index.cjs";
import { startShipperExpiryScheduler } from "./services/shipperService.js";
import { logger } from "./utils/logger.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const server = http.createServer(app);
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",")
  : ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"];

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.set("io", io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace("Bearer ", "");
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type === "refresh") return next(new Error("Access token required"));
    const user = await User.findById(decoded.id).select("role restaurantId locked").lean();
    if (!user || user.locked) return next(new Error("Unauthorized"));
    socket.user = user;
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  socket.on("joinRestaurant", async (restaurantId) => {
    if (!restaurantId) return;
    const targetId = String(restaurantId);
    const { role, _id: userId, restaurantId: userRestaurantId } = socket.user;
    try {
      if (role === "restaurant_owner" && userRestaurantId && String(userRestaurantId) === targetId) {
        socket.join(`restaurant_${targetId}`);
        return;
      }
      if (role === "restaurant_owner" || role === "merchant_owner") {
        const merchant = await Merchant.findOne({ ownerUserId: userId }).select("_id legacyRestaurantId").lean();
        if (merchant && (String(merchant._id) === targetId || String(merchant.legacyRestaurantId || "") === targetId)) {
          socket.join(`restaurant_${targetId}`);
          return;
        }
      }
      if (role === "branch_manager") {
        const managedBranch = await Branch.findOne({
          managerUserIds: userId,
          $or: [{ _id: targetId }, { merchantId: targetId }],
        }).select("_id merchantId").lean();
        if (managedBranch) {
          socket.join(`restaurant_${targetId}`);
          return;
        }
        const merchant = await Merchant.findOne({ legacyRestaurantId: targetId }).select("_id").lean();
        if (merchant && await Branch.exists({ managerUserIds: userId, merchantId: merchant._id })) {
          socket.join(`restaurant_${targetId}`);
        }
      }
    } catch (error) {
      logger.warn({ err: error, userId, targetId }, "Failed to authorize joinRestaurant socket room");
    }
  });
  socket.on("joinShipper", () => {
    if (socket.user.role === "shipper") socket.join(`shipper_${socket.user._id}`);
  });
  socket.on("joinCustomer", () => socket.join(`customer_${socket.user._id}`));
  socket.on("joinNotifications", () => {
    const room = socket.user.role === "restaurant_owner"
      ? `restaurant_owner_${socket.user._id}`
      : `${socket.user.role}_${socket.user._id}`;
    socket.join(room);
  });
});

const PORT = process.env.PORT || 4000;

await connectDB();
startShipperExpiryScheduler();

server.listen(PORT, () => {
  logger.info({ port: PORT, env: process.env.NODE_ENV || "development" }, `Server running on port ${PORT}`);
});
