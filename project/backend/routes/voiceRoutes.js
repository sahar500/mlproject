const express = require("express");
const path = require("path");
const multer = require("multer");
const voiceController = require("../controllers/voiceController");

const router = express.Router();

const uploadDir = path.resolve(__dirname, "..", "uploads", "voice");

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, uploadDir);
  },
  filename: (_req, file, callback) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    callback(null, `${Date.now()}-${safeName}`);
  }
});

const upload = multer({ storage });

router.post("/analyze", upload.single("audio"), voiceController.analyzeVoiceRecording);

module.exports = router;
