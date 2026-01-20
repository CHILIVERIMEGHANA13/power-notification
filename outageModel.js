const mongoose = require("mongoose");

const outageSchema = new mongoose.Schema({
  areaId: String,
  startAt: Date,
  duration: Number,
  reason: String,
  status: { type: String, default: "pending" }
});

module.exports = mongoose.model("Outage", outageSchema);
