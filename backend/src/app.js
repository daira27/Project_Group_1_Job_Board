require('dotenv').config();

const express = require('express');
const cors = require('cors');
const db = require('./config/db');
const authRouter = require('./routes/auth');
const jobsRouter = require('./routes/jobs');
const applicationsRouter = require('./routes/applications');
const profilesRouter = require('./routes/profiles');
const notificationsRouter = require('./routes/notifications');

function createApp(database = db) {
  const app = express();
  app.locals.db = database;

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', async (req, res, next) => {
    try {
      await req.app.locals.db.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected' });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/jobs', jobsRouter);
  app.use('/api', applicationsRouter);
  app.use('/api/profile', profilesRouter);
  app.use('/api/notifications', notificationsRouter);

  app.use((error, req, res, next) => {
    if (error.status === 400) return res.status(400).json({ error: 'Invalid JSON body' });
    if (error.status === 413) return res.status(413).json({ error: 'Request body too large' });
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = createApp;
