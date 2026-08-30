require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const teamRoutes = require('./routes/team.routes');
const playerRoutes = require('./routes/player.routes');
const groundRoutes = require('./routes/ground.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const matchRoutes = require('./routes/match.routes');
const tournamentRoutes = require('./routes/tournament.routes');

const app = express();
const server = http.createServer(app);
const corsOrigin = process.env.CORS_ORIGIN || '*';
const io = new Server(server, { cors: { origin: corsOrigin } });

// Socket clients use the same JWT as the REST API. A connected user can
// observe any match room, while scoring permissions remain enforced by the
// match HTTP endpoints.
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required.'));
    socket.data.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    next(new Error('Authentication required.'));
  }
});

io.on('connection', (socket) => {
  socket.on('match:join', (matchId) => {
    const id = Number(matchId);
    if (Number.isInteger(id) && id > 0) socket.join(`match:${id}`);
  });
});
app.set('io', io);

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/grounds', groundRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/tournaments', tournamentRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log(`CrickHub API listening on http://localhost:${PORT}`));
