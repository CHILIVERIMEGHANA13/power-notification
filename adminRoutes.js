const express = require("express");
const dayjs = require("dayjs");
const Outage = require("../models/outageModel");
const User = require("../models/userModel");
const sendSMS = require("../utils/sendSMS");

const router = express.Router();

/**
 * Create a scheduled outage (exact startAt you provide)
 * Body: { areaId, startAt, duration, reason }
 */
router.post("/outages", async (req, res) => {
  try {
    const outage = new Outage(req.body);
    await outage.save();
    res.json({
      message: "✅ Outage scheduled successfully!",
      outage: {
        ...outage.toObject(),
        startAt_local: new Date(outage.startAt).toString(),
        startAt_iso: new Date(outage.startAt).toISOString(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * List outages
 */
router.get("/outages", async (_req, res) => {
  const outages = await Outage.find().sort({ startAt: 1 });
  res.json(
    outages.map((o) => ({
      ...o.toObject(),
      startAt_local: new Date(o.startAt).toString(),
      startAt_iso: new Date(o.startAt).toISOString(),
    }))
  );
});

/**
 * Helper: schedule outage "in X minutes" from now (server computes)
 * Body: { areaId, minutes=10, duration=30, reason="Test" }
 */
router.post("/outages/in", async (req, res) => {
  try {
    const { areaId, minutes = 10, duration = 30, reason = "Test" } = req.body;
    const startAt = new Date(Date.now() + Number(minutes) * 60 * 1000);
    const outage = await Outage.create({
      areaId,
      startAt,
      duration,
      reason,
      status: "pending",
    });
    return res.json({
      message: "✅ Outage scheduled (relative).",
      outage: {
        ...outage.toObject(),
        startAt_local: startAt.toString(),
        startAt_iso: startAt.toISOString(),
      },
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * Instant broadcast (unscheduled outage) — send now to area subscribers
 * Body: { areaId, reason }
 */
router.post("/unscheduled", async (req, res) => {
  try {
    const { areaId, reason = "Unscheduled outage" } = req.body;
    const users = await User.find({ areaId });
    let sent = 0;
    for (const u of users) {
      sendSMS(
        u.phone,
        `⚡ Unscheduled outage in your area right now. Reason: ${reason}`
      );
      sent++;
    }
    return res.json({ message: `Broadcasted to ${sent} user(s).` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/**
 * Manual trigger: run the notifier logic immediately for ALL pending outages
 * (ignores the 5–6 min window; useful for testing)
 */
router.post("/run-cron-now", async (_req, res) => {
  try {
    const outages = await Outage.find({ status: "pending" });
    let sent = 0;
    for (const o of outages) {
      const users = await User.find({ areaId: o.areaId });
      for (const u of users) {
        sendSMS(
          u.phone,
          `⚠️ Power outage at ${dayjs(o.startAt).format("HH:mm")} for ${
            o.duration
          } mins. Reason: ${o.reason}`
        );
        sent++;
      }
      o.status = "notified";
      await o.save();
    }
    res.json({ message: `Manual notify done. Messages sent: ${sent}` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
