const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/ground.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncHandler(ctrl.listGrounds));
router.post('/', asyncHandler(ctrl.createGround));
router.get('/:id', asyncHandler(ctrl.getGround));
router.put('/:id', asyncHandler(ctrl.updateGround));
router.delete('/:id', asyncHandler(ctrl.deleteGround));

module.exports = router;