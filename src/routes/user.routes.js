const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/user.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);

router.get('/me', asyncHandler(ctrl.getMe));
router.put('/me', asyncHandler(ctrl.updateMe));

module.exports = router;