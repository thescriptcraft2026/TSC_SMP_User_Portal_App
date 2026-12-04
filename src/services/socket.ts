import { io } from 'socket.io-client';

export const socket = io('https://betatscapi.thescriptcraft.com', {
  transports: ['websocket'],
  autoConnect: false,
});
