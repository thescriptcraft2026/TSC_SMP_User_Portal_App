import { io } from 'socket.io-client';
import { SOCKET_URL } from '../../Instance/Instance';

export const socket = io(SOCKET_URL, {
  transports: ['websocket'],
  autoConnect: false,
});
