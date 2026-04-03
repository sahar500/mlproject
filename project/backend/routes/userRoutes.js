const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

router.post("/", requireAuth, requireRole("admin"), userController.createUser);
router.get("/", requireAuth, requireRole("admin"), userController.getUsers);
router.get("/dashboard-summary", requireAuth, userController.getDashboardSummary);

module.exports = router;