const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/player.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);

router.get('/me', asyncHandler(ctrl.getMe));
router.put('/me', asyncHandler(ctrl.updateMe));
router.get('/:userId', asyncHandler(ctrl.getPlayer));

module.exports = router;