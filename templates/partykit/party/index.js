// PartyKit room for syncing the current slide across phone + laptop.
//
// Protocol (JSON, string-encoded):
//   client → server: { type: "page",  page: "07" }
//   server → client: { type: "state", page: "07" }   (on connect + broadcast)
//
// The room remembers the last page so a late-joining client arrives on the
// right slide. Broadcasts exclude the sender to avoid an echo loop.

export default class Server {
  constructor(room) {
    this.room = room;
  }

  async onConnect(conn) {
    const current = (await this.room.storage.get('page')) || '00';
    conn.send(JSON.stringify({ type: 'state', page: current }));
  }

  async onMessage(message, sender) {
    let msg;
    try { msg = JSON.parse(message); } catch { return; }
    if (msg?.type !== 'page' || typeof msg.page !== 'string') return;
    if (!/^\d{2}$/.test(msg.page)) return;

    await this.room.storage.put('page', msg.page);
    const payload = JSON.stringify({ type: 'state', page: msg.page });
    for (const conn of this.room.getConnections()) {
      if (conn.id !== sender.id) conn.send(payload);
    }
  }
}
