const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/match.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(requireAuth);

router.get('/', asyncHandler(ctrl.listMatches));
router.post('/', asyncHandler(ctrl.createMatch));
router.get('/:id', asyncHandler(ctrl.getMatch));
router.post('/:id/toss', asyncHandler(ctrl.toss));
router.post('/:id/select-openers', asyncHandler(ctrl.selectOpeners));
router.post('/:id/select-next-batsman', asyncHandler(ctrl.selectNextBatsman));
router.post('/:id/select-bowler', asyncHandler(ctrl.selectBowler));
router.post('/:id/ball', asyncHandler(ctrl.ball));
router.post('/:id/undo', asyncHandler(ctrl.undoBall));
router.post('/:id/second-innings', asyncHandler(ctrl.secondInnings));
router.delete('/:id', asyncHandler(ctrl.deleteMatch));

module.exports = router;
