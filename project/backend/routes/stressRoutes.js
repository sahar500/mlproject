const express = require("express");
const router = express.Router();
const stressController = require("../controllers/stressController");

router.post("/", stressController.predictStress);

module.exports = router;