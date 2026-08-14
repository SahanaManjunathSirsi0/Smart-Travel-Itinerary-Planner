const destinations = require('../data/destinations.json');
const budgetConfig = require('../data/budget_config.json');

/**
 * Determine budget tier from numeric budget value
 */
function getBudgetTier(budget) {
  const b = parseInt(budget);
  if (b <= 5000) return 'budget';
  if (b <= 15000) return 'mid';
  return 'premium';
}

/**
 * Filter places by interest tags. If no match, fall back to all places.
 */
function filterByInterests(places, interests) {
  if (!interests || interests.length === 0) return places;
  const interestSet = new Set(interests.map(i => i.toLowerCase()));
  const filtered = places.filter(p =>
    p.interest_tags.some(tag => interestSet.has(tag))
  );
  return filtered.length > 0 ? filtered : places;
}

/**
 * Filter places by budget tier.
 * budget tier: show only budget places
 * mid tier: show budget + mid places
 * premium tier: show all places
 */
function filterByBudget(places, tier) {
  if (tier === 'premium') return places;
  if (tier === 'mid') return places.filter(p => p.cost_level !== 'premium');
  return places.filter(p => p.cost_level === 'budget');
}

/**
 * Distribute places across days with morning/afternoon/evening slots.
 * Each day gets a mix of place types spread across time slots.
 */
function distributePlacesAcrossDays(places, days) {
  const itinerary = [];
  const slotsPerDay = days <= 2 ? 3 : days <= 4 ? 4 : 5;

  // Separate by time slot preference
  const morningPlaces = places.filter(p => p.time_slot === 'morning');
  const afternoonPlaces = places.filter(p => p.time_slot === 'afternoon');
  const eveningPlaces = places.filter(p => p.time_slot === 'evening');
  const anyPlaces = places.filter(p => !['morning','afternoon','evening'].includes(p.time_slot));

  // Pool extras into unassigned
  let unassigned = [...anyPlaces];

  const usedIds = new Set();

  for (let day = 1; day <= days; day++) {
    const dayPlan = { day, slots: { morning: [], afternoon: [], evening: [] } };

    // Try to fill morning slot
    const morningPick = morningPlaces.find(p => !usedIds.has(p.id)) ||
                        unassigned.find(p => !usedIds.has(p.id));
    if (morningPick) {
      dayPlan.slots.morning.push(morningPick);
      usedIds.add(morningPick.id);
    }

    // Try to fill afternoon slot (1-2 places)
    for (let i = 0; i < 2; i++) {
      const pick = afternoonPlaces.find(p => !usedIds.has(p.id)) ||
                   morningPlaces.find(p => !usedIds.has(p.id)) ||
                   unassigned.find(p => !usedIds.has(p.id));
      if (pick) {
        dayPlan.slots.afternoon.push(pick);
        usedIds.add(pick.id);
      }
    }

    // Try to fill evening slot
    const eveningPick = eveningPlaces.find(p => !usedIds.has(p.id)) ||
                        afternoonPlaces.find(p => !usedIds.has(p.id)) ||
                        morningPlaces.find(p => !usedIds.has(p.id));
    if (eveningPick) {
      dayPlan.slots.evening.push(eveningPick);
      usedIds.add(eveningPick.id);
    }

    itinerary.push(dayPlan);
  }

  return itinerary;
}

/**
 * Estimate budget breakdown for the trip.
 */
function estimateBudget(destination, days, tier) {
  const travelCost = destination.travel_base_cost[tier] || destination.travel_base_cost['budget'];
  const stayPerNight = destination.stay_per_night[tier] || destination.stay_per_night['budget'];
  const foodPerDay = destination.food_per_day[tier] || destination.food_per_day['budget'];

  // Activities: sum up cost_estimate from all places in itinerary
  return {
    travel: travelCost,
    stay: stayPerNight * days,
    food: foodPerDay * days,
  };
}

/**
 * Compute activity cost from itinerary
 */
function computeActivityCost(itinerary) {
  let total = 0;
  for (const day of itinerary) {
    for (const slot of Object.values(day.slots)) {
      for (const place of slot) {
        total += place.cost_estimate || 0;
      }
    }
  }
  return total;
}

/**
 * Main itinerary generator
 * @param {string} destinationId
 * @param {number} days
 * @param {number} budget
 * @param {string[]} interests
 * @param {string} startingLocation
 */
function generateItinerary({ destinationId, days, budget, interests, startingLocation }) {
  // Find destination
  const dest = destinations.destinations.find(
    d => d.id === destinationId || d.name.toLowerCase() === destinationId.toLowerCase()
  );

  if (!dest) {
    return { error: `Destination "${destinationId}" not found in our database.` };
  }

  const tier = getBudgetTier(budget);

  // Filter places
  let places = [...dest.places];
  places = filterByInterests(places, interests);
  places = filterByBudget(places, tier);

  // If too few places after filtering, relax budget filter
  if (places.length < days * 2) {
    places = filterByInterests([...dest.places], interests);
  }

  // Distribute across days
  const itinerary = distributePlacesAcrossDays(places, parseInt(days));

  // Budget estimation
  const { travel, stay, food } = estimateBudget(dest, parseInt(days), tier);
  const activities = computeActivityCost(itinerary);
  const total = travel + stay + food + activities;

  // Build time slot config
  const timeSlotConfig = budgetConfig.time_slots;
  const interestConfig = budgetConfig.interest_labels;

  return {
    destination: {
      id: dest.id,
      name: dest.name,
      state: dest.state,
      description: dest.description,
    },
    startingLocation,
    days: parseInt(days),
    budget: parseInt(budget),
    budgetTier: tier,
    interests,
    itinerary: itinerary.map(day => ({
      day: day.day,
      label: `Day ${day.day}`,
      slots: {
        morning: {
          ...timeSlotConfig.morning,
          places: day.slots.morning,
        },
        afternoon: {
          ...timeSlotConfig.afternoon,
          places: day.slots.afternoon,
        },
        evening: {
          ...timeSlotConfig.evening,
          places: day.slots.evening,
        },
      },
    })),
    budgetBreakdown: {
      travel,
      stay,
      food,
      activities,
      total,
    },
    interestConfig,
  };
}

module.exports = { generateItinerary };
