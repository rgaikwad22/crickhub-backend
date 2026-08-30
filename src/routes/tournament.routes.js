const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/tournament.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);
router.get('/', asyncHandler(ctrl.listTournaments));
router.post('/', asyncHandler(ctrl.createTournament));
router.get('/:id', asyncHandler(ctrl.getTournament));
router.post('/:id/generate-fixtures', asyncHandler(ctrl.generateFixtures));
router.put('/:id/fixtures/:fixtureId', asyncHandler(ctrl.scheduleFixture));
router.post('/:id/fixtures/:fixtureId/start', asyncHandler(ctrl.startFixture));
module.exports = router;
