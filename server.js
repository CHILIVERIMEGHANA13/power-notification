// -------------------------------
// Electricity Power Notification System
// server.js
// -------------------------------

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const cron = require("node-cron");
const dayjs = require("dayjs");

const ALERT_OFFSET_MIN = 60; // send alerts 20 minutes before

// Models
const User = require("./models/userModel");
const Outage = require("./models/outageModel");

// Utils
const sendSMS = require("./utils/sendSMS");

const app = express();

// -------- Middleware
app.use(cors());
app.use(express.json());                  // parse JSON bodies
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));        // serve /public (index.html, admin.html)

// -------- Health routes
app.get("/", (_req, res) => {
  res.send("⚡ Electricity Power Notification System backend is running!");
});
app.get("/health", (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// -------- API routes
app.use("/admin", require("./routes/adminRoutes"));
app.use("/user", require("./routes/userRoutes"));

// -------- Notifier (runs each minute)
async function runNotifier() {
  try {
    const now = dayjs();
    const winStart = now.add(ALERT_OFFSET_MIN, "minute").toDate();
    const winEnd   = now.add(ALERT_OFFSET_MIN + 1, "minute").toDate();

    console.log(
      `[cron] ${new Date().toLocaleTimeString()} window:`,
      winStart.toLocaleTimeString(), "→", winEnd.toLocaleTimeString()
    );

    // outages that start in the next [+20, +21) minutes and are still pending
    const dueOutages = await Outage.find({
      startAt: { $gte: winStart, $lt: winEnd },
      status: "pending",
    });

    if (dueOutages.length === 0) return;

    for (const outage of dueOutages) {
      const users = await User.find({ areaId: outage.areaId });

      if (users.length === 0) {
        console.log(`🟡 No subscribers for area ${outage.areaId}. Skipping.`);
        continue;
      }

      for (const u of users) {
        const msg =
          `⚠️ Power cut alert: ${dayjs(outage.startAt).format("HH:mm")} in your area. ` +
          `Starting in ${ALERT_OFFSET_MIN} mins. Duration: ${outage.duration} mins. ` +
          `Reason: ${outage.reason || "—"}`;
        await sendSMS(u.phone, msg);
      }

      outage.status = "notified"; // prevent duplicates
      await outage.save();
      console.log(`✅ Notified area ${outage.areaId} for outage ${outage._id}`);
    }
  } catch (e) {
    console.error("❌ notifier error:", e.message);
  }
}

// -------- DB connect, then start cron
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/powerNotify";

mongoose.connect(MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 30000,
})
.then(() => {
  console.log("✅ MongoDB Connected Successfully");
  // start cron only after DB is ready
  cron.schedule("* * * * *", runNotifier);
  console.log("🕒 Cron started (every minute).");
})
.catch((err) => {
  console.error("❌ MongoDB Connection Error:", err.message);
  process.exit(1);
});

// -------- Start server
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log("💡 Keep this terminal open. Start MongoDB in a separate window.");
});

// -------- Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down...");
  try {
    await mongoose.connection.close();
    server.close(() => process.exit(0));
  } catch (e) {
    console.error("Error during shutdown:", e.message);
    process.exit(1);
  }
});
