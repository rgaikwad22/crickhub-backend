const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { getDashboard } = require('../controllers/dashboard.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncHandler(getDashboard));

module.exports = router;