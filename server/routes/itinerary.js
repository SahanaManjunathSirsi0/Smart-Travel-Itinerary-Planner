const express = require('express');
const router = express.Router();
const { generateItinerary } = require('../utils/planner');
const destinations = require('../data/destinations.json');
const budgetConfig = require('../data/budget_config.json');

// GET /api/destinations — return all destinations (for search dropdown)
router.get('/destinations', (req, res) => {
  const list = destinations.destinations.map(d => ({
    id: d.id,
    name: d.name,
    state: d.state,
    description: d.description,
  }));
  res.json({ destinations: list });
});

// GET /api/interests — return interest tag config
router.get('/interests', (req, res) => {
  res.json({ interests: budgetConfig.interest_labels });
});

// POST /api/itinerary — generate itinerary
router.post('/itinerary', (req, res) => {
  const { destinationId, days, budget, interests, startingLocation } = req.body;

  // Basic validation
  if (!destinationId) return res.status(400).json({ error: 'Destination is required.' });
  if (!days || days < 1 || days > 14) return res.status(400).json({ error: 'Days must be between 1 and 14.' });
  if (!budget || budget < 0) return res.status(400).json({ error: 'Budget must be a positive number.' });

  const result = generateItinerary({
    destinationId,
    days: parseInt(days),
    budget: parseInt(budget),
    interests: Array.isArray(interests) ? interests : [],
    startingLocation: startingLocation || 'Your City',
  });

  if (result.error) return res.status(404).json({ error: result.error });

  res.json(result);
});

module.exports = router;
