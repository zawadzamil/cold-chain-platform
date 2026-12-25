import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

export type ChangeTopic = 'fleet' | 'shipments' | 'incidents';

@WebSocketGateway()
export class SocketGateway {
  @WebSocketServer()
  private readonly server: Server;

  /** Says only what kind of data changed. Consoles refetch it, so a missed or reordered event cannot show wrong data. */
  emitChanged(topic: ChangeTopic): void {
    this.server.emit('changed', { topic });
  }
}
