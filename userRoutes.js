const express = require("express");
const User = require("../models/userModel");
const router = express.Router();

// Register user
router.post("/register", async (req, res) => {
  try {
    const user = new User(req.body);
    await user.save();
    res.json({ message: "✅ User registered successfully!", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// List users
router.get("/", async (_req, res) => {
  const users = await User.find();
  res.json(users);
});

module.exports = router;
