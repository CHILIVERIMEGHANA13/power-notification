const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: String,
  phone: String,
  areaId: String
});

module.exports = mongoose.model("User", userSchema);
