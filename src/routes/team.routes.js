const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const ctrl = require('../controllers/team.controller');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
router.use(requireAuth);

router.get('/', asyncHandler(ctrl.listTeams));
router.post('/', asyncHandler(ctrl.createTeam));
router.get('/:id', asyncHandler(ctrl.getTeam));
router.put('/:id', asyncHandler(ctrl.updateTeam));
router.delete('/:id', asyncHandler(ctrl.deleteTeam));

router.post('/:id/members', asyncHandler(ctrl.addMember));
router.put('/:id/members/:memberId', asyncHandler(ctrl.updateMember));
router.delete('/:id/members/:memberId', asyncHandler(ctrl.removeMember));

module.exports = router;