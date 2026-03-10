const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const ROOMS = ['general', 'tech', 'random', 'gaming'];
const MAX_HISTORY = 100;

// State
const roomHistory = {};   // room -> messages[]
const roomUsers = {};     // room -> Set of usernames
const socketData = {};    // socketId -> { username, room, avatar, color }
const voiceRooms = {};    // room -> Set of socketIds in voice

ROOMS.forEach(r => {
  roomHistory[r] = [];
  roomUsers[r] = new Set();
  voiceRooms[r] = new Set();
});

function getRoomUserList(room) {
  const users = [];
  for (const [sid, data] of Object.entries(socketData)) {
    if (data.room === room) {
      users.push({ username: data.username, avatar: data.avatar, color: data.color, socketId: sid });
    }
  }
  return users;
}

function getVoiceList(room) {
  return [...(voiceRooms[room] || [])].map(sid => ({
    socketId: sid,
    username: socketData[sid]?.username || 'Unknown'
  }));
}

io.on('connection', (socket) => {

  socket.on('join', ({ username, room, avatar, color }) => {
    const prev = socketData[socket.id];
    if (prev) {
      socket.leave(prev.room);
      roomUsers[prev.room]?.delete(prev.username);
      voiceRooms[prev.room]?.delete(socket.id);
      io.to(prev.room).emit('user_left', { username: prev.username });
      io.to(prev.room).emit('room_users', getRoomUserList(prev.room));
      io.to(prev.room).emit('voice_users', getVoiceList(prev.room));
    }

    socketData[socket.id] = { username, room, avatar, color };
    socket.join(room);
    if (!roomUsers[room]) roomUsers[room] = new Set();
    roomUsers[room].add(username);

    socket.emit('history', roomHistory[room] || []);
    io.to(room).emit('user_joined', { username, avatar, color });
    io.to(room).emit('room_users', getRoomUserList(room));
    io.to(room).emit('voice_users', getVoiceList(room));
  });

  socket.on('message', ({ text, replyTo }) => {
    const data = socketData[socket.id];
    if (!data) return;
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      username: data.username,
      avatar: data.avatar,
      color: data.color,
      text,
      replyTo: replyTo || null,
      reactions: {},
      timestamp: new Date().toISOString(),
      room: data.room
    };
    roomHistory[data.room].push(msg);
    if (roomHistory[data.room].length > MAX_HISTORY) roomHistory[data.room].shift();
    io.to(data.room).emit('message', msg);
  });

  socket.on('react', ({ msgId, emoji }) => {
    const data = socketData[socket.id];
    if (!data) return;
    const msg = roomHistory[data.room]?.find(m => m.id === msgId);
    if (!msg) return;
    if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
    const idx = msg.reactions[emoji].indexOf(data.username);
    if (idx === -1) {
      msg.reactions[emoji].push(data.username);
    } else {
      msg.reactions[emoji].splice(idx, 1);
      if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    }
    io.to(data.room).emit('reaction_update', { msgId, reactions: msg.reactions });
  });

  socket.on('typing_start', () => {
    const data = socketData[socket.id];
    if (data) socket.to(data.room).emit('typing_start', { username: data.username });
  });

  socket.on('typing_stop', () => {
    const data = socketData[socket.id];
    if (data) socket.to(data.room).emit('typing_stop', { username: data.username });
  });

  // ── WebRTC Voice ──
  socket.on('voice_join', () => {
    const data = socketData[socket.id];
    if (!data) return;
    voiceRooms[data.room].add(socket.id);
    socket.to(data.room).emit('voice_user_joined', { socketId: socket.id, username: data.username });
    io.to(data.room).emit('voice_users', getVoiceList(data.room));
    // Tell the new user about existing voice peers
    socket.emit('voice_peers', [...voiceRooms[data.room]].filter(id => id !== socket.id).map(id => ({
      socketId: id,
      username: socketData[id]?.username
    })));
  });

  socket.on('voice_leave', () => {
    const data = socketData[socket.id];
    if (!data) return;
    voiceRooms[data.room].delete(socket.id);
    io.to(data.room).emit('voice_user_left', { socketId: socket.id });
    io.to(data.room).emit('voice_users', getVoiceList(data.room));
  });

  socket.on('rtc_offer',     ({ to, offer })     => io.to(to).emit('rtc_offer',     { from: socket.id, offer }));
  socket.on('rtc_answer',    ({ to, answer })     => io.to(to).emit('rtc_answer',    { from: socket.id, answer }));
  socket.on('rtc_candidate', ({ to, candidate })  => io.to(to).emit('rtc_candidate', { from: socket.id, candidate }));

  socket.on('disconnect', () => {
    const data = socketData[socket.id];
    if (!data) return;
    roomUsers[data.room]?.delete(data.username);
    voiceRooms[data.room]?.delete(socket.id);
    io.to(data.room).emit('user_left', { username: data.username });
    io.to(data.room).emit('room_users', getRoomUserList(data.room));
    io.to(data.room).emit('voice_user_left', { socketId: socket.id });
    io.to(data.room).emit('voice_users', getVoiceList(data.room));
    delete socketData[socket.id];
  });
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
  console.log(`\n🐱 CHATTERBYCUTECATS running!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://${localIP}:${PORT}\n`);
});
