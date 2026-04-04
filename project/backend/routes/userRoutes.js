const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

router.post("/", requireAuth, requireRole("admin"), userController.createUser);
router.get("/", requireAuth, requireRole("admin"), userController.getUsers);
router.get("/dashboard-summary", requireAuth, userController.getDashboardSummary);
router.get("/reviews", requireAuth, userController.getReviews);
router.post("/reviews", requireAuth, userController.createReview);
router.post("/change-password", requireAuth, userController.changePassword);

module.exports = router;