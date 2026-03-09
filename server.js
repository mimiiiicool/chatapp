const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Store message history per room (max 50 messages each)
const roomHistory = {};
// Track users per room
const roomUsers = {};
// Map socketId -> { username, room }
const socketData = {};

const ROOMS = ['general', 'tech', 'random', 'gaming'];
const MAX_HISTORY = 50;

ROOMS.forEach(room => {
  roomHistory[room] = [];
  roomUsers[room] = new Set();
});

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Join a room
  socket.on('join', ({ username, room }) => {
    // Leave previous room if any
    const prev = socketData[socket.id];
    if (prev) {
      socket.leave(prev.room);
      roomUsers[prev.room]?.delete(username);
      io.to(prev.room).emit('user_left', { username: prev.username, room: prev.room });
      io.to(prev.room).emit('room_users', { room: prev.room, users: [...(roomUsers[prev.room] || [])] });
    }

    socketData[socket.id] = { username, room };
    socket.join(room);

    if (!roomUsers[room]) roomUsers[room] = new Set();
    roomUsers[room].add(username);

    // Send history to the joining user
    socket.emit('history', { room, messages: roomHistory[room] || [] });

    // Notify room
    io.to(room).emit('user_joined', { username, room });
    io.to(room).emit('room_users', { room, users: [...roomUsers[room]] });

    console.log(`${username} joined #${room}`);
  });

  // Handle chat message
  socket.on('message', ({ text }) => {
    const data = socketData[socket.id];
    if (!data) return;

    const msg = {
      id: Date.now() + Math.random().toString(36).slice(2),
      username: data.username,
      text,
      room: data.room,
      timestamp: new Date().toISOString()
    };

    if (!roomHistory[data.room]) roomHistory[data.room] = [];
    roomHistory[data.room].push(msg);
    if (roomHistory[data.room].length > MAX_HISTORY) {
      roomHistory[data.room].shift();
    }

    io.to(data.room).emit('message', msg);
  });

  // Typing indicators
  socket.on('typing_start', () => {
    const data = socketData[socket.id];
    if (!data) return;
    socket.to(data.room).emit('typing_start', { username: data.username });
  });

  socket.on('typing_stop', () => {
    const data = socketData[socket.id];
    if (!data) return;
    socket.to(data.room).emit('typing_stop', { username: data.username });
  });

  // Disconnect
  socket.on('disconnect', () => {
    const data = socketData[socket.id];
    if (data) {
      roomUsers[data.room]?.delete(data.username);
      io.to(data.room).emit('user_left', { username: data.username, room: data.room });
      io.to(data.room).emit('room_users', { room: data.room, users: [...(roomUsers[data.room] || [])] });
      delete socketData[socket.id];
      console.log(`${data.username} disconnected`);
    }
  });
});

// Return available rooms list
app.get('/rooms', (req, res) => {
  res.json(ROOMS.map(r => ({ name: r, count: roomUsers[r]?.size || 0 })));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  let localIP = 'localhost';
  for (const iface of Object.values(nets)) {
    for (const net of iface) {
      if (net.family === 'IPv4' && !net.internal) { localIP = net.address; break; }
    }
  }
  console.log(`\n🚀 Chat server running!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://${localIP}:${PORT}  ← use this on your phone\n`);
});
