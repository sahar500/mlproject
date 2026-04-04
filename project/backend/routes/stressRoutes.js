const express = require("express");
const router = express.Router();
const stressController = require("../controllers/stressController");

router.get("/save", (_req, res) => {
	res.status(405).json({
		message: "Use POST /api/stress/save to store stress form values"
	});
});

router.post("/save", stressController.saveStressInputs);
router.post("/", stressController.predictStress);

module.exports = router;