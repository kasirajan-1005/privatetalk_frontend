import { io } from 'socket.io-client';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'https://privatetalk-backend.onrender.com';

// Establish connection with manual connection triggers
export const socket = io(SOCKET_URL, {
  autoConnect: false,
});
