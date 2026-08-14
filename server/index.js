const express = require('express');
const cors = require('cors');
const itineraryRoutes = require('./routes/itinerary');

const app = express();
const PORT = 5000;

// Middleware
app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());

// Routes
app.use('/api', itineraryRoutes);

// Health check
app.get('/', (req, res) => {
  res.json({ message: 'Travel Planner API is running 🌍', version: '1.0.0' });
});

app.listen(PORT, () => {
  console.log(`✈️  Travel Planner Server running at http://localhost:${PORT}`);
});
